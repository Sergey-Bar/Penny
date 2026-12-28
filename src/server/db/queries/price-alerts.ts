import "server-only";

import {
  createPriceAlert as createPriceAlertRepo,
  deletePriceAlert as deletePriceAlertRepo,
  evaluatePriceAlerts as evaluatePriceAlertsRepo,
  listPriceAlerts as listPriceAlertsRepo,
  markPriceAlertsDelivered as markPriceAlertsDeliveredRepo,
  type PriceAlertRow,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

export type PriceAlert = PriceAlertRow;

export async function listPriceAlerts(workspaceId: number): Promise<PriceAlert[]> {
  return listPriceAlertsRepo(requireV3Database(), String(workspaceId));
}

export async function createPriceAlert(
  workspaceId: number,
  symbol: string,
  direction: "above" | "below",
  price: number,
): Promise<PriceAlert | null> {
  return createPriceAlertRepo(requireV3Database(), String(workspaceId), symbol, direction, price);
}

export async function deletePriceAlert(workspaceId: number, id: number): Promise<boolean> {
  return deletePriceAlertRepo(requireV3Database(), String(workspaceId), id);
}

/** Records the delivery of the alerts that were actually sent to the household. */
export async function markPriceAlertsDelivered(workspaceId: number, ids: number[]): Promise<void> {
  await markPriceAlertsDeliveredRepo(requireV3Database(), String(workspaceId), ids);
}

/** Marks every active threshold the current quote has crossed; returns the newly triggered rows. */
export async function evaluatePriceAlerts(
  workspaceId: number,
  quotes: Map<string, { price: number } | null>,
): Promise<PriceAlert[]> {
  return evaluatePriceAlertsRepo(requireV3Database(), String(workspaceId), quotes);
}
