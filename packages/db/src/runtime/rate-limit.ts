import crypto from "node:crypto";
import { withRetry } from "./retry";
import type { SqlClient } from "./types";

export interface RateLimitBucket {
  capacity: number;
  refillPerSecond: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Hashes the bucket key so usernames, IPs or device ids never sit in a rate-limit row or metric.
 */
export function capacityFor(limit: number, windowMs: number): RateLimitBucket {
  const capacity = Math.max(1, Math.floor(limit));
  const refillPerSecond = capacity / Math.max(1, windowMs / 1000);
  return { capacity, refillPerSecond };
}

export function hashRateLimitKey(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * Atomic token-bucket consumption in PostgreSQL. The row is locked FOR UPDATE so concurrent
 * requests cannot overspend; a denied request gets the seconds until one token is available.
 */
export async function consumeRateLimit(
  client: SqlClient,
  input: { scope: string; key: string; limit: number; windowMs: number; now?: Date },
): Promise<RateLimitResult> {
  const { capacity, refillPerSecond } = capacityFor(input.limit, input.windowMs);
  const bucketKey = hashRateLimitKey(input.key);
  const nowMs = (input.now ?? new Date()).getTime();
  return withRetry(
    () =>
      client.transaction(async (tx) => {
        await tx.query(
          `INSERT INTO rate_limit_buckets (scope, bucket_key, tokens, updated_at)
           VALUES ($1, $2, $3, to_timestamp($4 / 1000.0))
           ON CONFLICT (scope, bucket_key) DO NOTHING`,
          [input.scope, bucketKey, capacity, nowMs],
        );
        const row = await tx.get<{ tokens: number; updated_at: Date | string }>(
          `SELECT tokens, updated_at FROM rate_limit_buckets
            WHERE scope = $1 AND bucket_key = $2 FOR UPDATE`,
          [input.scope, bucketKey],
        );
        if (!row) return { allowed: false, remaining: 0, retryAfterSeconds: 1 };
        const updatedMs =
          row.updated_at instanceof Date
            ? row.updated_at.getTime()
            : new Date(row.updated_at).getTime();
        const elapsedSeconds = Math.max(0, (nowMs - updatedMs) / 1000);
        const refilled = Math.min(capacity, Number(row.tokens) + elapsedSeconds * refillPerSecond);
        if (refilled < 1) {
          const need = 1 - refilled;
          const retryAfterSeconds = Math.max(1, Math.ceil(need / refillPerSecond));
          await tx.query(
            `UPDATE rate_limit_buckets SET tokens = $3, updated_at = to_timestamp($4 / 1000.0)
              WHERE scope = $1 AND bucket_key = $2`,
            [input.scope, bucketKey, refilled, nowMs],
          );
          return { allowed: false, remaining: 0, retryAfterSeconds };
        }
        const remaining = refilled - 1;
        await tx.query(
          `UPDATE rate_limit_buckets SET tokens = $3, updated_at = to_timestamp($4 / 1000.0)
            WHERE scope = $1 AND bucket_key = $2`,
          [input.scope, bucketKey, remaining, nowMs],
        );
        return { allowed: true, remaining: Math.floor(remaining), retryAfterSeconds: 0 };
      }),
    { attempts: 2 },
  );
}

/** Deletes stale buckets; called by the maintenance job. */
export async function cleanupRateLimitBuckets(
  client: SqlClient,
  olderThanSeconds = 24 * 3600,
): Promise<number> {
  const result = await client.query(
    "DELETE FROM rate_limit_buckets WHERE updated_at < now() - ($1 * interval '1 second')",
    [olderThanSeconds],
  );
  return result.rowCount ?? 0;
}
