import { describe, expect, it } from "vitest";
import { buildDeterministicAnswer } from "@/server/pip/answers";
import { briefingText } from "@/server/pip/briefing";
import type { PipBriefing, PipToolResult } from "@/lib/pip";
import { expectTranslated } from "./locale-text";

const spending: PipToolResult = {
  tool: "spending.summary",
  riskTier: "read",
  asOf: "2026-11-27T00:00:00.000Z",
  summary: "In 2026-11, spending was ₪1,235 and income was ₪12,000",
  evidence: { id: "ev:spending", kind: "spending.summary", label: "spending" },
  data: {
    period: { label: "2026-11" },
    spent: { amount: 1234.56, formatted: "₪1,235" },
    income: { amount: 12_000, formatted: "₪12,000" },
    categories: [{ name: "Food", amount: { formatted: "₪800" } }],
    merchants: [{ merchant: "Wolt", amount: { formatted: "₪300" } }],
    previous: { spent: { amount: 1000, formatted: "₪1,000" } },
  },
};

describe("Pip deterministic answers", () => {
  it("uses only the tool facts and compares to the previous period", () => {
    const answer = buildDeterministicAnswer({ locale: "en", results: [spending] });
    expect(answer).toContain("₪1,235");
    expect(answer).toContain("23%");
    expect(answer).toContain("Food");
    expect(answer).toContain("Wolt");
  });

  it("answers in Hebrew without inventing a provider", () => {
    const answer = buildDeterministicAnswer({ locale: "he", results: [spending] });
    expect(answer).toContain("₪1,235");
    expect(answer).toContain("הקטגוריות הגדולות");
  });

  it("names the scope when the question was about one category", () => {
    const scoped = {
      ...spending,
      data: {
        ...(spending.data as Record<string, unknown>),
        scope: "Groceries",
        income: { amount: 0, formatted: "₪0" },
      },
    } as PipToolResult;
    const answer = buildDeterministicAnswer({ locale: "en", results: [scoped] });
    expect(answer).toContain("On Groceries");
    expect(answer).not.toContain("income was");
  });

  it("falls back to a clear message when no tool succeeded", () => {
    const answer = buildDeterministicAnswer({ locale: "en", results: [] });
    expect(answer).toContain("more specific");
  });
});

const result = (tool: string, data: Record<string, unknown>, summary = ""): PipToolResult => ({
  tool,
  riskTier: "read",
  asOf: "2026-11-27T00:00:00.000Z",
  summary,
  evidence: { id: `ev:${tool}`, kind: tool, label: tool },
  data,
});

describe("Pip deterministic answer coverage", () => {
  it("explains cash to payday only when a synced balance exists", () => {
    const missing = buildDeterministicAnswer({
      locale: "en",
      results: [result("cash.toPayday", { ...{}, safeToSpend: null })],
    });
    expect(missing).toContain("no synced bank balance");

    const cash = buildDeterministicAnswer({
      locale: "he",
      results: [
        result("cash.toPayday", {
          safeToSpend: { formatted: "₪1,200" },
          until: "2026-12-10",
          daysLeft: 12,
          billsDue: { formatted: "₪400" },
          salaryExpected: { amount: 9000, formatted: "₪9,000" },
        }),
      ],
    });
    expect(cash).toContain("₪1,200");
    expect(cash).toContain("2026-12-10");
    expect(cash).toContain("₪9,000");
  });

  it("omits an expected salary when there is none", () => {
    const answer = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("cash.toPayday", {
          safeToSpend: { formatted: "₪500" },
          until: "2026-12-10",
          daysLeft: 5,
          billsDue: { formatted: "₪100" },
          salaryExpected: { amount: 0, formatted: "₪0" },
        }),
      ],
    });
    expect(answer).toContain("₪500 is available");
    expect(answer).not.toContain("Expected salary");
  });

  it("summarises recurring charges and warns about a price increase", () => {
    const empty = buildDeterministicAnswer({
      locale: "he",
      results: [result("recurring.list", { items: [] })],
    });
    expect(empty).toContain("לא נמצאו");

    const answer = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("recurring.list", {
          monthlyTotal: { formatted: "₪120" },
          items: [
            {
              merchant: "Netflix",
              monthly: { formatted: "₪60" },
              priceChange: { from: 50, to: 60 },
            },
            { merchant: "Spotify", monthly: { formatted: "₪60" } },
          ],
        }),
      ],
    });
    expect(answer).toContain("2 recurring charges");
    expect(answer).toContain("Netflix");
    expect(answer).toContain("increased in price");
  });

  it("reports budget overruns and ignores an incomplete budget fact", () => {
    const incomplete = buildDeterministicAnswer({
      locale: "en",
      results: [result("budgets.status", { planned: { formatted: "₪1,000" } })],
    });
    expect(incomplete).toContain("more specific");

    const answer = buildDeterministicAnswer({
      locale: "he",
      results: [
        result("budgets.status", {
          planned: { formatted: "₪1,000" },
          spent: { formatted: "₪1,100" },
          remaining: { formatted: "-₪100" },
          elapsedPercent: 80,
          lines: [
            { name: "Groceries", usedRatio: 1.2, remaining: { formatted: "-₪100" } },
            { name: "Transport", usedRatio: 0.4, remaining: { formatted: "₪200" } },
          ],
        }),
      ],
    });
    expect(answer).toContain("₪1,100");
    expect(answer).toContain("Groceries");
    expect(answer).not.toContain("Transport");
  });

  it("cites matching knowledge and calculator output with assumptions", () => {
    const noKnowledge = buildDeterministicAnswer({
      locale: "en",
      results: [result("knowledge.search", { entries: [] })],
    });
    expect(noKnowledge).toContain("No matching source");

    const answer = buildDeterministicAnswer({
      locale: "he",
      results: [
        result("knowledge.search", {
          entries: [
            { title: "Pension", body: "Save early.", source: "Guide", citation: "p1" },
            { title: "Fees", body: "Compare fees.", source: "Guide", citation: "p2" },
          ],
        }),
        result("calculator.run", {
          name: "Deposit",
          outputs: {
            monthly: { value: 1200, formatted: "₪1,200" },
            total: { value: 14400, formatted: "₪14,400" },
          },
          assumptions: ["6% yearly return", "10 years"],
        }),
      ],
    });
    expect(answer).toContain("Pension: Save early.");
    expect(answer).toContain("Fees: Compare fees.");
    expect(answer).toContain("מקור: Guide (p1)");
    expect(answer).toContain("monthly: ₪1,200");
    expect(answer).toContain("הנחות: 6% yearly return; 10 years.");
  });

  it("omits a spending fact with no amount and keeps an in-budget answer", () => {
    const noSpend = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("spending.summary", { period: { label: "2026-11" } }),
        result("unknown.tool", {}, "fallback summary"),
      ],
    });
    expect(noSpend).toBe("fallback summary");

    const scopedHebrew = buildDeterministicAnswer({
      locale: "he",
      results: [
        result("spending.summary", {
          period: { label: "2026-11" },
          scope: "Groceries",
          spent: { amount: 100, formatted: "₪100" },
        }),
      ],
    });
    expect(scopedHebrew).toContain("על Groceries");

    const inBudget = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("budgets.status", {
          planned: { formatted: "₪1,000" },
          spent: { formatted: "₪400" },
          remaining: { formatted: "₪600" },
          elapsedPercent: 40,
          lines: [{ name: "Food", usedRatio: 0.5, remaining: { formatted: "₪100" } }],
        }),
      ],
    });
    expect(inBudget).toContain("40% of the month has passed");
    expect(inBudget).not.toContain("Over budget");
  });

  it("drops an empty calculator result and uses generic tool summaries", () => {
    const emptyCalculator = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("calculator.run", { name: "Empty", outputs: {} }),
        result("unknown.tool", {}, "First summary"),
      ],
    });
    expect(emptyCalculator).toBe("First summary");

    const noSummary = buildDeterministicAnswer({
      locale: "he",
      results: [result("unknown.tool", {}, "")],
    });
    expect(noSummary).toContain("לא הצלחתי");

    const longSummary = "x".repeat(950);
    const truncated = buildDeterministicAnswer({
      locale: "en",
      results: [result("unknown.tool", {}, longSummary)],
    });
    expect(truncated.length).toBe(898);
    expect(truncated.endsWith("…")).toBe(true);
  });
});

describe("Pip briefing text", () => {
  it("turns the top three items into a short message", () => {
    const briefing: PipBriefing = {
      asOf: "2026-11-27",
      generatedAt: "2026-11-27T08:00:00.000Z",
      items: [
        {
          key: "cash",
          tone: "act",
          title: "Available cash is negative",
          body: "By 2026-11-30 there is a ₪300 shortfall.",
          evidence: [],
        },
        {
          key: "budget",
          tone: "watch",
          title: "Spending pace is high",
          body: "80% of the budget is used.",
          evidence: [],
        },
      ],
    };
    const text = briefingText(briefing, "en");
    expect(text).toContain("Pip's daily briefing");
    expect(text).toContain("Available cash is negative");
    expect(text).toContain("Spending pace is high");
  });
});
describe("Pip answer optional fact branches", () => {
  it("handles spending without a period, income or previous amount", () => {
    const noPeriodEn = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("spending.summary", {
          spent: { amount: 100, formatted: "₪100" },
        }),
      ],
    });
    expect(noPeriodEn).toContain("In , spending was ₪100 and income was .");

    const noPeriodHe = buildDeterministicAnswer({
      locale: "he",
      results: [result("spending.summary", { spent: { amount: 100, formatted: "₪100" } })],
    });
    expect(noPeriodHe).toContain("בתקופה  יצאו ₪100 ונכנסו .");

    const noCurrentAmount = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("spending.summary", {
          spent: { formatted: "₪100" },
          previous: { spent: { amount: 50, formatted: "₪50" } },
        }),
      ],
    });
    expect(noCurrentAmount).toContain("spending was ₪100");
    expect(noCurrentAmount).not.toContain("previous period");

    const tinyDelta = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("spending.summary", {
          spent: { amount: 100.4, formatted: "₪100" },
          previous: { spent: { amount: 100, formatted: "₪100" } },
        }),
      ],
    });
    expect(tinyDelta).not.toContain("previous period");

    const lower = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("spending.summary", {
          spent: { amount: 50, formatted: "₪50" },
          previous: { spent: { amount: 100, formatted: "₪100" } },
        }),
      ],
    });
    expect(lower).toContain("50% lower");
  });

  it("explains cash to payday in Hebrew and without a salary or card bills", () => {
    const missingHe = buildDeterministicAnswer({
      locale: "he",
      results: [result("cash.toPayday", { safeToSpend: null })],
    });
    expect(missingHe).toContain("אין עדיין יתרת בנק");

    const noBillsEn = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("cash.toPayday", {
          safeToSpend: { formatted: "₪500" },
          until: "2026-12-10",
          daysLeft: 5,
        }),
      ],
    });
    expect(noBillsEn).toContain("after 0 in card bills");

    const salaryAndBillsHe = buildDeterministicAnswer({
      locale: "he",
      results: [
        result("cash.toPayday", {
          safeToSpend: { formatted: "₪500" },
          until: "2026-12-10",
          daysLeft: 5,
          billsDue: { formatted: "₪100" },
          salaryExpected: { amount: 9000, formatted: "₪9,000" },
        }),
      ],
    });
    expect(salaryAndBillsHe).toContain("אחרי ₪100");
    expect(salaryAndBillsHe).toContain("משכורת צפויה: ₪9,000");

    const noSalaryAmount = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("cash.toPayday", {
          safeToSpend: { formatted: "₪500" },
          until: "2026-12-10",
          daysLeft: 5,
          salaryExpected: { formatted: "₪9,000" },
        }),
      ],
    });
    expect(noSalaryAmount).not.toContain("Expected salary");
  });

  it("handles recurring lists without items or price changes in both languages", () => {
    const undefinedItems = buildDeterministicAnswer({
      locale: "en",
      results: [result("recurring.list", { monthlyTotal: { formatted: "₪0" } })],
    });
    expect(undefinedItems).toContain("No active recurring charges");

    const missingHe = buildDeterministicAnswer({
      locale: "he",
      results: [result("recurring.list", {})],
    });
    expect(missingHe).toContain("לא נמצאו");

    const listHe = buildDeterministicAnswer({
      locale: "he",
      results: [
        result("recurring.list", {
          monthlyTotal: { formatted: "₪120" },
          items: [
            { merchant: "Netflix", monthly: { formatted: "₪60" } },
            { merchant: "Spotify", monthly: { formatted: "₪60" } },
          ],
        }),
      ],
    });
    expect(listHe).toContain("2 תשלומים קבועים");
    expect(listHe).toContain("Netflix");
    expect(listHe).not.toContain("עלה במחיר");

    const increaseHe = buildDeterministicAnswer({
      locale: "he",
      results: [
        result("recurring.list", {
          items: [
            {
              merchant: "Netflix",
              monthly: { formatted: "₪60" },
              priceChange: { from: 50, to: 60 },
            },
          ],
        }),
      ],
    });
    expect(increaseHe).toContain("עלה במחיר");
  });

  it("handles a complete budget without lines and reports overruns in Hebrew", () => {
    const noLines = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("budgets.status", {
          planned: { formatted: "₪1,000" },
          spent: { formatted: "₪400" },
          remaining: { formatted: "₪600" },
        }),
      ],
    });
    expect(noLines).toContain("0% of the month has passed");
    expect(noLines).not.toContain("Over budget");

    const enOver = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("budgets.status", {
          planned: { formatted: "₪1,000" },
          spent: { formatted: "₪1,100" },
          remaining: { formatted: "-₪100" },
          lines: [{ name: "Groceries", usedRatio: 1.1, remaining: { formatted: "-₪100" } }],
        }),
      ],
    });
    expect(enOver).toContain("Over budget in: Groceries.");

    const he = buildDeterministicAnswer({
      locale: "he",
      results: [
        result("budgets.status", {
          planned: { formatted: "₪1,000" },
          spent: { formatted: "₪1,100" },
          remaining: { formatted: "-₪100" },
          elapsedPercent: 80,
          lines: [
            { name: "Groceries", usedRatio: 1.2, remaining: { formatted: "-₪100" } },
            { name: "Transport", usedRatio: 0.4, remaining: { formatted: "₪200" } },
          ],
        }),
      ],
    });
    expect(he).toContain("התקציב ₪1,000");
    expect(he).toContain("חריגה ב: Groceries");
  });

  it("handles knowledge without entries and cites sources in English", () => {
    const missing = buildDeterministicAnswer({
      locale: "en",
      results: [result("knowledge.search", {})],
    });
    expect(missing).toContain("No matching source");

    const missingHe = buildDeterministicAnswer({
      locale: "he",
      results: [result("knowledge.search", { entries: [] })],
    });
    expect(missingHe).toContain("לא נמצא מקור");

    const en = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("knowledge.search", {
          entries: [{ title: "Pension", body: "Save early.", source: "Guide", citation: "p1" }],
        }),
      ],
    });
    expect(en).toContain("Pension: Save early.");
    expect(en).toContain("Source: Guide (p1).");
  });

  it("drops a calculator without outputs and writes its assumptions in both languages", () => {
    const missing = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("calculator.run", { name: "No outputs" }),
        result("unknown.tool", {}, "fallback"),
      ],
    });
    expect(missing).toBe("fallback");

    const en = buildDeterministicAnswer({
      locale: "en",
      results: [
        result("calculator.run", {
          name: "Deposit",
          outputs: { monthly: { value: 1, formatted: "₪1" } },
          assumptions: ["6% return"],
        }),
      ],
    });
    expect(en).toContain("Calculator result (Deposit): monthly: ₪1.");
    expect(en).toContain("Assumptions: 6% return.");

    const noAssumptions = buildDeterministicAnswer({
      locale: "he",
      results: [
        result("calculator.run", {
          name: "Deposit",
          outputs: { monthly: { value: 1, formatted: "₪1" } },
        }),
      ],
    });
    expect(noAssumptions).toContain("תוצאת המחשבון");
    expect(noAssumptions).not.toContain("הנחות");
  });
});

describe("answers in French and Russian", () => {
  const f = (formatted: string, amount = 1) => ({ formatted, amount });
  const fact = (tool: string, data: unknown): PipToolResult => ({ ...spending, tool, data });
  const cases: [string, PipToolResult[]][] = [
    ["nothing read", []],
    [
      "spending",
      [
        {
          ...spending,
          data: { ...(spending.data as object), previous: { spent: f("₪900", 900) } },
        },
      ],
    ],
    [
      "spending down",
      [
        {
          ...spending,
          data: { ...(spending.data as object), previous: { spent: f("₪2,000", 2000) } },
        },
      ],
    ],
    ["one category", [fact("spending.summary", { scope: "Food", spent: f("₪5") })]],
    ["no bank balance", [fact("cash.toPayday", { safeToSpend: null })]],
    [
      "cash",
      [
        fact("cash.toPayday", {
          safeToSpend: f("₪5"),
          until: "2026-12-10",
          daysLeft: 3,
          billsDue: f("₪2"),
          salaryExpected: f("₪9"),
        }),
      ],
    ],
    ["no recurring", [fact("recurring.list", { items: [] })]],
    [
      "recurring",
      [
        fact("recurring.list", {
          monthlyTotal: f("₪20"),
          items: [{ merchant: "Cloud", monthly: f("₪20"), priceChange: {} }],
        }),
      ],
    ],
    [
      "budget",
      [
        fact("budgets.status", {
          planned: f("₪9"),
          spent: f("₪5"),
          remaining: f("₪4"),
          elapsedPercent: 50,
          lines: [{ name: "Food", usedRatio: 2 }],
        }),
      ],
    ],
    ["no knowledge", [fact("knowledge.search", { entries: [] })]],
    [
      "knowledge",
      [
        fact("knowledge.search", {
          entries: [{ title: "T", body: "B", source: "S", citation: "C" }],
        }),
      ],
    ],
    [
      "calculator",
      [fact("calculator.run", { name: "loan", outputs: { monthly: f("₪5") }, assumptions: ["A"] })],
    ],
  ];
  it.each(cases.flatMap(([n, r]) => [[n, "fr", r] as const, [n, "ru", r] as const]))(
    "%s in %s",
    (_name, locale, results) => {
      const english = buildDeterministicAnswer({ locale: "en", results });
      expectTranslated(buildDeterministicAnswer({ locale, results }), english, locale);
    },
  );
});
