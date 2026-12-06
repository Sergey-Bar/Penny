import "server-only";

import { assetSnapshots, listAssets } from "@/server/db/queries/assets";
import { israelToday } from "@/lib/dates";
import { buildPensionHoldings, type PensionHolding } from "@/lib/pension-overview";

/** Pension, provident and study-fund holdings for a workspace, with their latest balance. */
export function loadPensionHoldings(workspaceId: number): PensionHolding[] {
  return buildPensionHoldings(listAssets(workspaceId), assetSnapshots(workspaceId), israelToday());
}
