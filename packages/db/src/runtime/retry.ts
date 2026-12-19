import { isRetryableDbError } from "./errors";

export interface RetryOptions {
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** Injectable for deterministic tests; defaults to Math.random. */
  random?: () => number;
  /** Only retry errors classified as retryable (serialization failure/deadlock). Default true. */
  retryableOnly?: boolean;
  onRetry?: (info: { attempt: number; delayMs: number; error: unknown }) => void;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs an operation with bounded full-jitter retries. Reads and idempotent writes only: a timeout
 * is never retried here because the server may have committed, and the caller replays with the
 * same Idempotency-Key instead.
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const attempts = Math.max(1, options.attempts ?? 3);
  const base = options.baseDelayMs ?? 25;
  const cap = options.maxDelayMs ?? 500;
  const random = options.random ?? Math.random;
  const sleep = options.sleep ?? defaultSleep;
  const retryableOnly = options.retryableOnly ?? true;

  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const canRetry = retryableOnly ? isRetryableDbError(error) : true;
      if (!canRetry || attempt === attempts) break;
      const ceiling = Math.min(cap, base * 2 ** (attempt - 1));
      const delayMs = Math.max(0, Math.round(random() * ceiling));
      options.onRetry?.({ attempt, delayMs, error });
      await sleep(delayMs);
    }
  }
  throw lastError;
}
