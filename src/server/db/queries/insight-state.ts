import "server-only";

import { listInsightStateRows, setInsightStateRow } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import type { InsightState, InsightStatus } from "@/lib/insight-lifecycle";

export async function listInsightState(workspaceId: number): Promise<Map<string, InsightState>> {
  const db = requireV3Database();
  const rows = await listInsightStateRows(db, String(workspaceId));
  return new Map(
    rows.map((row) => [
      row.key,
      { status: row.status as InsightStatus, snoozedUntil: row.snoozedUntil },
    ]),
  );
}

export async function setInsightState(
  workspaceId: number,
  key: string,
  status: InsightStatus,
  snoozedUntil: string | null = null,
): Promise<void> {
  const db = requireV3Database();
  await setInsightStateRow(db, String(workspaceId), key, status, snoozedUntil);
}
