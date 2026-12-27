/**
 * Dry-run comparison between two scraper engines over an overlapping date window. The libraries do
 * not hash transactions the same way, so switching an account must show what would match, what is
 * new, what changed and what looks like a duplicate before anything is committed.
 */

export interface DryRunRowInput {
  /** Bank transaction id when the engine exposes one. */
  identifier?: string | null;
  transactionId?: string | null;
  accountNumber?: string | null;
  account?: string | null;
  date?: string | null;
  processedDate?: string | null;
  chargedAmount?: number | null;
  amount?: number | null;
  originalAmount?: number | null;
  description?: string | null;
  memo?: string | null;
  type?: string | null;
  status?: string | null;
}

interface DryRunRow {
  key: string;
  identifier: string | null;
  account: string;
  date: string;
  amount: number;
  direction: "income" | "expense" | "zero";
  description: string;
  pending: boolean;
}

interface DryRunMatch {
  primary: DryRunRow;
  candidate: DryRunRow;
  by: "identifier" | "facets";
  changed: boolean;
  differences: string[];
  dayDelta: number;
}

export interface EngineRowDiff {
  window: { from: string; to: string } | null;
  primaryCount: number;
  candidateCount: number;
  identifierMatches: number;
  facetMatches: number;
  matched: DryRunMatch[];
  newRows: DryRunRow[];
  changedRows: DryRunMatch[];
  likelyDuplicates: DryRunRow[];
  /** Confirmed identifier matches divided by candidate rows; 0 when there are no candidates. */
  matchRate: number;
  /** True only when there are no changed rows and no likely duplicates. */
  clean: boolean;
}

const DATE_RE = /^(\d{4}-\d{2}-\d{2})/;

function datePart(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = DATE_RE.exec(value.trim());
  if (!match) return null;
  const [year, month, day] = match[1].split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return match[1];
}

function amountOf(row: DryRunRowInput): number {
  const value = row.chargedAmount ?? row.amount ?? row.originalAmount;
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
}

function dayNumber(day: string): number {
  return Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
}

export function normalizeDryRunRow(row: DryRunRowInput, index: number): DryRunRow | null {
  const date = datePart(row.date ?? row.processedDate);
  if (!date) return null;
  const amount = amountOf(row);
  const identifier =
    typeof row.identifier === "string" && row.identifier.trim()
      ? row.identifier.trim()
      : typeof row.transactionId === "string" && row.transactionId.trim()
        ? row.transactionId.trim()
        : null;
  return {
    key: identifier ?? `row-${index}`,
    identifier,
    account: String(row.accountNumber ?? row.account ?? "").trim(),
    date,
    amount,
    direction: amount > 0 ? "income" : amount < 0 ? "expense" : "zero",
    description: String(row.description ?? row.memo ?? "")
      .trim()
      .slice(0, 300),
    pending: row.status === "pending" || row.status === "Pending",
  };
}

/**
 * Matches candidate rows against existing primary rows. Bank transaction id is always checked
 * first; a fallback compares account, direction, amount and date within `toleranceDays`. A facet
 * match is reported as a likely duplicate for review, never silently merged.
 */
export function diffEngineRows(
  primaryRows: DryRunRowInput[],
  candidateRows: DryRunRowInput[],
  options: { toleranceDays?: number } = {},
): EngineRowDiff {
  const tolerance = options.toleranceDays ?? 2;
  const primary = primaryRows
    .map((row, index) => normalizeDryRunRow(row, index))
    .filter((row): row is DryRunRow => row !== null);
  const candidate = candidateRows
    .map((row, index) => normalizeDryRunRow(row, index))
    .filter((row): row is DryRunRow => row !== null);

  const usedPrimary = new Set<number>();
  const matched: DryRunMatch[] = [];
  const unmatchedCandidates: DryRunRow[] = [];

  // 1. Exact identifier matches take priority.
  for (const cand of candidate) {
    let found = -1;
    if (cand.identifier) {
      found = primary.findIndex(
        (row, index) =>
          !usedPrimary.has(index) && row.identifier !== null && row.identifier === cand.identifier,
      );
    }
    if (found >= 0) {
      usedPrimary.add(found);
      const existing = primary[found];
      const differences: string[] = [];
      if (Math.abs(existing.amount - cand.amount) > 0.01) differences.push("amount");
      if (existing.date !== cand.date) differences.push("date");
      if (existing.description !== cand.description) differences.push("description");
      matched.push({
        primary: existing,
        candidate: cand,
        by: "identifier",
        changed: differences.length > 0,
        differences,
        dayDelta: dayNumber(cand.date) - dayNumber(existing.date),
      });
    } else {
      unmatchedCandidates.push(cand);
    }
  }
  const identifierMatches = matched.length;

  // 2. Fallback facet match for rows whose ids differ between engines.
  const facetMatches: DryRunMatch[] = [];
  const newRows: DryRunRow[] = [];
  for (const cand of unmatchedCandidates) {
    let bestIndex = -1;
    let bestDelta = Number.POSITIVE_INFINITY;
    for (let index = 0; index < primary.length; index += 1) {
      if (usedPrimary.has(index)) continue;
      const existing = primary[index];
      if (existing.account !== cand.account) continue;
      if (existing.direction !== cand.direction) continue;
      if (Math.abs(existing.amount - cand.amount) > 0.01) continue;
      const delta = Math.abs(dayNumber(existing.date) - dayNumber(cand.date));
      if (delta <= tolerance && delta < bestDelta) {
        bestIndex = index;
        bestDelta = delta;
      }
    }
    if (bestIndex >= 0) {
      usedPrimary.add(bestIndex);
      const existing = primary[bestIndex];
      const differences: string[] = [];
      if (existing.amount !== cand.amount) differences.push("amount");
      if (existing.date !== cand.date) differences.push("date");
      if (existing.description !== cand.description) differences.push("description");
      facetMatches.push({
        primary: existing,
        candidate: cand,
        by: "facets",
        changed: differences.length > 0,
        differences,
        dayDelta: dayNumber(cand.date) - dayNumber(existing.date),
      });
    } else {
      newRows.push(cand);
    }
  }

  const allMatches = [...matched, ...facetMatches];
  const changedRows = allMatches.filter((row) => row.changed);
  const dates = [...primary, ...candidate].map((row) => row.date).sort();
  const window = dates.length > 0 ? { from: dates[0], to: dates[dates.length - 1] } : null;
  const matchRate =
    candidate.length > 0 ? Math.round((identifierMatches / candidate.length) * 10_000) / 10_000 : 0;
  return {
    window,
    primaryCount: primary.length,
    candidateCount: candidate.length,
    identifierMatches,
    facetMatches: facetMatches.length,
    matched: allMatches,
    newRows,
    changedRows,
    likelyDuplicates: facetMatches.map((row) => row.candidate),
    matchRate,
    clean: changedRows.length === 0 && facetMatches.length === 0,
  };
}

export interface EnginePreviewSummary {
  window: { from: string; to: string } | null;
  matchRate: number;
  newRows: number;
  changedRows: number;
  likelyDuplicates: number;
  clean: boolean;
  message: string;
}

/** Summary safe to show before a user commits an engine switch. */
export function summarizeEngineDiff(diff: EngineRowDiff): EnginePreviewSummary {
  return {
    window: diff.window,
    matchRate: diff.matchRate,
    newRows: diff.newRows.length,
    changedRows: diff.changedRows.length,
    likelyDuplicates: diff.likelyDuplicates.length,
    clean: diff.clean,
    message: diff.clean
      ? `The new engine matches the existing rows over ${diff.window?.from ?? "?"}..${diff.window?.to ?? "?"} with no changed rows or likely duplicates.`
      : `Review before switching: ${diff.newRows.length} new row(s), ${diff.changedRows.length} changed row(s), ${diff.likelyDuplicates.length} likely duplicate(s).`,
  };
}
