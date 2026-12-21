import "server-only";

import { israelToday } from "@penny/core/dates";
import {
  accountantReserve,
  ACCOUNTANT_PACKAGE_NOTE,
  buildVatEstimate,
  businessDeadlinesFrom,
  businessTasksFrom,
  currentVatPeriod,
  type VatDeadline,
  type VatEstimate,
  type VatLine,
  type VatTask,
} from "@penny/core/vat";
import {
  getBusinessProfile,
  getBusinessReport,
  listBusinessDocuments,
  listVatDeductibleCategories,
  type BusinessProfile,
  type BusinessReport,
} from "@penny/db";
import type { SqlClient } from "@penny/db";
import { getTaxPack, type YearTaxPack } from "@/server/tax/packs";

export type { VatLine, VatEstimate };
export type BusinessDeadline = VatDeadline;
export type BusinessTask = VatTask;

export interface AccountantPackage {
  from: string;
  to: string;
  profile: BusinessProfile;
  report: BusinessReport;
  vat: VatEstimate;
  reserve: number;
  documents: Awaited<ReturnType<typeof listBusinessDocuments>>;
  generatedAt: string;
  note: string;
}

/** The current period's estimate, with the rate's year and source. Never a filing. */
export async function estimateVat(
  client: SqlClient,
  workspaceId: string,
  options: { from?: string; to?: string; today?: string } = {},
): Promise<VatEstimate> {
  const today = options.today ?? israelToday();
  const profile = await getBusinessProfile(client, workspaceId);
  const period = currentVatPeriod(profile, today);
  const from = options.from ?? period.from;
  const to = options.to ?? period.to;
  const year = Number(to.slice(0, 4));
  const pack = getTaxPack(year) as YearTaxPack;
  const report = await getBusinessReport(client, workspaceId, from, to);
  const ytd = await getBusinessReport(client, workspaceId, `${year}-01-01`, to);
  const deductible = new Set(await listVatDeductibleCategories(client, workspaceId));
  return buildVatEstimate({ profile, report, ytd, from, to, year, pack, deductible });
}

export async function businessDeadlines(
  client: SqlClient,
  workspaceId: string,
  today = israelToday(),
  horizonDays = 120,
): Promise<BusinessDeadline[]> {
  const profile = await getBusinessProfile(client, workspaceId);
  return businessDeadlinesFrom(profile, getTaxPack(Number(today.slice(0, 4))), today, horizonDays);
}

export async function businessTasks(
  client: SqlClient,
  workspaceId: string,
  today = israelToday(),
): Promise<BusinessTask[]> {
  const profile = await getBusinessProfile(client, workspaceId);
  const deadlines = await businessDeadlines(client, workspaceId, today, 45);
  return businessTasksFrom(profile, deadlines, today);
}

/** One accountant package: rows, VAT summary, reserve and a document manifest. */
export async function accountantPackage(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<AccountantPackage> {
  const profile = await getBusinessProfile(client, workspaceId);
  const report = await getBusinessReport(client, workspaceId, from, to);
  const vat = await estimateVat(client, workspaceId, { from, to });
  return {
    from,
    to,
    profile,
    report,
    vat,
    reserve: accountantReserve(report.net, profile.taxReservePct),
    documents: await listBusinessDocuments(client, workspaceId, from, to),
    generatedAt: new Date().toISOString(),
    note: ACCOUNTANT_PACKAGE_NOTE,
  };
}
