import http from "node:http";
import { syncConflictResolutionSchema, type SyncPushRequest } from "@penny/contracts";
import type { SqlClient } from "../client";
import { authorizeDevice } from "./auth";
import {
  listSyncConflicts,
  pullChanges,
  pushChanges,
  resolveSyncConflict,
  SyncError,
} from "./service";

export interface SyncApiOptions {
  client: SqlClient;
  host?: string;
  port?: number;
  maxBodyBytes?: number;
}

export interface SyncApi {
  url: string;
  port: number;
  close(): Promise<void>;
}

function json(res: http.ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(`${JSON.stringify(value)}\n`);
}

async function body(req: http.IncomingMessage, maxBytes: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > maxBytes) throw new SyncError("Request body is too large", 413, "bad_request");
    chunks.push(buffer);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new SyncError("Invalid JSON", 400, "bad_request");
  }
}

function bearer(req: http.IncomingMessage): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim();
}

export async function startSyncApi(options: SyncApiOptions): Promise<SyncApi> {
  const host = options.host ?? "127.0.0.1";
  const maxBodyBytes = options.maxBodyBytes ?? 1024 * 1024;
  const server = http.createServer((req, res) => {
    void handle(req, res, options, maxBodyBytes).catch((error) => {
      if (error instanceof SyncError)
        return json(res, error.status, { error: error.message, code: error.code });
      json(res, 500, { error: "internal", code: "internal" });
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 0, host, () => resolve());
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return {
    url: `http://${host}:${port}`,
    port,
    close: async () => {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

async function handle(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  options: SyncApiOptions,
  maxBodyBytes: number,
): Promise<void> {
  const url = new URL(req.url ?? "/", "http://sync.local");
  if (url.pathname === "/health" && req.method === "GET") {
    return json(res, 200, { ok: true });
  }

  const token = bearer(req);
  if (!token) return json(res, 401, { error: "unauthorized", code: "unauthorized" });
  const principal = await authorizeDevice(options.client, token);
  if (!principal) return json(res, 401, { error: "unauthorized", code: "unauthorized" });

  if (url.pathname === "/api/sync/push" && req.method === "POST") {
    const payload = await body(req, maxBodyBytes);
    const result = await pushChanges(options.client, principal, payload as SyncPushRequest);
    return json(res, 200, result);
  }

  if (url.pathname === "/api/sync/pull" && req.method === "GET") {
    const cursor = url.searchParams.get("cursor") ?? "0";
    const limit = Number(url.searchParams.get("limit") ?? "200");
    const result = await pullChanges(
      options.client,
      principal,
      cursor,
      Number.isFinite(limit) ? limit : 200,
    );
    return json(res, 200, result);
  }

  if (url.pathname === "/api/sync/conflicts" && req.method === "GET") {
    const conflicts = await listSyncConflicts(options.client, principal);
    return json(res, 200, { conflicts });
  }

  const resolve = url.pathname.match(/^\/api\/sync\/conflicts\/([^/]+)\/resolve$/);
  if (resolve && req.method === "POST") {
    const payload = await body(req, maxBodyBytes);
    const parsed = syncConflictResolutionSchema.safeParse(payload);
    if (!parsed.success) {
      return json(res, 400, {
        error: parsed.error.issues.map((issue) => issue.message).join("; "),
        code: "validation_failed",
      });
    }
    let conflictId: string;
    try {
      conflictId = decodeURIComponent(resolve[1] ?? "");
    } catch {
      return json(res, 400, { error: "Invalid conflict id", code: "bad_request" });
    }
    const outcome = await resolveSyncConflict(
      options.client,
      principal,
      conflictId,
      parsed.data.resolution,
    );
    if (outcome.moved) {
      return json(res, 409, {
        error: "The entity changed again; review the refreshed conflict",
        code: "conflict_moved",
        serverVersion: outcome.serverVersion,
      });
    }
    return json(res, 200, outcome.result);
  }

  return json(res, 404, { error: "not_found", code: "not_found" });
}
