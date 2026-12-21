import type { FiPayload, MarketsPayload } from "../types";
import { fetchJSON } from "./core";

export function getFi() {
  return fetchJSON<FiPayload>(`/api/fi`);
}

export function getMarkets() {
  // The page sends no Referer (Referrer-Policy: no-referrer), but the proxy origin-checks this GET; send it same-origin only.
  return fetchJSON<MarketsPayload>(`/api/markets`, { referrerPolicy: "same-origin" });
}

/**
 * Symbols the household added to Markets.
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

export { createTaxDividend, createTaxLot, getTaxCenter, sellTaxLots } from "./v3-business";
export type { TaxDividend, TaxLot, TaxSale, TaxSummary } from "./v3-business";
