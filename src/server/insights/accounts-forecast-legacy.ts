import "server-only";

/** Kept for callers that still import the legacy names; the implementation is PostgreSQL. */
export {
  buildAccountsForecast as buildAccountsForecastLegacy,
  saveCardBankMapping as saveCardBankMappingLegacy,
} from "./accounts-forecast";
