/**
 * The official pension clearing-house report, as a structured CSV or JSON the user can download
 * and upload. The parser maps every product into the same `PensionReport` shape the agent report
 * uses, so the existing import, snapshot, asset and insurance pipelines apply unchanged.
 *
 * Pure functions only: no I/O, no network, no OCR. A scanned PDF is explicitly out of scope.
 */
import {
  isReportDate,
  type PensionProduct,
  type PensionReport,
  type PensionTrack,
} from "./pension-report";

export type ClearingProductKind = "pension" | "provident" | "study_fund" | "manager_insurance";

export interface ClearingSummary {
  asOf: string;
  source: string;
  totalSavings: number;
  byKind: Record<ClearingProductKind, number>;
  depositFee: number | null;
  balanceFee: number | null;
  tracks: string[];
  products: number;
}

const MAX_PRODUCTS = 200;
const MAX_AMOUNT = 1e10;
const round2 = (n: number) => Math.round(n * 100) / 100;
const text = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

const KIND_ALIASES: Record<ClearingProductKind, string[]> = {
  pension: [
    "pension",
    "pension_fund",
    "keren_pensia",
    "קרן פנסיה",
    "פנסיה",
    "קרן פנסיה חדשה",
    "קרן פנסיה מקיפה",
    "קרן פנסיה כללית",
  ],
  provident: [
    "provident",
    "provident_fund",
    "kupat_gemel",
    "gemel",
    "קופת גמל",
    "גמל",
    "קופת גמל להשקעה",
    "קופת גמל לתגמולים",
  ],
  study_fund: ["study_fund", "keren_hishtalmut", "hishtalmut", "קרן השתלמות", "השתלמות"],
  manager_insurance: [
    "manager_insurance",
    "managers_insurance",
    "ביטוח מנהלים",
    "פוליסת ביטוח מנהלים",
  ],
};

const normalize = (value: string) =>
  value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/["'״׳]/g, "")
    .replace(/[_\-\s]+/g, " ")
    .trim();

/** Map an English or Hebrew product label to the four clearing-house product kinds. */
export function clearingKind(value: unknown): ClearingProductKind | null {
  const raw = text(value, 80);
  if (!raw) return null;
  const key = normalize(raw);
  for (const [kind, aliases] of Object.entries(KIND_ALIASES) as [ClearingProductKind, string[]][]) {
    if (aliases.some((alias) => normalize(alias) === key)) return kind;
  }
  // A longer label such as "קרן פנסיה מקיפה - מסלול כללי" still names one kind.
  for (const [kind, aliases] of Object.entries(KIND_ALIASES) as [ClearingProductKind, string[]][]) {
    if (aliases.some((alias) => key.includes(normalize(alias)))) return kind;
  }
  return null;
}

function num(value: unknown): number | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0 || value >= MAX_AMOUNT) return undefined;
    return value;
  }
  const raw = String(value).replace(/[,\s₪%]/g, "");
  if (raw === "") return null;
  const cleaned = Number(raw);
  if (!Number.isFinite(cleaned) || cleaned < 0 || cleaned >= MAX_AMOUNT) return undefined;
  return cleaned;
}

function parseTracks(value: unknown): PensionTrack[] {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => {
      if (typeof entry === "string") {
        const name = text(entry, 80);
        return name ? [{ name, share: null, balance: null, returns: [] }] : [];
      }
      if (!entry || typeof entry !== "object") return [];
      const row = entry as Record<string, unknown>;
      const name = text(row.name ?? row.track, 80);
      if (!name) return [];
      return [
        {
          name,
          share: num(row.share) ?? null,
          balance: num(row.balance) ?? null,
          returns: [],
        },
      ];
    });
  }
  const raw = text(value, 500);
  if (!raw) return [];
  return raw
    .split(/[;|]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 20)
    .map((name) => ({ name: name.slice(0, 80), share: null, balance: null, returns: [] }));
}

/** A clearing-house row before it is checked as a whole report. */
interface ParsedRow {
  kind: ClearingProductKind | null;
  provider: string | null;
  policyNumber: string | null;
  name: string | null;
  balance: number | null;
  asOf: string | null;
  member: string | null;
  source: string | null;
  year: number | null;
  depositFee: number | null;
  balanceFee: number | null;
  tracks: PensionTrack[];
}

function rowFrom(input: Record<string, unknown>): ParsedRow {
  const lower = new Map<string, unknown>();
  for (const [key, value] of Object.entries(input)) lower.set(normalize(key), value);
  const pick = (...names: string[]) => {
    for (const name of names) {
      const value = lower.get(normalize(name));
      if (value !== undefined && value !== null && value !== "") return value;
    }
    return undefined;
  };
  const rawYear = num(pick("year", "שנה"));
  return {
    kind: clearingKind(pick("type", "product_type", "kind", "סוג", "סוג מוצר")),
    provider: text(pick("provider", "company", "manager", "ספק", "חברה", "גוף מנהל"), 120),
    policyNumber: text(pick("policy_number", "policy", "מספר פוליסה", "פוליסה"), 40),
    name: text(pick("name", "product_name", "שם", "שם מוצר"), 120),
    balance: num(pick("balance", "value", "יתרה", "ערך")) ?? null,
    asOf: text(pick("as_of", "asof", "date", "תאריך", "תאריך עדכון"), 10),
    member: text(pick("member", "owner", "שם עמית", "עמית"), 80),
    source: text(pick("source", "מקור"), 80),
    year: rawYear != null && rawYear > 1900 && rawYear < 2200 ? Math.round(rawYear) : null,
    depositFee: num(pick("deposit_fee", "fee_deposit", "דמי הפקדה")) ?? null,
    balanceFee: num(pick("balance_fee", "fee_balance", "דמי ניהול")) ?? null,
    tracks: parseTracks(pick("tracks", "track", "מסלולים", "מסלול")),
  };
}

function fail(errors: string[]): string {
  return `clearing house report: ${errors.slice(0, 4).join("; ")}`;
}

/** Parse the clearing-house JSON: either an array of rows or `{ products: [...] }`. */
export function parseClearingHouseJson(input: unknown): PensionReport | string {
  if (!input || typeof input !== "object") return "clearing house report: expected a JSON object";
  if (Array.isArray(input)) {
    if (input.some((row) => !row || typeof row !== "object" || Array.isArray(row)))
      return "clearing house report: every product must be an object";
    return buildReport(input as Record<string, unknown>[], {});
  }
  const body = input as Record<string, unknown>;
  const rows = body.products ?? body.rows ?? body.policies;
  if (!Array.isArray(rows)) return "clearing house report: missing products";
  if (rows.some((row) => !row || typeof row !== "object" || Array.isArray(row)))
    return "clearing house report: every product must be an object";
  return buildReport(rows as Record<string, unknown>[], body);
}

/** Parse the clearing-house CSV. Header names are matched in English and Hebrew. */
export function parseClearingHouseCsv(textCsv: string): PensionReport | string {
  const lines = textCsv
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return "clearing house report: expected a header and at least one product";
  const header = splitCsvLine(lines[0]).map((cell) => cell.trim());
  if (header.length < 3) return "clearing house report: missing columns";
  const rows: Record<string, unknown>[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    if (cells.every((cell) => !cell.trim())) continue;
    const row: Record<string, unknown> = {};
    header.forEach((key, index) => {
      row[key] = cells[index]?.trim() ?? "";
    });
    rows.push(row);
  }
  return buildReport(rows, {});
}

/** RFC 4180-style splitting with quoted cells and doubled quotes. */
export function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') {
      if (cell.trim() === "") {
        cell = "";
        quoted = true;
      } else cell += ch;
    } else if (ch === ",") {
      cells.push(cell);
      cell = "";
    } else cell += ch;
  }
  cells.push(cell);
  return cells;
}

function buildReport(
  rawRows: Record<string, unknown>[],
  meta: Record<string, unknown>,
): PensionReport | string {
  if (rawRows.length === 0) return "clearing house report: at least one product row is required";
  if (rawRows.length > MAX_PRODUCTS)
    return `clearing house report: more than ${MAX_PRODUCTS} products`;
  const rows = rawRows.map(rowFrom);
  const errors: string[] = [];
  const dates = new Set<string>();
  rows.forEach((row, index) => {
    const line = index + 2;
    if (!row.kind) errors.push(`row ${line}: unknown product type`);
    if (!row.provider) errors.push(`row ${line}: missing provider`);
    if (!row.policyNumber) errors.push(`row ${line}: missing policy number`);
    if (row.balance == null || !Number.isFinite(row.balance))
      errors.push(`row ${line}: balance is not a number`);
    if (!isReportDate(row.asOf)) errors.push(`row ${line}: as-of date must be YYYY-MM-DD`);
    else dates.add(row.asOf);
    if (row.depositFee != null && row.depositFee > 100)
      errors.push(`row ${line}: deposit fee is a percent`);
    if (row.balanceFee != null && row.balanceFee > 100)
      errors.push(`row ${line}: balance fee is a percent`);
  });
  if (dates.size > 1) errors.push("rows carry different as-of dates; check the extraction");
  if (errors.length > 0) return fail(errors);

  const asOf = [...dates][0];
  const member = text(meta.member, 80) ?? rows.find((row) => row.member)?.member ?? "";
  const source =
    text(meta.source, 80) ?? rows.find((row) => row.source)?.source ?? "Clearing house";
  const totalFromFile = num(meta.totalSavings ?? meta.total ?? meta["סך הכל"]);
  const totalSavings = round2(rows.reduce((sum, row) => sum + (row.balance ?? 0), 0));
  if (totalFromFile != null && totalFromFile !== undefined) {
    const declared = round2(totalFromFile);
    if (Math.abs(declared - totalSavings) > 0.01) {
      return `clearing house report: total ${declared} does not match the product sum ${totalSavings}; check the extraction`;
    }
  }

  const products: PensionProduct[] = rows.map((row) => {
    const kind = row.kind as ClearingProductKind;
    const reportType =
      kind === "study_fund" ? "keren_hishtalmut" : kind === "provident" ? "kupat_gemel" : "pension";
    return {
      type: reportType,
      clearingKind: kind,
      name: row.name ?? `${kindLabel(kind)} · ${row.provider}`,
      provider: row.provider as string,
      policyNumber: row.policyNumber as string,
      balance: row.balance as number,
      feeDeposit: row.depositFee,
      feeBalance: row.balanceFee,
      employer: null,
      status: "active",
      joinDate: null,
      lastDeposit: null,
      liquidityDate: null,
      regularDeposit: null,
      insuredSalary: null,
      expectedAnnuity: null,
      expectedAnnuityWithDeposits: null,
      agentOfRecord: null,
      tracks: row.tracks,
      components: null,
      coverages: [],
      coverageCost: null,
    };
  });

  const year = rows.find((row) => row.year)?.year ?? Number(asOf.slice(0, 4));
  return {
    asOf,
    member,
    source,
    file: null,
    issuedAt: null,
    agent: null,
    totalSavings,
    summary: {
      clearingHouse: true,
      year,
      kinds: countKinds(rows),
    },
    products,
    insurance: [],
  };
}

function kindLabel(kind: ClearingProductKind): string {
  switch (kind) {
    case "pension":
      return "Pension";
    case "provident":
      return "Provident fund";
    case "study_fund":
      return "Study fund";
    case "manager_insurance":
      return "Managers insurance";
  }
}

function countKinds(rows: ParsedRow[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    if (!row.kind) continue;
    counts[row.kind] = (counts[row.kind] ?? 0) + 1;
  }
  return counts;
}

/** Totals and fee summary shown after a clearing-house import. */
export function clearingSummary(report: PensionReport): ClearingSummary {
  const byKind: Record<ClearingProductKind, number> = {
    pension: 0,
    provident: 0,
    study_fund: 0,
    manager_insurance: 0,
  };
  const tracks = new Set<string>();
  for (const product of report.products) {
    const kind: ClearingProductKind =
      product.clearingKind ??
      (product.type === "keren_hishtalmut"
        ? "study_fund"
        : product.type === "kupat_gemel"
          ? "provident"
          : "pension");
    byKind[kind] = round2(byKind[kind] + product.balance);
    for (const track of product.tracks) {
      if (track.name) tracks.add(track.name);
    }
  }
  const average = (values: (number | null)[]) => {
    const present = values.filter((value): value is number => value != null);
    return present.length
      ? round2(present.reduce((sum, value) => sum + value, 0) / present.length)
      : null;
  };
  return {
    asOf: report.asOf,
    source: report.source,
    totalSavings: round2(report.totalSavings),
    byKind,
    depositFee: average(report.products.map((product) => product.feeDeposit)),
    balanceFee: average(report.products.map((product) => product.feeBalance)),
    tracks: [...tracks].sort(),
    products: report.products.length,
  };
}

export interface ClearingDuplicate {
  key: string;
  provider: string;
  policyNumber: string;
  kind: string;
  count: number;
}

/** A report type and a clearing-house kind name the same product. */
function canonicalType(type: string): string {
  switch (normalize(type)) {
    case "keren hishtalmut":
    case "study fund":
      return "study fund";
    case "kupat gemel":
    case "provident":
    case "provident fund":
      return "provident";
    default:
      return normalize(type);
  }
}

/** Normalized identity used to refuse a second copy of the same product. */
export function clearingIdentity(product: {
  provider: string;
  policyNumber: string;
  type: string;
}): string {
  return [
    normalize(product.provider),
    normalize(product.policyNumber),
    canonicalType(product.type),
  ].join("|");
}

/** Duplicate products inside one report, or against products already imported. */
export function clearingDuplicates(
  incoming: PensionReport["products"],
  existing: { provider: string | null; policyNumber: string | null; type: string }[] = [],
): ClearingDuplicate[] {
  const seen = new Map<string, ClearingDuplicate>();
  const count = (product: {
    provider: string | null;
    policyNumber: string | null;
    type: string;
  }) => {
    const provider = product.provider ?? "";
    const policyNumber = product.policyNumber ?? "";
    if (!provider || !policyNumber) return;
    const key = clearingIdentity({ provider, policyNumber, type: product.type });
    const found = seen.get(key);
    if (found) found.count++;
    else
      seen.set(key, {
        key,
        provider,
        policyNumber,
        kind: product.type,
        count: 1,
      });
  };
  for (const product of existing) count(product);
  for (const product of incoming) count(product);
  return [...seen.values()].filter((entry) => entry.count > 1);
}

/** Mask a policy number everywhere it is displayed or exported: only the last four digits stay. */
export function maskPolicyNumber(value: string | null | undefined): string | null {
  if (!value) return null;
  const compact = value.replace(/\s+/g, "");
  if (compact.length <= 4) return compact;
  return `····${compact.slice(-4)}`;
}
