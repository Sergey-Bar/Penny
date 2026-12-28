import "server-only";

/** Kept for callers that still import the legacy name; the implementation is PostgreSQL. */
export { recordDecision as recordDecisionLegacy } from "./decisions";
