import { z } from "zod";

/**
 * Stable v3 error codes. The client never parses an error message; it branches on the code and
 * shows a localized line. A new code is additive; an existing code's meaning does not change.
 */
export const API_ERROR_CODES = [
  "bad_request",
  "unauthorized",
  "forbidden",
  "not_found",
  "conflict",
  "validation_failed",
  "rate_limited",
  "internal",
  "unavailable",
  "sync_conflict",
  "money_precision",
  "money_magnitude",
  "upgrade_in_progress",
  "upgrade_failed",
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export const apiErrorSchema = z.object({
  code: z.enum(API_ERROR_CODES),
  message: z.string().min(1).max(500),
  requestId: z.string().min(1).max(128).optional(),
  fields: z.record(z.string(), z.string().max(300)).optional(),
  retryable: z.boolean().optional(),
  details: z.record(z.string(), z.unknown()).optional(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

export const apiErrorEnvelopeSchema = z.object({ error: apiErrorSchema });

export function okEnvelope<T extends z.ZodTypeAny>(data: T) {
  return z.object({ data });
}

export function isApiError(value: unknown): value is ApiError {
  return apiErrorSchema.safeParse(value).success;
}
