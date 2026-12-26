/** Withholding reconciliation: compare actual withheld amounts to the estimate, show gap/source/year. */
export const WITHHOLDING_SOURCES = ["form106", "bank", "fund", "broker"] as const;
export type WithholdingSource = (typeof WITHHOLDING_SOURCES)[number];
export const WITHHOLDING_KINDS = ["income_tax", "national_insurance", "health"] as const;
export type WithholdingKind = (typeof WITHHOLDING_KINDS)[number];

export interface WithholdingRecord {
  id: string;
  year: number;
  source: WithholdingSource;
  kind: WithholdingKind;
  actual: number;
  estimated: number;
  document?: string;
}

export interface WithholdingGap {
  id: string;
  year: number;
  source: WithholdingSource;
  kind: WithholdingKind;
  actual: number;
  estimated: number;
  difference: number;
  status: "matched" | "over" | "under";
  document?: string;
}

export function normalizeWithholdingRecord(input: unknown): WithholdingRecord | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const id = typeof raw.id === "string" ? raw.id.trim().slice(0, 60) : "";
  const year = Number(raw.year);
  const source = raw.source as WithholdingSource;
  const kind = raw.kind as WithholdingKind;
  const actual = Number(raw.actual);
  const estimated = Number(raw.estimated);
  if (!id) return null;
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return null;
  if (!WITHHOLDING_SOURCES.includes(source)) return null;
  if (!WITHHOLDING_KINDS.includes(kind)) return null;
  if (!Number.isFinite(actual) || actual < 0 || !Number.isFinite(estimated) || estimated < 0)
    return null;
  if (raw.document != null && (typeof raw.document !== "string" || raw.document.length > 200))
    return null;
  return {
    id,
    year,
    source,
    kind,
    actual: Math.round(actual * 100) / 100,
    estimated: Math.round(estimated * 100) / 100,
    document: typeof raw.document === "string" ? raw.document.trim() : undefined,
  };
}

/** Rows show the gap actual - estimated; tolerance is one shekel. Never gives advice or files. */
export function reconcileWithholding(
  records: WithholdingRecord[],
  tolerance = 1,
): WithholdingGap[] {
  return [...records]
    .sort(
      (a, b) => b.year - a.year || a.source.localeCompare(b.source) || a.kind.localeCompare(b.kind),
    )
    .map((record) => {
      const difference = Math.round((record.actual - record.estimated) * 100) / 100;
      const status =
        Math.abs(difference) <= tolerance ? "matched" : difference > 0 ? "over" : "under";
      return { ...record, difference, status };
    });
}
