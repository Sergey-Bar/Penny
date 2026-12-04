import { describe, expect, it } from "vitest";
import type { ImportDraftRow } from "@/lib/import/types";
import {
  normalizeImportRow,
  parseImportDateRobust,
  type NormalizeContext,
} from "@/lib/import/normalize";

const context: NormalizeContext = {
  dateOrder: "dmy",
  signConvention: "bankSigned",
  accountKind: "bank",
  accountId: 7,
  accountCurrency: "ILS",
  today: "2026-12-03",
};

function draft(overrides: Partial<ImportDraftRow> = {}): ImportDraftRow {
  return {
    rowIndex: 0,
    include: true,
    date: "2026-12-01",
    processedDate: null,
    description: "Coffee",
    amount: "-10.5",
    kind: "auto",
    accountId: null,
    accountRaw: "",
    categoryId: null,
    categoryName: null,
    categoryRaw: null,
    tags: [],
    owner: null,
    businessSharePct: 0,
    memo: null,
    originalAmount: null,
    originalCurrency: null,
    installmentNumber: null,
    installmentTotal: null,
    identifier: null,
    balance: null,
    sourceRef: "",
    ...overrides,
  };
}

const run = (
  overrides: Partial<ImportDraftRow> = {},
  ctx: Partial<NormalizeContext> = {},
  extras = {},
) => normalizeImportRow(draft(overrides), { ...context, ...ctx }, extras);

const codes = (r: ReturnType<typeof run>) => r.reasons.map((x) => x.code);

describe("date range and short-date boundaries", () => {
  it("accepts both inclusive date boundaries and rejects outside them", () => {
    expect(run({ date: "1990-01-01" }).row?.date).toBe("1990-01-01");
    expect(run({ date: "2100-12-31" }).row?.date).toBe("2100-12-31");
    expect(run({ date: "1989-12-31" }).row).toBeNull();
    expect(run({ date: "2101-01-01" }).row).toBeNull();
  });

  it("accepts today+14 and rolls a later short date back a year", () => {
    expect(parseImportDateRobust("17/12", { order: "dmy", today: "2026-12-03" })).toBe(
      "2026-12-17",
    );
    expect(parseImportDateRobust("18/12", { order: "dmy", today: "2026-12-03" })).toBe(
      "2025-12-18",
    );
    expect(parseImportDateRobust("31/02", { order: "dmy", today: "2026-12-03" })).toBeNull();
  });

  it("falls back when the named month is unknown", () => {
    expect(parseImportDateRobust("12 nope 2024")).toBeNull();
  });
});

describe("debit/credit and edited amount paths", () => {
  it("derives both columns, one column, zero columns and blank cells", () => {
    expect(run({}, {}, { debit: "10", credit: "" }).row).toMatchObject({
      kind: "expense",
      signedAmount: -10,
    });
    expect(run({}, {}, { debit: "", credit: "15" }).row).toMatchObject({
      kind: "income",
      signedAmount: 15,
    });
    expect(run({}, {}, { debit: "10", credit: "15" }).row).toMatchObject({
      kind: "income",
      signedAmount: 5,
    });
    expect(run({}, {}, { debit: "15", credit: "10" }).row).toMatchObject({
      kind: "expense",
      signedAmount: -5,
    });
    const zero = run({}, {}, { debit: "0", credit: "0" });
    expect(zero.row).toBeNull();
    expect(codes(zero)).toContain("amountZero");
    expect(run({}, {}, { debit: " ", credit: " " }).row?.signedAmount).toBe(-10.5);
  });

  it("uses the edited amount when both raw cells are blank", () => {
    for (const [kind, expected] of [
      ["expense", -10],
      ["income", 10],
      ["transfer", 10],
      ["auto", 10],
    ] as const)
      expect(run({ amount: "10", kind }, {}, { debit: "", credit: "" }).row?.signedAmount).toBe(
        expected,
      );
    for (const signConvention of ["explicit", "unknown"] as const)
      expect(
        run({ amount: "-10" }, { signConvention }, { debit: "", credit: "" }).row?.signedAmount,
      ).toBe(-10);
  });

  it("uses a transfer's raw sign and accepts the exact 100M boundary", () => {
    expect(run({ amount: "-10", kind: "transfer" }).row?.signedAmount).toBe(-10);
    expect(run({ amount: "100000000" }).row?.amount).toBe(100_000_000);
    const over = run({ amount: "100000000.01" });
    expect(over.row).toBeNull();
    expect(codes(over)).toContain("amountRange");
  });
});

describe("optional fields", () => {
  it("keeps a present original currency and reports a missing one", () => {
    expect(run({ originalAmount: "3.25", originalCurrency: " usd " }).row).toMatchObject({
      originalAmount: 3.25,
      originalCurrency: "USD",
    });
    const missing = run({ originalAmount: "3.25", originalCurrency: " " });
    expect(missing.row).toMatchObject({ originalAmount: 3.25, originalCurrency: "ILS" });
    expect(codes(missing)).toContain("currencyMissing");
  });

  it("ignores an invalid original amount and falls back to the charged amount", () => {
    expect(run({ originalAmount: "abc", originalCurrency: "USD" }).row).toMatchObject({
      originalAmount: 10.5,
      originalCurrency: "ILS",
    });
  });

  it("cleans memo/identifier/description and falls back to the identifier", () => {
    const result = run({
      description: "  ",
      identifier: "  id\u0000  ",
      memo: " note\u0000  here ",
      balance: "-1.005",
    });
    expect(result.row).toMatchObject({
      description: "id",
      memo: "note here",
      identifier: "id",
      balance: -1.01,
    });
    expect(codes(result)).toContain("descriptionMissing");

    const invalid = run({ balance: "abc", processedDate: "nope" });
    expect(invalid.row).toMatchObject({ balance: null, processedDate: "2026-12-01" });
  });

  it("keeps only a positive installment count under 1000", () => {
    for (const [value, expected] of [
      [999, 999],
      [1000, null],
      [0, null],
      [-1, null],
      [2.9, 2],
    ] as const)
      expect(run({ installmentTotal: value }).row?.installmentTotal).toBe(expected);
  });

  it("adds kindAmbiguous when the sign is ambiguous", () => {
    const result = run(
      { amount: "10" },
      { accountKind: "other", signConvention: "unknown", allPositive: true },
      { debit: "", credit: "" },
    );
    expect(codes(result)).toContain("signAmbiguous");
    expect(codes(result)).toContain("kindAmbiguous");
  });
});
