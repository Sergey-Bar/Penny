import type { AssetInput, AssetsPayload } from "../types";
import { fetchJSON } from "./core";

export function getTrades(assetId: number) {
  return fetchJSON<{
    trades: import("../holding-trades").HoldingTrade[];
    summary: { quantity: number; costBasis: number; realized: number };
  }>(`/api/assets/${assetId}/trades`);
}

export function addTrade(
  assetId: number,
  trade: Omit<import("../holding-trades").HoldingTrade, "id">,
) {
  return fetchJSON<import("../holding-trades").HoldingTrade>(`/api/assets/${assetId}/trades`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(trade),
  });
}

export function deleteTrade(tradeId: number) {
  return fetchJSON<{ success: boolean }>(`/api/assets/trades/${tradeId}`, { method: "DELETE" });
}

export function getAssets() {
  return fetchJSON<AssetsPayload>(`/api/assets`);
}

export interface AssetSnapshotPoint {
  date: string;
  valueIls: number;
  costBasisIls: number | null;
  valueNative: number | null;
  currency: string | null;
}

export interface ProviderSnapshotPoint {
  date: string;
  valueIls: number;
  costBasisIls: number | null;
}

export function getAssetHistory() {
  return fetchJSON<{
    byAsset: Record<number, AssetSnapshotPoint[]>;
    byProvider: Record<string, ProviderSnapshotPoint[]>;
  }>(`/api/assets/history`);
}

export function createAssets(assets: AssetInput[]) {
  return fetchJSON<{ created: number }>(`/api/assets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ assets }),
  });
}

export function updateAsset(id: number, asset: AssetInput) {
  return fetchJSON<{ success: boolean }>(`/api/assets/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(asset),
  });
}

export function deleteAsset(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/assets/${id}`, { method: "DELETE" });
}
