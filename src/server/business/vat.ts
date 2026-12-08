import "server-only";

import { getDb } from "@/server/db";
import { getBusinessReport, type BusinessRow } from "@/server/db/queries/business";
import { getBusinessProfile, type BusinessProfile } from "@/server/db/queries/business-profile";
import { getTaxPack, type TaxPackDeadline, type YearTaxPack } from "@/server/tax/packs";
import { vatDueDates, type VatFrequency } from "@/lib/tax-pack";
import { roundCents } from "@/lib/money";
import { utcDay } from "@/lib/dates";
import { israelToday } from "@/server/lib/date-utils";

export interface VatLine {
  net: number;
  vat: number;
  gross: number;
}

export interface VatEstimate {
  from: string;
  to: string;
  period: { year: number; frequency: VatFrequency };
  rate: number;
  source: { year: number; checkedAt: string; url: string; status: "current" | "stale" };
  pricesIncludeVat: boolean;
  output: VatLine;
  input: VatLine;
  payable: number;
  carryForward: number;
  note: string;
  /** Osek patur turnover check against the official annual ceiling. */
  patur: {
    year: number;
    ceiling: number | null;
    turnover: number;
    overCeiling: boolean;
    source: { url: string; checkedAt: string };
  } | null;
}

/** Osek patur annual turnover ceiling, from the official 2026 publication. */
const PATUR_CEILING: Record<number, number> = { 2026: 122_833 };
const PATUR_SOURCE = {
  url: "https://www.gov.il/he/service/request-open-exempt-dealer-via-internet",
  checkedAt: "2026-12-08",
};

export interface BusinessDeadline extends TaxPackDeadline {
  source: string;
  year: number;
  checkedAt: string;
  status: "current" | "stale";
}

export interface BusinessTask {
  key: string;
  title: string;
  due: string | null;
  href: string;
  severity: "info" | "soon" | "overdue";
}

/** VAT is extracted from an inclusive amount, or added to an exclusive one. */
export function amountWithVat(amount: number, rate: number, inclusive: boolean): VatLine {
  const grossAmount = Math.abs(amount);
  if (inclusive) {
    const net = grossAmount / (1 + rate);
    return {
      net: roundCents(net),
      vat: roundCents(grossAmount - net),
      gross: roundCents(grossAmount),
    };
  }
  const vat = grossAmount * rate;
  return {
    net: roundCents(grossAmount),
    vat: roundCents(vat),
    gross: roundCents(grossAmount + vat),
  };
}

/** Category names whose business share carries deductible input VAT. */
function deductibleCategories(workspaceId: number): Set<string> {
  const rows = getDb()
    .prepare(
      "SELECT name FROM categories WHERE workspace_id = ? AND kind = 'expense' AND vat_deductible = 1",
    )
    .all(workspaceId) as { name: string }[];
  return new Set(rows.map((row) => row.name.toLowerCase()));
}

function sumLines(
  rows: BusinessRow[],
  kind: "expense" | "income",
  rate: number,
  inclusive: boolean,
  include: (row: BusinessRow) => boolean = () => true,
): VatLine {
  // Sum signed shares: a refund reverses part of its category instead of increasing it.
  // amountWithVat applies abs() once, to the net total.
  const total = rows
    .filter((row) => row.kind === kind && include(row))
    .reduce((sum, row) => sum + row.business, 0);
  return amountWithVat(total, rate, inclusive);
}

function packOf(year: number): YearTaxPack {
  return getTaxPack(year);
}

function currentVatPeriod(
  profile: BusinessProfile,
  today: string,
): { year: number; from: string; to: string } {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (profile.vatFrequency === "monthly") {
    const start = `${year}-${String(month).padStart(2, "0")}-01`;
    const endMonth = month === 12 ? 12 : month;
    const last = new Date(Date.UTC(year, endMonth, 0)).getUTCDate();
    return { year, from: start, to: `${year}-${String(endMonth).padStart(2, "0")}-${last}` };
  }
  const firstMonth = month % 2 === 0 ? month - 1 : month;
  const secondMonth = firstMonth + 1;
  const last = new Date(Date.UTC(year, secondMonth, 0)).getUTCDate();
  return {
    year,
    from: `${year}-${String(firstMonth).padStart(2, "0")}-01`,
    to: `${year}-${String(secondMonth).padStart(2, "0")}-${last}`,
  };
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
  const pack = packOf(year);
  const report = getBusinessReport(workspaceId, from, to);
  const ytd = getBusinessReport(workspaceId, `${year}-01-01`, to);
  const ceiling = PATUR_CEILING[year] ?? null;
  const patur = {
    year,
    ceiling,
    turnover: roundCents(Math.max(0, ytd.income)),
    overCeiling: ceiling != null && roundCents(Math.max(0, ytd.income)) > ceiling,
    source: PATUR_SOURCE,
  };
  const empty: VatLine = { net: 0, vat: 0, gross: 0 };
  // An osek patur does not charge VAT and cannot claim input VAT.
  if (!profile.vatRegistered) {
    return {
      from,
      to,
      period: { year, frequency: profile.vatFrequency },
      rate: pack.vatRate,
      source: {
        year: pack.year,
        checkedAt: pack.checkedAt,
        url: pack.sources[0]?.url ?? "",
        status: pack.status,
      },
      pricesIncludeVat: profile.pricesIncludeVat,
      output: { ...empty },
      input: { ...empty },
      payable: 0,
      carryForward: 0,
      note: patur.overCeiling
        ? `Not VAT registered (osek patur), but the year-to-date business turnover is above the official ${year} ceiling. Check registration with a professional before continuing.`
        : "Not VAT registered (osek patur): no output or input VAT is reported.",
      patur,
    };
  }
  const deductible = deductibleCategories(workspaceId);
  const output = sumLines(report.rows, "income", pack.vatRate, profile.pricesIncludeVat);
  const input = sumLines(
    report.rows,
    "expense",
    pack.vatRate,
    profile.pricesIncludeVat,
    (row) => row.category !== "" && deductible.has(row.category.toLowerCase()),
  );
  const payable = roundCents(Math.max(0, output.vat - input.vat));
  const carryForward = roundCents(Math.max(0, input.vat - output.vat));
  return {
    from,
    to,
    period: { year, frequency: profile.vatFrequency },
    rate: pack.vatRate,
    source: {
      year: pack.year,
      checkedAt: pack.checkedAt,
      url: pack.sources[0]?.url ?? "",
      status: pack.status,
    },
    pricesIncludeVat: profile.pricesIncludeVat,
    output,
    input,
    payable,
    carryForward,
    note: "An estimate from the business share of tagged transactions. It is not a VAT report and nothing is filed.",
    patur,
  };
}

export function businessDeadlines(
  workspaceId: number,
  today = israelToday(),
  horizonDays = 120,
): BusinessDeadline[] {
  const profile = getBusinessProfile(workspaceId);
  const year = Number(today.slice(0, 4));
  const pack = getTaxPack(year);
  const horizon = new Date(`${today}T12:00:00Z`);
  horizon.setUTCDate(horizon.getUTCDate() + horizonDays);
  const limit = utcDay(horizon);
  const deadline = (
    date: string,
    label: string,
    kind: TaxPackDeadline["kind"],
  ): BusinessDeadline => ({
    date,
    label,
    kind,
    source: pack.sources[0]?.url ?? "tax-pack",
    year: pack.year,
    checkedAt: pack.checkedAt,
    status: pack.status,
  });
  // The previous year's periods are due in January, so include both years' VAT dates.
  const vat = profile.vatRegistered
    ? [
        ...new Set(
          [year - 1, year].flatMap((y) => vatDueDates(y, profile.vatFrequency, pack.vatDueDay)),
        ),
      ]
        .filter((date) => date >= today && date <= limit)
        .map((date) => deadline(date, "VAT report", "vat"))
    : [];
  const tax = pack.taxDeadlines
    .filter((item) => item.date >= today && item.date <= limit)
    .map((item) => deadline(item.date, item.label, item.kind));
  return [...vat, ...tax].sort((a, b) => a.date.localeCompare(b.date));
}

export function businessTasks(workspaceId: number, today = israelToday()): BusinessTask[] {
  const profile = getBusinessProfile(workspaceId);
  const tasks: BusinessTask[] = [];
  if (!profile.vatRegistered) {
    tasks.push({
      key: "business:profile",
      title: "Set whether the business is VAT registered",
      due: null,
      href: "/business",
      severity: "info",
    });
  }
  const deadlines = businessDeadlines(workspaceId, today, 45);
  for (const deadline of deadlines.slice(0, 3)) {
    const days = Math.round(
      (Date.parse(`${deadline.date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000,
    );
    tasks.push({
      key: `business:deadline:${deadline.kind}:${deadline.date}`,
      title: deadline.label,
      due: deadline.date,
      href: "/business",
      severity: days < 0 ? "overdue" : days <= 7 ? "soon" : "info",
    });
  }
  return tasks;
}

/** One accountant package: rows, VAT summary, reserve and a document manifest. */
export function accountantPackage(workspaceId: number, from: string, to: string) {
  const profile = getBusinessProfile(workspaceId);
  const report = getBusinessReport(workspaceId, from, to);
  const vat = estimateVat(workspaceId, { from, to });
  const reserve = roundCents(report.net * (profile.taxReservePct / 100));
  return {
    from,
    to,
    profile,
    report,
    vat,
    reserve,
    documents: documentManifest(workspaceId, from, to),
    generatedAt: new Date().toISOString(),
    note: "Prepared for an accountant. Not a filing, an invoice or tax advice.",
  };
}

function documentManifest(workspaceId: number, from: string, to: string) {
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
  return inbox.map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    status: row.status,
    createdAt: row.createdAt,
  }));
}
