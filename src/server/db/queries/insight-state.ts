import "server-only";

import { listInsightStateRows, setInsightStateRow } from "@penny/db";
import { v3Database } from "@/server/v3/db";
import {
  listInsightState as listInsightStateLegacy,
  setInsightState as setInsightStateLegacy,
} from "./insight-state-legacy";
import type { InsightState, InsightStatus } from "@/lib/insight-lifecycle";

export async function listInsightState(workspaceId: number): Promise<Map<string, InsightState>> {
  const client = v3Database();
  if (!client) return listInsightStateLegacy(workspaceId);
  const rows = await listInsightStateRows(client, String(workspaceId));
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
  const client = v3Database();
  if (!client) {
    setInsightStateLegacy(workspaceId, key, status, snoozedUntil);
    return;
  }
  await setInsightStateRow(client, String(workspaceId), key, status, snoozedUntil);
}
