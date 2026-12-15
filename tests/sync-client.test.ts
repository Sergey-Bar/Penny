import { describe, expect, it, vi } from "vitest";
import { SyncApiClient } from "@/lib/sync/client";
import { SyncTransportError } from "@/lib/sync/queue";

const change = {
  entityType: "transactions",
  entityId: "42",
  baseVersion: 0,
  version: 1,
  op: "upsert" as const,
  payload: { amount: "10.00" },
  idempotencyKey: "device-1-txn-42",
};

const conflictId = "11111111-1111-4111-8111-111111111111";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function client(fetchImpl: typeof fetch) {
  return new SyncApiClient("http://127.0.0.1:41235/", "pnd_token", "device-1", fetchImpl);
}

describe("SyncApiClient", () => {
  it("pushes one change with the bearer token and parses an applied result", async () => {
    const fetchImpl = vi.fn(async () =>
      json(200, {
        results: [{ idempotencyKey: change.idempotencyKey, status: "applied", seq: "7" }],
        cursor: "7",
      }),
    );
    const result = await client(fetchImpl as unknown as typeof fetch).push(change);
    expect(result).toEqual({ status: "applied", seq: "7" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:41235/api/sync/push");
    expect(init.headers).toMatchObject({ authorization: "Bearer pnd_token" });
    expect(JSON.parse(String(init.body))).toEqual({
      deviceId: "device-1",
      changes: [change],
    });
  });

  it("maps review and rejected results", async () => {
    const review = client((async () =>
      json(200, {
        results: [{ idempotencyKey: change.idempotencyKey, status: "review", conflictId }],
        cursor: "8",
      })) as unknown as typeof fetch);
    expect(await review.push(change)).toEqual({ status: "review", conflictId });

    const rejected = client((async () =>
      json(200, {
        results: [{ idempotencyKey: change.idempotencyKey, status: "rejected" }],
        cursor: "9",
      })) as unknown as typeof fetch);
    expect(await rejected.push(change)).toEqual({ status: "rejected" });
  });

  it("rejects an invalid push response without retrying it", async () => {
    const invalid = client((async () =>
      json(200, { results: [], cursor: "0" })) as unknown as typeof fetch);
    await expect(invalid.push(change)).rejects.toMatchObject({
      name: "SyncTransportError",
      retryable: false,
      code: "invalid_response",
    });
  });

  it("classifies HTTP and network failures", async () => {
    const unauthorized = client((async () =>
      json(401, { error: "unauthorized", code: "unauthorized" })) as unknown as typeof fetch);
    await expect(unauthorized.pull("0")).rejects.toMatchObject({
      status: 401,
      code: "unauthorized",
      retryable: false,
    });

    const unavailable = client((async () =>
      json(503, { error: "down", code: "unavailable" })) as unknown as typeof fetch);
    await expect(unavailable.pull("0")).rejects.toMatchObject({ status: 503, retryable: true });

    const offline = client((async () => {
      throw new Error("fetch failed");
    }) as unknown as typeof fetch);
    const error = await offline.pull("0").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SyncTransportError);
    expect((error as SyncTransportError).retryable).toBe(true);
  });

  it("pulls applied changes and parses conflicts", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes("/api/sync/pull")) {
        return json(200, { records: [], cursor: "3", hasMore: false });
      }
      return json(200, {
        conflicts: [
          {
            id: conflictId,
            deviceId: "22222222-2222-4222-8222-222222222222",
            entityType: "transactions",
            entityId: "42",
            baseVersion: 0,
            serverVersion: 1,
            op: "upsert",
            payload: { amount: "10.00" },
            reason: "money_version_changed",
            status: "open",
            createdAt: "2026-12-15T10:00:00.000Z",
            resolvedAt: null,
          },
        ],
      });
    });
    const api = client(fetchImpl as unknown as typeof fetch);
    expect(await api.pull("0")).toEqual({ records: [], cursor: "3", hasMore: false });
    expect((await api.conflicts())[0]).toMatchObject({ id: conflictId, baseVersion: 0 });
  });

  it("resolves a conflict and returns the new version", async () => {
    const fetchImpl = vi.fn(async () =>
      json(200, { conflictId, status: "resolved", version: 2, seq: "10" }),
    );
    const api = client(fetchImpl as unknown as typeof fetch);
    expect(await api.resolve(conflictId, "accept_local")).toEqual({
      conflictId,
      status: "resolved",
      version: 2,
      seq: "10",
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`http://127.0.0.1:41235/api/sync/conflicts/${conflictId}/resolve`);
    expect(JSON.parse(String(init.body))).toEqual({ resolution: "accept_local" });
  });
});
