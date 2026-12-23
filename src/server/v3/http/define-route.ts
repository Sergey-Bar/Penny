import "server-only";

import crypto from "node:crypto";
import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import type { SqlClient } from "@penny/db";
import type { WorkspaceRole } from "@penny/contracts";
import { ApiError, handle } from "@/server/lib/api-error";
import { v3Database } from "@/server/v3/db";
import { resolveWorkspaceContext, type WorkspaceContext } from "./context";
import { rolesForRoute } from "./route-roles";
import { recordRouteMetric } from "@/server/v3/ops/metrics";

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

interface RouteContext<TBody, TQuery, TParams> extends WorkspaceContext {
  request: Request;
  db: SqlClient;
  client: SqlClient;
  body: TBody;
  /** Raw JSON body text before validation (empty for GET and multipart requests). */
  rawBody: string;
  query: TQuery;
  params: TParams;
  /** The same workspace context under a nested name for handlers that prefer it. */
  workspace: WorkspaceContext;
}

export interface DefineRouteConfig<TBody, TQuery, TParams, TResult> {
  route: string;
  method?: HttpMethod;
  workspace?: "required" | "none";
  roles?: readonly WorkspaceRole[];
  /** Device bearer tokens are refused unless a route explicitly opts in (sync). */
  allowDevice?: boolean;
  body?: ZodType<TBody>;
  query?: ZodType<TQuery>;
  params?: ZodType<TParams>;
  /** Defaults to true for non-GET methods with a workspace. Set false for non-idempotent writes. */
  idempotent?: boolean;
  /** Companion routes authenticate with an Ed25519 device signature and skip the cookie resolver. */
  nativeCompanion?: boolean;
  /** Refuse a larger raw JSON body before parsing it. */
  maxBodyBytes?: number;
  /**
   * Set false for handlers that must run outside the workspace transaction (for example a full
   * pg_restore that replaces the schema). Idempotency wrapping is disabled as well.
   */
  transaction?: boolean;
  /** Require Idempotency-Key even when the database client is a test double. */
  requireIdempotencyKey?: boolean;
  /** Health routes set false to answer their own database status when PostgreSQL is missing. */
  requiresDatabase?: boolean;
  /** Defaults to true for GET/HEAD handlers; set false for reads that write an audit or usage row. */
  readOnly?: boolean;
  status?: number;
  handler: (ctx: RouteContext<TBody, TQuery, TParams>) => Promise<TResult | Response>;
}

type RouteHandler = (
  request?: Request,
  context?: { params?: Promise<Record<string, string>> | Record<string, string> },
) => Promise<Response>;

interface RuntimeModule {
  runIdempotent?: <T>(
    tx: SqlClient,
    input: {
      workspaceId: string;
      actorKey: string;
      route: string;
      key: string;
      method: string;
      path: string;
      requestHash: string;
    },
    fn: () => Promise<{ status: number; body: T }>,
  ) => Promise<{ status: number; body: T; replayed: boolean }>;
  withWorkspaceTransaction?: <T>(
    client: SqlClient,
    context: { workspaceId: string; actor?: string; requestId?: string; principalType?: string },
    fn: (tx: SqlClient) => Promise<T>,
    options?: { readOnly?: boolean; signal?: AbortSignal },
  ) => Promise<T>;
  hashIdempotentRequest?: (method: string, path: string, body: string | null) => string;
}

function pickFunction<T>(module: unknown, name: string): T | undefined {
  if (!module || typeof module !== "object") return undefined;
  try {
    const value = (module as Record<string, unknown>)[name];
    return typeof value === "function" ? (value as T) : undefined;
  } catch {
    // A partial test mock throws on missing exports; treat that as an absent optional capability.
    return undefined;
  }
}

async function runtimeModule(): Promise<RuntimeModule> {
  try {
    const loaded = await import("@penny/db");
    return {
      runIdempotent: pickFunction(loaded, "runIdempotent"),
      withWorkspaceTransaction: pickFunction(loaded, "withWorkspaceTransaction"),
      hashIdempotentRequest: pickFunction(loaded, "hashIdempotentRequest"),
    };
  } catch {
    return {};
  }
}

function requestSignal(request: Request): AbortSignal | undefined {
  try {
    return request.signal;
  } catch {
    return undefined;
  }
}

function fieldsFromZod(error: {
  issues: Array<{ path: PropertyKey[]; message: string }>;
}): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_";
    if (!fields[key]) fields[key] = issue.message.slice(0, 300);
  }
  return fields;
}

function parseQuery(request: Request): unknown {
  const url = new URL(request.url);
  const out: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    if (key === "workspaceId" || key === "workspace_id") continue;
    out[key] = value;
  }
  return out;
}

function assertBodyWorkspace(body: unknown, workspaceId: string): void {
  if (!body || typeof body !== "object" || Array.isArray(body) || !workspaceId) return;
  const record = body as Record<string, unknown>;
  const claimed = record.workspaceId ?? record.workspace_id;
  if (claimed === undefined || claimed === null) return;
  if (String(claimed) !== workspaceId) {
    throw new ApiError("The request names another workspace", 403, "workspace-access-denied");
  }
}

function isResponse(value: unknown): value is Response {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Response).status === "number" &&
    typeof (value as Response).headers === "object" &&
    typeof (value as Response).text === "function"
  );
}

/**
 * Defines one v3 route through the shared contract:
 * - resolves the authenticated principal and workspace membership before the handler runs;
 * - parses and validates body/query/params with Zod (invalid input is a typed 400, not 500);
 * - runs the use-case in one workspace transaction with RLS context and statement/lock limits;
 * - wraps mutations in Idempotency-Key using the same transaction, replaying stored responses;
 * - sets Cache-Control: no-store and X-Request-Id, records sanitized route metrics, and lets the
 *   shared error handler map DomainError/DbError to stable envelopes (SQL text never escapes).
 */
export function defineRoute<
  TBody = unknown,
  TQuery = unknown,
  TParams = Record<string, string>,
  TResult = unknown,
>(config: DefineRouteConfig<TBody, TQuery, TParams, TResult>): RouteHandler {
  const workspaceMode = config.workspace ?? "required";
  const scope = config.route;
  const method = (config.method ?? "GET").toUpperCase();
  const mutating = method !== "GET" && method !== "HEAD";
  const readOnly = config.readOnly ?? !mutating;
  return handle(scope, async (request, routeContext) => {
    const req = request instanceof Request ? request : new Request("http://localhost/", { method });
    const startedAt = Date.now();
    let workspace: WorkspaceContext;
    if (config.nativeCompanion) {
      const requestId = req.headers.get("x-request-id")?.trim() || crypto.randomUUID();
      workspace = {
        workspaceId: "",
        role: "admin",
        principal: {
          type: "device",
          id: "companion",
          isAdmin: false,
          scopes: ["companion:read"],
        },
        requestId,
      };
    } else {
      workspace = await resolveWorkspaceContext(req, {
        workspace: workspaceMode,
        roles:
          config.roles ??
          rolesForRoute(scope, method) ??
          (mutating ? (["admin", "editor"] as const) : undefined),
        allowDevice: config.allowDevice === true,
      });
    }
    const requestId = workspace.requestId;

    let rawBody = "";
    let parsedBody: unknown = undefined;
    const contentType = req.headers.get("content-type") ?? "";
    const multipart = /^multipart\/form-data/i.test(contentType);
    if (mutating && !multipart) {
      rawBody = await req.text().catch(() => "");
      if (config.maxBodyBytes && Buffer.byteLength(rawBody, "utf8") > config.maxBodyBytes) {
        throw new ApiError("Request body is too large", 413, "bad_request");
      }
      // Native companion routes check the app lock before parsing the body, so they parse it in
      // their handler from rawBody.
      if (!config.nativeCompanion) {
        if (rawBody.trim()) {
          try {
            parsedBody = JSON.parse(rawBody);
          } catch {
            throw new ApiError("Invalid JSON", 400, "bad_json");
          }
        } else {
          parsedBody = undefined;
        }
      }
    }
    let body: TBody = (parsedBody ?? undefined) as TBody;
    if (config.body) {
      const parsed = config.body.safeParse(parsedBody === undefined ? {} : parsedBody);
      if (!parsed.success) {
        throw new ApiError("Invalid request", 400, "validation_failed", undefined, {
          fields: fieldsFromZod(parsed.error),
        });
      }
      body = parsed.data;
    }
    if (workspaceMode === "required") assertBodyWorkspace(parsedBody, workspace.workspaceId);

    let query: TQuery = parseQuery(req) as TQuery;
    if (config.query) {
      const parsed = config.query.safeParse(parseQuery(req));
      if (!parsed.success) {
        throw new ApiError("Invalid request", 400, "validation_failed", undefined, {
          fields: fieldsFromZod(parsed.error),
        });
      }
      query = parsed.data;
    }

    const rawParams = routeContext?.params ? await routeContext.params : {};
    let params: TParams = (rawParams ?? {}) as TParams;
    if (config.params) {
      const parsed = config.params.safeParse(rawParams ?? {});
      if (!parsed.success) {
        throw new ApiError("Invalid request", 400, "validation_failed", undefined, {
          fields: fieldsFromZod(parsed.error),
        });
      }
      params = parsed.data;
    }

    const db = v3Database();
    if (!db && config.requiresDatabase !== false)
      throw new ApiError("PostgreSQL is not configured", 503, "postgres_not_configured");
    const clientForHandler = (db ?? ({} as SqlClient)) as SqlClient;

    const runtime = await runtimeModule();
    const hasTransaction = typeof clientForHandler?.transaction === "function";
    const idempotencyKey = req.headers.get("idempotency-key")?.trim() ?? null;
    const idempotencyRequired =
      mutating &&
      workspaceMode === "required" &&
      config.idempotent !== false &&
      config.transaction !== false &&
      hasTransaction &&
      config.requireIdempotencyKey !== false;
    if (idempotencyRequired && !idempotencyKey) {
      throw new ApiError("An Idempotency-Key header is required", 400, "bad_request", undefined, {
        fields: { "Idempotency-Key": "1-200 visible ASCII characters" },
      });
    }
    const wantsIdempotency =
      mutating &&
      workspaceMode === "required" &&
      config.idempotent !== false &&
      config.transaction !== false &&
      Boolean(idempotencyKey);

    const runHandler = async (client: SqlClient) => {
      const result = await config.handler({
        request: req,
        db: clientForHandler,
        client,
        body,
        rawBody,
        query,
        params,
        ...workspace,
        workspace,
      });
      if (isResponse(result)) return result;
      const status = config.status ?? 200;
      const response = NextResponse.json(result ?? null, { status });
      return response;
    };

    let response: Response;
    const signal = requestSignal(req);
    const withTx = runtime.withWorkspaceTransaction;
    if (!hasTransaction || workspaceMode === "none" || !withTx || config.transaction === false) {
      response = await runHandler(clientForHandler);
    } else {
      const input = {
        workspaceId: workspace.workspaceId,
        actor: workspace.principal.id,
        requestId,
        principalType: workspace.principal.type,
      };
      if (wantsIdempotency && idempotencyKey && runtime.runIdempotent) {
        const path = new URL(req.url).pathname;
        const runIdem = runtime.runIdempotent;
        const requestHash =
          runtime.hashIdempotentRequest?.(method, path, rawBody) ??
          crypto.createHash("sha256").update(`${method}\n${path}\n${rawBody}`).digest("hex");
        const outcome = await withTx(
          clientForHandler,
          input,
          async (tx) =>
            runIdem(
              tx,
              {
                workspaceId: workspace.workspaceId,
                actorKey: `${workspace.principal.type}:${workspace.principal.id}`,
                route: scope,
                key: idempotencyKey,
                method,
                path,
                requestHash,
              },
              async () => {
                const result = await runHandler(tx);
                const text = await result.text();
                let parsed: unknown = null;
                try {
                  parsed = text ? JSON.parse(text) : null;
                } catch {
                  parsed = text;
                }
                return { status: result.status, body: parsed };
              },
            ),
          { signal, readOnly },
        );
        response = NextResponse.json(outcome.body ?? null, { status: outcome.status });
        if (outcome.replayed) response.headers.set("Idempotent-Replayed", "true");
      } else {
        const result = await withTx(clientForHandler, input, runHandler, {
          signal,
          readOnly,
        });
        response = result;
      }
    }

    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Request-Id", requestId);
    recordRouteMetric({
      method,
      route: scope,
      status: response.status,
      durationMs: Date.now() - startedAt,
    });
    return response;
  });
}
