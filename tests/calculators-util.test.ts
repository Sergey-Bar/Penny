import { describe, expect, it } from "vitest";
import { money, n } from "@/lib/calculators/util";

describe("calculator helpers", () => {
  it("reads finite numbers and falls back to zero", () => {
    expect(n({ amount: 12.5 }, "amount")).toBe(12.5);
    expect(n({ amount: Number.NaN }, "amount")).toBe(0);
    expect(n({ amount: Number.POSITIVE_INFINITY }, "amount")).toBe(0);
    expect(n({ amount: "12" as unknown as number }, "amount")).toBe(0);
    expect(n({}, "missing")).toBe(0);
  });

  it("builds a currency row", () => {
    expect(money("payment", 10)).toEqual({ key: "payment", value: 10, unit: "currency" });
  });
});
