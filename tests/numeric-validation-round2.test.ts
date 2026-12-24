import { describe, expect, it } from "vitest";
import { parseConnectorOutput } from "@/lib/connector-contract";
import { parseCustomCurrency } from "@/lib/currencies";
import { parseKids } from "@/lib/kids";
import { parsePensionMeta } from "@/lib/pension-meta";
import { buildDemoOutput } from "../connectors/reference-connector.mjs";

describe("numeric validation round two", () => {
  it("rejects boolean balances and amounts in connector output", () => {
    const base = buildDemoOutput();
    expect(
      parseConnectorOutput({
        ...base,
        accounts: [{ ...base.accounts[0], balance: true }],
      }),
    ).toContain("balance");
    expect(
      parseConnectorOutput({
        ...base,
        transactions: [{ ...base.transactions[0], amount: true }],
      }),
    ).toContain("amount");
  });

  it("rejects boolean custom-currency decimals", () => {
    expect(parseCustomCurrency({ code: "PTS", name: "Points", decimals: true })).toContain(
      "decimals",
    );
    expect(parseCustomCurrency({ code: "PTS", name: "Points", decimals: "0" })).toMatchObject({
      decimals: 0,
    });
  });

  it("does not coerce booleans or whitespace in pension metadata", () => {
    const meta = parsePensionMeta({
      regularDeposit: true,
      feeDeposit: " ",
      expectedAnnuity: "1250",
    });
    expect(meta.regularDeposit).toBeNull();
    expect(meta.feeDeposit).toBeNull();
    expect(meta.expectedAnnuity).toBe(1250);
  });

  it("ignores boolean kid plan amounts and costs", () => {
    const [plan] = parseKids([
      {
        memberId: "kid",
        stateValue: true,
        extraMonthly: " ",
        returnPct: true,
        otherHomeCosts: [
          { date: "2026-01-05", amount: true },
          { date: "2026-02-05", amount: "250" },
        ],
      },
    ]);
    expect(plan.stateValue).toBe(0);
    expect(plan.extraMonthly).toBe(0);
    expect(plan.returnPct).toBe(4);
    expect(plan.otherHomeCosts).toEqual([{ date: "2026-02-05", amount: 250, category: null }]);
  });
});
