/** Strict JSON number parsing for API routes: numbers or non-empty numeric strings only. */
export function finiteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function safePositiveInt(value: unknown): number | null {
  const parsed = finiteNumber(value);
  return parsed != null && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/** A strictly decimal positive identifier from a header or path element. */
export function positiveIdString(value: string | null | undefined): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}
