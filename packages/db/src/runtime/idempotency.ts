import crypto from "node:crypto";
import { DomainError } from "./errors";
import type { SqlClient } from "./types";

export const IDEMPOTENCY_KEY_PATTERN = /^[\x21-\x7e]{1,200}$/;
export const DEFAULT_IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;
export const DEFAULT_IDEMPOTENCY_MAX_BYTES = 1024 * 1024;

export interface IdempotencyInput {
  workspaceId: string;
  actorKey: string;
  route: string;
  key: string;
  method: string;
  path: string;
  requestHash: string;
}

export interface IdempotentResult<T> {
  status: number;
  body: T;
  replayed: boolean;
}

/** Canonical SHA-256 over method, path and body text (JSON is canonicalized by the caller). */
export function hashIdempotentRequest(method: string, path: string, body: string | null): string {
  return crypto
    .createHash("sha256")
    .update(`${method.toUpperCase()}\n${path}\n${body ?? ""}`)
    .digest("hex");
}

export function isIdempotencyKey(value: string | null | undefined): value is string {
  return typeof value === "string" && IDEMPOTENCY_KEY_PATTERN.test(value);
}

export function assertIdempotencyKey(value: string | null | undefined): string {
  if (!isIdempotencyKey(value)) {
    throw new DomainError("A valid Idempotency-Key header is required", "bad_request", 400, {
      fields: { "Idempotency-Key": "1-200 visible ASCII characters" },
    });
  }
  return value;
}

export function actorKeyOf(actor: string | undefined): string {
  return actor && actor.trim() ? actor.trim().slice(0, 200) : "local";
}

interface IdempotencyRow {
  request_hash: string;
  status_code: number | null;
  response_body: unknown;
  response_json: unknown;
  expires_at: Date | string | null;
}

/**
 * Executes one idempotent use-case inside the caller's transaction. The advisory lock serialises
 * concurrent retries of the same (workspace, actor, route, key); the stored response and every
 * business write commit together, so a crash before commit leaves no in_progress row and a retry
 * starts clean. A reused key with another payload is a 409; a replay returns the original status
 * and body.
 */
export async function runIdempotent<T>(
  tx: SqlClient,
  input: IdempotencyInput,
  fn: () => Promise<{ status: number; body: T }>,
  options: { ttlSeconds?: number; maxResponseBytes?: number } = {},
): Promise<IdempotentResult<T>> {
  const key = assertIdempotencyKey(input.key);
  const lockKey = `${input.workspaceId}:${input.actorKey}:${input.route}:${key}`;
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [lockKey]);

  const existing = await tx.get<IdempotencyRow>(
    `SELECT request_hash, status_code, response_body, response_json, expires_at
       FROM idempotency_keys
      WHERE workspace_id = $1 AND actor_key = $2 AND route = $3 AND key = $4`,
    [input.workspaceId, input.actorKey, input.route, key],
  );
  if (existing) {
    const expiresAt =
      existing.expires_at instanceof Date
        ? existing.expires_at.getTime()
        : existing.expires_at
          ? new Date(existing.expires_at).getTime()
          : 0;
    const expired = Number.isFinite(expiresAt) && expiresAt > 0 && expiresAt <= Date.now();
    if (!expired) {
      if (existing.request_hash !== input.requestHash) {
        throw new DomainError(
          "The Idempotency-Key was already used with another request",
          "idempotency_conflict",
          409,
        );
      }
      const body = (existing.response_body ?? existing.response_json ?? null) as T;
      return {
        status: existing.status_code ?? 200,
        body,
        replayed: true,
      };
    }
    await tx.query(
      "DELETE FROM idempotency_keys WHERE workspace_id = $1 AND actor_key = $2 AND route = $3 AND key = $4",
      [input.workspaceId, input.actorKey, input.route, key],
    );
  }

  const result = await fn();
  // A validation/authorization/rate-limit response is not a completed mutation: never store it,
  // so a later corrected retry with the same key is not answered from the error.
  if (result.status >= 400) return { status: result.status, body: result.body, replayed: false };
  const serialized = JSON.stringify(result.body ?? null);
  const maxBytes = options.maxResponseBytes ?? DEFAULT_IDEMPOTENCY_MAX_BYTES;
  if (Buffer.byteLength(serialized, "utf8") > maxBytes) {
    throw new DomainError("The idempotent response is too large to store", "internal", 500);
  }
  const ttl = options.ttlSeconds ?? DEFAULT_IDEMPOTENCY_TTL_SECONDS;
  await tx.query(
    `INSERT INTO idempotency_keys
       (workspace_id, actor_key, route, key, method, path, request_hash, status, status_code,
        response_body, response_json, expires_at, completed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'completed', $8, $9::jsonb, $9::jsonb,
             now() + ($10 * interval '1 second'), now())
     ON CONFLICT (workspace_id, actor_key, route, key) DO UPDATE SET
       method = EXCLUDED.method,
       path = EXCLUDED.path,
       request_hash = EXCLUDED.request_hash,
       status = 'completed',
       status_code = EXCLUDED.status_code,
       response_body = EXCLUDED.response_body,
       response_json = EXCLUDED.response_json,
       expires_at = EXCLUDED.expires_at,
       completed_at = now()`,
    [
      input.workspaceId,
      input.actorKey,
      input.route,
      key,
      input.method.toUpperCase(),
      input.path,
      input.requestHash,
      result.status,
      serialized,
      ttl,
    ],
  );
  return { status: result.status, body: result.body, replayed: false };
}

/** Cleanup job: drops expired idempotency rows; returns the number removed. */
export async function pruneIdempotencyKeys(
  client: SqlClient,
  workspaceId?: string | number | bigint,
): Promise<number> {
  const result = workspaceId
    ? await client.query(
        "DELETE FROM idempotency_keys WHERE workspace_id = $1 AND expires_at < now()",
        [String(workspaceId)],
      )
    : await client.query("DELETE FROM idempotency_keys WHERE expires_at < now()");
  return result.rowCount ?? 0;
}
