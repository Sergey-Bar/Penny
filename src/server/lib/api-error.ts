import "server-only";

import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import type { ErrorCode } from "@/lib/error-codes";
import { logError } from "./log";
import {
  currentRequestId,
  requestIdFrom,
  runWithRequestContext,
  type RequestContext,
} from "./request-context";
import { recordDbBusy, recordHttpMetric } from "@/server/observability/metrics";

/**
 * A failure the caller can fix: bad input, a missing id, a conflict. Its message is
 * written for the UI, and `code` lets the client pick its own wording.
 */
export class ApiError extends Error {
  readonly fields?: Record<string, string>;
  readonly retryable?: boolean;

  constructor(
    message: string,
    readonly status: number = 400,
    readonly code?: string,
    readonly details?: unknown,
    options: { fields?: Record<string, string>; retryable?: boolean } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.fields = options.fields;
    this.retryable = options.retryable;
  }
}

const body = (
  error: string,
  status: number,
  code?: string,
  details?: unknown,
  extra?: { fields?: Record<string, string>; retryable?: boolean },
) => ({
  error,
  ...(code ? { code } : {}),
  ...(currentRequestId() ? { requestId: currentRequestId() } : {}),
  ...(extra?.fields ? { fields: extra.fields } : {}),
  ...(extra?.retryable === undefined ? {} : { retryable: extra.retryable }),
  ...(details === undefined ? {} : { details }),
});

const coded = (error: string, status: number, code: ErrorCode) =>
  NextResponse.json(body(error, status, code), { status });

/** SQLite failures the person can act on. better-sqlite3 reports extended codes (SQLITE_BUSY_SNAPSHOT), hence the prefixes. */
const SQLITE: [prefix: string, status: number, code: ErrorCode, error: string][] = [
  ["SQLITE_BUSY", 503, "db_busy", "The database is busy"],
  ["SQLITE_LOCKED", 503, "db_busy", "The database is busy"],
  ["SQLITE_FULL", 507, "disk_full", "The disk is full"],
  ["SQLITE_CORRUPT", 500, "db_corrupt", "The database file is damaged"],
  ["SQLITE_NOTADB", 500, "db_corrupt", "The database file is damaged"],
  ["SQLITE_READONLY", 500, "db_unavailable", "The database cannot be written"],
  ["SQLITE_CANTOPEN", 500, "db_unavailable", "The database cannot be opened"],
];

/**
 * PostgreSQL (v3) SQLSTATEs the person can act on, matched exactly. The raw message names tables,
 * constraints and values, so only this fixed text is sent. v3 routes never fall back to SQLite
 * prefixes: that mapping exists only for the v2.2 rollback runtime.
 */
const POSTGRES: Record<
  string,
  [status: number, error: string, code?: string, retryable?: boolean]
> = {
  "23505": [409, "This record already exists", "conflict"],
  "23503": [409, "This record is linked to data that is missing or still in use", "conflict"],
  "23514": [400, "Invalid request", "bad_request"],
  "23502": [400, "Invalid request", "bad_request"],
  "22P02": [400, "Invalid request", "bad_request"],
  "22001": [400, "Invalid request", "bad_request"],
  "22003": [400, "Invalid request", "bad_request"],
  "40P01": [503, "The database is busy", "db_busy", true],
  "40001": [503, "The database is busy", "db_busy", true],
  "55P03": [503, "The database is busy", "db_busy", true],
  "57014": [503, "The database timed out", "db_timeout", true],
  "08000": [503, "The database is unavailable", "db_unavailable", true],
  "08006": [503, "The database is unavailable", "db_unavailable", true],
  "08001": [503, "The database is unavailable", "db_unavailable", true],
  "08003": [503, "The database is unavailable", "db_unavailable", true],
  "08004": [503, "The database is unavailable", "db_unavailable", true],
  "53300": [503, "The database is unavailable", "db_unavailable", true],
  "57P01": [503, "The database is unavailable", "db_unavailable", true],
  ECONNREFUSED: [503, "The database is unavailable", "db_unavailable", true],
  ETIMEDOUT: [503, "The database is unavailable", "db_unavailable", true],
  ECONNRESET: [503, "The database is unavailable", "db_unavailable", true],
};

function retryResponse(
  status: number,
  error: string,
  code: string | undefined,
  retryable: boolean | undefined,
  extra: { fields?: Record<string, string>; details?: unknown } = {},
): NextResponse {
  const headers: Record<string, string> = {};
  if (status === 503 || status === 429) headers["Retry-After"] = "1";
  return NextResponse.json(
    body(error, status, code, extra.details, {
      fields: extra.fields,
      retryable,
    }),
    { status, headers },
  );
}

/** Typed repository/service failure: already safe copy with a stable code and status. */
function domainResponse(error: Error): NextResponse {
  const candidate = error as Error & {
    code?: unknown;
    status?: unknown;
    fields?: unknown;
    details?: unknown;
    retryable?: unknown;
  };
  const status =
    typeof candidate.status === "number" && candidate.status >= 400 && candidate.status <= 599
      ? candidate.status
      : 400;
  const code = typeof candidate.code === "string" ? candidate.code : undefined;
  const fields =
    candidate.fields && typeof candidate.fields === "object"
      ? (candidate.fields as Record<string, string>)
      : undefined;
  const details =
    candidate.details && typeof candidate.details === "object"
      ? (candidate.details as Record<string, unknown>)
      : undefined;
  const retryable = typeof candidate.retryable === "boolean" ? candidate.retryable : undefined;
  return retryResponse(status, error.message || "Invalid request", code, retryable, {
    fields,
    details,
  });
}

/** Classified database failure; never echoes SQL text or constraint names. */
function dbFailureResponse(error: Error): NextResponse | null {
  const candidate = error as Error & { code?: unknown; category?: unknown; retryable?: unknown };
  const category = typeof candidate.category === "string" ? candidate.category : undefined;
  if (category) {
    recordDbBusy();
    if (category === "retryable")
      return retryResponse(503, "The database is busy", "db_busy", true);
    if (category === "timeout")
      return retryResponse(503, "The database timed out", "db_timeout", true);
    if (category === "unavailable")
      return retryResponse(503, "The database is unavailable", "db_unavailable", true);
    if (category === "constraint") {
      const code = typeof candidate.code === "string" ? candidate.code : "";
      const mapped = POSTGRES[code];
      if (mapped) {
        const [status, message, errorCode] = mapped;
        return retryResponse(status, message, errorCode, false);
      }
    }
  }
  return null;
}

/**
 * Known failures that are not bugs. Matched by the name each class sets, not `instanceof`: tests
 * mock those modules, and a class name alone would not survive minification.
 */
function knownResponse(scope: string, error: unknown): NextResponse | null {
  if (!(error instanceof Error)) return null;
  // Same answer the proxy gives a locked app, so the client's lock handling sees one shape.
  if (error.name === "AppLockedError") return coded("locked", 401, "locked");
  if (error.name === "SyncBusyError") return coded(error.message, 409, "sync-running");
  if (error.name === "DomainError") return domainResponse(error);
  const status = (error as { status?: unknown }).status;
  // EditError: a rejected edit with its own status and a message written for the UI.
  if (error.name === "EditError" && typeof status === "number")
    return NextResponse.json(body(error.message, status), { status });
  if (error.name === "MoneyContractError") return coded("Invalid amount", 400, "bad_money");
  if (error.name === "DbError") {
    const mapped = dbFailureResponse(error);
    if (mapped) {
      logError(scope, error);
      return mapped;
    }
  }
  const code = (error as { code?: unknown }).code;
  if (typeof code !== "string") return null;
  const pg = Object.hasOwn(POSTGRES, code) ? POSTGRES[code] : undefined;
  if (pg) {
    const [pgStatus, message, pgCode, retryable] = pg;
    logError(scope, error);
    if (retryable) recordDbBusy();
    const headers = pgStatus === 503 ? { "Retry-After": "1" } : undefined;
    return NextResponse.json(body(message, pgStatus, pgCode, undefined, { retryable }), {
      status: pgStatus,
      headers,
    });
  }
  // The v3 surface runs on PostgreSQL only; an SQLite code there is a bug, not a mapping.
  if (scope.startsWith("v3/")) return null;
  const hit = SQLITE.find(([prefix]) => code.startsWith(prefix));
  if (!hit) return null;
  if (hit[2] === "db_busy") recordDbBusy();
  logError(scope, error);
  return coded(hit[3], hit[1], hit[2]);
}

/**
 * Turns a thrown value into a response. Expected failures keep their status and copy;
 * anything else is a bug: it is logged and answered with a plain 500, so
 * an internal error never looks like the user's typing and internals never reach the UI.
 */
export function errorResponse(scope: string, error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return retryResponse(error.status, error.message, error.code, error.retryable, {
      fields: error.fields,
      details: error.details,
    });
  }
  const known = knownResponse(scope, error);
  if (known) return known;
  logError(scope, error);
  return NextResponse.json(body("Unable to complete the request", 500), { status: 500 });
}

/**
 * Wraps a route handler so nothing it throws escapes as Next's bare 500: every export in
 * src/app/api goes through this (tests/route-wrapper.test.ts checks). The handler's own
 * parameters are kept, including the `{ params }` context of dynamic routes.
 */
export function handle<A extends unknown[]>(
  scope: string,
  fn: (...args: A) => Response | Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args) => {
    const request = args[0] instanceof Request ? args[0] : null;
    const requestId = request ? requestIdFrom(request) : "";
    const context: RequestContext = {
      requestId,
      route: scope,
      actor: "local",
      startedAt: Date.now(),
    };
    const invoke = async () => {
      try {
        const response = await fn(...args);
        if (requestId) response.headers.set("X-Request-Id", requestId);
        if (request) {
          recordHttpMetric(request.method, scope, response.status, Date.now() - context.startedAt);
        }
        return response;
      } catch (error) {
        const response = errorResponse(scope, error);
        if (requestId) response.headers.set("X-Request-Id", requestId);
        if (request) {
          recordHttpMetric(request.method, scope, response.status, Date.now() - context.startedAt);
        }
        return response;
      }
    };
    // A Request that is not a real web Request (some tests call handlers with mocks) still runs,
    // just without a request id.
    return request ? runWithRequestContext(context, invoke) : invoke();
  };
}

/**
 * The request body as JSON, or a 400 the client can word (`bad_json`) instead of a 500.
 * Like Request.json() the result is untyped unless the caller names T; callers validate it.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- mirrors Request.json(), which returns any
export async function readJson<T = any>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ApiError("Invalid JSON", 400, "bad_json");
  }
}

export async function readValidatedJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  const raw = await readJson(request);
  const parsed = schema.safeParse(raw);
  if (!parsed.success)
    throw new ApiError("Invalid request", 400, "bad_request", parsed.error.issues);
  return parsed.data;
}

/**
 * The message of an error a query threw on purpose (`throw new Error("paydayDay must be 1-28")`),
 * or null for anything else: a SQLite or file-system failure carries a `code`, and a bug is a
 * TypeError or similar subclass. Lets a route show validation text without echoing internals.
 */
export function domainMessage(error: unknown): string | null {
  return error instanceof Error && error.constructor === Error && !("code" in error)
    ? error.message
    : null;
}
