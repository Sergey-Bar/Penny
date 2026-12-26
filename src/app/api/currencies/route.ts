import { getBaseCurrency, getCurrencyUsage } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { addDays, israelToday } from "@/server/lib/date-utils";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { dailyRates } from "@/server/insights/fx-rates";
import { requireV3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

/**
 * Currencies in use, priced in the selected base (default ILS). `rate` is base per one unit;
 * `baseRate` is ILS per one base unit, for the display layer. A missing rate stays null.
 */
export const GET = handle("currencies", async (request: Request) => {
  const client = requireV3Database();
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  const [usage, base] = await Promise.all([
    getCurrencyUsage(client, workspaceId),
    getBaseCurrency(client),
  ]);
  const today = israelToday();
  const rates = await dailyRates([...new Set([...usage.map((u) => u.currency), base])], today);
  const baseCloses = base === "ILS" ? [] : (rates[base] ?? []);
  const baseClose = base === "ILS" ? 1 : (baseCloses.at(-1)?.close ?? null);
  const monthAgo = addDays(today, -30);
  const currencies = usage.map((u) => {
    const closes = rates[u.currency] ?? [];
    const last = closes.at(-1) ?? null;
    const before = [...closes].reverse().find((c) => c.date <= monthAgo) ?? null;
    const ilsRate = u.currency === "ILS" ? 1 : (last?.close ?? null);
    return {
      ...u,
      rate: ilsRate != null && baseClose != null && baseClose > 0 ? ilsRate / baseClose : null,
      asOf: last?.date ?? null,
      change30d: last && before ? (last.close - before.close) / before.close : null,
    };
  });
  return NextResponse.json({
    base,
    baseRate: baseClose,
    baseAsOf: base === "ILS" ? today : (baseCloses.at(-1)?.date ?? null),
    currencies,
  });
});
