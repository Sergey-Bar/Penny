import "server-only";

import { getDb } from "@/server/db";
import { assetSnapshots, listAssets } from "@/server/db/queries/assets";

const LOCKED_TYPES = new Set([
  "pension",
  "provident",
  "study_fund",
  "real_estate",
  "vehicle",
  "business",
]);

export interface ResourceSnapshotItem {
  assetId: number;
  name: string;
  type: string;
  isLiability: boolean;
  value: number;
  ownershipSharePct: number;
  origin: string;
  valueAsOf: string | null;
}

export interface ResourceSnapshot {
  id: number;
  label: string | null;
  takenAt: string;
  netWorth: number;
  liquidValue: number;
  lockedValue: number;
  householdShare: number;
  items: ResourceSnapshotItem[];
}

interface SnapshotRow {
  id: number;
  label: string | null;
  takenAt: string;
  netWorth: number;
  liquidValue: number;
  lockedValue: number;
  householdShare: number;
  detailJson: string;
}

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Captures the latest value of every asset (snapshot, else manual value) with its ownership share.
 * It is deliberately a copy, not a view: a later valuation or a deleted row does not change history.
 */
export function takeResourceSnapshot(
  workspaceId: number,
  label: string | null = null,
): ResourceSnapshot {
  const snapshots = assetSnapshots(workspaceId);
  const items: ResourceSnapshotItem[] = listAssets(workspaceId).map((asset) => {
    const points = snapshots.get(asset.id);
    const last = points?.[points.length - 1];
    const value = last?.valueIls ?? asset.manualValue ?? 0;
    return {
      assetId: asset.id,
      name: asset.name,
      type: asset.type,
      isLiability: asset.isLiability,
      value: round(value),
      ownershipSharePct: asset.ownershipSharePct ?? 100,
      origin: asset.origin ?? "self",
      valueAsOf: last?.date ?? null,
    };
  });

  let netWorth = 0;
  let liquidValue = 0;
  let lockedValue = 0;
  let householdShare = 0;
  for (const item of items) {
    const signed = item.isLiability ? -item.value : item.value;
    netWorth += signed;
    householdShare += (signed * item.ownershipSharePct) / 100;
    if (!item.isLiability) {
      if (item.type === "cash" || item.type === "deposit" || item.type === "bond") {
        liquidValue += item.value;
      } else if (LOCKED_TYPES.has(item.type) || item.type === "metal" || item.type === "crypto") {
        lockedValue += item.value;
      } else {
        liquidValue += item.value;
      }
    }
  }

  const id = Number(
    getDb()
      .prepare(
        `INSERT INTO resource_snapshots
           (workspace_id, label, net_worth, liquid_value, locked_value, household_share, detail_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        workspaceId,
        typeof label === "string" && label.trim() ? label.trim().slice(0, 120) : null,
        round(netWorth),
        round(liquidValue),
        round(lockedValue),
        round(householdShare),
        JSON.stringify(items),
      ).lastInsertRowid,
  );
  return listResourceSnapshots(workspaceId).find((snapshot) => snapshot.id === id)!;
}

export function listResourceSnapshots(workspaceId: number): ResourceSnapshot[] {
  return (
    getDb()
      .prepare(
        `SELECT id, label, taken_at AS takenAt, net_worth AS netWorth,
                liquid_value AS liquidValue, locked_value AS lockedValue,
                household_share AS householdShare, detail_json AS detailJson
         FROM resource_snapshots WHERE workspace_id = ? ORDER BY taken_at DESC, id DESC`,
      )
      .all(workspaceId) as SnapshotRow[]
  ).map((row) => {
    let items: ResourceSnapshotItem[] = [];
    try {
      const parsed = JSON.parse(row.detailJson) as unknown;
      if (Array.isArray(parsed)) items = parsed as ResourceSnapshotItem[];
    } catch {
      // A corrupt detail copy must not hide the totals.
    }
    return { ...row, items };
  });
}
