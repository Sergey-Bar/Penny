import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getCashflowHealthStats } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import { getAssetsPayload } from "@/server/markets/portfolio";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { israelToday } from "@/server/lib/date-utils";
import { liquidCash } from "@/lib/allocation";
import { cashflowLevel, cashflowSigns, type CashflowFacts } from "@/lib/cashflow-health";

export const dynamic = "force-dynamic";

export const GET = handle("cashflow-health", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  const today = israelToday();
  const client = requireV3Database();

  const stats = await getCashflowHealthStats(client, String(ws), today);
  const assets = await getAssetsPayload(ws);
  const liquid = liquidCash(assets.assets);

  const facts: CashflowFacts = {
    overdraftMonths: stats.overdraftMonths,
    installmentShare: stats.installmentTotal
      ? (stats.installmentAmount ?? 0) / stats.installmentTotal
      : 0,
    newLoans: stats.newLoans,
    lateFees: stats.lateFees,
    liquid,
    deficitMonths: stats.months.filter((m) => m.expenses > m.income).length,
  };
  const signs = cashflowSigns(facts);
  // No transactions yet means nothing to judge.
  const hasData = stats.months.length > 0 || (stats.installmentTotal ?? 0) > 0;
  const avg = (key: "income" | "expenses") =>
    stats.months.length ? stats.months.reduce((s, m) => s + m[key], 0) / stats.months.length : 0;
  const savings = stats.months.map((m) => m.income - m.expenses);
  const meanSavings = savings.length
    ? savings.reduce((sum, value) => sum + value, 0) / savings.length
    : 0;
  const savingsVolatility =
    savings.length > 1
      ? Math.sqrt(
          savings.reduce((sum, value) => sum + (value - meanSavings) ** 2, 0) /
            (savings.length - 1),
        )
      : 0;
  return NextResponse.json({
    hasData,
    facts,
    signs,
    level: cashflowLevel(signs),
    avgIncome: avg("income"),
    avgExpenses: avg("expenses"),
    savingsVolatility,
    monthsOfHistory: stats.months.length,
  });
});
