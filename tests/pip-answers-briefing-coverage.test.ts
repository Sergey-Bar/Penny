import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PipBriefing, PipLocale, PipToolResult } from "@/lib/pip";

const mocks = vi.hoisted(() => ({
  facts: {} as Record<string, unknown>,
  attention: { uncategorized: 0 },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/pip/facts", () => ({
  cashFact: () => mocks.facts.cash,
  budgetFact: () => mocks.facts.budget,
  recurringFact: () => mocks.facts.recurring,
  feesFact: () => mocks.facts.fees,
  insightsFact: () => mocks.facts.insights,
  syncFact: () => mocks.facts.sync,
  pensionFact: () => mocks.facts.pension,
  insuranceFact: () => mocks.facts.insurance,
  plannedFact: () => mocks.facts.planned,
  needsAttentionFact: () => mocks.attention,
}));

import { briefingText, buildBriefing } from "@/server/pip/briefing";
import { buildDeterministicAnswer } from "@/server/pip/answers";

const m = (amount: number) => ({
  amount,
  minor: Math.round(amount * 100),
  currency: "ILS",
  formatted: `${amount} ILS`,
});
const asOf = "2026-12-02T10:00:00.000Z";
const locales: PipLocale[] = ["en", "he", "fr", "ru"];

function facts(overrides: Record<string, unknown> = {}) {
  return {
    cash: { asOf, safeToSpend: m(100), billsDue: m(10), until: "2026-12-10" },
    budget: { asOf, planned: m(0), spent: m(0), elapsedPercent: 50 },
    recurring: { asOf, items: [] },
    fees: { asOf, yearlyFundFee: m(0), fundFees: [] },
    insights: { asOf, anomalies: [] },
    sync: { asOf, credentials: [] },
    pension: { asOf, confidence: "high" },
    insurance: { asOf, monthlyPremium: m(0), duplicateKinds: [], missingKinds: [] },
    planned: { asOf, overdue: 0 },
    ...overrides,
  };
}

const keys = async (locale: PipLocale) =>
  (await buildBriefing({ workspaceId: 1, locale, today: "2026-12-02" })).items.map(
    (item) => item.key,
  );
const item = async (locale: PipLocale, key: string) =>
  (await buildBriefing({ workspaceId: 1, locale, today: "2026-12-02" })).items.find(
    (entry) => entry.key === key,
  );

beforeEach(() => {
  mocks.facts = facts();
  mocks.attention.uncategorized = 0;
});

describe("buildBriefing locale and branch coverage", () => {
  it("renders every item type in every locale", async () => {
    for (const locale of locales) {
      mocks.facts = facts({
        cash: { ...(facts().cash as object), safeToSpend: m(-5) },
        budget: { asOf, planned: m(100), spent: m(150), elapsedPercent: 10 },
        recurring: {
          asOf,
          items: [
            { merchant: "Cloud", monthly: m(20) },
            { merchant: "Stream", monthly: m(30), priceChange: { from: m(10), to: m(30) } },
          ],
        },
        fees: { asOf, yearlyFundFee: m(50), fundFees: [{ feePercent: 0.6 }] },
        insights: { asOf, anomalies: [{ detail: "spike" }] },
        sync: { asOf, credentials: [{ provider: "leumi", status: "error" }] },
        pension: { asOf, confidence: "low" },
        insurance: {
          asOf,
          monthlyPremium: m(10),
          duplicateKinds: [{ kind: "life", count: 2 }],
          missingKinds: [],
        },
        planned: { asOf, overdue: 2 },
      });
      mocks.attention.uncategorized = 4;
      const result = await buildBriefing({ workspaceId: 1, locale, today: "2026-12-02" });
      expect(result.items.length).toBeGreaterThan(0);
    }
  });

  it("renders the alternate text branches in every locale", async () => {
    for (const locale of locales) {
      mocks.facts = facts({
        cash: { ...(facts().cash as object), safeToSpend: m(10), billsDue: m(30) },
        budget: { asOf, planned: m(100), spent: m(80), elapsedPercent: 20 },
        recurring: { asOf, items: [{ merchant: "Cloud", monthly: m(20) }] },
        fees: { asOf, yearlyFundFee: m(50), fundFees: [{ feePercent: 0.2 }] },
        insights: { asOf, anomalies: [{ detail: "other" }] },
        sync: { asOf, credentials: [{ provider: "max", status: "stale" }] },
        pension: { asOf, confidence: "high" },
        insurance: {
          asOf,
          monthlyPremium: m(10),
          duplicateKinds: [],
          missingKinds: ["car", "home", "life", "health"],
        },
        planned: { asOf, overdue: 0 },
      });
      mocks.attention.uncategorized = 2;
      const keysForLocale = await keys(locale);
      expect(keysForLocale).toHaveLength(3);
      expect(keysForLocale).toContain("bills_over_safe");
    }
  });

  it("renders the steady state and handles missing cash in every locale", async () => {
    for (const locale of locales) {
      expect(await keys(locale)).toEqual(["steady"]);
      const steady = await item(locale, "steady");
      expect(steady?.tone).toBe("good");
      mocks.facts = facts({ cash: { asOf, safeToSpend: null } });
      expect(await keys(locale)).toEqual(["steady"]);
      expect(await item(locale, "steady")).toBeTruthy();
    }
  });

  it("handles budget pace boundaries and fee conditions", async () => {
    mocks.facts = facts({ budget: { asOf, planned: 0, spent: m(100), elapsedPercent: 99 } });
    expect(await keys("en")).toEqual(["steady"]);

    mocks.facts = facts({ budget: { asOf, planned: m(100), spent: m(20), elapsedPercent: 10 } });
    expect(await keys("en")).not.toContain("budget_pace");

    mocks.facts = facts({ budget: { asOf, planned: m(100), spent: m(20), elapsedPercent: 50 } });
    expect(await keys("en")).toEqual(["steady"]);

    mocks.facts = facts({ budget: { asOf, planned: m(100), spent: m(100), elapsedPercent: 90 } });
    expect(await keys("en")).toEqual(["steady"]);

    mocks.facts = facts({
      fees: { asOf, yearlyFundFee: m(50), fundFees: [{ feePercent: undefined }] },
    });
    expect(await keys("en")).toEqual(["steady"]);

    mocks.facts = facts({ fees: { asOf, yearlyFundFee: m(0), fundFees: [{ feePercent: 0.9 }] } });
    expect(await keys("en")).toEqual(["steady"]);

    mocks.facts = facts({
      fees: { asOf, yearlyFundFee: m(50), fundFees: [{ feePercent: 0.6 }] },
    });
    expect(await keys("en")).toContain("fund_fees");
  });

  it("renders briefing headers in all locales with and without bodies", async () => {
    const briefing: PipBriefing = {
      asOf: "2026-12-02",
      generatedAt: asOf,
      items: [{ key: "steady", tone: "good", title: "T", body: "B", evidence: [] }],
    };
    for (const locale of locales) {
      expect(briefingText(briefing, locale, true).length).toBeGreaterThan(0);
      expect(briefingText(briefing, locale, false)).toContain("T: B");
    }
  });
});

const result = (tool: string, data: Record<string, unknown>, summary = ""): PipToolResult => ({
  tool,
  riskTier: "read",
  asOf,
  summary,
  evidence: { id: `ev:${tool}`, kind: tool, label: tool },
  data,
});

describe("buildDeterministicAnswer locale and branch coverage", () => {
  it("handles missing and present spending fields in every locale", () => {
    for (const locale of locales) {
      const missing = buildDeterministicAnswer({
        locale,
        results: [result("spending.summary", { period: { label: "2026-11" } }, "fallback summary")],
      });
      expect(missing).toContain("fallback summary");

      const scoped = buildDeterministicAnswer({
        locale,
        results: [
          result("spending.summary", {
            period: { label: "2026-11" },
            scope: "Food",
            spent: { amount: 1000, formatted: "1000" },
            categories: [
              { name: "Food", amount: { formatted: "800" } },
              { name: "Cafe", amount: { formatted: "200" } },
            ],
            merchants: [{ merchant: "Wolt", amount: { formatted: "300" } }],
            previous: { spent: { amount: 900 } },
          }),
        ],
      });
      expect(scoped).toContain("Food");

      const unscoped = buildDeterministicAnswer({
        locale,
        results: [
          result("spending.summary", {
            period: { label: "2026-11" },
            spent: { amount: 800, formatted: "800" },
            income: { formatted: "2000" },
            previous: { spent: { amount: 1000 } },
          }),
        ],
      });
      expect(unscoped).toContain("2000");
    }
  });

  it("handles spending comparison and income edge cases", () => {
    const spending = (data: Record<string, unknown>) =>
      buildDeterministicAnswer({
        locale: "en",
        results: [
          result("spending.summary", {
            period: { label: "2026-11" },
            spent: { amount: 1000, formatted: "1000" },
            ...data,
          }),
        ],
      });
    expect(spending({ previous: null })).toContain("1000");
    expect(spending({ previous: { spent: { amount: 0 } } })).not.toMatch(/higher|lower/);
    expect(spending({ previous: { spent: {} } })).not.toMatch(/higher|lower/);
    expect(spending({ previous: { spent: { amount: 1000 } } })).not.toMatch(/higher|lower/);
    expect(spending({ previous: { spent: { amount: 1030 } } })).toContain("lower");
    expect(spending({ previous: { spent: { amount: 980 } } })).toContain("higher");
    expect(spending({ income: undefined })).toContain("income was");
    expect(spending({ period: undefined })).toContain("In");
    for (const locale of locales) {
      const noIncome = buildDeterministicAnswer({
        locale,
        results: [
          result("spending.summary", {
            period: { label: "2026-11" },
            spent: { amount: 800, formatted: "800" },
          }),
        ],
      });
      expect(noIncome.length).toBeGreaterThan(0);
    }
  });

  it("handles cash answer variants in every locale", () => {
    for (const locale of locales) {
      const missing = buildDeterministicAnswer({
        locale,
        results: [result("cash.toPayday", { safeToSpend: null })],
      });
      expect(missing.length).toBeGreaterThan(0);

      const full = buildDeterministicAnswer({
        locale,
        results: [
          result("cash.toPayday", {
            safeToSpend: { formatted: "500" },
            until: "2026-12-10",
            daysLeft: 5,
            billsDue: { formatted: "100" },
            salaryExpected: { amount: 9000, formatted: "9000" },
          }),
        ],
      });
      expect(full).toContain("9000");

      const sparse = buildDeterministicAnswer({
        locale,
        results: [
          result("cash.toPayday", {
            safeToSpend: { formatted: "500" },
            until: "2026-12-10",
            daysLeft: 5,
          }),
        ],
      });
      expect(sparse).toMatch(/0/);
    }
  });

  it("skips zero, negative and amount-less expected salary", () => {
    for (const salaryExpected of [
      undefined,
      { amount: 0, formatted: "0" },
      { amount: -1, formatted: "-1" },
      { formatted: "unknown" },
    ]) {
      const answer = buildDeterministicAnswer({
        locale: "en",
        results: [
          result("cash.toPayday", {
            safeToSpend: { formatted: "500" },
            until: "2026-12-10",
            daysLeft: 5,
            salaryExpected,
          }),
        ],
      });
      expect(answer).not.toContain("Expected salary");
    }
  });

  it("handles recurring answer variants in every locale", () => {
    for (const locale of locales) {
      const missingItems = buildDeterministicAnswer({
        locale,
        results: [result("recurring.list", {})],
      });
      expect(missingItems.length).toBeGreaterThan(0);

      const empty = buildDeterministicAnswer({
        locale,
        results: [result("recurring.list", { items: [] })],
      });
      expect(empty.length).toBeGreaterThan(0);

      const withIncrease = buildDeterministicAnswer({
        locale,
        results: [
          result("recurring.list", {
            monthlyTotal: { formatted: "120" },
            items: [
              { merchant: "A", monthly: { formatted: "50" }, priceChange: { from: 40, to: 50 } },
              { merchant: "B", monthly: { formatted: "70" } },
            ],
          }),
        ],
      });
      expect(withIncrease).toContain("A");

      const noIncrease = buildDeterministicAnswer({
        locale,
        results: [
          result("recurring.list", {
            items: [{ merchant: "A", monthly: { formatted: "50" } }],
          }),
        ],
      });
      expect(noIncrease.length).toBeGreaterThan(0);
    }
  });

  it("handles budget answer variants in every locale", () => {
    for (const locale of locales) {
      for (const partial of [
        {},
        { spent: { formatted: "1" }, remaining: { formatted: "1" } },
        { planned: { formatted: "1" }, remaining: { formatted: "1" } },
        { planned: { formatted: "1" }, spent: { formatted: "1" } },
      ]) {
        const answer = buildDeterministicAnswer({
          locale,
          results: [result("budgets.status", partial, "fallback budget")],
        });
        expect(answer).toContain("fallback budget");
      }

      const over = buildDeterministicAnswer({
        locale,
        results: [
          result("budgets.status", {
            planned: { formatted: "100" },
            spent: { formatted: "150" },
            remaining: { formatted: "-50" },
            elapsedPercent: 60,
            lines: [
              { name: "Food", usedRatio: 1.5, remaining: { formatted: "-10" } },
              { name: "Rent", usedRatio: 0.5, remaining: { formatted: "10" } },
            ],
          }),
        ],
      });
      expect(over).toContain("Food");

      const noOver = buildDeterministicAnswer({
        locale,
        results: [
          result("budgets.status", {
            planned: { formatted: "100" },
            spent: { formatted: "50" },
            remaining: { formatted: "50" },
            lines: [{ name: "Rent", usedRatio: 0.5, remaining: { formatted: "10" } }],
          }),
        ],
      });
      expect(noOver.length).toBeGreaterThan(0);

      const noLines = buildDeterministicAnswer({
        locale,
        results: [
          result("budgets.status", {
            planned: { formatted: "100" },
            spent: { formatted: "50" },
            remaining: { formatted: "50" },
          }),
        ],
      });
      expect(noLines.length).toBeGreaterThan(0);
    }
  });

  it("handles knowledge answer variants in every locale", () => {
    const entry = {
      title: "Title",
      body: "Body",
      source: "Source",
      citation: "Citation",
    };
    for (const locale of locales) {
      const missing = buildDeterministicAnswer({
        locale,
        results: [result("knowledge.search", {})],
      });
      expect(missing.length).toBeGreaterThan(0);

      const empty = buildDeterministicAnswer({
        locale,
        results: [result("knowledge.search", { entries: [] })],
      });
      expect(empty.length).toBeGreaterThan(0);

      const one = buildDeterministicAnswer({
        locale,
        results: [result("knowledge.search", { entries: [entry] })],
      });
      expect(one).toContain("Source");

      const two = buildDeterministicAnswer({
        locale,
        results: [
          result("knowledge.search", {
            entries: [entry, { ...entry, title: "Second", body: "More" }],
          }),
        ],
      });
      expect(two).toContain("Second");
    }
  });

  it("handles calculator answer variants in every locale", () => {
    for (const locale of locales) {
      const noOutputs = buildDeterministicAnswer({
        locale,
        results: [result("calculator.run", { name: "compound" }, "calc fallback")],
      });
      expect(noOutputs).toContain("calc fallback");

      const withAssumptions = buildDeterministicAnswer({
        locale,
        results: [
          result("calculator.run", {
            name: "compound",
            outputs: { balance: { value: 100, formatted: "100" } },
            assumptions: ["a", "b"],
          }),
        ],
      });
      expect(withAssumptions).toContain("a");

      const noAssumptions = buildDeterministicAnswer({
        locale,
        results: [
          result("calculator.run", {
            name: "compound",
            outputs: { balance: { value: 100, formatted: "100" } },
          }),
        ],
      });
      expect(noAssumptions).toContain("100");
    }
  });

  it("handles generic fallback, summary filtering and truncation", () => {
    for (const locale of locales) {
      const empty = buildDeterministicAnswer({ locale, results: [] });
      expect(empty.length).toBeGreaterThan(0);
      const emptySummaries = buildDeterministicAnswer({
        locale,
        results: [result("other.tool", {}, ""), result("other.tool", {}, "   ")],
      });
      expect(emptySummaries.length).toBeGreaterThan(0);
    }
    const mixed = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("a.tool", {}, "first"),
        result("b.tool", {}, ""),
        result("c.tool", {}, "second"),
        result("d.tool", {}, "third"),
        result("e.tool", {}, "fourth"),
      ],
    });
    expect(mixed).toContain("first");
    const long = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("knowledge.search", {
          entries: [
            { title: "T", body: "x".repeat(600), source: "S", citation: "C" },
            { title: "U", body: "y".repeat(600), source: "S", citation: "C" },
          ],
        }),
      ],
    });
    expect(long.endsWith("\u2026")).toBe(true);
    expect(long.length).toBe(898);
  });
});
