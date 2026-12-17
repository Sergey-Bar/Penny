import type { PlannedPayload, PlannedStatus } from "@penny/core/planned";
import { fetchJSON } from "./core";

export function getPlanned() {
  return fetchJSON<PlannedPayload>("/api/v3/planned");
}

/** Creates a planned expense, or updates it when item.id is set. */
export function savePlannedItem(item: Record<string, unknown>) {
  return fetchJSON<{ success: boolean; id: number }>("/api/v3/planned", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ item }),
  });
}

export function deletePlannedItem(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/v3/planned/${id}`, { method: "DELETE" });
}

export function setPlannedItemStatus(id: number, status: PlannedStatus) {
  return fetchJSON<{ success: boolean }>(`/api/v3/planned/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
}

export function plannedAction(
  action: "match" | "link" | "reject" | "unlink",
  ids: { itemId?: number; txnId?: number } = {},
) {
  return fetchJSON<{ success?: boolean; matched?: number; ambiguous?: number }>(
    "/api/v3/planned/act",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...ids }),
    },
  );
}
