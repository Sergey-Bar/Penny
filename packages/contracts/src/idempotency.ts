import { z } from "zod";

/** Header name every first-party mutation carries; the offline queue reuses it on retry. */
export const IDEMPOTENCY_HEADER = "Idempotency-Key";
export const IDEMPOTENCY_KEY_MAX_LENGTH = 200;
export const IDEMPOTENCY_RESPONSE_MAX_BYTES = 1024 * 1024;

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(IDEMPOTENCY_KEY_MAX_LENGTH)
  .regex(/^[\x21-\x7e]+$/, "Idempotency-Key must be visible ASCII");

export const idempotencyRecordSchema = z.object({
  key: idempotencyKeySchema,
  route: z.string().min(1).max(200),
  requestHash: z.string().regex(/^[0-9a-f]{64}$/),
  statusCode: z.number().int().min(100).max(599),
  responseBody: z.unknown(),
  expiresAt: z.string().datetime(),
});

export type IdempotencyRecord = z.infer<typeof idempotencyRecordSchema>;
