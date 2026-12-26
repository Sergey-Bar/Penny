import "server-only";

import { ApiError } from "./api-error";
import { v3Database } from "../v3/db";

const HEADER = "x-workspace-id";

export function hasWorkspaceHeader(req: Request): boolean {
  return req.headers.get(HEADER) != null;
}

/**
 * The workspace a request acts on. The proxy validates membership and the workspace's existence in
 * PostgreSQL, then forwards the chosen id in this header; route handlers only read the trusted
 * header. Direct handler calls without a header use the configured/default workspace.
 */
export function getWorkspaceIdFromRequest(req: Request): number {
  const raw = req.headers.get(HEADER)?.trim();
  if (raw) {
    const id = Number(raw);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new ApiError("Workspace access denied", 403, "forbidden");
    }
    return id;
  }
  const fallback = Number(process.env.PENNY_WORKSPACE_ID ?? 1);
  if (!Number.isSafeInteger(fallback) || fallback <= 0) {
    throw new ApiError("Workspace access denied", 403, "forbidden");
  }
  return fallback;
}

/** Every real household; the demo is never included in background sync, jobs or digests. */
export async function listAllWorkspaceIds(): Promise<number[]> {
  const client = v3Database();
  if (!client) return [];
  const rows = await client.all<{ id: string }>(
    "SELECT id::text AS id FROM workspaces WHERE is_demo = false ORDER BY id",
  );
  return rows.map((row) => Number(row.id));
}
