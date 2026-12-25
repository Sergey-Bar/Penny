/** Shared guards for numbers that come from people, files and stored rows. */

/** Strict parsing: real numbers or non-empty numeric strings only. Booleans and blanks are null. */
export function finiteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** NaN, infinities and missing values become 0. */
export const finiteOrZero = (value: number | null | undefined): number =>
  Number.isFinite(value) ? (value as number) : 0;

/** Same as finiteOrZero, and negative values become 0 too. */
export const positiveOrZero = (value: number | null | undefined): number =>
  Math.max(0, finiteOrZero(value));
