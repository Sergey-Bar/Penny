export function parseExpectedVersion(value: string | null | undefined): number | null {
  if (!value) return null;
  const unwrapped = value.trim().replace(/^W\//, "").replace(/^"|"$/g, "").replace(/^v/i, "");
  if (!/^\d+$/.test(unwrapped)) return null;
  const parsed = Number(unwrapped);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
}
