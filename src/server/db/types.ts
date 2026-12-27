import type { getDb } from "./index";

/**
 * The legacy database handle passed into migration backfills and query modules. Derived from the
 * runtime accessor so these modules stop importing the native engine's type directly.
 */
export type LegacyDatabase = ReturnType<typeof getDb>;
