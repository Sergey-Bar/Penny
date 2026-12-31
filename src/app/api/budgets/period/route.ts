import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getPlanPg } from "@/server/insights/pg";
import {
  budgetHistory,
  ensureBudgetPeriod,
  ensureBudgetPeriodsAhead,
  getPeriodBudget,
  getStoredBudgetPeriod,
  setBudgetLineGoal,
  setRolloverRule,
} from "@/server/db/queries/budget-periods";
import {
  budgetMonthByKey,
  budgetMonthRange,
  budgetScheduleOf,
  budgetSchedulePeriod,
  isRolloverRule,
} from "@/lib/finance-period";
import { israelToday } from "@/server/lib/date-utils";
import { finiteNumber, safePositiveInt } from "@/server/lib/api-input";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";
import { isISODate } from "@/lib/finance-period";

export const dynamic = "force-dynamic";

/** The household month, its effective budgets and the last months. */
export const GET = handle("budgets/period", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const params = new URL(request.url).searchParams;
  const month = params.get("month");
  if (month && !/^(?:\d{4}-\d{2}|[WBS]:[\w:-]+)$/.test(month)) {
    return NextResponse.json({ error: "invalid month" }, { status: 400 });
  }
  const months = Math.min(
    Math.max(Math.trunc(finiteNumber(params.get("months") ?? "6") ?? 6) || 6, 1),
    12,
  );
  const ahead = Math.min(
    Math.max(Math.trunc(finiteNumber(params.get("ahead") ?? "0") ?? 0) || 0, 0),
    12,
  );
  const pg = requireV3Database();
  const plan = await getPlanPg(pg, workspaceId);
  const schedule = budgetScheduleOf(plan);
  const startDay = schedule.anchorDay;
  const today = israelToday();
  const range = month
    ? ((await getStoredBudgetPeriod(pg, workspaceId, month)) ??
      (schedule.kind === "monthly" ? budgetMonthByKey(startDay, month) : null))
    : schedule.kind === "monthly"
      ? budgetMonthRange(startDay, today)
      : budgetSchedulePeriod(schedule, today);
  if (!range) return NextResponse.json({ error: "unknown period" }, { status: 404 });
  if (ahead > 0) await ensureBudgetPeriodsAhead(pg, workspaceId, schedule, today, ahead, startDay);
  const { lines, view } = await getPeriodBudget(pg, workspaceId, range, startDay, schedule);
  return NextResponse.json({
    view,
    lines,
    schedule,
    history: await budgetHistory(pg, workspaceId, startDay, today, months, schedule),
  });
});

/** Body: { categoryId, rollover } — how a category's leftover follows into the next month. */
export const PATCH = handle("budgets/period", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as {
    categoryId?: unknown;
    rollover?: unknown;
    goalAmount?: unknown;
    goalDue?: unknown;
    period?: unknown;
  } | null;
  const categoryId = safePositiveInt(body?.categoryId);
  if (categoryId == null) {
    return NextResponse.json({ error: "categoryId is required" }, { status: 400 });
  }
  if (body && ("goalAmount" in body || "goalDue" in body)) {
    let amount: number | null = null;
    if (body.goalAmount != null) {
      amount = finiteNumber(body.goalAmount);
      if (amount == null || amount < 0)
        return NextResponse.json({ error: "goalAmount must be positive" }, { status: 400 });
    }
    const due = body.goalDue == null ? null : String(body.goalDue);
    if (due != null && !isISODate(due))
      return NextResponse.json({ error: "goalDue must be YYYY-MM-DD" }, { status: 400 });
    if (
      body.period != null &&
      (typeof body.period !== "string" || !/^(?:\d{4}-\d{2}|[WBS]:[\w:-]+)$/.test(body.period))
    ) {
      return NextResponse.json({ error: "invalid month" }, { status: 400 });
    }
    const pg = requireV3Database();
    const plan = await getPlanPg(pg, workspaceId);
    const schedule = budgetScheduleOf(plan);
    const range =
      typeof body.period === "string"
        ? await getStoredBudgetPeriod(pg, workspaceId, body.period)
        : budgetSchedulePeriod(schedule, israelToday());
    if (!range) return NextResponse.json({ error: "unknown period" }, { status: 404 });
    await ensureBudgetPeriod(pg, workspaceId, range, schedule.anchorDay, schedule);
    return (await setBudgetLineGoal(pg, workspaceId, range.key, categoryId, amount, due))
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (!isRolloverRule(body?.rollover)) {
    return NextResponse.json({ error: "rollover is required" }, { status: 400 });
  }
  const pg = requireV3Database();
  return (await setRolloverRule(pg, workspaceId, categoryId, body.rollover))
    ? NextResponse.json({ success: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
});
