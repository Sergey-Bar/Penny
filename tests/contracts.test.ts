import { describe, expect, it } from "vitest";
import {
  apiErrorEnvelopeSchema,
  apiErrorSchema,
  isApiError,
  okEnvelope,
  syncPullResponseSchema,
  syncPushRequestSchema,
} from "@penny/contracts";
import { z } from "zod";

describe("API error contract", () => {
  it("accepts a stable code and rejects an unknown one", () => {
    expect(
      apiErrorSchema.parse({ code: "sync_conflict", message: "Changed on the server" }).code,
    ).toBe("sync_conflict");
    expect(apiErrorSchema.safeParse({ code: "not_a_code", message: "x" }).success).toBe(false);
    expect(isApiError({ code: "not_found", message: "Missing" })).toBe(true);
    expect(isApiError({ code: "nope", message: "Missing" })).toBe(false);
  });

  it("wraps success and failure without changing the payload", () => {
    const envelope = okEnvelope(z.object({ id: z.string() })).parse({ data: { id: "a" } });
    expect(envelope).toEqual({ data: { id: "a" } });
    const error = apiErrorEnvelopeSchema.parse({
      error: { code: "validation_failed", message: "Bad field", fields: { amount: "required" } },
    });
    expect(error.error.fields?.amount).toBe("required");
  });
});

describe("sync contract", () => {
  it("accepts a bounded push and rejects an empty or malformed one", () => {
    const request = {
      deviceId: "0b7e3f2a-7d77-4cd2-9c5f-4f4b1a2c3d4e",
      changes: [
        {
          entityType: "transactions",
          entityId: "42",
          baseVersion: 1,
          version: 2,
          op: "upsert" as const,
          payload: { amount: "12.34" },
          idempotencyKey: "device-1-0001",
        },
      ],
    };
    expect(syncPushRequestSchema.parse(request).changes).toHaveLength(1);
    expect(syncPushRequestSchema.safeParse({ ...request, changes: [] }).success).toBe(false);
    expect(
      syncPushRequestSchema.safeParse({
        ...request,
        changes: [{ ...request.changes[0], op: "merge" }],
      }).success,
    ).toBe(false);
  });

  it("requires a cursor and a boolean hasMore on pull", () => {
    expect(
      syncPullResponseSchema.parse({ records: [], cursor: "0", hasMore: false }),
    ).toMatchObject({ cursor: "0" });
    expect(syncPullResponseSchema.safeParse({ records: [] }).success).toBe(false);
  });
});
