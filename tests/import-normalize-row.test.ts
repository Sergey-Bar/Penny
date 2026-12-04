import { describe, expect, it } from "vitest";
import type { ImportDraftRow } from "@/lib/import/types";
import {
  normalizeImportRow,
  type NormalizeContext,
  type NormalizeExtras,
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
    amount: "-10",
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
  extras: NormalizeExtras = {},
) => normalizeImportRow(draft(overrides), { ...context, ...ctx }, extras);

describe("draft debit/credit columns", () => {
  it("reads draft cells when no explicit extras are passed", () => {
    expect(run({ amount: "", debit: "25" }).row).toMatchObject({
      kind: "expense",
      amount: 25,
      signedAmount: -25,
    });
    expect(run({ amount: "", credit: "30" }).row).toMatchObject({
      kind: "income",
      amount: 30,
      signedAmount: 30,
    });
  });

  it("lets explicit extras override the draft cells", () => {
    expect(run({ amount: "", debit: "25" }, {}, { debit: "40" }).row).toMatchObject({
      kind: "expense",
      amount: 40,
    });
    expect(run({ amount: "", credit: "30" }, {}, { credit: "50" }).row).toMatchObject({
      kind: "income",
      amount: 50,
    });
  });

  it("treats an empty or whitespace draft cell as blank and uses the edited amount", () => {
    expect(run({ amount: "12", debit: "" }).row?.signedAmount).toBe(12);
    expect(run({ amount: "-12", debit: "   " }).row?.signedAmount).toBe(-12);
    expect(run({ amount: "-12", credit: "" }).row?.signedAmount).toBe(-12);
  });

  it("records both cells and the net direction, including an exact tie", () => {
    const credited = run({ amount: "" }, {}, { debit: "10", credit: "15" });
    expect(credited.row).toMatchObject({ kind: "income", amount: 5, signedAmount: 5 });
    expect(credited.reasons).toContainEqual({ code: "debitCredit", detail: "both" });

    const debited = run({ amount: "" }, {}, { debit: "15", credit: "10" });
    expect(debited.row).toMatchObject({ kind: "expense", amount: 5, signedAmount: -5 });

    const tie = run({ amount: "" }, {}, { debit: "10", credit: "10" });
    expect(tie.reasons.some((r) => r.code === "amountZero")).toBe(true);
  });

  it("marks a blank amount as missing only when no debit/credit column exists", () => {
    expect(run({ amount: "" }).reasons).toContainEqual({
      code: "amountMissing",
      field: "amount",
    });
    expect(run({ amount: "", debit: null }).reasons).not.toContainEqual({
      code: "amountMissing",
      field: "amount",
    });
  });
});

describe("classification context", () => {
  it("honours a rule kind and a matched transfer pair", () => {
    expect(run({ amount: "-10" }, { ruleKind: "transfer" }).row?.kind).toBe("transfer");
    expect(
      run({ amount: "-10", description: "העברה בין חשבונות" }, { hasTransferPair: true }).row?.kind,
    ).toBe("transfer");
  });

  it("honours card coverage for a card bill", () => {
    expect(
      run({ amount: "-10", description: "תשלום כרטיס אשראי" }, { hasCardCoverage: true }).row?.kind,
    ).toBe("transfer");
  });

  it("passes the rule kind through as null when it is absent", () => {
    expect(run({ amount: "-10" }, { ruleKind: null }).row?.kind).toBe("expense");
  });
});

describe("installment counts", () => {
  it("rejects NaN, Infinity and non-positive values", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -1])
      expect(run({ installmentTotal: value }).row?.installmentTotal).toBeNull();
    expect(run({ installmentNumber: Number.NaN }).row?.installmentNumber).toBeNull();
  });
});
