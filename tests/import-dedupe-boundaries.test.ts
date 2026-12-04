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

const stopWords = ["של", "את", "על", "the", "and", "ltd", "בע", "ממ", "בעמ", "חברה", "company"];

describe("stop words and token shapes", () => {
  it.each(stopWords)("removes the stop word %s before comparing tokens", (word) => {
    expect(scoreMatch(row({ description: `${word} alpha` }), row({ description: "alpha" }))).toBe(
      50,
    );
  });

  it("drops one-character tokens from the jaccard set", () => {
    expect(scoreMatch(row({ description: "a alpha" }), row({ description: "alpha" }))).toBe(50);
    expect(scoreMatch(row({ description: "a" }), row({ description: "a" }))).toBe(60);
  });

  it("normalizes punctuation, bidi marks and case before tokenizing", () => {
    expect(
      scoreMatch(row({ description: "Coffee-Shop" }), row({ description: "\u200fcoffee shop" })),
    ).toBe(60);
  });
});

describe("jaccard boundaries", () => {
  it("awards the similarity tier at exactly 0.6", () => {
    expect(
      scoreMatch(row({ description: "aa bb cc dd" }), row({ description: "aa bb cc ee" })),
    ).toBe(50);
  });

  it("does not penalize a small non-zero overlap", () => {
    expect(scoreMatch(row({ description: "aa bb" }), row({ description: "bb cc dd" }))).toBe(20);
  });

  it("penalizes a zero overlap even when one token set is empty", () => {
    expect(scoreMatch(row({ description: "aa bb" }), row({ description: "cc dd" }))).toBe(-30);
    expect(scoreMatch(row({ description: "the and" }), row({ description: "aa bb" }))).toBe(-30);
    expect(scoreMatch(row({ description: "the and" }), row({ description: "של את" }))).toBe(-30);
  });
});

describe("identifier, date and installment evidence", () => {
  it("does not award identifier points for different or empty identifiers", () => {
    expect(scoreMatch(row({ identifier: "a" }), row({ identifier: "b" }))).toBe(60);
    expect(scoreMatch(row({ identifier: "" }), row({ identifier: "a" }))).toBe(60);
  });

  it("trims both identifiers before comparing", () => {
    expect(scoreMatch(row({ identifier: "a1" }), row({ identifier: " a1 " }))).toBe(160);
  });

  it("uses only the date part, not the time", () => {
    expect(
      scoreMatch(row({ date: "2026-12-01T23:00:00Z" }), row({ date: "2026-12-01T01:00:00Z" })),
    ).toBe(60);
  });

  it("awards installment points only when both rows carry the same installment", () => {
    expect(scoreMatch(row({ installmentNumber: 2, installmentTotal: 6 }), row())).toBe(60);
    expect(
      scoreMatch(row({ installmentNumber: 2, installmentTotal: 6 }), row({ installmentNumber: 2 })),
    ).toBe(60);
    expect(scoreMatch(row({ installmentNumber: 2 }), row({ installmentNumber: 2 }))).toBe(70);
  });
});

describe("matchStored tie-breaking and buckets", () => {
  it("prefers the closer candidate when scores tie", () => {
    const near = stored(2, { description: "aa bb cc ee" });
    const far = stored(1, { description: "aa bb cc dd", date: "2026-12-02" });
    expect(matchStored([row({ description: "aa bb cc dd" })], [far, near])).toEqual([
      { status: "possibleDuplicate", matchedId: 2, score: 50 },
    ]);
  });

  it("prefers the lower id when score and distance tie", () => {
    expect(matchStored([row(), row()], [stored(9), stored(3)])).toEqual([
      { status: "duplicate", matchedId: 3, score: 60 },
      { status: "duplicate", matchedId: 9, score: 60 },
    ]);
  });

  it("rounds amounts to cents for the bucket", () => {
    expect(
      matchStored([row({ signedAmount: -10.001 })], [stored(1, { signedAmount: -10.002 })]),
    ).toEqual([{ status: "duplicate", matchedId: 1, score: 60 }]);
    expect(
      matchStored([row({ signedAmount: -10.004 })], [stored(1, { signedAmount: -10.005 })]),
    ).toEqual([{ status: "new", matchedId: null, score: 0 }]);
  });

  it("rejects a distant candidate before scoring", () => {
    expect(matchStored([row()], [stored(1, { date: "2026-12-04" })])).toEqual([
      { status: "new", matchedId: null, score: 0 },
    ]);
  });
});

describe("in-file repeat boundaries", () => {
  it("matches the same amount rounded to cents and rejects a cent apart", () => {
    expect(findRepeated([row({ signedAmount: -10.001 }), row({ signedAmount: -10.002 })])).toEqual([
      false,
      true,
    ]);
    expect(findRepeated([row({ signedAmount: -10.004 }), row({ signedAmount: -10.006 })])).toEqual([
      false,
      false,
    ]);
  });

  it("normalizes descriptions and keeps dates and accounts apart", () => {
    expect(findRepeated([row(), row({ description: "coffee-shop!" })])).toEqual([false, true]);
    expect(findRepeated([row(), row({ date: "2026-12-02" })])).toEqual([false, false]);
    expect(findRepeated([row(), row({ accountId: 2 })])).toEqual([false, false]);
  });

  it("finds positive and next-day repeats and rejects a far or opposite-sign pair", () => {
    const positive = [
      row({ signedAmount: 10 }),
      row({ signedAmount: 10, description: "Coffee Shop TLV" }),
    ];
    expect(findPossibleRepeats(positive)).toEqual([false, true]);
    const nextDay = [row(), row({ date: "2026-12-02", description: "Coffee Shop TLV" })];
    expect(findPossibleRepeats(nextDay)).toEqual([false, true]);
    const far = [row(), row({ date: "2026-12-03", description: "Coffee Shop TLV" })];
    expect(findPossibleRepeats(far)).toEqual([false, false]);
    const opposite = [row(), row({ signedAmount: 10 })];
    expect(findPossibleRepeats(opposite)).toEqual([false, false]);
  });

  it("uses the same cent rounding for possible repeats", () => {
    expect(
      findPossibleRepeats([
        row({ signedAmount: -10.001 }),
        row({ signedAmount: -10.002, description: "Coffee Shop TLV" }),
      ]),
    ).toEqual([false, true]);
    expect(
      findPossibleRepeats([
        row({ signedAmount: -10.004 }),
        row({ signedAmount: -10.005, description: "Coffee Shop TLV" }),
      ]),
    ).toEqual([false, false]);
  });
});
