import { beforeEach, describe, expect, it, vi } from "vitest";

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

const route = vi.hoisted(() => ({
  latestBriefing: vi.fn(),
  saveBriefing: vi.fn(),
  setBriefingFeedback: vi.fn(),
  israelToday: vi.fn(() => "2026-12-02"),
  isPipEnabled: vi.fn(() => true),
  workspaceId: vi.fn(() => 1),
}));
vi.mock("@/server/pip/repository", () => ({
  latestBriefing: route.latestBriefing,
  saveBriefing: route.saveBriefing,
  setBriefingFeedback: route.setBriefingFeedback,
}));
vi.mock("@/server/lib/date-utils", () => ({ israelToday: route.israelToday }));
vi.mock("@/server/lib/pip-mode", () => ({ isPipEnabled: route.isPipEnabled }));
vi.mock("@/server/lib/workspace-context", () => ({
  getWorkspaceIdFromRequest: route.workspaceId,
}));

import { briefingText, buildBriefing } from "@/server/pip/briefing";
import { expectTranslated } from "./locale-text";

const m = (amount: number) => ({
  amount,
  minor: Math.round(amount * 100),
  currency: "ILS",
  formatted: `${amount} ILS`,
});
const asOf = "2026-12-02T10:00:00.000Z";

function facts(overrides: Record<string, unknown> = {}) {
  return {
    cash: {
      asOf,
      safeToSpend: m(100),
      billsDue: m(10),
      until: "2026-12-10",
    },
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

const keys = async (locale: "he" | "en" = "en") =>
  (await buildBriefing({ workspaceId: 1, locale, today: "2026-12-02" })).items.map(
    (item) => item.key,
  );

beforeEach(() => {
  mocks.facts = facts();
  mocks.attention.uncategorized = 0;
  route.latestBriefing.mockReset();
  route.saveBriefing.mockReset();
  route.israelToday.mockReturnValue("2026-12-02");
  route.isPipEnabled.mockReturnValue(true);
  route.workspaceId.mockReturnValue(1);
});

describe("Pip briefing", () => {
  it("reports a negative safe-to-spend", async () => {
    mocks.facts = { ...facts(), cash: { ...(facts().cash as object), safeToSpend: m(-5) } };
    expect(await keys("he")).toContain("cash_negative");
  });

  it("reports bills larger than the available cash", async () => {
    mocks.facts = {
      ...facts(),
      cash: { ...(facts().cash as object), safeToSpend: m(10), billsDue: m(30) },
    };
    expect(await keys()).toContain("bills_over_safe");
  });

  it("reports an exceeded budget and a fast pace", async () => {
    mocks.facts = {
      ...facts(),
      budget: { asOf, planned: m(100), spent: m(120), elapsedPercent: 50 },
    };
    expect(await keys()).toContain("budget_over");

    mocks.facts = {
      ...facts(),
      budget: { asOf, planned: m(100), spent: m(80), elapsedPercent: 20 },
    };
    expect(await keys()).toContain("budget_pace");
  });

  it("reports a recurring price change", async () => {
    mocks.facts = {
      ...facts(),
      recurring: {
        asOf,
        items: [{ merchant: "Cloud", monthly: m(20), priceChange: { from: m(10), to: m(20) } }],
      },
    };
    expect(await keys("he")).toContain("price_change");
  });

  it("reports management fees only above half a percent", async () => {
    mocks.facts = {
      ...facts(),
      fees: { asOf, yearlyFundFee: m(50), fundFees: [{ feePercent: 0.6 }] },
    };
    expect(await keys()).toContain("fund_fees");
  });

  it("reports an anomaly", async () => {
    mocks.facts = {
      ...facts(),
      insights: { asOf, anomalies: [{ detail: "spike", amount: -5 }] },
    };
    expect(await keys()).toContain("anomaly");
  });

  it("reports an error or a stale sync connection", async () => {
    mocks.facts = {
      ...facts(),
      sync: { asOf, credentials: [{ provider: "leumi", status: "error" }] },
    };
    expect(await keys()).toContain("sync");

    mocks.facts = {
      ...facts(),
      sync: { asOf, credentials: [{ provider: "max", status: "stale" }] },
    };
    expect(await keys("he")).toContain("sync");
  });

  it("reports uncategorized rows", async () => {
    mocks.attention.uncategorized = 3;
    expect(await keys()).toContain("uncategorized");
  });

  it("reports missing pension data", async () => {
    mocks.facts = { ...facts(), pension: { asOf, confidence: "low" } };
    expect(await keys()).toContain("pension_missing");
  });

  it("reports duplicate and missing insurance cover", async () => {
    mocks.facts = {
      ...facts(),
      insurance: {
        asOf,
        monthlyPremium: m(10),
        duplicateKinds: [{ kind: "life", count: 2 }],
        missingKinds: [],
      },
    };
    expect(await keys()).toContain("insurance");

    mocks.facts = {
      ...facts(),
      insurance: {
        asOf,
        monthlyPremium: m(10),
        duplicateKinds: [],
        missingKinds: ["car", "home", "life", "health"],
      },
    };
    expect(await keys()).toContain("insurance");
  });

  it("reports an overdue planned item", async () => {
    mocks.facts = { ...facts(), planned: { asOf, overdue: 1 } };
    expect(await keys("he")).toContain("planned_overdue");
  });

  it("falls back to a steady picture and keeps at most three items", async () => {
    expect(await keys()).toEqual(["steady"]);
    mocks.facts = {
      ...facts(),
      cash: { ...(facts().cash as object), safeToSpend: m(-5) },
      planned: { asOf, overdue: 2 },
      insurance: { asOf, monthlyPremium: m(1), duplicateKinds: [], missingKinds: ["car"] },
    };
    expect(
      (await buildBriefing({ workspaceId: 1, locale: "en", today: "2026-12-02" })).items,
    ).toHaveLength(3);
  });

  it("renders a text briefing in both locales", async () => {
    const briefing = await buildBriefing({ workspaceId: 1, locale: "en", today: "2026-12-02" });
    expect(briefingText(briefing, "en")).toContain("Pip's daily briefing");
    expect(briefingText(briefing, "he")).toContain("פיפ");
  });
});

describe("Pip briefing route", () => {
  const getBriefing = async () => {
    const { GET } = await import("@/app/api/pip/briefing/route");
    return GET(new Request("http://localhost/api/pip/briefing?locale=en"));
  };

  it("rebuilds the briefing when the stored one is from an earlier Israeli day", async () => {
    route.latestBriefing.mockReturnValue({ asOf: "2026-12-01", generatedAt: asOf, items: [] });

    const response = await getBriefing();
    const body = (await response.json()) as { asOf: string };

    expect(body.asOf).toBe("2026-12-02");
    expect(route.saveBriefing).toHaveBeenCalledWith(
      expect.objectContaining({ asOf: "2026-12-02", locale: "en" }),
    );
  });

  it("returns today's stored briefing without rebuilding it", async () => {
    const stored = { asOf: "2026-12-02", generatedAt: asOf, items: [] };
    route.latestBriefing.mockReturnValue(stored);

    const response = await getBriefing();

    expect(await response.json()).toEqual(stored);
    expect(route.saveBriefing).not.toHaveBeenCalled();
  });
});

describe("briefing in French and Russian", () => {
  const cash = facts().cash as object;
  const insurance = { asOf, monthlyPremium: m(10), duplicateKinds: [], missingKinds: [] };
  const cases: Record<string, Record<string, unknown>> = {
    steady: {},
    cash_negative: { cash: { ...cash, safeToSpend: m(-5) } },
    bills_over_safe: { cash: { ...cash, safeToSpend: m(10), billsDue: m(30) } },
    budget_over: { budget: { asOf, planned: m(100), spent: m(120), elapsedPercent: 50 } },
    budget_pace: { budget: { asOf, planned: m(100), spent: m(80), elapsedPercent: 20 } },
    price_change: {
      recurring: {
        asOf,
        items: [{ merchant: "Cloud", monthly: m(20), priceChange: { from: m(10), to: m(20) } }],
      },
    },
    fund_fees: { fees: { asOf, yearlyFundFee: m(50), fundFees: [{ feePercent: 0.6 }] } },
    anomaly: { insights: { asOf, anomalies: [{ detail: "spike", amount: -5 }] } },
    sync: { sync: { asOf, credentials: [{ provider: "leumi", status: "error" }] } },
    pension_missing: { pension: { asOf, confidence: "low" } },
    insurance: { insurance: { ...insurance, duplicateKinds: [{ kind: "life", count: 2 }] } },
    planned_overdue: { planned: { asOf, overdue: 1 } },
  };
  const item = async (key: string, locale: "en" | "fr" | "ru") =>
    (await buildBriefing({ workspaceId: 1, locale, today: "2026-12-02" })).items.find(
      (i) => i.key === key,
    )!;

  it.each(Object.keys(cases).flatMap((key) => [[key, "fr"] as const, [key, "ru"] as const]))(
    "%s is translated to %s",
    async (key, locale) => {
      mocks.facts = facts(cases[key]);
      const english = await item(key, "en");
      const translated = await item(key, locale);
      expectTranslated(translated.title, english.title, locale);
      if (key !== "anomaly") expectTranslated(translated.body, english.body, locale);
      if (english.action) expectTranslated(translated.action!.label, english.action.label, locale);
    },
  );

  it.each(["fr", "ru"] as const)(
    "counts uncategorized rows and missing cover in %s",
    async (locale) => {
      mocks.attention.uncategorized = 3;
      expectTranslated(
        (await item("uncategorized", locale)).title,
        (await item("uncategorized", "en")).title,
        locale,
      );
      mocks.attention.uncategorized = 0;
      mocks.facts = facts({ insurance: { ...insurance, missingKinds: ["car", "home"] } });
      expectTranslated(
        (await item("insurance", locale)).title,
        (await item("insurance", "en")).title,
        locale,
      );
      const briefing = await buildBriefing({ workspaceId: 1, locale, today: "2026-12-02" });
      expectTranslated(briefingText(briefing, locale), briefingText(briefing, "en"), locale);
    },
  );
});
