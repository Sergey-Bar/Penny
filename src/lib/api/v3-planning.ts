import { fetchJSON, jsonBody } from "./core";

export type PlanningInputs = import("@penny/db").PlanningInputs;
export type PlanningValues = import("@penny/db").PlanningValues;

export function getPlanningInputs() {
  return fetchJSON<PlanningInputs>("/api/v3/planning/inputs");
}

export function savePlanningOverrides(values: PlanningValues) {
  return fetchJSON<PlanningInputs>("/api/v3/planning/overrides", jsonBody("POST", { values }));
}
