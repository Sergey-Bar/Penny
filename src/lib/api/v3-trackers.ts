import { fetchJSON } from "./core";

export type TrackerDimension = "category" | "tag" | "account" | "payee";

export function getTrackerSpend(
  dimension: TrackerDimension,
  target: string,
  from: string,
  to: string,
) {
  const query = new URLSearchParams({ dimension, target, from, to }).toString();
  return fetchJSON<{ spent: number }>(`/api/v3/trackers/spend?${query}`);
}
