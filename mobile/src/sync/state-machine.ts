import type { CompanionSnapshot } from "@penny/contracts";

export type FailureKind = "offline" | "http" | "locked" | "revoked" | "rate_limited";

export interface SnapshotViewState {
  phase: "idle" | "loading" | "ready" | "stale" | "offline" | "locked" | "revoked" | "error";
  snapshot: CompanionSnapshot | null;
  etag: string | null;
  lastSuccessAt: number | null;
  lastAttemptAt: number | null;
  failure: FailureKind | null;
  consecutiveFailures: number;
  nextRetryAt: number | null;
  nextDelayMs: number | null;
}

export type SnapshotEvent =
  | { type: "reset" }
  | { type: "start"; at: number }
  | { type: "success"; at: number; snapshot: CompanionSnapshot; etag: string | null }
  | { type: "not_modified"; at: number }
  | {
      type: "failure";
      at: number;
      kind: FailureKind;
      retryAfterMs?: number | null;
      random?: number;
      hasSnapshot?: boolean;
    }
  | { type: "clear_for_lock" }
  | { type: "foreground"; at: number };

export const INITIAL_SNAPSHOT_STATE: SnapshotViewState = {
  phase: "idle",
  snapshot: null,
  etag: null,
  lastSuccessAt: null,
  lastAttemptAt: null,
  failure: null,
  consecutiveFailures: 0,
  nextRetryAt: null,
  nextDelayMs: null,
};

const BASE_DELAYS_MS = [10_000, 20_000, 40_000, 60_000] as const;

/** Exponential backoff 10→20→40→60s with ±20% jitter, capped at 60s (plus jitter). */
export function backoffDelayMs(consecutiveFailures: number, random = 0.5): number {
  const index = Math.max(0, Math.min(BASE_DELAYS_MS.length - 1, consecutiveFailures - 1));
  const base = BASE_DELAYS_MS[index] ?? 60_000;
  const jitterFactor = 0.8 + Math.max(0, Math.min(1, random)) * 0.4;
  return Math.round(base * jitterFactor);
}

export function retryDelayForFailure(
  kind: FailureKind,
  consecutiveFailures: number,
  retryAfterMs: number | null | undefined,
  random = 0.5,
): number {
  if (typeof retryAfterMs === "number" && Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
    return Math.max(10_000, Math.min(5 * 60_000, Math.round(retryAfterMs)));
  }
  if (kind === "rate_limited") return backoffDelayMs(Math.max(2, consecutiveFailures), random);
  return backoffDelayMs(Math.max(1, consecutiveFailures), random);
}

export function snapshotReducer(
  state: SnapshotViewState,
  event: SnapshotEvent,
): SnapshotViewState {
  switch (event.type) {
    case "reset":
      return INITIAL_SNAPSHOT_STATE;
    case "clear_for_lock":
      return { ...state, phase: "locked", snapshot: null, etag: null, failure: "locked" };
    case "foreground":
      return { ...state, nextRetryAt: null };
    case "start":
      return {
        ...state,
        phase: state.snapshot ? "stale" : "loading",
        lastAttemptAt: event.at,
        nextRetryAt: null,
      };
    case "success":
      return {
        ...state,
        phase: "ready",
        snapshot: event.snapshot,
        etag: event.etag,
        lastSuccessAt: event.at,
        lastAttemptAt: event.at,
        failure: null,
        consecutiveFailures: 0,
        nextRetryAt: null,
        nextDelayMs: null,
      };
    case "not_modified":
      return {
        ...state,
        phase: "ready",
        lastSuccessAt: event.at,
        lastAttemptAt: event.at,
        failure: null,
        consecutiveFailures: 0,
        nextRetryAt: null,
        nextDelayMs: null,
      };
    case "failure": {
      const failures = state.consecutiveFailures + 1;
      if (event.kind === "revoked") {
        return {
          ...state,
          phase: "revoked",
          snapshot: null,
          etag: null,
          failure: "revoked",
          consecutiveFailures: failures,
          lastAttemptAt: event.at,
          nextRetryAt: null,
          nextDelayMs: null,
        };
      }
      if (event.kind === "locked") {
        return {
          ...state,
          phase: "locked",
          snapshot: null,
          etag: null,
          failure: "locked",
          consecutiveFailures: failures,
          lastAttemptAt: event.at,
          nextRetryAt: null,
          nextDelayMs: null,
        };
      }
      const delay = retryDelayForFailure(event.kind, failures, event.retryAfterMs, event.random);
      const hasSnapshot = event.hasSnapshot ?? Boolean(state.snapshot);
      return {
        ...state,
        phase: event.kind === "offline" ? "offline" : hasSnapshot ? "stale" : "error",
        failure: event.kind,
        consecutiveFailures: failures,
        lastAttemptAt: event.at,
        nextRetryAt: event.at + delay,
        nextDelayMs: delay,
      };
    }
  }
}

export function shouldPoll(options: {
  appActive: boolean;
  locked: boolean;
  paired: boolean;
  revoked?: boolean;
}): boolean {
  return options.appActive && !options.locked && options.paired && !options.revoked;
}

/** App-lock timeout: lock once the app has been in the background for at least 60 seconds. */
export const BACKGROUND_LOCK_TIMEOUT_MS = 60_000;

export function shouldRequireLock(
  lastBackgroundAt: number | null,
  now: number,
  timeoutMs = BACKGROUND_LOCK_TIMEOUT_MS,
): boolean {
  if (lastBackgroundAt === null) return false;
  return now - lastBackgroundAt >= timeoutMs;
}
