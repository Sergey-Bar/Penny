import "server-only";

import { getWorkspaceSetting, setWorkspaceSetting } from "@/server/db/queries/settings";
import { writeAudit } from "@/server/audit/audit";
import {
  summarizeComparables,
  validateComparable,
  type ComparableRange,
  type PropertyComparable,
} from "@/lib/property-comparables";

const KEY = "property_comparables";

export function listComparables(workspaceId: number): PropertyComparable[] {
  const raw = getWorkspaceSetting(workspaceId, KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => validateComparable(item))
      .filter((item): item is PropertyComparable => item !== null);
  } catch {
    return [];
  }
}

export function comparableRange(workspaceId: number): ComparableRange | null {
  return summarizeComparables(listComparables(workspaceId));
}

/** Imports a list of official comparable transactions; any non-official row rejects the batch. */
export async function saveComparables(
  workspaceId: number,
  input: unknown,
): Promise<PropertyComparable[]> {
  if (!Array.isArray(input) || input.length === 0 || input.length > 200)
    throw new Error("Provide official comparable rows");
  const rows: PropertyComparable[] = [];
  for (const item of input) {
    const checked = validateComparable(item);
    if (!checked)
      throw new Error("Only official comparables with source, date, region and size are accepted");
    rows.push(checked);
  }
  setWorkspaceSetting(workspaceId, KEY, JSON.stringify(rows));
  await writeAudit({
    workspaceId,
    actor: "user",
    action: "property_comparables.save",
    entityType: "workspace_settings",
    entityId: KEY,
    after: { count: rows.length },
  });
  return rows;
}
