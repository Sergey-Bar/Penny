import "server-only";

import { activeBudgetPeriodOf, type ActiveBudgetPeriod } from "@/lib/finance-period";
import { israelToday } from "@/lib/dates";
import { getPlan } from "@/server/db/queries/plan";

/**
 * The single active budget period for a workspace. Every server screen that says "this month"
 * should read this instead of plan.monthStartDay, so weekly, biweekly and semi-monthly schedules
 * move together with monthly ones.
 */
export function activeBudgetPeriod(
  workspaceId: number,
  now: string | Date = israelToday(),
  offset = 0,
): ActiveBudgetPeriod {
  return activeBudgetPeriodOf(getPlan(workspaceId), now, offset);
}
