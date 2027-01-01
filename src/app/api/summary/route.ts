import { handle } from "@/server/lib/api-error";
import { finiteNumber } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import {
  getNeedsReviewCountByCategory,
  getWorkspaceSetting as getPgWorkspaceSetting,
  listCategoriesV3,
} from "@penny/db";
import {
  getMonthlySummary,
  getTopMerchants,
  getCategoryBreakdown,
  getPeriodTotal,
  getPeriodCount,
  getCategorySpendInRange,
  getTopMerchantPerCategory,
  getUncategorizedSpend,
} from "@/server/db/queries/transactions";
import { getNeedsReviewCountByCategory as getLegacyNeedsReviewCountByCategory } from "@/server/db/queries/transactions/review";
import { getAllCategories } from "@/server/db/queries/categories";
import { getAutoBudgetAverage } from "@/server/db/queries/budgets";
import { getWorkspaceSetting as getLegacyWorkspaceSetting } from "@/server/db/queries/settings";
import {
  getAutoBudgetAveragePg,
  getCategoryBreakdownPg,
  getCategorySpendInRangePg,
  getMonthlySummaryPg,
  getPeriodCountPg,
  getPeriodTotalPg,
  getTopMerchantPerCategoryPg,
  getTopMerchantsPg,
  getUncategorizedSpendPg,
} from "@/server/db/queries/pg-summary";
import { getEffectiveBudgets } from "@/server/db/queries/budget-periods";
import { getPlan as getLegacyPlan } from "@/server/db/queries/plan";
import { getPlanPg } from "@/server/insights/pg";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { ownerScopeFromParam } from "@/server/lib/account-owners";
import { runWithOwner } from "@/server/lib/owner-scope";
import { computeStatus, daysUntil, nextPayday, pacePhrase } from "@/server/lib/pace";
import {
  activeBudgetPeriodOf,
  budgetScheduleOf,
  elapsedPercent,
  resolvePeriod,
} from "@/lib/finance-period";
import { israelToday } from "@/server/lib/date-utils";
import { cashBetween } from "@/server/finance/facts";
import { v3Database } from "@/server/v3/db";
import { viewerExcludedAccounts } from "@/server/lib/account-privacy";
import type { BudgetSource, CategoryWithData } from "@/lib/types";

/** ?owner= scopes the spend figures to one household member; budgets stay the household's. */
export const GET = handle("summary", async (request: Request) => {
  const scope = ownerScopeFromParam(
    getWorkspaceIdFromRequest(request),
    new URL(request.url).searchParams.get("owner"),
  );
  return runWithOwner(scope, () => summary(request));
});

async function summary(request: Request) {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const pg = v3Database();
  const { searchParams } = new URL(request.url);
  // PostgreSQL is the source of truth; fall back to the legacy plan only when a workspace has
  // never written its plan there, so single-store upgrades keep their saved month boundary.
  const rawPlan = pg
    ? await getPgWorkspaceSetting(pg, String(workspaceId), "financial_plan")
    : null;
  const plan = rawPlan == null ? getLegacyPlan(workspaceId) : await getPlanPg(pg!, workspaceId);
  const schedule = budgetScheduleOf(plan);
  const startDay = schedule.anchorDay;
  const todayIso = israelToday();

  // Calendar month is the default "this month" everywhere. A budget screen opts into the workspace
  // budget period explicitly with basis=budget, so a card charged on the 10th cannot silently move
  // the month under a screen that says "December".
  const period = resolvePeriod({
    from: searchParams.get("from"),
    to: searchParams.get("to"),
    basis: searchParams.get("basis"),
    monthStartDay: startDay,
    schedule,
    now: todayIso,
  });
  const from = period.from;
  const to = period.to;
  // Synced dates carry a time, so the range ends at the close of its last day.
  const toEnd = `${to}T23:59:59`;
  const monthsRaw = finiteNumber(searchParams.get("months") ?? "12");
  const months = monthsRaw != null ? Math.min(Math.max(Math.trunc(monthsRaw), 1), 36) : 12;

  const monthLabel = period.label;
  const today = new Date(`${todayIso}T12:00:00`);
  const timeElapsedPercent = elapsedPercent(todayIso, from, to);

  const payday = nextPayday(today, startDay);
  const daysUntilPayday = Math.max(0, daysUntil(payday));

  // Category rows compare spend and budget over the same workspace period. The top-line totals
  // still follow the requested calendar range, so Home and reports keep their contract.
  const budgetRange =
    period.basis === "budget"
      ? { key: period.key, from, to }
      : (() => {
          const active = activeBudgetPeriodOf(plan, from);
          return { key: active.period.key, from: active.period.from, to: active.period.to };
        })();
  const budgetToEnd = `${budgetRange.to}T23:59:59`;
  const previousBudget = activeBudgetPeriodOf(plan, budgetRange.from, -1).period;

  const categories = pg
    ? await listCategoriesV3(pg, String(workspaceId), { kind: "expense" })
    : (getAllCategories(workspaceId, "expense") as unknown as Awaited<
        ReturnType<typeof listCategoriesV3>
      >);
  const hiddenAccounts = (await viewerExcludedAccounts(request, workspaceId)).hidden;
  const currentSpend = pg
    ? await getCategorySpendInRangePg(
        pg,
        workspaceId,
        budgetRange.from,
        budgetRange.to,
        hiddenAccounts,
      )
    : getCategorySpendInRange(workspaceId, budgetRange.from, budgetToEnd, hiddenAccounts);
  const prevSpend = pg
    ? await getCategorySpendInRangePg(
        pg,
        workspaceId,
        previousBudget.from,
        previousBudget.to,
        hiddenAccounts,
      )
    : getCategorySpendInRange(
        workspaceId,
        previousBudget.from,
        `${previousBudget.to}T23:59:59`,
        hiddenAccounts,
      );
  const topMerchants = pg
    ? await getTopMerchantPerCategoryPg(
        pg,
        workspaceId,
        budgetRange.from,
        budgetRange.to,
        hiddenAccounts,
      )
    : getTopMerchantPerCategory(workspaceId, budgetRange.from, budgetToEnd, hiddenAccounts);
  // Base plus carry-in plus moves for this household month, never the raw default.
  const effectiveBudgets = await getEffectiveBudgets(
    pg,
    workspaceId,
    budgetRange,
    startDay,
    schedule,
  );
  const needsReviewCounts = pg
    ? await getNeedsReviewCountByCategory(pg, String(workspaceId), from, to)
    : getLegacyNeedsReviewCountByCategory(workspaceId, from, toEnd);
  const needsReviewMap = new Map(needsReviewCounts.map((r) => [r.categoryId, r.count]));

  const currentMap = new Map(currentSpend.map((s) => [s.categoryId, s]));
  const prevMap = new Map(prevSpend.map((s) => [s.categoryId, s.amount]));
  const topMerchantMap = new Map(topMerchants.map((m) => [m.categoryId, m]));
  const budgetMap = effectiveBudgets;

  // Identify parents (any category that is referenced as parent_id by at
  // least one other category). Parents get synthetic rollup rows.
  const parentIdSet = new Set<number>();
  const childrenByParent = new Map<number, typeof categories>();
  for (const c of categories) {
    if (c.parentId != null) {
      parentIdSet.add(c.parentId);
      const list = childrenByParent.get(c.parentId) ?? [];
      list.push(c);
      childrenByParent.set(c.parentId, list);
    }
  }
  const parentNameById = new Map<number, string>();
  for (const c of categories) {
    if (parentIdSet.has(c.id)) parentNameById.set(c.id, c.name);
  }

  function leafRow(cat: (typeof categories)[number]): CategoryWithData {
    const spend = currentMap.get(cat.id);
    const spent = spend?.amount ?? 0;
    const count = spend?.count ?? 0;
    const prev = prevMap.get(cat.id) ?? null;
    const vsLastMonth = prev != null && prev > 0 ? ((spent - prev) / prev) * 100 : null;
    const topMerchant = topMerchantMap.get(cat.id)?.merchant ?? null;
    const needsReviewCount = needsReviewMap.get(cat.id) ?? 0;

    if (cat.budgetMode === "tracking") {
      return {
        categoryId: cat.id,
        parentId: cat.parentId,
        parentName: cat.parentId != null ? (parentNameById.get(cat.parentId) ?? null) : null,
        isParent: false,
        budgetSource: "leaf" satisfies BudgetSource,
        categoryName: cat.name,
        categoryColor: cat.color,
        categoryIcon: cat.icon,
        budgetMode: cat.budgetMode,
        spent,
        transactionCount: count,
        topMerchant,
        budget: 0,
        isAutoBudget: false,
        vsLastMonth,
        remaining: 0,
        perDayRemaining: null,
        percentSpent: 0,
        status: "on-track",
        needsReviewCount,
        vsTypical: null,
      };
    }

    const explicit = budgetMap.get(cat.id);
    const budget = explicit?.budget ?? 0;
    const remaining = Math.max(0, budget - spent);
    const perDayRemaining =
      daysUntilPayday > 0 && remaining > 0 ? remaining / daysUntilPayday : null;
    const percentSpent = budget > 0 ? (spent / budget) * 100 : 0;
    const status = computeStatus(spent, budget, timeElapsedPercent);
    return {
      categoryId: cat.id,
      parentId: cat.parentId,
      parentName: cat.parentId != null ? (parentNameById.get(cat.parentId) ?? null) : null,
      isParent: false,
      budgetSource: "leaf" satisfies BudgetSource,
      categoryName: cat.name,
      categoryColor: cat.color,
      categoryIcon: cat.icon,
      budgetMode: cat.budgetMode,
      spent,
      transactionCount: count,
      topMerchant,
      budget,
      carryIn: explicit?.carryIn ?? 0,
      isAutoBudget: false,
      vsLastMonth,
      remaining,
      perDayRemaining,
      percentSpent,
      status,
      needsReviewCount,
      vsTypical: null,
    };
  }

  // Build leaf rows for all non-parent categories. Parent rows do NOT
  // appear as leaves - they only appear as synthetic rollup rows.
  const leafRows: CategoryWithData[] = categories
    .filter((c) => !parentIdSet.has(c.id))
    .map(leafRow);
  const leafById = new Map(leafRows.map((r) => [r.categoryId, r]));

  // Build a parent rollup row per parent category. Aggregates over its
  // direct children's leaf rows.
  const parentRows: CategoryWithData[] = [];
  for (const parent of categories) {
    if (!parentIdSet.has(parent.id)) continue;
    const kids = childrenByParent.get(parent.id) ?? [];
    const kidRows = kids.map((k) => leafById.get(k.id)).filter((r): r is CategoryWithData => !!r);

    const spent = kidRows.reduce((s, r) => s + r.spent, 0);
    const transactionCount = kidRows.reduce((s, r) => s + r.transactionCount, 0);
    const needsReviewCount = kidRows.reduce((s, r) => s + r.needsReviewCount, 0);
    const prevTotal = kids.reduce((s, k) => s + (prevMap.get(k.id) ?? 0), 0);
    const vsLastMonth = prevTotal > 0 ? ((spent - prevTotal) / prevTotal) * 100 : null;

    // topMerchant: whichever child's top merchant has the largest spend
    let topMerchant: string | null = null;
    let topMerchantAmount = -Infinity;
    for (const k of kids) {
      const m = topMerchantMap.get(k.id);
      if (m && m.amount > topMerchantAmount) {
        topMerchantAmount = m.amount;
        topMerchant = m.merchant;
      }
    }

    // Budget: parent has its own explicit budget when in "budgeted" mode AND
    // a budget row exists for it. Otherwise roll up sum of budgeted children.
    const ownExplicit = budgetMap.get(parent.id);
    const hasOwn =
      ownExplicit !== undefined &&
      (ownExplicit.base > 0 || ownExplicit.carryIn !== 0 || ownExplicit.moves !== 0);
    const usesOwn = parent.budgetMode === "budgeted" && hasOwn;
    let budget = 0;
    let budgetSource: BudgetSource = "rollup";
    if (usesOwn && ownExplicit) {
      budget = ownExplicit.budget;
      budgetSource = "own";
    } else {
      budget = kidRows.reduce((s, r) => (r.budgetMode === "budgeted" ? s + r.budget : s), 0);
      budgetSource = "rollup";
    }

    const remaining = Math.max(0, budget - spent);
    const perDayRemaining =
      daysUntilPayday > 0 && remaining > 0 ? remaining / daysUntilPayday : null;
    const percentSpent = budget > 0 ? (spent / budget) * 100 : 0;
    const status = computeStatus(spent, budget, timeElapsedPercent);

    parentRows.push({
      categoryId: parent.id,
      parentId: null,
      parentName: null,
      isParent: true,
      budgetSource,
      childCount: kids.length,
      categoryName: parent.name,
      categoryColor: parent.color,
      categoryIcon: parent.icon,
      budgetMode: parent.budgetMode,
      spent,
      transactionCount,
      topMerchant,
      budget,
      isAutoBudget: false,
      vsLastMonth,
      remaining,
      perDayRemaining,
      percentSpent,
      status,
      needsReviewCount,
      vsTypical: null,
    });
  }

  const categoriesWithData: CategoryWithData[] = [...parentRows, ...leafRows];

  const periodTotal = pg
    ? await getPeriodTotalPg(pg, workspaceId, from, to)
    : getPeriodTotal(workspaceId, from, toEnd);
  const transactionCount = pg
    ? await getPeriodCountPg(pg, workspaceId, from, to)
    : getPeriodCount(workspaceId, from, toEnd);

  // Hero total comes from the workspace-level monthly target. ALL spend
  // counts against it — tracking-mode is a per-category organizational tag
  // only and does not exclude spend from the hero verdict. Per-category
  // budgets continue to drive their own category cards independently.
  const monthlyTargetRaw = pg
    ? await getPgWorkspaceSetting(pg, String(workspaceId), "monthly_target")
    : getLegacyWorkspaceSetting(workspaceId, "monthly_target");
  const monthlyTargetParsed = monthlyTargetRaw != null ? Number(monthlyTargetRaw) : Number.NaN;
  const monthlyTarget =
    Number.isFinite(monthlyTargetParsed) && monthlyTargetParsed > 0 ? monthlyTargetParsed : 0;
  const totalBudget = monthlyTarget;
  const budgetedSpent = periodTotal;

  // Typical monthly spend for the facts-mode CTA: sum of 3-month
  // per-category rolling average, rounded to the nearest 100. Null when
  // there's no completed history yet.
  const autoSource = pg
    ? await getAutoBudgetAveragePg(pg, workspaceId, 3)
    : getAutoBudgetAverage(workspaceId, 3);
  const typicalSum = autoSource.reduce((s, r) => s + (r.amount ?? 0), 0);
  const typicalMonthly = typicalSum > 0 ? Math.round(typicalSum / 100) * 100 : null;

  const overallPercentSpent = totalBudget > 0 ? (periodTotal / totalBudget) * 100 : 0;
  const phrase = pacePhrase(
    periodTotal,
    budgetedSpent,
    totalBudget,
    timeElapsedPercent,
    monthLabel,
  );

  // Format the date for hero header (e.g., "Tuesday, May 19")
  const todayLabel = today.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return NextResponse.json({
    // The resolved contract: which dates and which basis produced the totals.
    range: { from, to, key: period.key, basis: period.basis, label: period.label },
    budgetRange: { from: budgetRange.from, to: budgetRange.to, key: budgetRange.key },
    periodTotal,
    transactionCount,
    monthlySpend: pg
      ? await getMonthlySummaryPg(pg, workspaceId, months, hiddenAccounts)
      : getMonthlySummary(workspaceId, months, hiddenAccounts),
    topMerchants: pg
      ? await getTopMerchantsPg(pg, workspaceId, from, to, 10, hiddenAccounts)
      : getTopMerchants(workspaceId, from, toEnd, 10, hiddenAccounts),
    categoryBreakdown: pg
      ? await getCategoryBreakdownPg(pg, workspaceId, from, to, hiddenAccounts)
      : getCategoryBreakdown(workspaceId, from, toEnd, hiddenAccounts),
    // New fields for the budgets dashboard:
    categoriesWithData,
    // Spending with no category never reaches a category card; the budget screen shows it as its own row.
    uncategorized: pg
      ? await getUncategorizedSpendPg(
          pg,
          workspaceId,
          budgetRange.from,
          budgetRange.to,
          hiddenAccounts,
        )
      : getUncategorizedSpend(workspaceId, budgetRange.from, budgetToEnd, hiddenAccounts),
    totalBudget,
    budgetedSpent,
    income: (
      await (pg
        ? cashBetween(pg, workspaceId, from, toEnd, hiddenAccounts)
        : cashBetween(workspaceId, from, toEnd, hiddenAccounts))
    ).income,
    overallPercentSpent,
    timeElapsedPercent,
    daysUntilPayday,
    paydayDay: startDay,
    todayLabel,
    monthLabel,
    pacePhrase: phrase,
    typicalMonthly,
  });
}
