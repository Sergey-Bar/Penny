import { describe, expect, it } from "vitest";
import { dataCompleteness, type DataCompletenessInput } from "@/lib/data-completeness";

const completeRequired: DataCompletenessInput = {
  transactions: 12,
  accounts: 2,
  profiles: 1,
  goals: 1,
  investments: 1,
  pension: 1,
  insurance: 1,
};

describe("dataCompleteness", () => {
  it("scores an empty household at zero and names every next action", () => {
    const result = dataCompleteness({ transactions: 0, accounts: 0 });

    expect(result.score).toBe(0);
    expect(result.complete).toBe(false);
    expect(result.missing.map((row) => row.key)).toEqual([
      "transactions",
      "accounts",
      "profiles",
      "goals",
      "investments",
      "pension",
      "insurance",
    ]);
    expect(result.missing.every((row) => row.nextAction.length > 0)).toBe(true);
  });

  it("gives a partial cashflow domain partial credit and names only the missing signal", () => {
    const result = dataCompleteness({ transactions: 5, accounts: 0 });
    const cashflow = result.domains.find((domain) => domain.key === "cashflow");

    expect(cashflow?.status).toBe("partial");
    expect(cashflow?.signals.find((signal) => signal.key === "transactions")?.present).toBe(true);
    expect(cashflow?.missing).toEqual([{ key: "accounts", nextAction: "connect_account" }]);
    expect(result.score).toBe(14);
  });

  it("reaches 100 when every required domain is present", () => {
    const result = dataCompleteness(completeRequired);

    expect(result.score).toBe(100);
    expect(result.complete).toBe(true);
    expect(result.missing).toEqual([]);
    expect(result.domains.every((domain) => domain.status !== "missing")).toBe(true);
  });

  it("excludes an optional domain that the household did not mark relevant", () => {
    const result = dataCompleteness({ ...completeRequired, documents: 0 });

    const documents = result.domains.find((domain) => domain.key === "documents");
    expect(documents?.status).toBe("not_applicable");
    expect(result.score).toBe(100);
    expect(result.missing).toEqual([]);
  });

  it("includes an applicable optional domain and lowers the score while it is empty", () => {
    const result = dataCompleteness({
      ...completeRequired,
      applicable: { documents: true },
    });

    const documents = result.domains.find((domain) => domain.key === "documents");
    expect(documents?.status).toBe("missing");
    expect(result.score).toBe(90);
    expect(result.missing).toEqual([{ key: "documents", nextAction: "upload_document" }]);
  });

  it("reaches 100 with all optional domains present and applicable", () => {
    const result = dataCompleteness({
      ...completeRequired,
      documents: 1,
      taxLots: 1,
      debts: 1,
      business: 1,
      applicable: { documents: true, tax: true, debt: true, business: true },
    });

    expect(result.score).toBe(100);
    expect(result.domains).toHaveLength(10);
  });

  it("does not let negative or non-finite counts remove credit", () => {
    const result = dataCompleteness({
      transactions: -5,
      accounts: Number.NaN,
      profiles: Number.POSITIVE_INFINITY,
    } as DataCompletenessInput);

    expect(result.score).toBe(0);
    expect(
      result.domains.flatMap((domain) => domain.signals).every((signal) => signal.count >= 0),
    ).toBe(true);
  });

  it("uses stable translation keys for every domain", () => {
    const result = dataCompleteness(completeRequired);

    for (const domain of result.domains) {
      expect(domain.labelKey).toBe(`completeness.domain.${domain.key}`);
      if (domain.nextAction) expect(domain.nextAction).toMatch(/^[a-z_]+$/);
    }
  });
});
