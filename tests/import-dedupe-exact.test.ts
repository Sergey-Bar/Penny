import { describe, expect, it } from "vitest";
import {
  findPossibleRepeats,
  findRepeated,
  matchStored,
  scoreMatch,
  type DedupeRow,
} from "@/lib/import/dedupe";

const row = (overrides: Partial<DedupeRow> = {}): DedupeRow => ({
  accountId: 1,
  date: "2026-12-01",
  description: "Coffee Shop",
  signedAmount: -10,
  ...overrides,
});

const stored = (id: number, overrides: Partial<DedupeRow> = {}) => ({ id, ...row(overrides) });

describe("scoreMatch exact points", () => {
  it("scores identical text and day", () => {
    expect(scoreMatch(row(), row())).toBe(60);
  });

  it("adds 100 for a trimmed identical identifier", () => {
    expect(scoreMatch(row({ identifier: " a1 " }), row({ identifier: "a1" }))).toBe(160);
  });

  it("adds 30 for a similar description and penalises an unrelated one", () => {
    expect(
      scoreMatch(
        row({ description: "alpha beta gamma" }),
        row({ description: "alpha beta gamma delta" }),
      ),
    ).toBe(50);
    expect(scoreMatch(row({ description: "alpha" }), row({ description: "beta" }))).toBe(-30);
  });

  it("adds 10 for the next day and nothing beyond it", () => {
    expect(scoreMatch(row(), row({ date: "2026-12-02" }))).toBe(50);
    expect(scoreMatch(row(), row({ date: "2026-12-03" }))).toBe(40);
  });

  it("adds 10 only for the same installment", () => {
    expect(
      scoreMatch(
        row({ installmentNumber: 2, installmentTotal: 6 }),
        row({ installmentNumber: 2, installmentTotal: 6 }),
      ),
    ).toBe(70);
    expect(
      scoreMatch(
        row({ installmentNumber: 2, installmentTotal: 6 }),
        row({ installmentNumber: 3, installmentTotal: 6 }),
      ),
    ).toBe(60);
    expect(
      scoreMatch(
        row({ installmentNumber: 2, installmentTotal: 6 }),
        row({ installmentNumber: 2, installmentTotal: 7 }),
      ),
    ).toBe(60);
  });

  it("ignores every stop word, every short token and bidi marks", () => {
    expect(
      scoreMatch(
        row({ description: "alpha the and ltd בע ממ בעמ חברה company של את על" }),
        row({ description: "alpha" }),
      ),
    ).toBe(50);
    expect(
      scoreMatch(row({ description: "\u200fCoffee Shop" }), row({ description: "coffee shop" })),
    ).toBe(60);
  });
});

describe("matchStored exact result", () => {
  it("matches one strong pair as duplicate and leaves a second row new", () => {
    expect(matchStored([row(), row()], [stored(7)])).toEqual([
      { status: "duplicate", matchedId: 7, score: 60 },
      { status: "new", matchedId: null, score: 0 },
    ]);
  });

  it("respects custom thresholds", () => {
    expect(matchStored([row()], [stored(7)], { duplicateScore: 70 })).toEqual([
      { status: "possibleDuplicate", matchedId: 7, score: 60 },
    ]);
    expect(matchStored([row()], [stored(7)], { possibleScore: 61 })).toEqual([
      { status: "new", matchedId: null, score: 0 },
    ]);
  });

  it("prefers an identifier match over a text match", () => {
    expect(
      matchStored([row({ identifier: "x" })], [stored(1), stored(2, { identifier: "x" })]),
    ).toEqual([{ status: "duplicate", matchedId: 2, score: 160 }]);
  });

  it("never matches a different account, amount, direction or a distant day", () => {
    for (const candidate of [
      stored(1, { accountId: 2 }),
      stored(1, { signedAmount: -11 }),
      stored(1, { signedAmount: 10 }),
      stored(1, { date: "2026-12-03" }),
    ])
      expect(matchStored([row()], [candidate])[0].status).toBe("new");
  });
});

describe("repeats in one file", () => {
  it("marks only the later identical row", () => {
    expect(findRepeated([row(), row({ description: "coffee shop!" })])).toEqual([false, true]);
    expect(findRepeated([row(), row({ signedAmount: 10 })])).toEqual([false, false]);
  });

  it("finds a similar same-amount row for review and rejects a weak pair", () => {
    expect(findPossibleRepeats([row(), row({ description: "Coffee Shop Branch" })])).toEqual([
      false,
      true,
    ]);
    expect(findPossibleRepeats([row(), row({ accountId: 2 })])).toEqual([false, false]);
    expect(findPossibleRepeats([row(), row({ signedAmount: -11 })])).toEqual([false, false]);
    expect(findPossibleRepeats([row(), row({ signedAmount: 10 })])).toEqual([false, false]);
    expect(findPossibleRepeats([row(), row({ date: "2026-12-03" })])).toEqual([false, false]);
    expect(
      findPossibleRepeats([row({ description: "alpha" }), row({ description: "beta" })]),
    ).toEqual([false, false]);
  });
});
