import { expect, it } from "vitest";
import { transactionTotals } from "@/lib/transaction-totals";

const charge = {
  kind: "expense",
  chargedCurrency: "₪",
  originalCurrency: "USD",
  chargedAmount: -2.05,
};

it("keeps twins, offsets refunds, separates billed currencies and discloses omissions", () => {
  expect(
    transactionTotals([
      charge,
      charge,
      { ...charge, chargedAmount: 0.1 },
      { ...charge, chargedAmount: 8, kind: "income" },
      { ...charge, chargedCurrency: "USD", status: "pending" },
      { ...charge, chargedCurrency: null },
      { ...charge, chargedCurrency: "?" },
      { ...charge, chargedCurrency: "XXX" },
      { ...charge, chargedAmount: 1.001 },
      { ...charge, isExcluded: true },
      { ...charge, kind: "transfer" },
      { ...charge, businessSharePct: 101 },
    ]),
  ).toEqual({
    pending: 1,
    skipped: 6,
    amounts: [
      { currency: "ILS", income: 800n, expense: -400n, net: 400n },
      { currency: "USD", income: 0n, expense: -410n, net: -410n },
    ],
  });
});

it("rounds household shares per allocation and rejects inconsistent splits", () => {
  const split = {
    ...charge,
    chargedAmount: -1.02,
    businessSharePct: 50,
    allocations: [{ amount: 0.51 }, { amount: 0.51 }],
  };
  expect(transactionTotals([split, { ...split, chargedAmount: -1.03 }])).toEqual({
    pending: 0,
    skipped: 1,
    amounts: [{ currency: "ILS", income: 0n, expense: -52n, net: -52n }],
  });
  expect(transactionTotals([{ ...charge, businessSharePct: 50 }]).amounts[0].net).toBe(-103n);
});

it("keeps explicit currency aliases separate and skips an ambiguous dollar sign", () => {
  const totals = transactionTotals(
    ["US$", "€", " NIS ", "$"].map((chargedCurrency) => ({ ...charge, chargedCurrency })),
  );
  expect(totals.amounts.map((unit) => unit.currency)).toEqual(["EUR", "ILS", "USD"]);
  expect(totals.skipped).toBe(1);
});
