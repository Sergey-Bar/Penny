import { describe, expect, it } from "vitest";
import { parseAssetInput } from "@/lib/asset-input";

const errorOf = (raw: unknown) => {
  const out = parseAssetInput(raw);
  expect(typeof out).toBe("string");
  return out as string;
};

describe("parseAssetInput validation branches", () => {
  it("requires a usable name", () => {
    expect(errorOf(undefined)).toBe("name is required");
    expect(errorOf({ name: "   ", type: "cash" })).toBe("name is required");
    expect(errorOf({ name: 7, type: "cash" })).toBe("name is required");
  });

  it("rejects types outside assets and liabilities", () => {
    expect(errorOf({ name: "X", type: "not-a-type" })).toBe("invalid type for X");
    expect(errorOf({ name: "X" })).toBe("invalid type for X");
  });

  it("defaults currency and keeps only an authoritative ISO code", () => {
    expect(
      parseAssetInput({ name: "Cash", type: "cash", manualValue: 10, currency: "usd" }),
    ).toMatchObject({ currency: "ILS" });
    expect(
      parseAssetInput({ name: "Cash", type: "cash", manualValue: 10, currency: "USD" }),
    ).toMatchObject({ currency: "USD" });
    expect(
      parseAssetInput({ name: "Cash", type: "cash", manualValue: 10, currency: "US" }),
    ).toMatchObject({ currency: "ILS" });
  });

  it("keeps a symbol+quantity holding and drops the manual value", () => {
    const out = parseAssetInput({
      name: "Apple",
      type: "stock",
      symbol: " aapl ",
      quantity: "3",
      manualValue: 500,
    });
    expect(out).toMatchObject({
      symbol: "AAPL",
      quantity: 3,
      manualValue: null,
      currency: "ILS",
    });
  });

  it("truncates and upper-cases a symbol, and requires quantity with it", () => {
    expect(
      parseAssetInput({
        name: "Long",
        type: "stock",
        symbol: ` ${"a".repeat(30)} `,
        quantity: 1,
      }),
    ).toMatchObject({ symbol: "A".repeat(20), quantity: 1 });
    expect(errorOf({ name: "No qty", type: "stock", symbol: "AAPL" })).toBe(
      "quantity is required with a symbol for No qty",
    );
  });

  it("requires either a symbol or a manual value", () => {
    expect(errorOf({ name: "Empty", type: "other" })).toBe(
      "a value or a symbol is required for Empty",
    );
  });

  it("rejects negative and non-finite numbers", () => {
    expect(errorOf({ name: "Neg", type: "cash", manualValue: 10, quantity: -1 })).toBe(
      "quantity must be a positive number for Neg",
    );
    expect(errorOf({ name: "Nan", type: "cash", manualValue: 10, feeDeposit: Number.NaN })).toBe(
      "feeDeposit must be a positive number for Nan",
    );
    expect(errorOf({ name: "Inf", type: "cash", manualValue: 10, monthlyDeposit: Infinity })).toBe(
      "monthlyDeposit must be a positive number for Inf",
    );
  });

  it("checks money precision on money fields only", () => {
    expect(errorOf({ name: "Prec", type: "cash", manualValue: 1.005 })).toBe(
      "manualValue must have at most two decimals for Prec",
    );
    expect(errorOf({ name: "Prec", type: "cash", manualValue: 1, costBasis: 12.345 })).toBe(
      "costBasis must have at most two decimals for Prec",
    );
    expect(errorOf({ name: "Prec", type: "cash", manualValue: 1, feeDeposit: 1.234 })).toBe(
      "feeDeposit must have at most two decimals for Prec",
    );
    expect(
      errorOf({ name: "Prec", type: "real_estate", manualValue: 1, purchasePrice: 1.239 }),
    ).toBe("purchasePrice must have at most two decimals for Prec");
  });

  it("allows non-money fractions such as rooms and size", () => {
    const out = parseAssetInput({
      name: "Home",
      type: "real_estate",
      manualValue: 1,
      rooms: 3.5,
      sizeM2: 90.25,
    });
    expect(out).toMatchObject({ rooms: 3.5, sizeM2: 90.25 });
  });

  it("enforces fee and interest ceilings, inclusive", () => {
    expect(errorOf({ name: "Fee", type: "cash", manualValue: 1, feeDeposit: 10.01 })).toBe(
      "fee or rate out of range for Fee",
    );
    expect(errorOf({ name: "Fee", type: "cash", manualValue: 1, feeBalance: 10.01 })).toBe(
      "fee or rate out of range for Fee",
    );
    expect(errorOf({ name: "Fee", type: "cash", manualValue: 1, interestRate: 100.1 })).toBe(
      "fee or rate out of range for Fee",
    );
    expect(
      parseAssetInput({
        name: "Fee",
        type: "cash",
        manualValue: 1,
        feeDeposit: 10,
        feeBalance: 10,
        interestRate: 100,
      }),
    ).toMatchObject({ feeDeposit: 10, feeBalance: 10, interestRate: 100 });
  });

  it("treats costFx as ILS-only and ignores non-positive foreign values", () => {
    expect(
      parseAssetInput({ name: "Ils", type: "cash", manualValue: 1, costFx: 3.5 }),
    ).toMatchObject({ costFx: null });
    expect(
      parseAssetInput({
        name: "Usd",
        type: "stock",
        symbol: "AAPL",
        quantity: 1,
        currency: "USD",
        costFx: 3.5,
      }),
    ).toMatchObject({ costFx: 3.5 });
    expect(
      parseAssetInput({
        name: "Usd",
        type: "stock",
        symbol: "AAPL",
        quantity: 1,
        currency: "USD",
        costFx: 0,
      }),
    ).toMatchObject({ costFx: null });
  });

  it("normalises note, liquidity, fund id and source", () => {
    expect(
      parseAssetInput({
        name: "Fund",
        type: "study_fund",
        manualValue: 100,
        liquid: false,
        note: `  ${"x".repeat(250)}  `,
        fundId: "2",
        fundSource: "gemel",
      }),
    ).toMatchObject({
      liquid: false,
      note: "x".repeat(200),
      fundId: 2,
      fundSource: "gemel",
    });
    expect(
      parseAssetInput({
        name: "Fund",
        type: "study_fund",
        manualValue: 100,
        note: "   ",
        fundId: 3.5,
        fundSource: "other",
      }),
    ).toMatchObject({ note: null, fundId: null, fundSource: null });
    expect(
      parseAssetInput({
        name: "Fund",
        type: "study_fund",
        manualValue: 100,
        fundId: 0,
        fundSource: "pension",
      }),
    ).toMatchObject({ fundId: null, fundSource: "pension" });
    expect(
      parseAssetInput({
        name: "Fund",
        type: "study_fund",
        manualValue: 100,
        fundId: true,
      }),
    ).toMatchObject({ fundId: null });
  });

  it("adds home details only for real estate", () => {
    expect(
      parseAssetInput({
        name: "Home",
        type: "real_estate",
        manualValue: 1,
        city: "  Tel Aviv  ",
        street: "  Herzl  ",
        rooms: "3",
        sizeM2: "90",
        purchasePrice: "2000000",
        purchaseMonth: "2024-12",
      }),
    ).toMatchObject({
      city: "Tel Aviv",
      street: "Herzl",
      rooms: 3,
      sizeM2: 90,
      purchasePrice: 2000000,
      purchaseMonth: "2024-12",
    });
    expect(
      parseAssetInput({
        name: "Home",
        type: "real_estate",
        manualValue: 1,
        purchaseMonth: "2024-13",
      }),
    ).toMatchObject({ purchaseMonth: null, city: null, street: null });
  });

  it("keeps only the opening month on a study fund", () => {
    expect(
      parseAssetInput({
        name: "Study",
        type: "study_fund",
        manualValue: 1,
        purchaseMonth: "2024-01",
        city: "ignored",
      }),
    ).toMatchObject({ purchaseMonth: "2024-01" });
    expect(
      parseAssetInput({
        name: "Study",
        type: "study_fund",
        manualValue: 1,
        purchaseMonth: "2024-1",
      }),
    ).toMatchObject({ purchaseMonth: null });
  });

  it("does not carry home fields on a cash asset", () => {
    const out = parseAssetInput({
      name: "Cash",
      type: "cash",
      manualValue: 1,
      city: "TLV",
      purchaseMonth: "2024-01",
    });
    expect(out).not.toHaveProperty("city");
    expect(out).not.toHaveProperty("purchaseMonth");
  });

  it("accepts a liability type alias", () => {
    expect(parseAssetInput({ name: "Mortgage", type: "mortgage", manualValue: 100 })).toMatchObject(
      { type: "mortgage" },
    );
    expect(parseAssetInput({ name: "Loan", type: "loan", manualValue: 100 })).toMatchObject({
      type: "loan",
    });
  });
});
