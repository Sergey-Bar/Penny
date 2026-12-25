import { finiteNumber as parseFinite } from "@/lib/finite";

/** Strict JSON number parsing for API routes: finite numbers or plain decimal strings only. */
export function finiteNumber(value: unknown): number | null {
  if (typeof value === "string" && !/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim())) return null;
  return parseFinite(value);
}

export function safePositiveInt(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

/** A strictly decimal positive identifier from a header, path or query element. */
export function positiveIdString(value: string | null | undefined): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}
