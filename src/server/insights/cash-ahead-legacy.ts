import "server-only";

/** Kept for callers that still import the legacy name; the implementation is PostgreSQL. */
export { computeCashAhead as computeCashAheadLegacy } from "./cash-ahead";
