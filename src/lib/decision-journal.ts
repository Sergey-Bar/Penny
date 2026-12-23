import { isISODate } from "./finance-period";

export interface JournalEntry {
  id: string;
  title: string;
  choice: string;
  alternatives: string;
  expected: string;
  reviewOn: string;
  actual?: string;
  reviewedAt?: string;
  createdAt: string;
}

const text = (value: unknown, max: number): string =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const date = (value: unknown): string => (isISODate(value) ? value : "");

/** Journals are user-authored; malformed entries are dropped rather than half-rendered. */
export function parseJournal(value: unknown): JournalEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const row = raw as Record<string, unknown>;
    const id = text(row.id, 64);
    const title = text(row.title, 120);
    const choice = text(row.choice, 160);
    const reviewOn = date(row.reviewOn);
    if (!id || !title || !choice || !reviewOn) return [];
    return [
      {
        id,
        title,
        choice,
        alternatives: text(row.alternatives, 300),
        expected: text(row.expected, 300),
        reviewOn,
        actual: text(row.actual, 300) || undefined,
        reviewedAt: date(row.reviewedAt) || undefined,
        createdAt: date(row.createdAt) || reviewOn,
      },
    ];
  });
}

export const journalDue = (entry: JournalEntry, today: string): boolean =>
  !entry.reviewedAt && entry.reviewOn <= today;

export function journalSummary(entries: JournalEntry[], today: string) {
  const due = entries.filter((entry) => journalDue(entry, today));
  const reviewed = entries.filter((entry) => entry.reviewedAt);
  return {
    total: entries.length,
    due: due.length,
    reviewed: reviewed.length,
    next: [...entries]
      .filter((entry) => !entry.reviewedAt)
      .sort((a, b) => a.reviewOn.localeCompare(b.reviewOn))[0],
  };
}
