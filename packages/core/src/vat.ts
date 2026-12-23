import { utcDay } from "./dates";

export type VatFrequency = "monthly" | "bi_monthly";

export interface VatLine {
  net: number;
  vat: number;
  gross: number;
}

export interface VatBusinessProfile {
  vatRegistered: boolean;
  vatFrequency: VatFrequency;
  pricesIncludeVat: boolean;
}

export interface VatBusinessRow {
  category: string;
  business: number;
  kind: "expense" | "income";
}

export interface VatBusinessReport {
  rows: VatBusinessRow[];
  income: number;
}

export interface VatTaxPack {
  year: number;
  checkedAt: string;
  status: "current" | "stale";
  vatRate: number;
  vatDueDay: number;
  sources: { url: string }[];
  taxDeadlines: { date: string; label: string; kind: "vat" | "tax" | "ni" | "other" }[];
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
  patur: {
    year: number;
    ceiling: number | null;
    turnover: number;
    overCeiling: boolean;
    source: { url: string; checkedAt: string };
  } | null;
}

export interface VatDeadline {
  date: string;
  label: string;
  kind: "vat" | "tax" | "ni" | "other";
  source: string;
  year: number;
  checkedAt: string;
  status: "current" | "stale";
}

export interface VatTask {
  key: string;
  title: string;
  due: string | null;
  href: string;
  severity: "info" | "soon" | "overdue";
}

/** Osek patur annual turnover ceiling, from the official 2026 publication. */
export const PATUR_CEILING: Record<number, number> = { 2026: 122_833 };
export const PATUR_SOURCE = {
  url: "https://www.gov.il/he/service/request-open-exempt-dealer-via-internet",
  checkedAt: "2026-12-08",
};

export function roundCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const cents = Math.round(Number((Math.abs(value) * 100).toPrecision(12)));
  if (cents === 0) return 0;
  return (value < 0 ? -1 : 1) * (cents / 100);
}

/** VAT is extracted from an inclusive amount, or added to an exclusive one. Sign is preserved. */
export function amountWithVat(amount: number, rate: number, inclusive: boolean): VatLine {
  const sign = amount < 0 ? -1 : 1;
  const signed = (value: number) => {
    const rounded = roundCents(value);
    return rounded === 0 ? 0 : sign * rounded;
  };
  const grossAmount = Math.abs(amount);
  if (inclusive) {
    const net = grossAmount / (1 + rate);
    return {
      net: signed(net),
      vat: signed(grossAmount - net),
      gross: signed(grossAmount),
    };
  }
  const vat = grossAmount * rate;
  return {
    net: signed(grossAmount),
    vat: signed(vat),
    gross: signed(grossAmount + vat),
  };
}

function sumLines(
  rows: VatBusinessRow[],
  kind: "expense" | "income",
  rate: number,
  inclusive: boolean,
  include: (row: VatBusinessRow) => boolean = () => true,
): VatLine {
  // Sum signed shares: a refund reverses part of its category instead of increasing it. Expenses
  // are stored negative, so negate their total to get the VAT-line sign (refunds can flip it).
  const total = rows
    .filter((row) => row.kind === kind && include(row))
    .reduce((sum, row) => sum + row.business, 0);
  return amountWithVat(kind === "income" ? total : -total, rate, inclusive);
}

export function currentVatPeriod(
  profile: VatBusinessProfile,
  today: string,
): { year: number; from: string; to: string } {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (profile.vatFrequency === "monthly") {
    const start = `${year}-${String(month).padStart(2, "0")}-01`;
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return { year, from: start, to: `${year}-${String(month).padStart(2, "0")}-${last}` };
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

export function buildVatEstimate(input: {
  profile: VatBusinessProfile;
  report: VatBusinessReport;
  ytd: VatBusinessReport;
  from: string;
  to: string;
  year: number;
  pack: VatTaxPack;
  deductible: ReadonlySet<string>;
}): VatEstimate {
  const { profile, report, ytd, from, to, year, pack, deductible } = input;
  const ceiling = PATUR_CEILING[year] ?? null;
  const turnover = roundCents(Math.max(0, ytd.income));
  const patur = {
    year,
    ceiling,
    turnover,
    overCeiling: ceiling != null && turnover > ceiling,
    source: PATUR_SOURCE,
  };
  const empty: VatLine = { net: 0, vat: 0, gross: 0 };
  const base = {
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
  };
  // An osek patur does not charge VAT and cannot claim input VAT.
  if (!profile.vatRegistered) {
    return {
      ...base,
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
  const output = sumLines(report.rows, "income", pack.vatRate, profile.pricesIncludeVat);
  const inputLine = sumLines(
    report.rows,
    "expense",
    pack.vatRate,
    profile.pricesIncludeVat,
    (row) => row.category !== "" && deductible.has(row.category.toLowerCase()),
  );
  return {
    ...base,
    output,
    input: inputLine,
    payable: roundCents(Math.max(0, output.vat - inputLine.vat)),
    carryForward: roundCents(Math.max(0, inputLine.vat - output.vat)),
    note: "An estimate from the business share of tagged transactions. It is not a VAT report and nothing is filed.",
    patur,
  };
}

const nextMonth = (year: number, month1: number): { year: number; month1: number } =>
  month1 === 12 ? { year: year + 1, month1: 1 } : { year, month1: month1 + 1 };

function monthDate(year: number, month: number, day: number): string {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/** Due dates for one VAT year; includes the January date of the following year. */
export function vatDueDates(year: number, frequency: VatFrequency, dueDay = 15): string[] {
  const dates: string[] = [];
  if (frequency === "monthly") {
    for (let month = 1; month <= 12; month++) {
      const next = nextMonth(year, month);
      dates.push(monthDate(next.year, next.month1, dueDay));
    }
    return dates;
  }
  for (let month = 1; month <= 12; month += 2) {
    const next = nextMonth(year, month + 1);
    dates.push(monthDate(next.year, next.month1, dueDay));
  }
  return dates;
}

export function businessDeadlinesFrom(
  profile: VatBusinessProfile & { vatRegistered: boolean },
  pack: VatTaxPack,
  today: string,
  horizonDays: number,
): VatDeadline[] {
  const year = Number(today.slice(0, 4));
  const horizon = new Date(`${today}T12:00:00Z`);
  horizon.setUTCDate(horizon.getUTCDate() + horizonDays);
  const limit = utcDay(horizon);
  const deadline = (
    date: string,
    label: string,
    kind: "vat" | "tax" | "ni" | "other",
  ): VatDeadline => ({
    date,
    label,
    kind,
    source: pack.sources[0]?.url ?? "tax-pack",
    year: pack.year,
    checkedAt: pack.checkedAt,
    status: pack.status,
  });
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

export function businessTasksFrom(
  profile: { vatRegistered: boolean },
  deadlines: VatDeadline[],
  today: string,
): VatTask[] {
  const tasks: VatTask[] = [];
  if (!profile.vatRegistered) {
    tasks.push({
      key: "business:profile",
      title: "Set whether the business is VAT registered",
      due: null,
      href: "/business",
      severity: "info",
    });
  }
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

export const ACCOUNTANT_PACKAGE_NOTE =
  "Prepared for an accountant. Not a filing, an invoice or tax advice.";

export function accountantReserve(net: number, taxReservePct: number): number {
  return roundCents(net * (taxReservePct / 100));
}
