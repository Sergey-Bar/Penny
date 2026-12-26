/**
 * Import presets for people switching from another finance app.
 *
 * Each preset is a column map, not a parser fork: the same generic CSV engine reads the file and
 * the preset tells it which column is the date, the description, the amount and the category. A
 * remembered category mapping survives a second import, and the dry-run counts new, duplicate,
 * skipped and unmapped rows before anything is written.
 */
import { parseCsv } from "@/lib/csv";
import { isISODate } from "@/lib/finance-period";
import type { ImportMapping } from "./types";

export type AppSourceId =
  "ynab" | "wallet" | "actual" | "firefly" | "israeli-template" | "scraper-csv";

export interface AppImportPreset {
  id: AppSourceId;
  /** The file format the user picks; never a competitor name in the product copy. */
  label: string;
  kind: "app";
  dateOrder: "dmy" | "mdy" | "ymd";
  signConvention: "negativeExpense" | "inflowOutflow";
  columns: {
    date: string[];
    description: string[];
    amount: string[];
    category?: string[];
    memo?: string[];
    account?: string[];
    outflow?: string[];
    inflow?: string[];
  };
}

export const APP_IMPORT_PRESETS: AppImportPreset[] = [
  {
    id: "ynab",
    label: "Register CSV",
    kind: "app",
    dateOrder: "mdy",
    signConvention: "inflowOutflow",
    columns: {
      date: ["Date"],
      description: ["Payee", "Memo"],
      amount: ["Amount"],
      category: ["Category"],
      memo: ["Memo"],
      account: ["Account"],
      outflow: ["Outflow"],
      inflow: ["Inflow"],
    },
  },
  {
    id: "wallet",
    label: "Wallet CSV",
    kind: "app",
    dateOrder: "dmy",
    signConvention: "negativeExpense",
    columns: {
      date: ["Date", "תאריך"],
      description: ["Note", "Category", "הערה"],
      amount: ["Amount", "סכום"],
      category: ["Category", "קטגוריה"],
      memo: ["Note"],
      account: ["Account", "חשבון"],
    },
  },
  {
    id: "actual",
    label: "Actual Budget CSV",
    kind: "app",
    dateOrder: "ymd",
    signConvention: "negativeExpense",
    columns: {
      date: ["Date"],
      description: ["Payee", "Notes"],
      amount: ["Amount"],
      category: ["Category"],
      memo: ["Notes"],
      account: ["Account"],
    },
  },
  {
    id: "firefly",
    label: "Firefly III CSV",
    kind: "app",
    dateOrder: "ymd",
    signConvention: "negativeExpense",
    columns: {
      date: ["date", "Date"],
      description: ["description", "Description"],
      amount: ["amount", "Amount"],
      category: ["category", "Category"],
      account: ["source_name", "Source account"],
    },
  },
  {
    id: "israeli-template",
    label: "Household Excel template",
    kind: "app",
    dateOrder: "dmy",
    signConvention: "negativeExpense",
    columns: {
      date: ["תאריך", "Date"],
      description: ["תיאור", "Description"],
      amount: ["סכום", "Amount"],
      category: ["קטגוריה", "Category"],
      memo: ["הערה", "Note"],
      account: ["חשבון", "Account"],
    },
  },
  {
    // CSV or JSON exported by a local Israeli bank scraper app. The columns are the standard
    // scraped-transaction fields; the file format the user picks carries no product name.
    id: "scraper-csv",
    label: "Bank scraper export (CSV or JSON)",
    kind: "app",
    dateOrder: "ymd",
    signConvention: "negativeExpense",
    columns: {
      date: ["date", "Date"],
      description: ["description", "Description"],
      amount: ["chargedAmount", "originalAmount", "Amount"],
      category: ["category", "Category"],
      memo: ["memo", "Memo", "notes", "Notes"],
      account: ["accountNumber", "Account"],
    },
  },
];

export function appPreset(id: string): AppImportPreset | null {
  return APP_IMPORT_PRESETS.find((preset) => preset.id === id) ?? null;
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/["']/g, "");
}

/** Find the actual header for one field, matching the preset's aliases case-insensitively. */
export function resolveColumns(preset: AppImportPreset, header: string[]): Record<string, number> {
  const normalized = header.map(normalizeHeader);
  const out: Record<string, number> = {};
  for (const [field, aliases] of Object.entries(preset.columns)) {
    if (!aliases) continue;
    const index = normalized.findIndex((cell) =>
      aliases.some((alias) => normalizeHeader(alias) === cell),
    );
    if (index >= 0) out[field] = index;
  }
  return out;
}

/**
 * Build the full parser mapping for an app export: the columns it found, its date order and its
 * sign convention. A preset that separates outflow and inflow uses the explicit convention.
 */
export function appPresetMapping(
  preset: AppImportPreset,
  header: string[],
  base: ImportMapping,
): {
  mapping: ImportMapping;
  dateOrder: AppImportPreset["dateOrder"];
  signConvention: "explicit" | "bankSigned";
} {
  const found = resolveColumns(preset, header);
  const mapping = { ...base };
  for (const key of ["date", "description", "amount", "memo"] as const) {
    if (found[key] != null) mapping[key] = found[key];
  }
  if (found.category != null) mapping.categoryRaw = found.category;
  if (found.account != null) mapping.accountRaw = found.account;
  if (found.outflow != null) mapping.debit = found.outflow;
  if (found.inflow != null) mapping.credit = found.inflow;
  return {
    mapping,
    dateOrder: preset.dateOrder,
    signConvention: found.outflow != null || found.inflow != null ? "explicit" : "bankSigned",
  };
}

export interface AppImportRow {
  date: string;
  description: string;
  /** Signed in the app's own convention: positive is income, negative is spending. */
  amount: number;
  category: string | null;
  memo: string | null;
  account: string | null;
}

const parseNumber = (value: string): number | null => {
  let cleaned = value.trim().replace(/[₪$€£\s]/g, "");
  let negative = false;
  if (/^\(.*\)$/.test(cleaned)) {
    negative = true;
    cleaned = cleaned.slice(1, -1);
  }
  if (cleaned.startsWith("-")) {
    negative = true;
    cleaned = cleaned.slice(1);
  } else if (cleaned.startsWith("+")) {
    cleaned = cleaned.slice(1);
  }
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;
  if (lastComma >= 0 && lastDot >= 0) {
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (lastComma >= 0) {
    const tail = cleaned.slice(lastComma + 1);
    normalized =
      cleaned.indexOf(",") === lastComma && /^\d{1,2}$/.test(tail)
        ? cleaned.replace(",", ".")
        : cleaned.replace(/,/g, "");
  }
  if (!normalized) return null;
  const number = Number(normalized);
  if (!Number.isFinite(number)) return null;
  return negative ? -Math.abs(number) : number;
};

function normalizeDate(value: string, order: AppImportPreset["dateOrder"]): string | null {
  const trimmed = value.trim();
  // Scraper exports often carry a full ISO timestamp; the first ten characters are the day.
  const isoStamp = /^(\d{4}-\d{2}-\d{2})[T ]\d{2}:\d{2}/.exec(trimmed);
  if (isoStamp) return isISODate(isoStamp[1]) ? isoStamp[1] : null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return isISODate(trimmed) ? trimmed : null;
  const parts = /^(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})$/.exec(trimmed);
  if (!parts) return null;
  const [, a, b, c] = parts;
  let year: string;
  let month: number;
  let day: number;
  if (order === "ymd") {
    year = a;
    month = Number(b);
    day = Number(c);
  } else if (order === "mdy") {
    month = Number(a);
    day = Number(b);
    year = c;
  } else {
    day = Number(a);
    month = Number(b);
    year = c;
  }
  if (year.length === 2) year = `20${year}`;
  if (year.length !== 4 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isISODate(iso) ? iso : null;
}

/** Read the CSV rows using the preset's columns; a row with no date or amount is skipped. */
export function readAppCsv(
  textCsv: string,
  preset: AppImportPreset,
): { rows: AppImportRow[]; skipped: number; unmapped: number } {
  const lines = parseCsv(textCsv);
  if (lines.length < 2) return { rows: [], skipped: 0, unmapped: 0 };
  const header = lines[0].map((cell) => cell.trim());
  const columns = resolveColumns(preset, header);
  const rows: AppImportRow[] = [];
  let skipped = 0;
  let unmapped = 0;
  for (const cells of lines.slice(1)) {
    const date =
      columns.date != null ? normalizeDate(cells[columns.date] ?? "", preset.dateOrder) : null;
    let amount = columns.amount != null ? parseNumber(cells[columns.amount] ?? "") : null;
    if (amount == null && (columns.outflow != null || columns.inflow != null)) {
      const outflow = columns.outflow != null ? parseNumber(cells[columns.outflow] ?? "") : null;
      const inflow = columns.inflow != null ? parseNumber(cells[columns.inflow] ?? "") : null;
      if (inflow != null && inflow !== 0) amount = Math.abs(inflow);
      else if (outflow != null && outflow !== 0) amount = -Math.abs(outflow);
    }
    if (!date || amount == null) {
      skipped++;
      continue;
    }
    const category =
      columns.category != null ? (cells[columns.category] ?? "").trim() || null : null;
    if (category == null) unmapped++;
    rows.push({
      date,
      description:
        columns.description != null ? (cells[columns.description] ?? "").trim().slice(0, 200) : "",
      amount,
      category,
      memo: columns.memo != null ? (cells[columns.memo] ?? "").trim() || null : null,
      account: columns.account != null ? (cells[columns.account] ?? "").trim() || null : null,
    });
  }
  return { rows, skipped, unmapped };
}

export interface CategoryMapping {
  source: AppSourceId;
  /** The app's category text to Penny's category name. */
  map: Record<string, string>;
  updatedAt: string;
}

/** Remember a mapping per source. An empty target removes the mapping. */
export function rememberCategoryMapping(
  current: CategoryMapping | null,
  source: AppSourceId,
  updates: Record<string, string>,
  at: string,
): CategoryMapping {
  const entries = new Map(Object.entries(current?.map ?? {}));
  for (const [from, to] of Object.entries(updates)) {
    const key = from.trim();
    if (!key) continue;
    if (to.trim()) entries.set(key, to.trim());
    else entries.delete(key);
  }
  return { source, map: Object.fromEntries(entries), updatedAt: at };
}

/** Apply the remembered mapping; an unmapped category stays as the app wrote it. */
export function applyCategoryMapping(
  rows: AppImportRow[],
  mapping: CategoryMapping | null,
): (AppImportRow & { mappedCategory: string | null; unmapped: boolean })[] {
  return rows.map((row) => {
    const mapped =
      row.category && mapping && Object.hasOwn(mapping.map, row.category)
        ? mapping.map[row.category]
        : null;
    return { ...row, mappedCategory: mapped ?? row.category, unmapped: !mapped && !row.category };
  });
}

export interface DryRunCounts {
  new: number;
  duplicate: number;
  skipped: number;
  unmapped: number;
}

/** Count the rows before writing: a re-import of the same file adds zero new rows. */
export function dryRunCounts(
  rows: AppImportRow[],
  existing: Set<string>,
  skipped = 0,
  mapping: CategoryMapping | null = null,
): DryRunCounts {
  const withMapping = applyCategoryMapping(rows, mapping);
  return {
    new: withMapping.filter((row) => !existing.has(fingerprint(row))).length,
    duplicate: withMapping.filter((row) => existing.has(fingerprint(row))).length,
    skipped,
    unmapped: withMapping.filter((row) => row.unmapped).length,
  };
}

/** The identity used to dedupe an app import. */
export function fingerprint(row: Pick<AppImportRow, "date" | "amount" | "description">): string {
  return [
    row.date,
    row.amount.toFixed(2),
    row.description.trim().replace(/\s+/g, " ").toLowerCase(),
  ].join("|");
}
