import type { FiPayload, MarketsPayload } from "../types";
import { fetchJSON, jsonBody } from "./core";

export function getFi() {
  return fetchJSON<FiPayload>(`/api/fi`);
}

export function getMarkets() {
  // The page sends no Referer (Referrer-Policy: no-referrer), but the proxy origin-checks this GET; send it same-origin only.
  return fetchJSON<MarketsPayload>(`/api/markets`, { referrerPolicy: "same-origin" });
}

/**
 * Symbols the household added to Markets.
 * @unfinished added in 6a643de (2026-11-21) and not wired in yet; kept for the owner to decide
 */
export function getMarketWatchlist() {
  return fetchJSON<{ symbols: string[] }>(`/api/markets/watchlist`);
}

export function addMarketSymbol(symbol: string) {
  return fetchJSON<{ symbol: string }>(`/api/markets/watchlist`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symbol }),
  });
}

export function removeMarketSymbol(symbol: string) {
  return fetchJSON<void>(`/api/markets/watchlist`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symbol }),
  });
}

export function searchFunds(source: "gemel" | "pension", q: string) {
  return fetchJSON<{ funds: import("../types").Fund[] }>(
    `/api/funds?source=${source}&q=${encodeURIComponent(q)}`,
  );
}

export type PensionConnection = {
  id: number;
  fundId: string;
  label?: string;
  lastSyncAt: string | null;
  lastError: string | null;
  state: "idle" | "running" | "otp" | "done" | "error";
  message?: string;
};
export function listPension() {
  return fetchJSON<{ connections: PensionConnection[] }>(`/api/pension`);
}
export function getPensionCredentials(id: number) {
  return fetchJSON<{
    connection: {
      id: number;
      fundId: string;
      label: string;
      credentials: Record<string, string>;
    };
  }>(`/api/pension?credentialsId=${id}`);
}
export function pensionAction(body: Record<string, unknown>) {
  return fetchJSON<{ id?: number; started?: boolean; success?: boolean }>(`/api/pension`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
export function deletePension(id: number, deleteAssets = false) {
  return fetchJSON<{ success: boolean }>(
    `/api/pension?id=${id}${deleteAssets ? "&deleteAssets=1" : ""}`,
    { method: "DELETE" },
  );
}
export type PensionReportRecord = {
  id: number;
  asOf: string;
  member: string;
  source: string;
  fileName: string | null;
  issuedAt: string | null;
  totalSavings: number;
  products: number;
  importedAt: string;
};
export function listPensionReports() {
  return fetchJSON<{ reports: PensionReportRecord[] }>(`/api/pension/report`);
}
export function importPensionReport(report: unknown) {
  return fetchJSON<{
    products: number;
    created: number;
    updated: number;
    policies: number;
    policiesCreated: number;
    reportId: number;
  }>(`/api/pension/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report),
  });
}

export type TaxLot = {
  id: number;
  assetId: number | null;
  name: string;
  symbol: string | null;
  acquiredAt: string;
  quantity: number;
  soldQuantity: number;
  remainingQuantity: number;
  costIls: number;
  feesIls: number;
  cpiFactor: number;
  notes: string | null;
};
export type TaxSale = {
  id: number;
  lotId: number;
  name: string;
  symbol: string | null;
  soldAt: string;
  quantity: number;
  proceedsIls: number;
  feesIls: number;
  cpiFactor: number;
  withholdingPct: number;
  costIls: number;
  indexedCostIls: number;
  gainIls: number;
  realGainIls: number;
  taxIls: number;
  notes: string | null;
};
export type TaxDividend = {
  id: number;
  name: string;
  paidAt: string;
  grossIls: number;
  taxWithheldIls: number;
  notes: string | null;
};
export type TaxSummary = {
  proceeds: number;
  cost: number;
  indexedCost: number;
  gain: number;
  realGain: number;
  tax: number;
  dividendsGross: number;
  dividendsTax: number;
  lots: number;
  remainingCost: number;
};
export function getTaxCenter() {
  return fetchJSON<{
    summary: TaxSummary;
    lots: TaxLot[];
    sales: TaxSale[];
    dividends: TaxDividend[];
  }>("/api/tax/summary");
}
export function createTaxLot(input: Record<string, unknown>) {
  return fetchJSON<TaxLot>("/api/tax/lots", jsonBody("POST", input));
}
export function sellTaxLots(input: Record<string, unknown>) {
  return fetchJSON<{ sales: TaxSale[]; unallocated: number }>(
    "/api/tax/sales",
    jsonBody("POST", input),
  );
}
export function createTaxDividend(input: Record<string, unknown>) {
  return fetchJSON<TaxDividend>("/api/tax/dividends", jsonBody("POST", input));
}
