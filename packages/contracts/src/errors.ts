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
  "idempotency_conflict",
  "idempotency_in_progress",
  "db_unavailable",
  "db_busy",
  "db_timeout",
  "bad_json",
  "bad_money",
  "workspace-access-denied",
  "postgres_not_configured",
  "backup_failed",
  "core_locked",
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** The flat error body every v3 route and the shared error handler return. */
export const apiErrorSchema = z.object({
  error: z.string().min(1).max(500),
  code: z.enum(API_ERROR_CODES),
  requestId: z.string().min(1).max(128).optional(),
  retryable: z.boolean().optional(),
  fields: z.record(z.string(), z.string().max(300)).optional(),
  details: z.record(z.string(), z.unknown()).optional(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

/** The v3.0 nested shape, kept only for decoding old sync payloads. */
export const legacyApiErrorDetailSchema = z.object({
  code: z.enum(API_ERROR_CODES),
  message: z.string().min(1).max(500),
  requestId: z.string().min(1).max(128).optional(),
  fields: z.record(z.string(), z.string().max(300)).optional(),
  retryable: z.boolean().optional(),
  details: z.record(z.string(), z.unknown()).optional(),
});

export const legacyApiErrorEnvelopeSchema = z.object({ error: legacyApiErrorDetailSchema });

/** The flat wire envelope; same fields as apiErrorSchema, declared separately for tooling. */
export const apiErrorEnvelopeSchema = z.object({
  error: z.string().min(1).max(500),
  code: z.enum(API_ERROR_CODES),
  requestId: z.string().min(1).max(128).optional(),
  retryable: z.boolean().optional(),
  fields: z.record(z.string(), z.string().max(300)).optional(),
  details: z.record(z.string(), z.unknown()).optional(),
});

export function okEnvelope<T extends z.ZodTypeAny>(data: T) {
  return z.object({ data });
}

export function isApiError(value: unknown): value is ApiError {
  return apiErrorSchema.safeParse(value).success;
}

export const apiErrorFieldsSchema = z.record(z.string(), z.string().max(300));

/** Converts a legacy nested detail into the flat envelope. */
export function fromLegacyApiError(detail: z.infer<typeof legacyApiErrorDetailSchema>): ApiError {
  return {
    error: detail.message,
    code: detail.code,
    ...(detail.requestId ? { requestId: detail.requestId } : {}),
    ...(detail.retryable === undefined ? {} : { retryable: detail.retryable }),
    ...(detail.fields ? { fields: detail.fields } : {}),
    ...(detail.details ? { details: detail.details } : {}),
  };
}
