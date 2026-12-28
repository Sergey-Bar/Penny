import "server-only";

import { getTrackerSpend, type SqlClient } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

export type { TrackerDimension } from "@penny/db";

/** Spend for one non-category tracker dimension; category trackers use the summary endpoint. */
export async function trackerSpend(
  workspaceId: number,
  from: string,
  to: string,
  dimension: "category" | "tag" | "account" | "payee",
  target: string,
  hidden: string[] = [],
  client: SqlClient = requireV3Database(),
): Promise<number> {
  return getTrackerSpend(client, String(workspaceId), from, to, dimension, target, hidden);
}
