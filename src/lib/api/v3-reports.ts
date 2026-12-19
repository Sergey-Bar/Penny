import type { DriverMonth } from "@penny/core/net-worth-drivers";
import type { OverdraftCost } from "@penny/core/overdraft";
import type { PivotRow } from "@penny/core/pivot";
import { fetchJSON } from "./core";

export interface PivotResponse {
  months: string[];
  rows: PivotRow[];
}

export interface NetWorthResponse {
  history: { date: string; netWorth: number }[];
  drivers: DriverMonth[];
}

export interface OverdraftResponse extends OverdraftCost {
  balance: number | null;
}

export function getPivot(months = 6) {
  return fetchJSON<PivotResponse>(`/api/v3/pivot?months=${months}`);
}

export function getNetWorthDrivers(months = 12) {
  return fetchJSON<NetWorthResponse>(`/api/v3/reports/net-worth-drivers?months=${months}`);
}

export function getOverdraft() {
  return fetchJSON<OverdraftResponse>("/api/v3/overdraft");
}
