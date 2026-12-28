import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Suggestion, SuggestionTxn } from "@/lib/suggestions";
import {
  matchBenefits,
  parseBenefitCatalog,
  type BenefitAsset,
  type BenefitOffer,
  type BenefitPolicy,
} from "@/lib/benefits";

const raw = JSON.parse(
  readFileSync(path.join(process.cwd(), "data", "benefits.json"), "utf8"),
) as unknown;
const catalog = parseBenefitCatalog(raw);
const TODAY = "2026-12-19";

const tx = (
  date: string,
  description: string,
  amount: number,
  kind = "expense",
  categoryName?: string,
): SuggestionTxn => ({ date, description, amount, kind, categoryName });

const monthlyFees = Array.from({ length: 6 }, (_, index) => {
  const month = String(index + 1).padStart(2, "0");
  return tx(`2026-${month}-01`, "דמי ניהול חשבון", -30);
});

const income = Array.from({ length: 6 }, (_, index) => {
  const month = String(index + 1).padStart(2, "0");
  return tx(`2026-${month}-10`, "Salary", 12_000, "income", "Salary");
});

const baseTxns = [...monthlyFees, ...income];
const checking = 20_000;

const feesSuggestion: Suggestion = { key: "fees:2026", type: "fees", yearly: 300, count: 6 };

function bankOffer(): BenefitOffer {
  return catalog.find((offer) => offer.id === "onezero-bank")!;
}

function match(
  suggestions: Suggestion[],
  extra: Partial<Parameters<typeof matchBenefits>[0]> = {},
) {
  return matchBenefits({
    suggestions,
    transactions: baseTxns,
    assets: [],
    policies: [],
    today: TODAY,
    catalog,
    locale: "en",
    checking,
    ...extra,
  });
}

describe("benefit matching branch coverage", () => {
  it("excludes commission rows from the account fee breakdown", () => {
    const transactions = [...baseTxns, tx("2026-11-02", "account fee commission", -50)];
    const matches = match([feesSuggestion], { transactions });
    expect(matches).toHaveLength(1);
    const evidence = matches[0].evidence.join(" ");
    expect(evidence).toContain("₪180");
    expect(evidence).not.toContain("₪230");
  });

  it("formats both, card-only and absent fee splits", () => {
    const both = match([feesSuggestion], {
      transactions: [...baseTxns, tx("2026-11-02", "דמי כרטיס", -50)],
    });
    expect(both[0].evidence.join(" ")).toMatch(/Breakdown: account fees .*card fees/);

    const cardOnly = match([feesSuggestion], {
      transactions: [tx("2026-11-02", "דמי כרטיס", -50)],
    });
    const cardEvidence = cardOnly[0].evidence.join(" ");
    expect(cardEvidence).toMatch(/Breakdown: card fees/);
    expect(cardEvidence).not.toContain("account fees");

    const none = match([feesSuggestion], {
      transactions: [tx("2026-11-02", "Groceries", -50)],
    });
    expect(none[0].evidence.join(" ")).not.toMatch(/Breakdown/);
  });

  it("creates review-only findings when no partner offer matches", () => {
    const fees = match([feesSuggestion], { catalog: [] });
    expect(fees[0]).toMatchObject({
      benefitId: "review:fees",
      kind: "reviewOnly",
      estimatedAnnualSaving: 300,
    });
    const fx = match([{ key: "fx", type: "fx", yearly: 240 }], { catalog: [] });
    expect(fx[0].benefitId).toBe("review:fx");
    expect(match([{ key: "fx-small", type: "fx", yearly: 50 }], { catalog: [] })).toEqual([]);
    const markup = match([{ key: "m", type: "fxMarkup", total: 180, avgPct: 1.2, count: 9 }], {
      catalog: [],
    });
    expect(markup[0].benefitId).toBe("review:fx-markup");
    expect(
      match([{ key: "m2", type: "fxMarkup", total: 50, avgPct: 1.2, count: 9 }], {
        catalog: [],
      }),
    ).toEqual([]);
    const commissions = match([{ key: "c", type: "commissions", yearly: 250, count: 10 }], {
      catalog: [],
    });
    expect(commissions[0].benefitId).toBe("review:commissions");
    expect(
      match([{ key: "c2", type: "commissions", yearly: 50, count: 10 }], { catalog: [] }),
    ).toEqual([]);
  });

  it("skips partner matches capped below the minimum saving", () => {
    expect(match([{ key: "fx-small", type: "fx", yearly: 50 }])).toEqual([]);
    expect(match([{ key: "m-small", type: "fxMarkup", total: 50, avgPct: 1.2, count: 3 }])).toEqual(
      [],
    );
    expect(match([{ key: "c-small", type: "commissions", yearly: 50, count: 3 }])).toEqual([]);
    expect(
      match([{ key: "fees-small", type: "fees", yearly: 80, count: 2 }], { catalog: [] }),
    ).toEqual([]);
  });

  it("skips non-positive price changes and small idle balances", () => {
    expect(match([{ key: "price:down", type: "price", name: "Down", from: 150, to: 100 }])).toEqual(
      [],
    );
    expect(match([{ key: "price:same", type: "price", name: "Same", from: 100, to: 100 }])).toEqual(
      [],
    );
    expect(match([{ key: "idle:small", type: "idle", amount: 1000, buffer: 0 }])).toEqual([]);
  });

  it("handles grocery leaks with missing category and small estimates", () => {
    const missingCategory = match(
      [{ key: "leak:Shop", type: "leak", name: "Shop", count: 8, monthly: 400 }],
      {
        transactions: [...baseTxns, tx("2026-11-02", "Shop", -400)],
      },
    );
    expect(missingCategory[0]).toMatchObject({
      benefitId: "review:leak:Shop",
      kind: "reviewOnly",
    });

    const smallGrocery = match(
      [{ key: "leak:ShopSmall", type: "leak", name: "Shop", count: 8, monthly: 100 }],
      {
        transactions: [...baseTxns, tx("2026-11-02", "Shop", -100, "expense", "Groceries")],
      },
    );
    expect(smallGrocery).toEqual([]);

    const tiny = match([{ key: "leak:Cafe", type: "leak", name: "Cafe", count: 8, monthly: 5 }], {
      transactions: [...baseTxns, tx("2026-11-02", "Cafe", -5, "expense", "Restaurants")],
    });
    expect(tiny).toEqual([]);
  });

  it("handles shaban, low-premium, life and missing-insured overlaps", () => {
    const shaban = match([], {
      policies: [
        { name: "Health A", kind: "health", insured: "Dana", monthlyPremium: 200 },
        { name: "Surgery B", kind: "shaban", insured: "Dana", monthlyPremium: 50 },
        { name: "Car C", kind: "car", insured: "Dana", monthlyPremium: 30 },
      ],
    });
    expect(shaban[0]).toMatchObject({
      benefitId: "review:insurance",
      estimatedAnnualSaving: 600,
    });

    const low = match([], {
      policies: [
        { name: "Health A", kind: "health", insured: "Dana", monthlyPremium: 3 },
        { name: "Health B", kind: "health", insured: "Dana", monthlyPremium: 4 },
      ],
    });
    expect(low).toEqual([]);

    const life = match([], {
      policies: [
        { name: "Life A", kind: "life", insured: "Dana", monthlyPremium: 200 },
        { name: "Mortgage B", kind: "mortgage_life", insured: "Dana", monthlyPremium: 100 },
      ],
    });
    expect(life).toEqual([]);

    const noInsured = match([], {
      policies: [
        { name: "Health X", kind: "health", monthlyPremium: 40 },
        { name: "Health Y", kind: "health", monthlyPremium: 30 },
      ],
    });
    expect(noInsured[0]).toMatchObject({
      benefitId: "review:insurance",
      estimatedAnnualSaving: 360,
    });
  });

  it("derives liquid and checking balances from assets", () => {
    const assets: BenefitAsset[] = [
      {
        id: 1,
        name: "Cash",
        type: "cash",
        valueIls: 5000,
        monthlyDeposit: null,
        feeDeposit: null,
        feeBalance: null,
      },
      {
        id: 2,
        name: "Deposit",
        type: "deposit",
        valueIls: 7000,
        monthlyDeposit: null,
        feeDeposit: null,
        feeBalance: null,
      },
      {
        id: 3,
        name: "Bank",
        type: "bank",
        valueIls: 3000,
        monthlyDeposit: null,
        feeDeposit: null,
        feeBalance: null,
      },
      {
        id: 4,
        name: "NoValue",
        type: "cash",
        valueIls: null,
        monthlyDeposit: null,
        feeDeposit: null,
        feeBalance: null,
      },
      {
        id: 5,
        name: "Fund",
        type: "pension",
        valueIls: 1000,
        monthlyDeposit: null,
        feeDeposit: null,
        feeBalance: null,
      },
    ];
    const matches = matchBenefits({
      suggestions: [feesSuggestion],
      transactions: baseTxns,
      assets,
      today: TODAY,
      catalog,
      locale: "en",
    });
    expect(matches[0]).toMatchObject({
      benefitId: "onezero-bank",
      eligibility: "checkTerms",
    });
  });

  it("defaults locale and optional inputs when omitted", () => {
    const matches = matchBenefits({
      suggestions: [feesSuggestion],
      transactions: baseTxns,
      today: TODAY,
      catalog,
    });
    expect(matches[0].title).toBe(bankOffer().translations.he.title);
    expect(matches[0].eligibility).toBe("checkTerms");
  });

  it("uses the known liquid balance when only liquid is provided", () => {
    const matches = match([feesSuggestion], { checking: undefined, liquid: 20_000 });
    expect(matches[0].eligibility).toBe("checkTerms");
  });

  it("marks evidence as thin with fewer than three months of data", () => {
    const thinTxns = [
      tx("2026-11-01", "דמי ניהול חשבון", -30),
      tx("2026-12-01", "דמי ניהול חשבון", -30),
    ];
    const matches = match([feesSuggestion], { transactions: thinTxns });
    expect(matches[0].confidence).toBe("low");
    expect(matches[0].evidence.join(" ")).toMatch(/less than three months/i);
  });

  it("accepts an explicit empty policy list", () => {
    const policies: BenefitPolicy[] = [];
    expect(match([], { policies })).toEqual([]);
  });
});
