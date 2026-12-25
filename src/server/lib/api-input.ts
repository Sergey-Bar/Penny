import { finiteNumber } from "@/lib/finite";

export { finiteNumber };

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
