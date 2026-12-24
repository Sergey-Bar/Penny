/**
 * Safe parsing for the `details` JSON kept on pension, provident and study-fund assets.
 * Report imports write the full report product; older rows, scrapers and hand-added
 * assets may carry nothing or only part of it. Nothing here trusts the stored shape.
 */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export type PensionStatus = "active" | "inactive";

export interface PensionMeta {
  member: string | null;
  status: PensionStatus;
  joinDate: string | null;
  lastDeposit: string | null;
  regularDeposit: number | null;
  feeDeposit: number | null;
  feeBalance: number | null;
  liquidityDate: string | null;
  reportAsOf: string | null;
  reportId: string | null;
  provider: string | null;
  /** Expected monthly annuity printed by the pension report, in today's terms. */
  expectedAnnuity: number | null;
  expectedAnnuityWithDeposits: number | null;
}

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** A real calendar day written YYYY-MM-DD (or the scrapers' DD.MM.YYYY), or null. */
export function pensionDate(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const dotted = /^(\d{2})[./](\d{2})[./](\d{4})$/.exec(v.trim());
  const iso = dotted ? `${dotted[3]}-${dotted[2]}-${dotted[1]}` : v;
  if (!ISO_DAY.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
    ? iso
    : null;
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n =
    typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function record(raw: unknown): Record<string, unknown> {
  if (typeof raw === "string") {
    try {
      return record(JSON.parse(raw) as unknown);
    } catch {
      return {};
    }
  }
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

function statusOf(v: unknown): PensionStatus {
  if (typeof v !== "string") return "active";
  return /inactive|לא\s*פעיל|לא פעיל/i.test(v) ? "inactive" : "active";
}

function lastDepositOf(v: unknown): string | null {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const date = (v as Record<string, unknown>).date;
    return pensionDate(date);
  }
  return pensionDate(v);
}

/** Parse the raw asset `details` value. Missing or bad fields fall back to neutral defaults. */
export function parsePensionMeta(raw: unknown): PensionMeta {
  const d = record(raw);
  return {
    member: text(d.member),
    status: statusOf(d.status),
    joinDate: pensionDate(d.joinDate),
    lastDeposit: lastDepositOf(d.lastDeposit),
    regularDeposit: num(d.regularDeposit),
    feeDeposit: num(d.feeDeposit),
    feeBalance: num(d.feeBalance),
    liquidityDate: pensionDate(d.liquidityDate),
    reportAsOf: pensionDate(d.reportAsOf),
    reportId: text(d.reportId) ?? (num(d.reportId) != null ? String(num(d.reportId)) : null),
    provider: text(d.provider),
    expectedAnnuity: num(d.expectedAnnuity),
    expectedAnnuityWithDeposits: num(d.expectedAnnuityWithDeposits),
  };
}
