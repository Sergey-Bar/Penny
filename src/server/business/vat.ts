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
import { getDb } from "@/server/db";
import { getBusinessReport } from "@/server/db/queries/business";
import { getBusinessProfile } from "@/server/db/queries/business-profile";
import { getTaxPack, type YearTaxPack } from "@/server/tax/packs";
import { israelToday } from "@/server/lib/date-utils";

export { amountWithVat } from "@penny/core/vat";
export type { VatLine, VatEstimate };
export type BusinessDeadline = VatDeadline;
export type BusinessTask = VatTask;

function deductibleCategories(workspaceId: number): Set<string> {
  const rows = getDb()
    .prepare(
      "SELECT name FROM categories WHERE workspace_id = ? AND kind = 'expense' AND vat_deductible = 1",
    )
    .all(workspaceId) as { name: string }[];
  return new Set(rows.map((row) => row.name.toLowerCase()));
}

/** The current period's estimate, with the rate's year and source. Never a filing. */
export function estimateVat(
  workspaceId: number,
  options: { from?: string; to?: string; today?: string } = {},
): VatEstimate {
  const today = options.today ?? israelToday();
  const profile = getBusinessProfile(workspaceId);
  const period = currentVatPeriod(profile, today);
  const from = options.from ?? period.from;
  const to = options.to ?? period.to;
  const year = Number(to.slice(0, 4));
  const pack = getTaxPack(year) as YearTaxPack;
  const report = getBusinessReport(workspaceId, from, to);
  const ytd = getBusinessReport(workspaceId, `${year}-01-01`, to);
  return buildVatEstimate({
    profile,
    report,
    ytd,
    from,
    to,
    year,
    pack,
    deductible: deductibleCategories(workspaceId),
  });
}

export function businessDeadlines(
  workspaceId: number,
  today = israelToday(),
  horizonDays = 120,
): BusinessDeadline[] {
  return businessDeadlinesFrom(
    getBusinessProfile(workspaceId),
    getTaxPack(Number(today.slice(0, 4))),
    today,
    horizonDays,
  );
}

export function businessTasks(workspaceId: number, today = israelToday()): BusinessTask[] {
  const deadlines = businessDeadlines(workspaceId, today, 45);
  return businessTasksFrom(getBusinessProfile(workspaceId), deadlines, today);
}

/** One accountant package: rows, VAT summary, reserve and a document manifest. */
export function accountantPackage(workspaceId: number, from: string, to: string) {
  const profile = getBusinessProfile(workspaceId);
  const report = getBusinessReport(workspaceId, from, to);
  const vat = estimateVat(workspaceId, { from, to });
  const inbox = getDb()
    .prepare(
      `SELECT id, original_name AS name, kind, status, created_at AS createdAt
       FROM document_inbox
       WHERE workspace_id = ? AND date(created_at) >= date(?) AND date(created_at) <= date(?)
       ORDER BY created_at DESC`,
    )
    .all(workspaceId, from, to) as {
    id: number;
    name: string;
    kind: string;
    status: string;
    createdAt: string;
  }[];
  return {
    from,
    to,
    profile,
    report,
    vat,
    reserve: accountantReserve(report.net, profile.taxReservePct),
    documents: inbox.map((row) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      status: row.status,
      createdAt: row.createdAt,
    })),
    generatedAt: new Date().toISOString(),
    note: ACCOUNTANT_PACKAGE_NOTE,
  };
}
