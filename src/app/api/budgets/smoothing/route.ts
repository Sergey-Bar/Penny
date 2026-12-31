import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getAppSettings as getPgAppSettings } from "@penny/db";
import { getMonthlyIncomes } from "@/server/db/queries/budgets";
import { getMonthlyIncomesPg } from "@/server/db/queries/pg-budgets";
import { getAppSettings } from "@/server/db/queries/settings";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { v3Database } from "@/server/v3/db";
import { smoothIncome } from "@/lib/smoothing";

export const dynamic = "force-dynamic";

/** Steady monthly amount for irregular income; null when income is steady. */
export const GET = handle("budgets/smoothing", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  const pg = v3Database();
  if (pg) {
    const { past, current } = await getMonthlyIncomesPg(pg, ws);
    const settings = await getPgAppSettings(pg, String(ws));
    return NextResponse.json({
      smoothing: smoothIncome(past, current, settings.household.incomeShape),
    });
  }
  const { past, current } = getMonthlyIncomes(ws);
  return NextResponse.json({
    smoothing: smoothIncome(past, current, getAppSettings(ws).household.incomeShape),
  });
});
