/**
 * Har HaBituach (the official insurance registry) policy export parser.
 *
 * The registry lets a person download every policy in their name. The file is mapped to Penny's
 * insurance list: insurer, cover type, masked policy number, premium and dates. A second import
 * updates the matched policy and never duplicates it. Policy numbers are stored and displayed
 * masked to the last four digits; the full number is never exported.
 */
import { isCalendarDate } from "./dates";
import { POLICY_KINDS, type InsurancePolicy } from "./types";
import { splitCsvLine } from "./pension-clearing";
import { readXlsxWorkbook } from "./xlsx";

export const HAR_HABITUACH_REGISTRY_URL = "https://harb.cma.gov.il/";

type RegistryPolicyKind = (typeof POLICY_KINDS)[number];

export interface RegistryPolicy {
  insurer: string;
  kind: RegistryPolicyKind;
  /** Raw policy number, masked before it is stored or returned. */
  policyNumber: string;
  maskedPolicyNumber: string;
  /** Monthly premium in ILS. */
  premium: number;
  startDate: string | null;
  endDate: string | null;
  insured: string | null;
  coverage: number | null;
}

const KIND_ALIASES: Record<RegistryPolicyKind, string[]> = {
  health: ["health", "ביטוח בריאות", "בריאות", "שירותי בריאות"],
  shaban: ["shaban", 'שב"ן', "שבן", "ניתוחים"],
  life: ["life", "ביטוח חיים", "חיים", "ריסק"],
  mortgage_life: ["mortgage life", "ביטוח חיים למשכנתא", "חיים למשכנתא"],
  disability: ["disability", "אובדן כושר עבודה", "כושר עבודה"],
  long_term_care: ["long term care", "סיעוד", "ביטוח סיעודי"],
  home: ["home", "דירה", "מבנה", "ביטוח דירה"],
  car: ["car", "רכב", "ביטוח רכב", "חובה"],
  travel: ["travel", "נסיעות", "ביטוח נסיעות"],
  other: ["other", "אחר", "כללי"],
};

const round2 = (value: number) => Math.round(value * 100) / 100;
const text = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

/** Mask a policy number to the last four digits everywhere it is shown or exported. */
function maskRegistryPolicyNumber(value: string | null | undefined): string | null {
  if (!value) return null;
  const compact = value.replace(/\s+/g, "");
  return compact.length <= 4 ? compact : `····${compact.slice(-4)}`;
}

function registryKind(value: unknown): RegistryPolicyKind | null {
  const raw = text(value, 80);
  if (!raw) return null;
  const wanted = raw
    .toLowerCase()
    .replace(/["'״׳]/g, "")
    .replace(/[_\-\s]+/g, " ")
    .trim();
  for (const kind of POLICY_KINDS) {
    if (KIND_ALIASES[kind].some((alias) => alias.toLowerCase() === wanted)) return kind;
  }
  for (const kind of POLICY_KINDS) {
    if (KIND_ALIASES[kind].some((alias) => wanted.includes(alias.toLowerCase()))) return kind;
  }
  return null;
}

function date(value: unknown): string | null {
  const raw = text(value, 10);
  return isCalendarDate(raw) ? raw : null;
}

function normalizeRow(row: Record<string, unknown>): RegistryPolicy | null {
  const lower = new Map(
    Object.entries(row).map(([key, value]) => [key.trim().toLowerCase(), value]),
  );
  const pick = (...names: string[]) => {
    for (const name of names) {
      const value = lower.get(name.toLowerCase());
      if (value !== undefined && value !== null && value !== "") return value;
    }
    return undefined;
  };
  const insurer = text(pick("insurer", "company", "מבטח", "חברה"), 120);
  const kind = registryKind(pick("type", "policy_type", "סוג", "סוג ביטוח"));
  const policyNumber = text(pick("policy_number", "policy", "מספר פוליסה", "פוליסה"), 40);
  const premiumRaw = String(pick("premium", "monthly_premium", "פרמיה", "דמי ביטוח") ?? "").replace(
    /[₪,\s]/g,
    "",
  );
  const premium = premiumRaw === "" ? Number.NaN : Number(premiumRaw);
  if (!insurer || !kind || !policyNumber || !Number.isFinite(premium) || premium < 0) return null;
  const coverageRaw = Number(
    String(pick("coverage", "sum_insured", "סכום ביטוח") ?? "").replace(/[₪,\s]/g, ""),
  );
  return {
    insurer,
    kind,
    policyNumber,
    maskedPolicyNumber: maskRegistryPolicyNumber(policyNumber) ?? policyNumber,
    premium: round2(premium),
    startDate: date(pick("start_date", "start", "תאריך התחלה")),
    endDate: date(pick("end_date", "end", "תאריך סיום")),
    insured: text(pick("insured", "מבוטח"), 80),
    coverage: Number.isFinite(coverageRaw) && coverageRaw > 0 ? round2(coverageRaw) : null,
  };
}

/** Parse the registry JSON: an array or `{ policies: [...] }`. */
export function parseHarHaBituachJson(input: unknown): RegistryPolicy[] | string {
  const body = Array.isArray(input)
    ? input
    : input && typeof input === "object"
      ? (input as { policies?: unknown }).policies
      : null;
  if (!Array.isArray(body)) return "registry file: expected a policy list";
  return parseRows(body as Record<string, unknown>[]);
}

/** Parse the registry CSV with English or Hebrew columns. */
export function parseHarHaBituachCsv(textCsv: string): RegistryPolicy[] | string {
  const lines = textCsv
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim());
  if (lines.length < 2) return "registry file: expected a header and at least one policy";
  const header = splitCsvLine(lines[0]).map((cell) => cell.trim());
  const rows = lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    return Object.fromEntries(header.map((key, index) => [key, cells[index] ?? ""]));
  });
  return parseRows(rows);
}

/** The official registry downloads as an Excel workbook (and can be saved as CSV). */
export async function parseHarHaBituachXlsx(
  input: ArrayBuffer | Uint8Array,
): Promise<RegistryPolicy[] | string> {
  const workbook = await readXlsxWorkbook(input);
  const sheet = workbook.sheets.find((candidate) => !candidate.hidden) ?? workbook.sheets[0];
  if (!sheet || sheet.rows.length < 2)
    return "registry file: expected a header and at least one policy";
  const [header, ...body] = sheet.rows;
  const rows = body
    .filter((cells) => cells.some((cell) => cell !== ""))
    .map((cells) => Object.fromEntries(header.map((key, index) => [key, cells[index] ?? ""])));
  return parseRows(rows);
}

function parseRows(rows: Record<string, unknown>[]): RegistryPolicy[] | string {
  if (rows.length > 200) return "registry file: more than 200 policies";
  if (rows.some((row) => !row || typeof row !== "object" || Array.isArray(row)))
    return "registry file: every policy must be an object";
  const policies = rows.map(normalizeRow).filter((row): row is RegistryPolicy => row != null);
  if (policies.length === 0) return "registry file: no usable policy rows";
  if (policies.length !== rows.filter((row) => Object.keys(row).length > 0).length)
    return "registry file: some policy rows are missing an insurer, type or premium";
  return policies;
}

/** The policy fields Penny stores. The policy number is masked. */
export function toInsurancePolicy(
  policy: RegistryPolicy,
): Pick<
  InsurancePolicy,
  | "name"
  | "kind"
  | "provider"
  | "monthlyPremium"
  | "policyNumber"
  | "startDate"
  | "endDate"
  | "insured"
  | "coverage"
  | "notes"
> {
  return {
    name: `${policy.insurer} · ${kindLabel(policy.kind)}`,
    kind: policy.kind,
    provider: policy.insurer,
    monthlyPremium: policy.premium,
    policyNumber: policy.maskedPolicyNumber,
    startDate: policy.startDate,
    endDate: policy.endDate,
    insured: policy.insured,
    coverage: policy.coverage,
    notes: `Imported from the official insurance registry (${HAR_HABITUACH_REGISTRY_URL}) on the user's request.`,
  };
}

function kindLabel(kind: RegistryPolicyKind): string {
  switch (kind) {
    case "health":
      return "Health";
    case "shaban":
      return "Supplementary surgery";
    case "life":
      return "Life";
    case "mortgage_life":
      return "Mortgage life";
    case "disability":
      return "Disability";
    case "long_term_care":
      return "Long-term care";
    case "home":
      return "Home";
    case "car":
      return "Car";
    case "travel":
      return "Travel";
    default:
      return "Other";
  }
}

/** Match an incoming registry policy to an existing one by insurer and full/masked number. */
export function matchRegistryPolicy(
  incoming: RegistryPolicy,
  existing: { id: number; provider: string | null; policyNumber: string | null }[],
): { id: number; action: "update" } | { id: null; action: "create" } {
  const number = incoming.policyNumber.replace(/\s+/g, "").toLowerCase();
  const match = existing.find((policy) => {
    if ((policy.provider ?? "").trim().toLowerCase() !== incoming.insurer.trim().toLowerCase())
      return false;
    const stored = (policy.policyNumber ?? "").replace(/\s+/g, "").toLowerCase();
    if (!stored) return false;
    return stored === number || stored.replace(/^·+/, "") === number.slice(-4);
  });
  return match ? { id: match.id, action: "update" } : { id: null, action: "create" };
}

/** What an import will do, before writing: created, updated and the never-duplicate guarantee. */
export function registryImportPlan(
  incoming: RegistryPolicy[],
  existing: { id: number; provider: string | null; policyNumber: string | null }[],
): {
  creates: RegistryPolicy[];
  updates: RegistryPolicy[];
  rows: { policy: RegistryPolicy; action: "create" | "update"; id: number | null }[];
} {
  const creates: RegistryPolicy[] = [];
  const updates: RegistryPolicy[] = [];
  const rows = incoming.map((policy) => {
    const match = matchRegistryPolicy(policy, existing);
    if (match.action === "update") updates.push(policy);
    else creates.push(policy);
    return { policy, action: match.action, id: match.id };
  });
  return { creates, updates, rows };
}
