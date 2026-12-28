import "server-only";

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
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import { getTaxPack, type YearTaxPack } from "@/server/tax/packs";
import { israelToday } from "@/server/lib/date-utils";

export { amountWithVat } from "@penny/core/vat";
export type { VatLine, VatEstimate };
export type BusinessDeadline = VatDeadline;
export type BusinessTask = VatTask;

/** The current period's estimate, with the rate's year and source. Never a filing. */
export async function estimateVat(
  workspaceId: number,
  options: { from?: string; to?: string; today?: string } = {},
): Promise<VatEstimate> {
  const client = requireV3Database();
  const workspace = String(workspaceId);
  const today = options.today ?? israelToday();
  const profile = await getBusinessProfile(client, workspace);
  const period = currentVatPeriod(profile, today);
  const from = options.from ?? period.from;
  const to = options.to ?? period.to;
  const year = Number(to.slice(0, 4));
  const pack = getTaxPack(year) as YearTaxPack;
  const report = await getBusinessReport(client, workspace, from, to);
  const ytd = await getBusinessReport(client, workspace, `${year}-01-01`, to);
  const deductible = new Set(await listVatDeductibleCategories(client, workspace));
  return buildVatEstimate({ profile, report, ytd, from, to, year, pack, deductible });
}

export async function businessDeadlines(
  workspaceId: number,
  today = israelToday(),
  horizonDays = 120,
): Promise<BusinessDeadline[]> {
  const profile = await getBusinessProfile(requireV3Database(), String(workspaceId));
  return businessDeadlinesFrom(profile, getTaxPack(Number(today.slice(0, 4))), today, horizonDays);
}

export async function businessTasks(
  workspaceId: number,
  today = israelToday(),
): Promise<BusinessTask[]> {
  const profile = await getBusinessProfile(requireV3Database(), String(workspaceId));
  const deadlines = await businessDeadlines(workspaceId, today, 45);
  return businessTasksFrom(profile, deadlines, today);
}

/** One accountant package: rows, VAT summary, reserve and a document manifest. */
export async function accountantPackage(workspaceId: number, from: string, to: string) {
  const client = requireV3Database();
  const workspace = String(workspaceId);
  const profile = await getBusinessProfile(client, workspace);
  const report = await getBusinessReport(client, workspace, from, to);
  const vat = await estimateVat(workspaceId, { from, to });
  return {
    from,
    to,
    profile,
    report,
    vat,
    reserve: accountantReserve(report.net, profile.taxReservePct),
    documents: await listBusinessDocuments(client, workspace, from, to),
    generatedAt: new Date().toISOString(),
    note: ACCOUNTANT_PACKAGE_NOTE,
  };
}
