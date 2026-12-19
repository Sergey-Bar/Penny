import { describe, expect, it } from "vitest";
import { verifyNumbers } from "@/server/pip/verifier";
import type { PipToolResult } from "@/lib/pip";

const result: PipToolResult = {
  tool: "netWorth.summary",
  riskTier: "read",
  asOf: "2026-11-27T00:00:00.000Z",
  summary: "Net worth ₪1,234,567",
  evidence: { id: "ev:test", kind: "netWorth.summary", label: "net worth" },
  data: { netWorth: { amount: 1_234_567, formatted: "₪1,234,567" }, spent: 14_000 },
};

describe("Pip numeric verifier holes", () => {
  it("checks an amount that ends a sentence", () => {
    expect(verifyNumbers("You spent ₪9,876.54.", [result])).toMatchObject({
      ok: false,
      unsupported: [9876.54],
    });
    expect(verifyNumbers("You spent ₪14,000.", [result]).ok).toBe(true);
  });

  it("checks a year-sized or day-sized number that carries a currency sign or multiplier", () => {
    expect(verifyNumbers("You paid ₪2,050 for it.", [result]).unsupported).toContain(2050);
    expect(verifyNumbers("In 2026 net worth was ₪1,234,567.", [result]).ok).toBe(true);
    expect(verifyNumbers('הוצאת 14 אלף ש"ח', [result]).ok).toBe(true);
    expect(verifyNumbers('הוצאת 15 אלף ש"ח', [result]).unsupported).toContain(15_000);
    expect(verifyNumbers("הוצאת 2 אלף", [result]).unsupported).toContain(2000);
  });

  it("accepts a magnitude word rounded to its stated digit, but not further", () => {
    expect(verifyNumbers("השווי הנקי כ-1.2 מיליון ₪", [result]).ok).toBe(true);
    expect(verifyNumbers("Net worth is about 1.3 million", [result]).ok).toBe(false);
    expect(verifyNumbers("השווי הנקי 2 מיליון", [result]).ok).toBe(false);
  });
});
