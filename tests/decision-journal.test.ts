import { describe, expect, it } from "vitest";
import {
  journalDue,
  journalSummary,
  parseJournal,
  type JournalEntry,
} from "@/lib/decision-journal";

const entry = (over: Partial<JournalEntry> = {}): JournalEntry => ({
  id: "1",
  title: "Buy a car",
  choice: "Lease",
  alternatives: "Buy used",
  expected: "₪2,000 a month",
  reviewOn: "2026-12-01",
  createdAt: "2026-11-01",
  ...over,
});

describe("decision journal", () => {
  it("drops malformed rows instead of half-rendering them", () => {
    expect(
      parseJournal([
        entry(),
        { id: "2", title: "" },
        null,
        { ...entry({ id: "3" }), reviewOn: "12/01/2026" },
      ]),
    ).toEqual([entry()]);
  });

  it("marks a decision due only when the review date arrives and it is not reviewed", () => {
    expect(journalDue(entry(), "2026-11-30")).toBe(false);
    expect(journalDue(entry(), "2026-12-01")).toBe(true);
    expect(journalDue(entry({ reviewedAt: "2026-11-20" }), "2026-12-01")).toBe(false);
  });

  it("summarizes due, reviewed and the next review", () => {
    const later = entry({ id: "2", reviewOn: "2027-02-01" });
    const done = entry({ id: "3", reviewOn: "2026-10-01", reviewedAt: "2026-10-02" });
    expect(journalSummary([later, done, entry()], "2026-12-10")).toMatchObject({
      total: 3,
      due: 1,
      reviewed: 1,
      next: { id: "1" },
    });
  });
});
