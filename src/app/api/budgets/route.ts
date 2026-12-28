import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getAllBudgets } from "@/server/db/queries/budgets";
import { setBudgetForPeriod } from "@/server/db/queries/budget-periods";
import { getPlan } from "@/server/db/queries/plan";
import { budgetScheduleOf, budgetSchedulePeriod } from "@/lib/finance-period";
import { israelToday } from "@/server/lib/date-utils";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";
import { assertCanonicalAmount } from "@/lib/money-contract";

export const GET = handle("budgets", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json(getAllBudgets(workspaceId));
});

export const PUT = handle("budgets", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const pg = requireV3Database();
  const body = ((await request.json().catch(() => null)) ?? {}) as {
    categoryId: number;
    amount?: number | null;
  };

  if (!Number.isSafeInteger(body.categoryId) || body.categoryId <= 0) {
    return NextResponse.json({ error: "categoryId is required" }, { status: 400 });
  }

  if (body.amount == null) {
    const plan = getPlan(workspaceId);
    const schedule = budgetScheduleOf(plan);
    const startDay = schedule.anchorDay;
    const range = budgetSchedulePeriod(schedule, israelToday());
    if (
      !(await setBudgetForPeriod(pg, workspaceId, range, startDay, body.categoryId, 0, schedule))
    ) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  }

  let amount: number;
  try {
    amount = assertCanonicalAmount(body.amount);
  } catch {
    return NextResponse.json(
      {
        error: "amount must be a non-negative number with at most two decimals",
        code: "bad_money",
      },
      { status: 400 },
    );
  }
  if (amount < 0) {
    return NextResponse.json({ error: "amount must be non-negative" }, { status: 400 });
  }

  // Writes this period's line and the default later periods inherit, so history stays intact.
  const plan = getPlan(workspaceId);
  const schedule = budgetScheduleOf(plan);
  const startDay = schedule.anchorDay;
  const range = budgetSchedulePeriod(schedule, israelToday());
  if (
    !(await setBudgetForPeriod(pg, workspaceId, range, startDay, body.categoryId, amount, schedule))
  ) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json({ success: true });
});
