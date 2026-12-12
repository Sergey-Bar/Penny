import type { CalculatorOutputRow } from "./types";

export const n = (inputs: Record<string, number>, key: string): number => {
  const value = inputs[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
};

export const money = (key: string, value: number): CalculatorOutputRow => ({
  key,
  value,
  unit: "currency",
});
