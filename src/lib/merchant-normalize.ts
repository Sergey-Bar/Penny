/**
 * Merchant-key normalization now lives in `@penny/core/merchant-normalize` so the rules engine and
 * the v3 repository share one implementation. This module stays as the app-facing re-export.
 */
export * from "@penny/core/merchant-normalize";
