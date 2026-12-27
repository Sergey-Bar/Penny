import "server-only";

import {
  evaluatePriceAlerts,
  listPriceAlerts,
  markPriceAlertsDelivered,
} from "@/server/db/queries/price-alerts";
import { getQuotes } from "@/server/markets/quotes";
import { requireV3Database } from "@/server/v3/db";

export interface PriceAlertRunResult {
  evaluated: number;
  triggered: number;
  delivered: boolean;
}

/**
 * Checks every active threshold against the current quote. This deliberately lives outside
 * `/api/markets`: opening a screen must never be what triggers (or loses) an alert. The scheduler
 * calls it hourly, and delivery goes through the existing Telegram notification path.
 */
export async function evaluateWorkspacePriceAlerts(
  workspaceId: number,
): Promise<PriceAlertRunResult> {
  const active = (await listPriceAlerts(workspaceId)).filter((alert) => alert.active);
  if (active.length === 0) return { evaluated: 0, triggered: 0, delivered: false };

  const quotes = await getQuotes(requireV3Database(), [
    ...new Set(active.map((alert) => alert.symbol)),
  ]);
  const triggered = await evaluatePriceAlerts(workspaceId, quotes);
  if (triggered.length === 0) {
    return { evaluated: active.length, triggered: 0, delivered: false };
  }

  let delivered = false;
  try {
    const bot = await import("@/server/bot/index");
    delivered = await bot.sendPriceAlerts(workspaceId, triggered);
  } catch {
    // The alert stays triggered and undelivered; the next run can still tell the household.
    delivered = false;
  }
  if (delivered)
    await markPriceAlertsDelivered(
      workspaceId,
      triggered.map((alert) => alert.id),
    );
  return { evaluated: active.length, triggered: triggered.length, delivered };
}
