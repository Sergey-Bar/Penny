import { z } from "zod";

const pensionObjectiveSchema = z.enum([
  "fees",
  "return_1m",
  "return_12m",
  "return_36m",
  "return_60m",
  "sharpe",
  "aum",
]);

export const pensionAnswersSchema = z.object({
  age: z.number().int().min(0).max(130).nullable().optional(),
  horizonYears: z.number().min(0).max(80).nullable().optional(),
  liquidityNeed: z.enum(["low", "medium", "high"]).nullable().optional(),
  riskCapacity: z.enum(["low", "medium", "high"]).nullable().optional(),
  wrapper: z.string().trim().max(60).nullable().optional(),
  employerArrangement: z.string().trim().max(120).nullable().optional(),
  insuranceComponent: z.boolean().nullable().optional(),
  kosher: z.boolean().nullable().optional(),
  sharia: z.boolean().nullable().optional(),
  currentFeePct: z.number().min(0).max(20).nullable().optional(),
  objective: pensionObjectiveSchema.nullable().optional(),
});
