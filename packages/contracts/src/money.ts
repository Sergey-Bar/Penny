import { z } from "zod";

const currency = z.string().regex(/^[A-Z]{3,10}$/);
const decimal = z.string().regex(/^-?\d+(?:\.\d{1,12})?$/);
const minor = z.string().regex(/^-?\d+$/);

/** A major-unit decimal string, as it crosses the API boundary. */
export const moneySchema = z.object({
  amount: decimal,
  currency,
});

/** Exact minor units; the wire format is a string so a bigint never becomes a float. */
export const minorMoneySchema = z.object({
  minor,
  currency,
});

export const fxRateSchema = z.object({
  currency,
  ilsPerUnit: decimal.refine((value) => Number(value) > 0, "rate must be positive"),
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const moneyPairSchema = z.object({
  original: moneySchema,
  charged: moneySchema,
});

export type MoneyDto = z.infer<typeof moneySchema>;
export type MinorMoneyDto = z.infer<typeof minorMoneySchema>;
export type FxRateDto = z.infer<typeof fxRateSchema>;
