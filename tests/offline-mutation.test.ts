import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const core = vi.hoisted(() => ({
  ApiError: class ApiError extends Error {
    constructor(
      message: string,
      readonly status: number | "network",
      readonly code?: string,
    ) {
      super(message);
      this.name = "ApiError";
    }
  },
  fetchJSON: vi.fn(),
}));
const workspace = vi.hoisted(() => ({
  getActiveWorkspaceIdSync: vi.fn(),
  getActiveProfileIdSync: vi.fn(),
}));
const queue = vi.hoisted(() => ({ enqueue: vi.fn() }));
const events = vi.hoisted(() => ({ emit: vi.fn() }));

vi.mock("@/lib/api/core", () => core);
vi.mock("@/lib/workspace-store", () => workspace);
vi.mock("@/lib/offline/singleton", () => ({
  getOfflineQueue: () => queue,
  emitOfflineQueueChange: events.emit,
  OFFLINE_QUEUE_EVENT: "test",
}));

import { mutateWithOfflineQueue } from "@/lib/offline/client";

describe("mutateWithOfflineQueue", () => {
  beforeEach(() => {
    core.fetchJSON.mockReset();
    queue.enqueue.mockReset();
    events.emit.mockReset();
    workspace.getActiveWorkspaceIdSync.mockReset().mockReturnValue(5);
    workspace.getActiveProfileIdSync.mockReset().mockReturnValue(3);
    queue.enqueue.mockResolvedValue({ id: "key-1" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("queues immediately when the browser is offline, with a stable key", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    const result = await mutateWithOfflineQueue(
      "/api/v3/transactions/manual",
      {
        method: "POST",
        headers: { "idempotency-key": "key-1", "x-workspace-id": "9" },
        body: JSON.stringify({ amount: "10.00" }),
      },
      { label: "transaction" },
    );

    expect(result).toEqual({ queued: true, id: "key-1" });
    expect(core.fetchJSON).not.toHaveBeenCalled();
    expect(queue.enqueue).toHaveBeenCalledWith(
      {
        url: "/api/v3/transactions/manual",
        method: "POST",
        body: JSON.stringify({ amount: "10.00" }),
        headers: {
          "content-type": "application/json",
          "x-workspace-id": "9",
          "x-profile-id": "3",
        },
        label: "transaction",
      },
      "key-1",
    );
    expect(events.emit).toHaveBeenCalled();
  });

  it("runs online and returns the server data", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    core.fetchJSON.mockResolvedValue({ id: 12 });
    const result = await mutateWithOfflineQueue<{ id: number }>(
      "/api/v3/goals",
      { method: "POST", body: JSON.stringify({ name: "Trip" }) },
      { label: "goal" },
    );
    expect(result).toEqual({ queued: false, data: { id: 12 } });
    expect(queue.enqueue).not.toHaveBeenCalled();
    const init = core.fetchJSON.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("idempotency-key")).toMatch(/[0-9a-f-]{36}/);
    expect(new Headers(init.headers).get("x-workspace-id")).toBe("5");
    expect(new Headers(init.headers).get("x-profile-id")).toBe("3");
  });

  it("queues a network failure but rethrows a validation failure", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    core.fetchJSON.mockRejectedValueOnce(new core.ApiError("offline", "network"));
    await expect(
      mutateWithOfflineQueue("/api/v3/assets", { method: "POST", body: "{}" }, { label: "asset" }),
    ).resolves.toEqual({ queued: true, id: "key-1" });
    expect(queue.enqueue).toHaveBeenCalledTimes(1);

    core.fetchJSON.mockRejectedValueOnce(new core.ApiError("bad", 400, "bad_money"));
    await expect(
      mutateWithOfflineQueue("/api/v3/assets", { method: "POST", body: "{}" }, { label: "asset" }),
    ).rejects.toMatchObject({ status: 400, code: "bad_money" });
    expect(queue.enqueue).toHaveBeenCalledTimes(1);
  });

  it("rejects a non-string body instead of losing it", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    await expect(
      mutateWithOfflineQueue(
        "/api/v3/assets",
        { method: "POST", body: new FormData() },
        { label: "asset" },
      ),
    ).rejects.toThrow("JSON string body");
    expect(queue.enqueue).not.toHaveBeenCalled();
  });
});
