import "server-only";

/** Kept for callers that still import the legacy names; the implementation is PostgreSQL. */
export { loadInsights as loadInsightsLegacy, manualSeriesFromRows } from "./data";
