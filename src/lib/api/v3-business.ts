import { ApiError, fetchJSON, jsonBody } from "./core";

/** Set once the server says it runs without PostgreSQL; the same screens then use the local database's routes. */
let local = false;

const path = (rest: string) => `/api/${local ? "" : "v3/"}${rest}`;

async function request<T>(rest: string, init?: RequestInit): Promise<T> {
  try {
    return await fetchJSON<T>(path(rest), init);
  } catch (error) {
    if (local || !(error instanceof ApiError) || error.code !== "postgres_not_configured")
      throw error;
    local = true;
    return fetchJSON<T>(path(rest), init);
  }
}

/** The CSV link of the report on screen: read it after the report has loaded. */
export const businessCsvUrl = (from: string, to: string) =>
  path(`business?${new URLSearchParams({ from, to, format: "csv" })}`);

export type BusinessProfile = import("@penny/db").BusinessProfile;
export type BusinessReport = import("@penny/db").BusinessReport;
export type BusinessDeadline = import("@/server/v3/business").BusinessDeadline;
export type VatEstimate = import("@/server/v3/business").VatEstimate;
export type TaxLot = import("@penny/db").TaxLot;
export type TaxSale = import("@penny/db").TaxSale;
export type TaxDividend = import("@penny/db").TaxDividend;
export type TaxSummary = import("@penny/db").TaxSummary;

export function getBusinessProfile() {
  return request<{ profile: BusinessProfile; enabled: boolean }>("business/profile");
}

export function saveBusinessProfile(body: {
  enabled?: boolean;
  profile: Partial<BusinessProfile>;
}) {
  return request<{ profile: BusinessProfile; enabled: boolean }>(
    "business/profile",
    jsonBody("POST", body),
  );
}

export function getBusinessVat(from?: string, to?: string) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  return request<{ estimate: VatEstimate; deadlines: BusinessDeadline[] }>(
    `business/vat${params.size ? `?${params}` : ""}`,
  );
}

export function getBusinessReport(from: string, to: string) {
  return request<BusinessReport>(`business?${new URLSearchParams({ from, to })}`);
}

// A signed-in SQLite session is rejected by v3 before the configuration check.
// Pin reads and writes to the page's ledger. Never use an auth failure to switch ledgers.
type TaxMode = "sqlite" | "v3";
function taxRequest<T>(mode: TaxMode | undefined, name: string, init?: RequestInit) {
  if (!mode) return request<T>("tax/" + name, init);
  return fetchJSON<T>((mode === "sqlite" ? "/api/tax/" : "/api/v3/tax/") + name, init);
}

export function getTaxCenter(mode?: TaxMode) {
  return taxRequest<{
    summary: TaxSummary;
    lots: TaxLot[];
    sales: TaxSale[];
    dividends: TaxDividend[];
  }>(mode, "summary");
}

export function createTaxLot(input: Record<string, unknown>, mode?: TaxMode) {
  return taxRequest<TaxLot>(mode, "lots", jsonBody("POST", input));
}

export function sellTaxLots(input: Record<string, unknown>, mode?: TaxMode) {
  return taxRequest<{ sales: TaxSale[]; unallocated: number }>(
    mode,
    "sales",
    jsonBody("POST", input),
  );
}

export function createTaxDividend(input: Record<string, unknown>, mode?: TaxMode) {
  return taxRequest<TaxDividend>(mode, "dividends", jsonBody("POST", input));
}
