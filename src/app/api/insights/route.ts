import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { loadInsights } from "@/server/insights/data";
import { forecastCards } from "@/server/insights/forecast";
import { openInstallments } from "@/server/insights/installments";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { viewerExcludedAccounts } from "@/server/lib/account-privacy";
import { israelToday } from "@/server/lib/date-utils";

export const dynamic = "force-dynamic";

export const GET = handle("insights", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const today = israelToday();
  const hidden = viewerExcludedAccounts(request, workspaceId).hidden;
  const i = loadInsights(
    workspaceId,
    today,
    Number(process.env.CARD_BILLING_DAY) || 10,
    hidden,
  );
  const forecast = forecastCards({
    today,
    cards: i.cards,
    series: i.series,
    installments: i.installments,
  });
  return NextResponse.json({
    series: i.series,
    forecast,
    anomalies: i.anomalies,
    installments: openInstallments(i.installments, today),
  });
});
