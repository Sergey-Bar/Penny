import type { SqlClient } from "@penny/db";
import { underPushRateLimit, type PushRateLimitKind } from "@/lib/push-rate-limit";

const LIMITS: Record<PushRateLimitKind, number> = { subscribe: 20, test: 5 };
const WINDOW_MS = 10 * 60_000;

interface RateLimitOutcome {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Token-bucket limit in PostgreSQL when a real database client is present (shared across all
 * processes/restarts), falling back to the legacy in-memory limiter for partial unit-test
 * doubles or when PostgreSQL is not configured.
 */
export async function allowPushRate(
  kind: PushRateLimitKind,
  db: unknown,
  workspaceId: string,
): Promise<RateLimitOutcome> {
  const client = db as Partial<SqlClient> | null;
  if (client && typeof client.transaction === "function") {
    try {
      const loaded = await import("@penny/db");
      let consume: unknown;
      try {
        consume = (loaded as Record<string, unknown>).consumeRateLimit;
      } catch {
        consume = undefined;
      }
      if (typeof consume === "function") {
        const result = (await (
          consume as (
            client: unknown,
            input: { scope: string; key: string; limit: number; windowMs: number },
          ) => Promise<{ allowed: boolean; retryAfterSeconds: number }>
        )(client, {
          scope: `push:${kind}`,
          key: workspaceId,
          limit: LIMITS[kind],
          windowMs: WINDOW_MS,
        })) as RateLimitOutcome;
        return {
          allowed: result.allowed,
          retryAfterSeconds: Math.max(1, result.retryAfterSeconds ?? 1),
        };
      }
    } catch {
      // Fall back to the process-local limiter; a degraded limiter must not block pushes.
    }
  }
  return {
    allowed: underPushRateLimit(kind, workspaceId),
    retryAfterSeconds: 600,
  };
}
