import { fetchJSON } from "./core";

// ---- Settle-up and per-child ------------------------------------------------

export interface SettleCounterpart {
  member: import("../household").HouseholdMember;
  rule: import("../settle").SplitRule;
  balance: number;
  since: string | null;
  lines: import("../settle").LedgerLine[];
  entries: import("../settle").SettleEntry[];
}

export function getSettle() {
  return fetchJSON<{ me: string | null; counterparts: SettleCounterpart[] }>(
    "/api/transactions/settle",
  );
}

export function setSplitRule(counterpart: string, rule: import("../settle").SplitRule) {
  return fetchJSON<unknown>("/api/transactions/settle", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ counterpart, rule }),
  });
}

export function addSettlement(counterpart: string, date: string, amount: number) {
  return fetchJSON<{ id: number }>("/api/transactions/settle", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ counterpart, date, amount }),
  });
}

export function undoSettlement(id: number) {
  return fetchJSON<unknown>(`/api/transactions/settle?id=${id}`, { method: "DELETE" });
}

export function getPersonLoans() {
  return fetchJSON<{
    loans: import("../person-loans").PersonLoan[];
    totals: import("../person-loans").PersonLoanTotals;
  }>("/api/person-loans");
}

export function addPersonLoan(loan: import("../person-loans").PersonLoanInput) {
  return fetchJSON<{
    loans: import("../person-loans").PersonLoan[];
    totals: import("../person-loans").PersonLoanTotals;
  }>("/api/person-loans", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ loan }),
  });
}

export function addPersonLoanEvent(event: import("../person-loans").PersonLoanEventInput) {
  return fetchJSON<{
    loans: import("../person-loans").PersonLoan[];
    totals: import("../person-loans").PersonLoanTotals;
  }>("/api/person-loans", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event }),
  });
}

export function deletePersonLoan(id: number) {
  return fetchJSON<{
    loans: import("../person-loans").PersonLoan[];
    totals: import("../person-loans").PersonLoanTotals;
  }>(`/api/person-loans?id=${id}`, { method: "DELETE" });
}

export function deletePersonLoanEvent(id: number) {
  return fetchJSON<{
    loans: import("../person-loans").PersonLoan[];
    totals: import("../person-loans").PersonLoanTotals;
  }>(`/api/person-loans?eventId=${id}`, { method: "DELETE" });
}

export function getChildReport(member: string, month: string) {
  return fetchJSON<{
    child: import("../household").HouseholdMember;
    summary: import("../kids").ChildSummary;
    transactions: {
      id: number;
      date: string;
      amount: number;
      description: string;
      category: string | null;
    }[];
  }>(`/api/transactions/kids?member=${encodeURIComponent(member)}&month=${month}`);
}

export function getWellbeing() {
  return fetchJSON<import("../wellbeing").WellbeingEntry[]>("/api/wellbeing");
}

export function saveWellbeing(answers: number[]) {
  return fetchJSON<import("../wellbeing").WellbeingEntry[]>("/api/wellbeing", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answers }),
  });
}

export type ResourceSnapshot = {
  id: number;
  label: string | null;
  takenAt: string;
  netWorth: number;
  liquidValue: number;
  lockedValue: number;
  householdShare: number;
  items: {
    assetId: number;
    name: string;
    type: string;
    isLiability: boolean;
    value: number;
    ownershipSharePct: number;
    origin: string;
    valueAsOf: string | null;
  }[];
};
export function getResourceSnapshots() {
  return fetchJSON<{ snapshots: ResourceSnapshot[] }>("/api/household/snapshots");
}
export function takeResourceSnapshot(label?: string) {
  return fetchJSON<ResourceSnapshot>("/api/household/snapshots", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label }),
  });
}

export type ExternalPayment = {
  id: number;
  date: string;
  description: string;
  category: string;
  amount: number;
  paidBy: string;
  householdSharePct: number;
  householdShare: number;
  notes: string | null;
};
export type ExternalPaymentSummary = {
  total: number;
  householdShare: number;
  byCategory: { category: string; total: number; householdShare: number }[];
};
export function getExternalPayments() {
  return fetchJSON<{ payments: ExternalPayment[]; summary: ExternalPaymentSummary }>(
    "/api/household/external-payments",
  );
}
export function createExternalPayment(input: Record<string, unknown>) {
  return fetchJSON<ExternalPayment>("/api/household/external-payments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}
export function deleteExternalPayment(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/household/external-payments/${id}`, {
    method: "DELETE",
  });
}

export type ChildSupport = {
  id: number;
  payer: string;
  recipient: string;
  startDate: string;
  baseMonthly: number;
  annualIndexPct: number;
  notes: string | null;
  payments: { id: number; paidAt: string; amount: number; notes: string | null }[];
  schedule: {
    months: number;
    currentMonthly: number;
    expected: number;
    paid: number;
    arrears: number;
  };
};
export function getChildSupport() {
  return fetchJSON<{ arrangements: ChildSupport[] }>("/api/household/child-support");
}
export function createChildSupport(input: Record<string, unknown>) {
  return fetchJSON<ChildSupport>("/api/household/child-support", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}
export function deleteChildSupport(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/household/child-support/${id}`, {
    method: "DELETE",
  });
}
export function addChildSupportPayment(id: number, input: Record<string, unknown>) {
  return fetchJSON<{ success: boolean }>(`/api/household/child-support/${id}/payments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export type CareCost = {
  id: number;
  person: string;
  date: string;
  category: string;
  amount: number;
  benefit: number;
  outOfPocket: number;
  notes: string | null;
};
export type CareSummary = {
  total: number;
  benefit: number;
  outOfPocket: number;
  byCategory: { category: string; total: number; outOfPocket: number }[];
};
export function getCareCosts() {
  return fetchJSON<{ costs: CareCost[]; summary: CareSummary }>("/api/household/care-costs");
}
export function createCareCost(input: Record<string, unknown>) {
  return fetchJSON<CareCost>("/api/household/care-costs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}
export function deleteCareCost(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/household/care-costs/${id}`, { method: "DELETE" });
}

export interface HouseholdShareAccount {
  id: number;
  label: string;
  kind: string;
  currency: string;
  visibility: "private" | "totals" | "shared";
  ownerMemberId: string | null;
}

export function getHouseholdShares() {
  return fetchJSON<{ accounts: HouseholdShareAccount[] }>("/api/household/shares");
}

export function setHouseholdShare(body: {
  accountId: number;
  visibility: "private" | "totals" | "shared";
  ownerMemberId?: string | null;
}) {
  return fetchJSON<{
    share: { accountId: number; visibility: string; ownerMemberId: string | null };
  }>("/api/household/shares", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
