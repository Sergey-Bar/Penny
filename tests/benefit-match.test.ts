import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Suggestion, SuggestionTxn } from "@/lib/suggestions";
import {
  forYouMatches,
  matchBenefits,
  parseBenefitCatalog,
  sortBenefitMatches,
  worthCheckingMatches,
  type BenefitOffer,
  type BenefitPolicy,
} from "@/lib/benefits";
import { eligibilityFor } from "@/lib/benefits/eligibility";

const raw = JSON.parse(
  readFileSync(path.join(process.cwd(), "data", "benefits.json"), "utf8"),
) as unknown;
const catalog = parseBenefitCatalog(raw);
const TODAY = "2026-12-24";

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

const feesSuggestion: Suggestion = { key: "fees:2026", type: "fees", yearly: 300, count: 6 };

describe("benefit matching", () => {
  it("matches bank fees to the bank offer and caps the saving", () => {
    const matches = match([feesSuggestion]);
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({
      benefitId: "onezero-bank",
      opportunityType: "fees",
      kind: "partnerOffer",
      estimatedAnnualSaving: 300,
      eligibility: "checkTerms",
      confidence: "high",
      stale: false,
    });
    expect(matches[0].reason).toContain("₪300");
    expect(matches[0].savingBasis).toContain("₪600");
    expect(matches[0].evidence.join(" ")).not.toContain("דמי כרטיס");
    expect(matches[0].dismissKey).toBe("benefit:onezero-bank");
  });

  it("shows no match below ₪100 a year", () => {
    const matches = match([{ ...feesSuggestion, yearly: 80 }]);
    expect(matches).toEqual([]);
  });

  it("nets fee refunds in the account/card fee breakdown", () => {
    const withRefund = match([feesSuggestion], {
      transactions: [...baseTxns, tx("2026-07-01", "דמי ניהול חשבון החזר", 60, "income")],
    });
    const evidence = withRefund[0].evidence.join(" ");
    expect(evidence).toContain("120");
    expect(evidence).not.toContain("180");
  });

  it("limits the fee breakdown to calendar days through today", () => {
    const matches = match([feesSuggestion], {
      transactions: [
        ...baseTxns,
        tx("2026-12-24T10:00:00", "דמי ניהול חשבון", -60),
        tx("2026-12-25", "דמי ניהול חשבון", -100),
      ],
    });
    const evidence = matches[0].evidence.join(" ");
    expect(evidence).toContain("240");
    expect(evidence).not.toContain("340");
  });

  it("matches conversion fees to a bank offer with no FX fees", () => {
    const matches = match([{ key: "fx:2026", type: "fx", yearly: 240 }]);
    expect(matches[0]).toMatchObject({ opportunityType: "fx", benefitId: "onezero-bank" });
  });

  it("matches card markup to the bank offer", () => {
    const matches = match([
      { key: "fxMarkup:2026", type: "fxMarkup", total: 180, avgPct: 1.2, count: 9 },
    ]);
    expect(matches[0]).toMatchObject({ opportunityType: "fxMarkup", estimatedAnnualSaving: 180 });
  });

  it("picks the trading offer with the highest capped saving", () => {
    const matches = match([
      { key: "commissions:2026", type: "commissions", yearly: 250, count: 12 },
    ]);
    expect(matches[0]).toMatchObject({
      benefitId: "ibi-trade",
      opportunityType: "commissions",
      estimatedAnnualSaving: 250,
    });
  });

  it("prefers an affordable trading offer over one whose deposit is out of reach", () => {
    const matches = match(
      [{ key: "commissions:2026", type: "commissions", yearly: 250, count: 12 }],
      { checking: 6000 },
    );
    expect(matches[0].benefitId).toBe("meitav-trade");
    expect(matches[0].eligibility).toBe("checkTerms");
  });

  it("treats a missing balance as unknown, not as zero", () => {
    const noAssets = match([feesSuggestion], { checking: undefined, liquid: undefined });
    expect(noAssets[0].eligibility).toBe("checkTerms");
    const zeroUnknown = match([feesSuggestion], { checking: 0, liquid: 0 });
    expect(zeroUnknown[0].eligibility).toBe("checkTerms");
  });

  it("uses savings when the checking balance is zero", () => {
    const matches = match(
      [{ key: "commissions:2026", type: "commissions", yearly: 250, count: 12 }],
      { checking: 0, liquid: 20_000 },
    );
    expect(matches[0].benefitId).toBe("ibi-trade");
    expect(matches[0].eligibility).toBe("checkTerms");
  });

  it("adds bank and deposit balances instead of taking only the larger pool", () => {
    const matches = match(
      [{ key: "commissions:2026", type: "commissions", yearly: 250, count: 12 }],
      {
        checking: undefined,
        liquid: undefined,
        assets: [
          {
            id: 1,
            name: "Checking",
            type: "bank",
            valueIls: 6_000,
            monthlyDeposit: null,
            feeDeposit: null,
            feeBalance: null,
          },
          {
            id: 2,
            name: "Savings",
            type: "deposit",
            valueIls: 6_000,
            monthlyDeposit: null,
            feeDeposit: null,
            feeBalance: null,
          },
        ],
      },
    );
    expect(matches[0].benefitId).toBe("psagot-trade");
    expect(matches[0].estimatedAnnualSaving).toBe(200);
  });

  it("keeps overdraft interest review-only", () => {
    const matches = match([{ key: "interest:2026", type: "interest", yearly: 420 }]);
    expect(matches[0]).toMatchObject({
      benefitId: "review:overdraft",
      kind: "reviewOnly",
      actionHref: "/loans",
    });
    expect(matches[0].dismissKey).toBe("benefit:review:overdraft");
  });

  it("keeps pension and study-fund fee gaps review-only", () => {
    const matches = match([], {
      assets: [
        {
          id: 1,
          name: "Pension",
          type: "pension",
          valueIls: 100_000,
          monthlyDeposit: 0,
          feeDeposit: 0,
          feeBalance: 1.5,
        },
      ],
    });
    expect(matches[0]).toMatchObject({ benefitId: "review:fund-fees", kind: "reviewOnly" });
    expect(matches[0].estimatedAnnualSaving).toBeGreaterThan(100);
  });

  it("keeps overlapping insurance review-only without an affiliate CTA", () => {
    const policies: BenefitPolicy[] = [
      { name: "Health A", kind: "health", insured: "Dana", monthlyPremium: 200 },
      { name: "Health B", kind: "health", insured: "Dana", monthlyPremium: 180 },
    ];
    const matches = match([], { policies });
    expect(matches[0]).toMatchObject({
      benefitId: "review:insurance",
      kind: "reviewOnly",
      actionHref: "/insurance",
    });
    expect(matches[0].estimatedAnnualSaving).toBe(2160);
  });

  it("prices overlapping insurance when insured names differ only in spacing", () => {
    const policies: BenefitPolicy[] = [
      { name: "Health A", kind: "health", insured: "Dana  Cohen", monthlyPremium: 200 },
      { name: "Health B", kind: "health", insured: "dana cohen", monthlyPremium: 180 },
    ];
    const matches = match([], { policies });
    expect(matches[0]).toMatchObject({
      benefitId: "review:insurance",
      estimatedAnnualSaving: 2160,
    });
  });

  it("keeps price rises review-only", () => {
    const matches = match([
      { key: "price:Example:150", type: "price", name: "Example", from: 100, to: 150 },
    ]);
    expect(matches[0]).toMatchObject({ benefitId: "review:price", kind: "reviewOnly" });
    expect(matches[0].estimatedAnnualSaving).toBe(600);
  });

  it("adds multiple price rises into one review-only finding", () => {
    const matches = match([
      { key: "price:A:150", type: "price", name: "A", from: 100, to: 150 },
      { key: "price:B:75", type: "price", name: "B", from: 50, to: 75 },
    ]);
    const prices = matches.filter((entry) => entry.benefitId === "review:price");
    expect(prices).toHaveLength(1);
    expect(prices[0].estimatedAnnualSaving).toBe(900);
    expect(prices[0].evidence[0]).toContain("A, B");
  });

  it("matches a grocery leak to the everyday offer, and other leaks review-only", () => {
    const grocery = match(
      [{ key: "leak:2026-11:Shop", type: "leak", name: "Shop", count: 8, monthly: 400 }],
      {
        transactions: [...baseTxns, tx("2026-11-02", "Shop", -400, "expense", "Groceries")],
      },
    );
    expect(grocery[0]).toMatchObject({ benefitId: "riseup-cashflow", kind: "partnerOffer" });
    expect(grocery[0].estimatedAnnualSaving).toBe(336);

    const other = match(
      [{ key: "leak:2026-11:Cafe", type: "leak", name: "Cafe", count: 8, monthly: 200 }],
      {
        transactions: [...baseTxns, tx("2026-11-02", "Cafe", -200, "expense", "Restaurants")],
      },
    );
    expect(other[0]).toMatchObject({
      benefitId: "review:leak:Cafe",
      kind: "reviewOnly",
      dismissKey: "benefit:review:leak:Cafe",
    });
  });

  it("keeps idle cash review-only", () => {
    const matches = match([{ key: "idle:2026-11", type: "idle", amount: 10_000, buffer: 6000 }]);
    expect(matches[0]).toMatchObject({ benefitId: "review:idle", kind: "reviewOnly" });
    expect(matches[0].estimatedAnnualSaving).toBe(400);
  });

  it("ranks by saving, then confidence, then steps", () => {
    const matches = match([
      { key: "fees:2026", type: "fees", yearly: 300, count: 6 },
      { key: "commissions:2026", type: "commissions", yearly: 250, count: 10 },
      { key: "interest:2026", type: "interest", yearly: 120 },
    ]);
    expect(matches.map((entry) => entry.opportunityType)).toEqual([
      "fees",
      "commissions",
      "interest",
    ]);
  });

  it("does not change order when compensation metadata changes", () => {
    const withCompensation = catalog.map((offer) => ({
      ...offer,
      compensation: offer.affiliate ? "₪500" : null,
    }));
    const base = match([feesSuggestion], { catalog });
    const changed = match([feesSuggestion], { catalog: withCompensation });
    expect(changed.map((entry) => entry.id)).toEqual(base.map((entry) => entry.id));
  });

  it("hides expired offers from matches and from For you", () => {
    const expired = catalog.map((offer) =>
      offer.id === "onezero-bank" ? { ...offer, validUntil: "2026-01-01" } : offer,
    );
    const matches = match([feesSuggestion], { catalog: expired });
    expect(matches.some((entry) => entry.benefitId === "onezero-bank")).toBe(false);
    expect(forYouMatches(matches, expired, TODAY)).toEqual([]);
  });

  it("marks future-dated verification as stale", () => {
    const future = catalog.map((offer) =>
      offer.id === "onezero-bank" ? { ...offer, lastVerified: "2027-01-15" } : offer,
    );
    const matches = match([feesSuggestion], { catalog: future });
    expect(matches[0].stale).toBe(true);
    expect(forYouMatches(matches, future, TODAY)).toEqual([]);
  });

  it("treats zero known income as below a transfer minimum", () => {
    const offer = catalog.find((entry) => entry.eligibility.minMonthlyTransfer != null)!;
    expect(eligibilityFor(offer, { monthlyIncome: 0, months: 12 })).toBe("unlikely");
    expect(eligibilityFor(offer, { monthlyIncome: undefined, months: 12 })).toBe("checkTerms");
  });

  it("checks the terms when income is unknown for an offer with a transfer minimum", () => {
    const matches = match([feesSuggestion], {
      transactions: monthlyFees,
      checking: 20_000,
      liquid: undefined,
    });
    expect(matches[0].eligibility).toBe("checkTerms");

    const lowIncome = match([feesSuggestion], {
      transactions: [...monthlyFees, tx("2026-07-01", "משכורת", 3_000, "income")],
      checking: 20_000,
      liquid: undefined,
    });
    expect(lowIncome[0].eligibility).toBe("unlikely");
  });

  it("marks stale offers and keeps them out of For you", () => {
    const stale = catalog.map((offer) =>
      offer.id === "onezero-bank" ? { ...offer, lastVerified: "2026-01-01" } : offer,
    );
    const matches = match([feesSuggestion], { catalog: stale });
    expect(matches[0].stale).toBe(true);
    expect(forYouMatches(matches, stale, TODAY)).toEqual([]);
  });

  it("marks an unaffordable deposit unlikely and keeps it out of For you", () => {
    const matches = match([feesSuggestion], { checking: 100 });
    expect(matches[0].eligibility).toBe("unlikely");
    expect(forYouMatches(matches, catalog, TODAY)).toEqual([]);
  });

  it("filters dismissed matches", () => {
    const matches = match([feesSuggestion], { dismissed: ["benefit:onezero-bank"] });
    expect(matches).toEqual([]);
  });

  it("returns nothing when personalized matching is disabled", () => {
    expect(match([feesSuggestion], { enabled: false })).toEqual([]);
  });

  it("returns one primary bank match for two overlapping opportunities in For you", () => {
    const matches = match([feesSuggestion, { key: "fx:2026", type: "fx", yearly: 400 }]);
    const forYou = forYouMatches(matches, catalog, TODAY);
    expect(forYou).toHaveLength(1);
    expect(forYou[0].estimatedAnnualSaving).toBe(400);
  });

  it("sorts review-only findings by saving and excludes them from For you", () => {
    const matches = match([
      { key: "interest:2026", type: "interest", yearly: 120 },
      { key: "idle:2026-11", type: "idle", amount: 10_000, buffer: 6000 },
    ]);
    const worth = worthCheckingMatches(matches);
    expect(worth.map((entry) => entry.estimatedAnnualSaving)).toEqual([400, 120]);
    expect(forYouMatches(matches, catalog, TODAY)).toEqual([]);
  });

  it("keeps advice words out of match copy", () => {
    const matches = match([
      feesSuggestion,
      { key: "interest:2026", type: "interest", yearly: 420 },
      { key: "price:Example:150", type: "price", name: "Example", from: 100, to: 150 },
    ]);
    const copy = matches
      .flatMap((entry) => [entry.title, entry.reason, entry.savingBasis, ...entry.evidence])
      .join(" ");
    expect(copy).not.toMatch(/recommend|should switch|מומלץ|כדאי לעבור|рекоменд/i);
  });

  it("never reports the same match twice", () => {
    const matches = match([
      feesSuggestion,
      { key: "fees:2026:again", type: "fees", yearly: 300, count: 6 },
    ]);
    expect(new Set(matches.map((entry) => entry.id)).size).toBe(matches.length);
  });

  it("never matches the referral-only COVER offer into For you", () => {
    const matches = match([
      feesSuggestion,
      { key: "commissions:2026", type: "commissions", yearly: 250, count: 10 },
      { key: "leak:2026-11:Shop", type: "leak", name: "Shop", count: 8, monthly: 400 },
      { key: "interest:2026", type: "interest", yearly: 420 },
    ]);
    expect(matches.some((entry) => entry.benefitId === "cover-referral")).toBe(false);
    expect(
      forYouMatches(matches, catalog, TODAY).some((entry) => entry.benefitId === "cover-referral"),
    ).toBe(false);
  });

  it("exposes a deterministic sort helper", () => {
    const matches = match([
      feesSuggestion,
      { key: "commissions:2026", type: "commissions", yearly: 250, count: 10 },
    ]);
    expect(sortBenefitMatches(matches, catalog)).toEqual(matches);
  });

  it("uses the Russian copy when asked", () => {
    const matches = matchBenefits({
      suggestions: [feesSuggestion],
      transactions: baseTxns,
      today: TODAY,
      catalog,
      locale: "ru",
      checking,
    });
    expect(matches[0].reason).toContain("Банк");
    expect(matches[0].title).toBe(bankOffer().translations.ru.title);
  });
});
