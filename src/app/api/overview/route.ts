import { handle } from "@/server/lib/api-error";
import { finiteNumber } from "@/server/lib/api-input";
import { israelNoon, israelToday } from "@/server/lib/date-utils";
import { NextResponse } from "next/server";
import {
  budgetToday,
  periodRange,
  previousPeriod,
  sameElapsed,
  samePeriodLastYear,
  shiftRange,
  PERIOD_MONTHS,
  type PeriodKind,
} from "@/lib/period";
import {
  getCategoryRows,
  getMonthlyFlow,
  getPeriodTotals,
  getSpendingTypeSplit,
} from "@/server/db/queries/overview";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { viewerExcludedAccounts } from "@/server/lib/account-privacy";
import { activeBudgetPeriod } from "@/server/lib/active-period";
import type { OverviewPayload } from "@/lib/types";

export const dynamic = "force-dynamic";

export const GET = handle("overview", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const params = new URL(request.url).searchParams;
  const kind = (params.get("period") ?? "quarter") as PeriodKind;
  const offset = finiteNumber(params.get("offset") ?? "0");
  if (
    !Object.hasOwn(PERIOD_MONTHS, kind) ||
    offset == null ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 120
  ) {
    return NextResponse.json({ error: "invalid period or offset" }, { status: 400 });
  }

  const startDay = activeBudgetPeriod(workspaceId, israelToday()).schedule.anchorDay;
  const today = budgetToday(israelNoon(), startDay);
  const cal = periodRange(kind, today, offset);
  // The current period is part-done: compare it with the same stretch of the others.
  const prev = shiftRange(
    offset === 0 ? sameElapsed(previousPeriod(cal), cal, today) : previousPeriod(cal),
    startDay,
  );
  const ly = shiftRange(
    offset === 0 ? sameElapsed(samePeriodLastYear(cal), cal, today) : samePeriodLastYear(cal),
    startDay,
  );
  const r = shiftRange(cal, startDay);
  const hidden = (await viewerExcludedAccounts(request, workspaceId)).hidden;
  const [split, totals, previous, lastYear, monthly, categories] = await Promise.all([
    getSpendingTypeSplit(workspaceId, r, hidden),
    getPeriodTotals(workspaceId, r, hidden),
    getPeriodTotals(workspaceId, prev, hidden),
    getPeriodTotals(workspaceId, ly, hidden),
    getMonthlyFlow(workspaceId, r, startDay, hidden),
    getCategoryRows(workspaceId, r, prev, ly, startDay, hidden),
  ]);
  const payload: OverviewPayload = {
    period: {
      kind,
      year: r.year,
      startMonth: r.startMonth,
      from: r.from,
      to: r.to,
      months: r.months,
    },
    totals,
    previous,
    lastYear,
    monthly,
    ...split,
    categories,
  };
  return NextResponse.json(payload);
});
