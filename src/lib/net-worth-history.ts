import { accountGroupOf, type AccountGroupKey } from "./account-groups";
import type { Asset } from "./types";

export interface NetWorthGroupPoint {
  date: string;
  bank: number;
  investments: number;
  property: number;
  vehicles: number;
  other: number;
  liabilities: number;
  netWorth: number;
}

type Snapshot = { date: string; valueIls: number };

/**
 * Stacked net-worth history by the same groups as the sidebar. Snapshot values are carried forward
 * per asset, so a month with no new snapshot still shows the last known value instead of a hole.
 */
export function buildNetWorthGroupHistory(
  assets: Pick<Asset, "id" | "type" | "isLiability" | "source">[],
  snapshots: Map<number, Snapshot[]>,
): NetWorthGroupPoint[] {
  const groupOf = new Map<number, AccountGroupKey>();
  for (const asset of assets) groupOf.set(asset.id, accountGroupOf(asset));

  const byDate = new Map<string, { assetId: number; value: number }[]>();
  for (const [assetId, points] of snapshots) {
    if (!groupOf.has(assetId)) continue;
    for (const point of points) {
      const list = byDate.get(point.date) ?? [];
      list.push({ assetId, value: point.valueIls });
      byDate.set(point.date, list);
    }
  }

  const latest = new Map<number, number>();
  const points: NetWorthGroupPoint[] = [];
  for (const date of [...byDate.keys()].sort()) {
    for (const row of byDate.get(date) ?? []) latest.set(row.assetId, row.value);
    const point: NetWorthGroupPoint = {
      date,
      bank: 0,
      investments: 0,
      property: 0,
      vehicles: 0,
      other: 0,
      liabilities: 0,
      netWorth: 0,
    };
    for (const [assetId, value] of latest) {
      const group = groupOf.get(assetId);
      if (!group) continue;
      point[group] += group === "liabilities" ? -Math.abs(value) : value;
    }
    point.netWorth =
      point.bank +
      point.investments +
      point.property +
      point.vehicles +
      point.other +
      point.liabilities;
    points.push(point);
  }
  return points;
}
