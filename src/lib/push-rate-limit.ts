/**
 * Per-workspace limits for the push routes. A subscription request sends one message and the test
 * button sends one to every stored browser, so the test endpoint is the cheaper spam target.
 * Like the quick-add limiter, the memory is per process; a restart forgets the recent hits, which
 * only loosens the limit once instead of blocking a household forever.
 */
const WINDOW_MS = 10 * 60_000;

const LIMITS = {
  subscribe: 20,
  test: 5,
} as const;

export type PushRateLimitKind = keyof typeof LIMITS;

const hits = new Map<string, number[]>();

export function underPushRateLimit(
  kind: PushRateLimitKind,
  workspaceId: string,
  now = Date.now(),
): boolean {
  const key = `${kind}:${workspaceId}`;
  const recent = (hits.get(key) ?? []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= LIMITS[kind]) {
    hits.set(key, recent);
    return false;
  }
  hits.set(key, [...recent, now]);
  return true;
}

export function resetPushRateLimits(): void {
  hits.clear();
}
