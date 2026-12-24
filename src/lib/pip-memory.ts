import { isISODate } from "@penny/core/dates";

const EXPIRY = /^\d{4}-\d{2}-\d{2}(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?Z)?$/;

/** A pip memory expiry: a real calendar date, optionally with a UTC time. */
export function isPipExpiry(value: unknown): value is string {
  return typeof value === "string" && EXPIRY.test(value) && isISODate(value.slice(0, 10));
}
