import { describe, expect, it } from "vitest";
import { selectInsights, suggestionToInsight, type InsightDraft } from "@/lib/insight-evidence";
import type { Suggestion } from "@/lib/suggestions";

const today = "2026-11-29";

describe("suggestionToInsight", () => {
  it("maps a duplicate charge to evidence and an avoidable cost", () => {
    const suggestion = {
      key: "duplicate:2026-11-20:סופר:120",
      type: "duplicate",
      name: "סופר",
      amount: 120,
      date: "2026-11-20",
    } satisfies Suggestion;

    const insight = suggestionToInsight(suggestion, today);

    expect(insight.domain).toBe("cashflow");
    expect(insight.impactIls).toBe(120);
    expect(insight.impactKind).toBe("avoid_cost");
    expect(insight.evidence).toHaveLength(1);
    expect(insight.evidence[0]).toMatchObject({
      kind: "transaction",
      asOf: "2026-11-20",
      confidence: 0.7,
    });
    expect(insight.qualityScore).toBeGreaterThanOrEqual(3);
    expect(insight.whatWouldChange).toContain("לא רלוונטי");
  });

  it("maps bank fees to a yearly amount with a formula", () => {
    const suggestion = {
      key: "fees:2026",
      type: "fees",
      yearly: 240,
      count: 4,
    } satisfies Suggestion;

    const insight = suggestionToInsight(suggestion, today);

    expect(insight.domain).toBe("fees");
    expect(insight.impactIls).toBe(240);
    expect(insight.impactKind).toBe("save");
    expect(insight.evidence[0].formula).toContain("240");
    expect(insight.action.href).toBe("/calculators/bank-fees");
  });

  it("maps trading commissions to a review insight", () => {
    const suggestion = {
      key: "commissions:2026",
      type: "commissions",
      yearly: 300,
      count: 5,
    } satisfies Suggestion;

    const insight = suggestionToInsight(suggestion, today);

    expect(insight.domain).toBe("fees");
    expect(insight.impactIls).toBe(300);
    expect(insight.impactKind).toBe("save");
    expect(insight.action.href).toBe("/investments");
    expect(insight.evidence[0].formula).toContain("300");
  });

  it("marks a thin emergency fund as a high-urgency risk", () => {
    const suggestion = {
      key: "emergency:2026-11",
      type: "emergency",
      months: 1.5,
      target: 30_000,
    } satisfies Suggestion;

    const insight = suggestionToInsight(suggestion, today);

    expect(insight.domain).toBe("savings");
    expect(insight.impactKind).toBe("risk");
    expect(insight.urgency).toBe(5);
    expect(insight.evidence[0].kind).toBe("account");
  });

  it("carries the tax-refund caveat into the evidence", () => {
    const suggestion = {
      key: "taxRefund:2024",
      type: "taxRefund",
      year: 2024,
      reason: "twoEmployers",
      payers: 2,
      months: 12,
    } satisfies Suggestion;

    const insight = suggestionToInsight(suggestion, today);

    expect(insight.domain).toBe("tax");
    expect(insight.evidence[0].formula).toContain("2");
    expect(insight.tradeoffs.join(" ")).toContain("אינו קביעה");
  });
});

describe("selectInsights", () => {
  const duplicate = (name: string, amount: number): InsightDraft =>
    suggestionToInsight(
      {
        key: `duplicate:2026-11-20:${name}:${amount}`,
        type: "duplicate",
        name,
        amount,
        date: "2026-11-20",
      } satisfies Suggestion,
      today,
    );

  it("caps the feed and keeps one row per dedupe key", () => {
    const row = duplicate("סופר", 120);
    const selected = selectInsights([row, row, duplicate("דלק", 200), duplicate("קפה", 30)], {
      perDomain: 3,
    });

    expect(selected).toHaveLength(3);
    expect(new Set(selected.map((insight) => insight.dedupeKey)).size).toBe(3);
  });

  it("limits how many insights one domain can occupy", () => {
    const selected = selectInsights(
      [duplicate("א", 100), duplicate("ב", 200), duplicate("ג", 300), duplicate("ד", 400)],
      { limit: 5, perDomain: 2 },
    );

    expect(selected).toHaveLength(2);
    expect(selected.every((insight) => insight.domain === "cashflow")).toBe(true);
  });

  it("drops an insight without evidence", () => {
    const empty: InsightDraft = { ...duplicate("סופר", 120), evidence: [] };

    expect(selectInsights([empty])).toEqual([]);
  });

  it("puts a larger avoidable cost ahead of a smaller one", () => {
    const selected = selectInsights([duplicate("קטן", 50), duplicate("גדול", 900)], {
      limit: 1,
    });

    expect(selected[0].impactIls).toBe(900);
  });
});

describe("suggestionToInsight coverage of every suggestion type", () => {
  it("maps policies, debts and portfolios as admin follow-ups", () => {
    const policy = suggestionToInsight(
      {
        key: "policy:harel",
        type: "policy",
        name: "Harel",
        policyKind: "health",
        monthly: 100.4,
      } satisfies Suggestion,
      today,
    );
    expect(policy).toMatchObject({
      domain: "insurance",
      impactKind: "admin",
      urgency: 3,
      qualityScore: 4,
    });
    expect(policy.impactIls).toBe(1205);
    expect(policy.evidence[0]).toMatchObject({ kind: "policy", href: "/insurance" });

    const mortgage = suggestionToInsight(
      { key: "debt:home", type: "debt", name: "Home", debtType: "mortgage", monthly: 1000 },
      today,
    );
    expect(mortgage).toMatchObject({ domain: "debt", impactKind: "admin", urgency: 3 });
    expect(mortgage.impactIls).toBe(12_000);
    expect(mortgage.title).toContain("משכנתא");
    expect(mortgage.evidence[0].kind).toBe("asset");

    const loan = suggestionToInsight(
      { key: "debt:car", type: "debt", name: "Car", debtType: "loan", monthly: 500 },
      today,
    );
    expect(loan.title).toContain("הלוואה");
    expect(loan.title).not.toBe(mortgage.title);

    const portfolio = suggestionToInsight(
      { key: "portfolio:broker", type: "portfolio", name: "Broker", monthly: 250 },
      today,
    );
    expect(portfolio).toMatchObject({ domain: "portfolio", impactKind: "admin" });
    expect(portfolio.impactIls).toBe(3000);
    expect(portfolio.action.href).toBe("/investments");
  });

  it("maps fees, interest, fx and fx markup with their yearly impact", () => {
    const interest = suggestionToInsight(
      { key: "interest:2026", type: "interest", yearly: 300 },
      today,
    );
    expect(interest).toMatchObject({
      domain: "debt",
      impactKind: "avoid_cost",
      urgency: 5,
      qualityScore: 5,
    });
    expect(interest.impactIls).toBe(600);

    const fx = suggestionToInsight({ key: "fx:2026", type: "fx", yearly: 150 }, today);
    expect(fx).toMatchObject({ domain: "fees", impactKind: "avoid_cost", urgency: 3 });
    expect(fx.impactIls).toBe(150);
    expect(fx.qualityScore).toBe(5);

    const markup = suggestionToInsight(
      { key: "fxMarkup:2026", type: "fxMarkup", total: 123.45, avgPct: 2.5, count: 4 },
      today,
    );
    expect(markup).toMatchObject({ domain: "fees", impactKind: "avoid_cost", urgency: 4 });
    expect(markup.impactIls).toBe(123);
    expect(markup.evidence[0].formula).toBe("123 ₪");
  });

  it("maps a subscription price rise to the yearly difference", () => {
    const price = suggestionToInsight(
      { key: "price:netflix:120", type: "price", name: "Netflix", from: 100, to: 120 },
      today,
    );

    expect(price).toMatchObject({ domain: "subscriptions", impactKind: "avoid_cost", urgency: 4 });
    expect(price.impactIls).toBe(240);
    expect(price.qualityScore).toBe(5);
    expect(price.evidence[0].formula).toBe("100 → 120 ₪");
  });

  it("maps payday, rule, leak, spike and idle suggestions", () => {
    const payday = suggestionToInsight({ key: "payday:10", type: "payday", day: 10 }, today);
    expect(payday).toMatchObject({ domain: "cashflow", impactKind: "admin", urgency: 2 });
    expect(payday.impactIls).toBeNull();
    expect(payday.qualityScore).toBe(4);
    expect(payday.evidence[0].formula).toBe("יום 10");

    const rule = suggestionToInsight(
      {
        key: "rule:shop:3",
        type: "rule",
        merchant: "Shop",
        categoryId: 3,
        categoryName: "Food",
        count: 4,
      },
      today,
    );
    expect(rule).toMatchObject({ domain: "data", impactKind: "admin", urgency: 2 });
    expect(rule.evidence[0].formula).toBe("4 תיקונים");

    const leak = suggestionToInsight(
      { key: "leak:2026-11:coffee", type: "leak", name: "Coffee", count: 7, monthly: 45.6 },
      today,
    );
    expect(leak).toMatchObject({ domain: "cashflow", impactKind: "save", urgency: 2 });
    expect(leak.impactIls).toBe(547);
    expect(leak.qualityScore).toBe(3);

    const spike = suggestionToInsight(
      {
        key: "spike:2026-11:Food",
        type: "spike",
        category: "Food",
        current: 300,
        avg: 100,
        pct: 200,
      },
      today,
    );
    expect(spike).toMatchObject({ domain: "cashflow", impactKind: "avoid_cost" });
    expect(spike.impactIls).toBe(600);
    expect(spike.evidence[0].formula).toBe("300 ₪ מול 100 ₪");

    const idle = suggestionToInsight(
      { key: "idle:2026-11", type: "idle", amount: 10_000, buffer: 3000 },
      today,
    );
    expect(idle).toMatchObject({ domain: "savings", impactKind: "growth", urgency: 2 });
    expect(idle.impactIls).toBe(400);
    expect(idle.evidence[0].kind).toBe("account");
  });

  it("uses the gap wording for a tax refund caused by missing salary months", () => {
    const gap = suggestionToInsight(
      {
        key: "taxRefund:2025",
        type: "taxRefund",
        year: 2025,
        reason: "gap",
        payers: 1,
        months: 6,
      },
      today,
    );

    expect(gap.evidence[0].formula).toBe("6 חודשים");
    expect(gap.why).toContain("6");
    expect(gap.impactIls).toBe(3000);
    expect(gap.qualityScore).toBe(3);
  });

  it("throws for an unknown suggestion type instead of silently dropping it", () => {
    expect(() =>
      suggestionToInsight({ key: "mystery", type: "mystery" } as unknown as Suggestion, today),
    ).toThrow(/Unhandled suggestion type/);
  });
});

describe("selectInsights quality filtering", () => {
  it("honors minQuality and the default limit", () => {
    const fee = suggestionToInsight(
      { key: "fees:2026", type: "fees", yearly: 240, count: 4 },
      today,
    );
    const duplicateRow = suggestionToInsight(
      {
        key: "duplicate:2026-11-20:Shop:120",
        type: "duplicate",
        name: "Shop",
        amount: 120,
        date: "2026-11-20",
      },
      today,
    );
    const emergency = suggestionToInsight(
      { key: "emergency:2026-11", type: "emergency", months: 1.5, target: 30_000 },
      today,
    );
    const leak = suggestionToInsight(
      { key: "leak:2026-11:coffee", type: "leak", name: "Coffee", count: 7, monthly: 45.6 },
      today,
    );
    const payday = suggestionToInsight({ key: "payday:10", type: "payday", day: 10 }, today);

    expect(selectInsights([{ ...duplicateRow, qualityScore: 1 }], { minQuality: 3 })).toEqual([]);
    expect(selectInsights([fee, duplicateRow, emergency, leak, payday])).toHaveLength(3);
  });
});

describe("pension deposit gap evidence", () => {
  it("maps a gap with a last deposit and one without", () => {
    const withLast = suggestionToInsight(
      {
        key: "pensionGap:1",
        type: "pensionGap",
        name: "??? ?????",
        member: null,
        expectedMonth: "2026-11",
        lastDeposit: "2026-08",
        monthsMissing: 3,
        thresholdMonths: 2,
        regularDeposit: 1_000,
      },
      today,
    );
    expect(withLast.domain).toBe("pension");
    expect(withLast.impactKind).toBe("admin");
    expect(withLast.evidence[0].formula).toContain("2026-08");
    expect(withLast.why).toContain("3");

    const without = suggestionToInsight(
      {
        key: "pensionGap:2",
        type: "pensionGap",
        name: "??? ???",
        member: null,
        expectedMonth: "2026-11",
        lastDeposit: null,
        monthsMissing: null,
        thresholdMonths: 2,
        regularDeposit: null,
      },
      today,
    );
    expect(without.why).toContain("לא נמצאה");
    expect(without.evidence[0].formula).toContain("לא נרשמה");
  });
});
