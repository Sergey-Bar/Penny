import { beforeEach, describe, expect, it, vi } from "vitest";

interface SpendRow {
  amount: number;
  description: string;
  categoryId: number | null;
  category: string | null;
}

const state = vi.hoisted(() => ({
  rows: [] as SpendRow[],
  spent: new Map<number, number>(),
  budgets: new Map<number, { budget: number }>(),
  cash: { safeToSpend: 500 as number | null, until: "2026-11-30", daysLeft: 10 },
}));

vi.mock("@/server/db/index", () => ({
  getDb: () => ({
    prepare(sql: string) {
      if (sql.includes("SELECT ABS(t.charged_amount) as amount")) {
        return { all: () => state.rows };
      }
      if (sql.includes("SUM(t.spend)")) {
        return {
          get: (_ws: number, categoryId: number) => ({
            total: state.spent.get(categoryId) ?? 0,
          }),
        };
      }
      throw new Error(`unexpected SQL: ${sql.slice(0, 40)}`);
    },
  }),
}));

vi.mock("@/server/db/queries/budget-periods", () => ({
  getEffectiveBudgets: () => state.budgets,
}));
vi.mock("@/server/db/queries/plan", () => ({
  getPlan: () => ({ monthStartDay: 1 }),
}));
vi.mock("@/lib/finance-period", () => ({
  budgetMonthRange: () => ({ from: "2026-11-01", to: "2026-11-30", key: "2026-11" }),
  activeBudgetPeriodOf: () => ({
    schedule: { kind: "monthly", anchorDay: 1, weekStart: 0 },
    period: { from: "2026-11-01", to: "2026-11-30", key: "2026-11" },
    basis: "budget",
    label: "November",
  }),
}));
vi.mock("@/server/insights/cash-ahead", () => ({
  computeCashAhead: () => state.cash,
}));
vi.mock("@/server/bot/snapshot", () => ({
  moneyFor: (hide: boolean) => (n: number) => (hide ? "•••" : `₪${Math.round(n)}`),
  freeLine: (cash: { safeToSpend: number | null }, money: (n: number) => string) =>
    `free:${money(cash.safeToSpend ?? 0)}`,
}));

import { spendFeedback } from "@/server/bot/feedback";

const row = (
  description: string,
  amount: number,
  categoryId: number | null,
  category: string | null,
): SpendRow => ({ description, amount, categoryId, category });

beforeEach(() => {
  state.rows = [];
  state.spent.clear();
  state.budgets.clear();
  state.cash = { safeToSpend: 500, until: "2026-11-30", daysLeft: 10 };
});

describe("spend feedback branches", () => {
  it("returns null when the sync added no expense", async () => {
    expect(await spendFeedback(1, "2026-11-01", "2026-11-15")).toBeNull();
  });

  it("uses the singular heading and omits a category with no budget", async () => {
    state.rows = [row("Coffee", 50, null, null)];
    const out = await spendFeedback(1, "2026-11-01", "2026-11-15")!;
    expect(out).toContain("💳 הוצאה חדשה");
    expect(out).toContain("• ₪50 Coffee");
    expect(out).not.toContain("(Food)");
    expect(out).toContain("free:₪500");
  });

  it("adds a category name when the row has no category id", async () => {
    state.rows = [row("Book", 20, null, "Books")];
    const out = await spendFeedback(1, "2026-11-01", "2026-11-15")!;
    expect(out).toContain("• ₪20 Book (Books)");
  });

  it("leaves capped and unknown budgets as a plain category line", async () => {
    state.rows = [row("A", 40, 1, "Food"), row("B", 30, 99, "Misc")];
    state.budgets.set(1, { budget: 0 });
    const out = await spendFeedback(1, "2026-11-01", "2026-11-15")!;
    expect(out).toContain("💳 2 הוצאות חדשות");
    expect(out).toContain("• ₪40 A (Food)");
    expect(out).toContain("• ₪30 B (Misc)");
    expect(out).not.toContain("נשארו");
  });

  it("marks full, near and over-budget categories", async () => {
    state.rows = [
      row("Red", 100, 2, "Food"),
      row("Yellow", 85, 3, "Transport"),
      row("Over", 120, 4, "Travel"),
    ];
    state.budgets.set(2, { budget: 100 });
    state.budgets.set(3, { budget: 100 });
    state.budgets.set(4, { budget: 100 });
    state.spent.set(2, 100);
    state.spent.set(3, 85);
    state.spent.set(4, 120);

    const out = await spendFeedback(1, "2026-11-01", "2026-11-15")!;
    expect(out).toContain("🔴 Food: נשארו ₪0 החודש");
    expect(out).toContain("🟡 Transport: נשארו ₪15 החודש");
    expect(out).toContain("🔴 Travel: חריגה של ₪20 מהתקציב");
  });

  it("shows a green budget and counts the rows beyond the first three", async () => {
    state.rows = [
      row("Green", 10, 5, "Fun"),
      row("NoBudget", 5, null, null),
      row("NoBudgetCat", 4, null, "Misc"),
      row("Zero", 3, 6, "Zero"),
    ];
    state.budgets.set(5, { budget: 100 });
    state.budgets.set(6, { budget: 0 });
    state.spent.set(5, 10);

    const out = await spendFeedback(1, "2026-11-01", "2026-11-15")!;
    expect(out).toContain("🟢 Fun: נשארו ₪90 החודש");
    expect(out).toContain("ועוד 1 עסקאות חדשות.");
  });

  it("hides every amount when requested", async () => {
    state.rows = [row("Hidden", 60, 7, "Food")];
    state.budgets.set(7, { budget: 100 });
    state.spent.set(7, 40);
    state.cash = { safeToSpend: 500, until: "2026-11-30", daysLeft: 10 };

    const out = await spendFeedback(1, "2026-11-01", "2026-11-15", true)!;
    expect(out).not.toMatch(/₪\d/);
    expect(out).toContain("free:•••");
  });
});
