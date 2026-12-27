import "server-only";

import {
  listResourceSnapshots as listResourceSnapshotsRepo,
  takeResourceSnapshot as takeResourceSnapshotRepo,
  type ResourceSnapshot,
  type ResourceSnapshotItem,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

export type { ResourceSnapshot, ResourceSnapshotItem };

/**
 * Captures the latest value of every asset (snapshot, else manual value) with its ownership share.
 * It is deliberately a copy, not a view: a later valuation or a deleted row does not change history.
 */
export async function takeResourceSnapshot(
  workspaceId: number,
  label: string | null = null,
): Promise<ResourceSnapshot> {
  return takeResourceSnapshotRepo(requireV3Database(), String(workspaceId), label);
}

export async function listResourceSnapshots(workspaceId: number): Promise<ResourceSnapshot[]> {
  return listResourceSnapshotsRepo(requireV3Database(), String(workspaceId));
}
