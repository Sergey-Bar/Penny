import { ApiError } from "@/server/lib/api-error";

/** Maps repository domain errors to stable ApiError envelopes. */
export function rethrowDomain(error: unknown): never {
  if (error instanceof ApiError) throw error;
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    const code = (error as { code: string }).code;
    const status = code === "not-found" ? 404 : code === "forbidden" ? 403 : 400;
    const message = error instanceof Error && error.message ? error.message : code;
    throw new ApiError(message, status, code);
  }
  throw error;
}

export function numericId(raw: string, label = "id"): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new ApiError(`invalid ${label}`, 400, "validation_failed");
  }
  return value;
}
