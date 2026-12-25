import { describe, expect, it } from "vitest";
import { parsePlannedInput } from "@/server/lib/planned-input";

const base = {
  description: "Sofa",
  amount: 100,
  date: "2026-01-01",
};

describe("parsePlannedInput validation", () => {
  it("accepts a minimal valid body", () => {
    expect(parsePlannedInput(base)).toEqual({
      id: undefined,
      description: "Sofa",
      amount: 100,
      date: "2026-01-01",
      account: null,
      installments: 1,
      matchPattern: null,
      categoryId: null,
      owner: null,
      notes: null,
      status: undefined,
    });
  });

  it("rejects a non-integer id but accepts an integer or missing id", () => {
    expect(parsePlannedInput({ ...base, id: 1.5 })).toBe("invalid id");
    expect(parsePlannedInput({ ...base, id: "nope" })).toBe("invalid id");
    expect(parsePlannedInput({ ...base, id: true })).toBe("invalid id");
    expect(parsePlannedInput({ ...base, id: 0 })).toBe("invalid id");
    expect((parsePlannedInput({ ...base, id: 7 }) as { id: number }).id).toBe(7);
    expect((parsePlannedInput({ ...base, id: null }) as { id?: number }).id).toBeUndefined();
  });

  it("requires a non-empty description", () => {
    expect(parsePlannedInput({ ...base, description: undefined })).toBe(
      "a planned expense needs a description",
    );
    expect(parsePlannedInput({ ...base, description: "   " })).toBe(
      "a planned expense needs a description",
    );
    expect(parsePlannedInput({ ...base, description: 42 })).toBe(
      "a planned expense needs a description",
    );
  });

  it("rejects malformed amounts and out-of-range amounts", () => {
    expect(parsePlannedInput({ ...base, amount: "abc" })).toBe(
      "amount must be a positive number with at most two decimals",
    );
    expect(parsePlannedInput({ ...base, amount: 1.234 })).toBe(
      "amount must be a positive number with at most two decimals",
    );
    expect(parsePlannedInput({ ...base, amount: 0 })).toBe("amount must be a positive number");
    expect(parsePlannedInput({ ...base, amount: -5 })).toBe("amount must be a positive number");
    // assertCanonicalAmount rejects anything above 1e8 first, so 1e10 fails the money contract.
    expect(parsePlannedInput({ ...base, amount: 1e10 })).toBe(
      "amount must be a positive number with at most two decimals",
    );
    expect(parsePlannedInput({ ...base, amount: 1e8 })).toMatchObject({ amount: 1e8 });
    expect((parsePlannedInput({ ...base, amount: "12.34" }) as { amount: number }).amount).toBe(
      12.34,
    );
  });

  it("requires a YYYY-MM-DD date", () => {
    expect(parsePlannedInput({ ...base, date: "2026-1-01" })).toBe("date must be YYYY-MM-DD");
    expect(parsePlannedInput({ ...base, date: "01/01/2026" })).toBe("date must be YYYY-MM-DD");
    expect(parsePlannedInput({ ...base, date: 20260101 })).toBe("date must be YYYY-MM-DD");
    expect(parsePlannedInput({ ...base, date: "2026-02-30" })).toBe("date must be YYYY-MM-DD");
    expect(parsePlannedInput({ ...base, date: "2026-04-31" })).toBe("date must be YYYY-MM-DD");
  });

  it("defaults blank installments and validates the 1..60 range", () => {
    expect(
      (parsePlannedInput({ ...base, installments: null }) as { installments: number }).installments,
    ).toBe(1);
    expect(
      (parsePlannedInput({ ...base, installments: "" }) as { installments: number }).installments,
    ).toBe(1);
    expect(
      (parsePlannedInput({ ...base, installments: "3" }) as { installments: number }).installments,
    ).toBe(3);
    for (const installments of [0, 61, 1.5, "abc", true, "  "]) {
      expect(parsePlannedInput({ ...base, installments })).toBe("installments must be 1 to 60");
    }
  });

  it("accepts a known status and rejects an unknown one", () => {
    expect(parsePlannedInput({ ...base, status: null })).toMatchObject({ status: undefined });
    expect(parsePlannedInput({ ...base, status: "" })).toMatchObject({ status: undefined });
    expect(parsePlannedInput({ ...base, status: "planned" })).toMatchObject({ status: "planned" });
    expect(parsePlannedInput({ ...base, status: "bogus" })).toBe("unknown status");
  });

  it("defaults blank category ids and rejects non-integers", () => {
    expect(parsePlannedInput({ ...base, categoryId: null })).toMatchObject({ categoryId: null });
    expect(parsePlannedInput({ ...base, categoryId: "" })).toMatchObject({ categoryId: null });
    expect(parsePlannedInput({ ...base, categoryId: "5" })).toMatchObject({ categoryId: 5 });
    expect(parsePlannedInput({ ...base, categoryId: 1.5 })).toBe("invalid category");
    expect(parsePlannedInput({ ...base, categoryId: "abc" })).toBe("invalid category");
    expect(parsePlannedInput({ ...base, categoryId: true })).toBe("invalid category");
    expect(parsePlannedInput({ ...base, categoryId: 0 })).toBe("invalid category");
  });

  it("trims and caps optional text fields", () => {
    const parsed = parsePlannedInput({
      ...base,
      description: `  ${"d".repeat(100)}  `,
      account: "  acc  ",
      matchPattern: "  pattern  ",
      owner: "  owner  ",
      notes: `  ${"n".repeat(600)}  `,
    }) as {
      description: string;
      account: string;
      matchPattern: string;
      owner: string;
      notes: string;
    };
    expect(parsed.description).toBe("d".repeat(80));
    expect(parsed.account).toBe("acc");
    expect(parsed.matchPattern).toBe("pattern");
    expect(parsed.owner).toBe("owner");
    expect(parsed.notes).toBe("n".repeat(500));
  });

  it("treats blank or non-string optional text as null", () => {
    expect(
      parsePlannedInput({
        ...base,
        account: "   ",
        matchPattern: 1,
        owner: "",
        notes: null,
      }),
    ).toMatchObject({ account: null, matchPattern: null, owner: null, notes: null });
  });

  it("handles a missing body", () => {
    expect(parsePlannedInput(undefined)).toBe("a planned expense needs a description");
    expect(parsePlannedInput(null)).toBe("a planned expense needs a description");
  });
});
