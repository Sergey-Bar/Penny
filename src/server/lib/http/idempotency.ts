import "server-only";

import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import {
  completeLegacyIdempotencyRow,
  deleteLegacyIdempotencyRow,
  getLegacyIdempotencyRow,
  pruneLegacyIdempotencyRows,
  upsertLegacyIdempotencyRow,
  type LegacyIdempotencyRow,
} from "@penny/db";
import { writeAudit } from "@/server/audit/audit";
import { ApiError } from "@/server/lib/api-error";
import { requireV3Database } from "@/server/v3/db";

const STALE_IN_PROGRESS_MS = 5 * 60_000;
const MAX_KEY_LENGTH = 200;

function requestHash(request: Request, rawBody: string): string {
  const url = new URL(request.url);
  return createHash("sha256")
    .update(`${request.method}\n${url.pathname}\n${rawBody}`)
    .digest("hex");
}

function staleInProgress(createdAt: string): boolean {
  const at = Date.parse(`${createdAt.replace(" ", "T")}Z`);
  return Number.isFinite(at) && Date.now() - at > STALE_IN_PROGRESS_MS;
}

async function auditAbandoned(workspaceId: number, row: LegacyIdempotencyRow): Promise<void> {
  try {
    await writeAudit({
      workspaceId,
      actor: "system",
      action: "idempotency.abandoned",
      entityType: "idempotency_keys",
      entityId: row.key,
      before: { method: row.method, path: row.path, createdAt: row.created_at },
    });
  } catch {
    // An audit failure must not block the retry it describes.
  }
}

/**
 * Wraps a mutating handler with an optional `Idempotency-Key`. The first party client always sends
 * one; when the header is absent the handler runs unchanged. The body is read from a clone, so
 * the handler can still consume the original request.
 */
export async function withIdempotency(
  request: Request,
  workspaceId: number | null | undefined,
  run: () => Promise<Response>,
): Promise<Response> {
  const key = request.headers.get("idempotency-key")?.trim();
  if (!key) return run();
  if (!workspaceId || !Number.isSafeInteger(workspaceId))
    throw new ApiError("A workspace is required", 400, "workspace_missing");
  if (key.length > MAX_KEY_LENGTH)
    throw new ApiError("Idempotency-Key is too long", 400, "bad_idempotency_key");

  let rawBody = "";
  try {
    rawBody = await request.clone().text();
  } catch {
    // A bodyless request hashes as empty, which is still a stable identity.
  }
  const hash = requestHash(request, rawBody);
  const path = new URL(request.url).pathname;
  const db = requireV3Database();

  const existing = await getLegacyIdempotencyRow(db, workspaceId, key);

  if (existing?.status === "completed") {
    if (existing.request_hash !== hash)
      throw new ApiError(
        "The Idempotency-Key was already used with another request",
        409,
        "idempotency_conflict",
      );
    return new NextResponse(existing.response_json ?? "{}", {
      status: existing.response_status ?? 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Idempotent-Replay": "true",
      },
    });
  }

  if (existing?.status === "in_progress") {
    if (!staleInProgress(existing.created_at))
      throw new ApiError(
        "A request with this Idempotency-Key is still running",
        409,
        "idempotency_in_progress",
      );
    await auditAbandoned(workspaceId, existing);
    await deleteLegacyIdempotencyRow(db, workspaceId, key);
  }

  await upsertLegacyIdempotencyRow(db, workspaceId, {
    key,
    method: request.method,
    path,
    requestHash: hash,
  });

  let response: Response;
  try {
    response = await run();
  } catch (error) {
    await deleteLegacyIdempotencyRow(db, workspaceId, key);
    throw error;
  }

  const contentType = response.headers.get("content-type") ?? "";
  // Streams and downloads cannot be replayed from a stored string.
  if (contentType.includes("text/event-stream") || !response.body) {
    await deleteLegacyIdempotencyRow(db, workspaceId, key);
    return response;
  }

  const text = await response.clone().text();
  if (response.status >= 500) {
    await deleteLegacyIdempotencyRow(db, workspaceId, key);
    return response;
  }

  // Store the exact response text as a jsonb string so replay is byte-for-byte identical even for
  // non-JSON bodies; rows written as JSON objects by other code are read back as their JSON text.
  await completeLegacyIdempotencyRow(db, workspaceId, key, response.status, JSON.stringify(text));
  return response;
}

/** Hourly maintenance: drop completed keys older than a day and abandoned in-progress rows. */
export async function pruneIdempotencyKeys(): Promise<number> {
  return pruneLegacyIdempotencyRows(requireV3Database());
}
