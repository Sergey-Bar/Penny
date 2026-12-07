/** "v1.2.10" -> [1, 2, 10]; null for anything that is not a plain release version (pre-releases are skipped). */
export function parseVersion(v: string): number[] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? m.slice(1).map(Number) : null;
}

/** True only when both values are plain versions and `latest` is strictly newer. */
export function isNewer(latest: string, current: string): boolean {
  const a = parseVersion(latest),
    b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
