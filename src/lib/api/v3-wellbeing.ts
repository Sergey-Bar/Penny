import type { WellbeingEntry } from "@penny/core/wellbeing";
import { fetchJSON } from "./core";

export function getWellbeing() {
  return fetchJSON<WellbeingEntry[]>("/api/v3/wellbeing");
}

export function postWellbeing(answers: number[]) {
  return fetchJSON<WellbeingEntry[]>("/api/v3/wellbeing", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answers }),
  });
}
