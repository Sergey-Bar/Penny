import "server-only";

import { getWorkspaceSetting, setWorkspaceSetting } from "@/server/db/queries/settings";
import { writeAudit } from "@/server/audit/audit";
import {
  normalizeWithholdingRecord,
  reconcileWithholding,
  type WithholdingGap,
  type WithholdingRecord,
} from "@/lib/withholding";

const KEY = "withholding_records";

export function listWithholdingRecords(workspaceId: number): WithholdingRecord[] {
  const raw = getWorkspaceSetting(workspaceId, KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeWithholdingRecord(item))
      .filter((item): item is WithholdingRecord => item !== null);
  } catch {
    return [];
  }
}

export function listWithholdingGaps(workspaceId: number): WithholdingGap[] {
  return reconcileWithholding(listWithholdingRecords(workspaceId));
}

/** Saves a whole list atomically (validated); never overwrites with an invalid list. */
export async function saveWithholdingRecords(
  workspaceId: number,
  input: unknown,
): Promise<WithholdingRecord[]> {
  if (!Array.isArray(input)) throw new Error("Records must be an array");
  if (input.length > 500) throw new Error("Too many records");
  const records = input.map((item) => normalizeWithholdingRecord(item));
  if (records.some((record) => record === null)) throw new Error("Invalid withholding record");
  const clean = records as WithholdingRecord[];
  setWorkspaceSetting(workspaceId, KEY, JSON.stringify(clean));
  await writeAudit({
    workspaceId,
    actor: "user",
    action: "withholding.save",
    entityType: "workspace_settings",
    entityId: KEY,
    after: { count: clean.length },
  });
  return clean;
}

export async function clearWithholdingRecords(workspaceId: number): Promise<void> {
  setWorkspaceSetting(workspaceId, KEY, JSON.stringify([]));
  await writeAudit({
    workspaceId,
    actor: "user",
    action: "withholding.clear",
    entityType: "workspace_settings",
    entityId: KEY,
  });
}
