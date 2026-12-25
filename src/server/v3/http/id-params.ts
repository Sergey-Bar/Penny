import { z } from "zod";

export const positiveIdParamsSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d*$/, "invalid id")
    .transform(Number)
    .refine(Number.isSafeInteger, "invalid id"),
});
