import { DomainError } from "./errors";

/** Parses `If-Match`/`version` into a positive integer expected version, or null when absent. */
export function parseExpectedVersion(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const text = typeof value === "number" ? String(value) : value.trim();
  const unwrapped = text.replace(/^W\//, "").replace(/^"|"$/g, "").replace(/^v/i, "");
  if (!/^\d+$/.test(unwrapped)) return null;
  const parsed = Number(unwrapped);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
}

/** Rejects a stale write with 409 and the current version; money is never last-write-wins. */
export function assertExpectedVersion(current: number, expected: number | null | undefined): void {
  if (expected === null || expected === undefined) return;
  if (current !== expected) {
    throw new DomainError("The data changed meanwhile", "conflict", 409, {
      details: { currentVersion: current, expectedVersion: expected },
      retryable: false,
    });
  }
}
