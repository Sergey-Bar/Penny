import { describe, expect, it } from "vitest";
import {
  apiErrorEnvelopeSchema,
  apiErrorSchema,
  createJsonCursorCodec,
  idempotencyKeySchema,
  isApiError,
  legacyApiErrorEnvelopeSchema,
  okEnvelope,
  syncPullResponseSchema,
  syncPushRequestSchema,
  workspaceContextSchema,
} from "@penny/contracts";
import { z } from "zod";
import { friendlyError } from "../src/lib/api/core";

describe("API error contract", () => {
  it("accepts a stable code and rejects an unknown one", () => {
    expect(
      apiErrorSchema.parse({ error: "Changed on the server", code: "sync_conflict" }).code,
    ).toBe("sync_conflict");
    expect(apiErrorSchema.safeParse({ error: "x", code: "not_a_code" }).success).toBe(false);
    expect(isApiError({ error: "Missing", code: "not_found" })).toBe(true);
    expect(isApiError({ error: "Missing", code: "nope" })).toBe(false);
  });

  it("wraps success and failure without changing the payload", () => {
    const envelope = okEnvelope(z.object({ id: z.string() })).parse({ data: { id: "a" } });
    expect(envelope).toEqual({ data: { id: "a" } });
    const error = apiErrorEnvelopeSchema.parse({
      error: "Bad field",
      code: "validation_failed",
      fields: { amount: "required" },
    });
    expect(error.fields?.amount).toBe("required");
    expect(
      legacyApiErrorEnvelopeSchema.safeParse({ error: { code: "not_found", message: "x" } })
        .success,
    ).toBe(true);
  });

  it("is readable by the existing UI error handler", () => {
    const body = JSON.stringify({
      error: "The Idempotency-Key was already used with another request",
      code: "idempotency_conflict",
      requestId: "req-1",
      retryable: false,
    });
    const message = friendlyError(409, body, "en");
    expect(message).toBeTruthy();
    expect(message).not.toContain("requestId");
    expect(friendlyError(503, JSON.stringify({ error: "busy", code: "db_busy" }), "en")).toBe(
      "Your data is being saved right now. Wait a moment and try again.",
    );
    // A Hebrew server message is shown as the UI copy in Hebrew.
    expect(
      friendlyError(400, JSON.stringify({ error: "פרטים לא תקינים", code: "bad_request" }), "he"),
    ).toBe("פרטים לא תקינים");
  });
});

describe("v3 backend contracts", () => {
  it("validates idempotency keys", () => {
    expect(idempotencyKeySchema.parse("  abc-123  ")).toBe("abc-123");
    expect(idempotencyKeySchema.safeParse("").success).toBe(false);
    expect(idempotencyKeySchema.safeParse("has space").success).toBe(false);
    expect(idempotencyKeySchema.safeParse("x".repeat(201)).success).toBe(false);
  });

  it("encodes and decodes a keyset cursor", () => {
    const codec = createJsonCursorCodec<readonly [string, number]>();
    const cursor = codec.encode(["2026-12-19", 42]);
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(codec.decode(cursor)).toEqual(["2026-12-19", 42]);
    expect(codec.decode("not-json")).toBeNull();
  });

  it("validates the principal and workspace context", () => {
    const context = workspaceContextSchema.parse({
      workspaceId: "1",
      role: "editor",
      principal: { type: "local", id: "local", isAdmin: false },
      requestId: "req-1",
    });
    expect(context.workspaceId).toBe("1");
    expect(
      workspaceContextSchema.safeParse({
        workspaceId: "abc",
        role: "editor",
        principal: { type: "local", id: "local" },
        requestId: "req-1",
      }).success,
    ).toBe(false);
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
