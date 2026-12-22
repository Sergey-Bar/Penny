import { fetchJSON, jsonBody } from "./core";

export type BusinessProfile = import("@penny/db").BusinessProfile;
export type BusinessReport = import("@penny/db").BusinessReport;
export type BusinessDeadline = import("@/server/v3/business").BusinessDeadline;
export type VatEstimate = import("@/server/v3/business").VatEstimate;
export type TaxLot = import("@penny/db").TaxLot;
export type TaxSale = import("@penny/db").TaxSale;
export type TaxDividend = import("@penny/db").TaxDividend;
export type TaxSummary = import("@penny/db").TaxSummary;

export function getBusinessProfile() {
  return fetchJSON<{ profile: BusinessProfile; enabled: boolean }>("/api/v3/business/profile");
}

export function saveBusinessProfile(body: {
  enabled?: boolean;
  profile: Partial<BusinessProfile>;
}) {
  return fetchJSON<{ profile: BusinessProfile; enabled: boolean }>(
    "/api/v3/business/profile",
    jsonBody("POST", body),
  );
}

export function getBusinessVat(from?: string, to?: string) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  return fetchJSON<{ estimate: VatEstimate; deadlines: BusinessDeadline[] }>(
    `/api/v3/business/vat${params.size ? `?${params}` : ""}`,
  );
}

export function getBusinessReport(from: string, to: string) {
  return fetchJSON<BusinessReport>(`/api/v3/business?${new URLSearchParams({ from, to })}`);
}

export function getTaxCenter() {
  return fetchJSON<{
    summary: TaxSummary;
    lots: TaxLot[];
    sales: TaxSale[];
    dividends: TaxDividend[];
  }>("/api/v3/tax/summary");
}

export function createTaxLot(input: Record<string, unknown>) {
  return fetchJSON<TaxLot>("/api/v3/tax/lots", jsonBody("POST", input));
}

export function sellTaxLots(input: Record<string, unknown>) {
  return fetchJSON<{ sales: TaxSale[]; unallocated: number }>(
    "/api/v3/tax/sales",
    jsonBody("POST", input),
  );
}

export function createTaxDividend(input: Record<string, unknown>) {
  return fetchJSON<TaxDividend>("/api/v3/tax/dividends", jsonBody("POST", input));
}
