import { fetchJSON } from "./core";

export interface CurrencyRow {
  currency: string;
  transactions: number;
  assets: number;
  rate: number | null;
  asOf: string | null;
  change30d: number | null;
}

export interface CurrencyResponse {
  base: string;
  baseRate: number | null;
  baseAsOf: string | null;
  currencies: CurrencyRow[];
}

export function getCurrencies() {
  return fetchJSON<CurrencyResponse>("/api/v3/currencies");
}
