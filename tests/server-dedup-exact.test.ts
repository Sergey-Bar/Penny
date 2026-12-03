import { describe, expect, it } from "vitest";
import { computeDedupHash } from "@/server/lib/dedup";

const base = {
  accountNumber: "123",
  date: "2026-12-01",
  originalAmount: -10.5,
  originalCurrency: "ILS",
  description: "Coffee",
};

describe("computeDedupHash exact", () => {
  it("hashes every field, including zero and empty identifiers", () => {
    expect(
      computeDedupHash({
        ...base,
        identifier: "id",
        installmentNumber: 1,
        installmentTotal: 3,
        accountIdentity: "acct",
      }),
    ).toBe("276ab0f77f700293a35a7331a0dcee891b11b7dd6f9ee74f241f7d8c9ff751ea");
  });

  it("escapes a pipe and a backslash so they cannot forge a boundary", () => {
    expect(
      computeDedupHash({
        ...base,
        description: "A|B\\C",
        identifier: null,
        installmentNumber: null,
        installmentTotal: null,
        accountIdentity: null,
      }),
    ).toBe("d356ea20217a2266196c44a9862b3b9e2aebae530075706b96d463ec07f1b49b");
  });

  it("distinguishes a present account identity from an absent one", () => {
    const without = computeDedupHash({ ...base, identifier: 0 });
    const withIdentity = computeDedupHash({ ...base, identifier: 0, accountIdentity: 0 });
    expect(without).not.toBe(withIdentity);
  });

  it("distinguishes a null identifier from the empty string", () => {
    expect(computeDedupHash({ ...base, identifier: null })).toBe(
      computeDedupHash({ ...base, identifier: "" }),
    );
    expect(computeDedupHash({ ...base, identifier: 0 })).not.toBe(
      computeDedupHash({ ...base, identifier: null }),
    );
  });

  it("distinguishes installment null from zero", () => {
    expect(computeDedupHash({ ...base, installmentNumber: null })).not.toBe(
      computeDedupHash({ ...base, installmentNumber: 0 }),
    );
  });
});
