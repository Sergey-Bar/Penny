import { israelToday, monthKey } from "@/lib/dates";
import { isISODate } from "@/lib/finance-period";
import { toCsv } from "@/lib/csv";

export function businessRange(url: URL, today = israelToday()): { from: string; to: string } {
  const rawFrom = url.searchParams.get("from");
  const rawTo = url.searchParams.get("to");
  const fallbackFrom = `${monthKey(today, -11)}-01`;
  const from = isISODate(rawFrom) ? rawFrom : fallbackFrom;
  const to = isISODate(rawTo) ? rawTo : today;
  return from <= to ? { from, to } : { from: to, to: from };
}

export interface BusinessReportCsvInput {
  rows: {
    date: string;
    description: string;
    account: string;
    category: string;
    kind: string;
    charged: number;
    business: number;
    pct: number;
  }[];
  expenses: number;
  income: number;
}

export function businessReportCsv(report: BusinessReportCsvInput): string {
  return toCsv([
    ["תאריך", "תיאור", "חשבון", "קטגוריה", "סכום שחויב", "חלק עסקי", "אחוז עסקי"],
    ...report.rows.map((r) => [
      r.date,
      r.description,
      r.account,
      r.category,
      r.charged,
      r.business,
      r.pct,
    ]),
    [],
    ['סה"כ', "", "", "", "", report.expenses - report.income, ""],
  ]);
}

export interface AccountantCsvInput {
  from: string;
  to: string;
  reserve: number;
  note: string;
  report: BusinessReportCsvInput;
  vat: {
    from: string;
    to: string;
    rate: number;
    source: { year: number; checkedAt: string };
    output: { net: number; vat: number };
    input: { net: number; vat: number };
    payable: number;
    carryForward: number;
  };
  documents: { id: number; name: string; kind: string; status: string; createdAt: string }[];
}

export function accountantPackageCsv(pkg: AccountantCsvInput): string {
  const rows: (string | number | null)[][] = [
    ["Business rows"],
    ["date", "description", "account", "category", "kind", "charged", "business", "pct"],
    ...pkg.report.rows.map((row) => [
      row.date,
      row.description,
      row.account,
      row.category,
      row.kind,
      row.charged,
      row.business,
      row.pct,
    ]),
    [],
    ["VAT summary"],
    ["period from", pkg.vat.from],
    ["period to", pkg.vat.to],
    ["rate", pkg.vat.rate],
    ["rate year", pkg.vat.source.year],
    ["checked at", pkg.vat.source.checkedAt],
    ["output net", pkg.vat.output.net],
    ["output VAT", pkg.vat.output.vat],
    ["input net", pkg.vat.input.net],
    ["input VAT", pkg.vat.input.vat],
    ["payable", pkg.vat.payable],
    ["carry forward", pkg.vat.carryForward],
    ["tax reserve", pkg.reserve],
    [],
    ["Document manifest"],
    ["id", "name", "kind", "status", "created at"],
    ...pkg.documents.map((doc) => [doc.id, doc.name, doc.kind, doc.status, doc.createdAt]),
    [],
    [pkg.note],
  ];
  return toCsv(rows);
}
