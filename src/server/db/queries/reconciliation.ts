import "server-only";

import {
  dismissReconciliationKey,
  getReconciliationItems,
  type ReconciliationItem,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

export type { ReconciliationItem };

export async function reconciliationItems(workspaceId: number): Promise<ReconciliationItem[]> {
  return getReconciliationItems(requireV3Database(), String(workspaceId));
}

export async function dismissReconciliation(workspaceId: number, key: string): Promise<boolean> {
  return dismissReconciliationKey(requireV3Database(), String(workspaceId), key);
}
