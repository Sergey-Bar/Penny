import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  db: {} as Record<string, unknown> | null,
  save: vi.fn(),
  remove: vi.fn(),
  send: vi.fn(),
}));

vi.mock("@penny/db", () => ({
  savePushSubscription: state.save,
  deletePushSubscription: state.remove,
}));
vi.mock("@/server/v3/db", () => ({
  v3Database: () => state.db,
  v3WorkspaceId: () => "1",
}));
vi.mock("@/server/push", () => ({
  sendPushToWorkspace: state.send,
}));

import { POST as subscribe, DELETE as unsubscribe } from "@/app/api/v3/push/subscribe/route";
import { POST as testPush } from "@/app/api/v3/push/test/route";
import { resetPushRateLimits } from "@/lib/push-rate-limit";

const subscription = (endpoint: string) => ({
  endpoint,
  keys: { p256dh: "p256dh", auth: "auth" },
});

const post = (path: string, body?: unknown) =>
  new Request(`http://localhost/api/v3/push/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const remove = (body: unknown) =>
  new Request("http://localhost/api/v3/push/subscribe", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  state.db = {};
  state.save.mockReset().mockResolvedValue(true);
  state.remove.mockReset().mockResolvedValue(undefined);
  state.send.mockReset().mockResolvedValue({ sent: 1, removed: 0, skipped: 0 });
  resetPushRateLimits();
});

describe("v3 push routes", () => {
  it("stores an allowed provider endpoint and refuses everything else", async () => {
    const allowed = await subscribe(
      post("subscribe", subscription("https://fcm.googleapis.com/fcm/send/abc")),
    );
    expect(allowed.status).toBe(200);
    expect(state.save).toHaveBeenCalledWith({}, "1", {
      endpoint: "https://fcm.googleapis.com/fcm/send/abc",
      p256dh: "p256dh",
      auth: "auth",
      userAgent: null,
    });

    for (const endpoint of [
      "https://evil.example/push",
      "https://127.0.0.1/push",
      "http://fcm.googleapis.com/fcm/send/plain",
      "https://fcm.googleapis.com@evil.example/push",
      "https://fcm.googleapis.com.evil.example/push",
    ]) {
      const response = await subscribe(post("subscribe", subscription(endpoint)));
      expect(response.status, endpoint).toBe(400);
    }
    expect(state.save).toHaveBeenCalledTimes(1);
  });

  it("accepts Windows Notification Service subdomains", async () => {
    const response = await subscribe(
      post("subscribe", subscription("https://wns2-par02p.notify.windows.com/w/?token=x")),
    );
    expect(response.status).toBe(200);
  });

  it("answers 429 when the workspace is at its subscription cap", async () => {
    state.save.mockResolvedValue(false);
    const response = await subscribe(
      post("subscribe", subscription("https://fcm.googleapis.com/fcm/send/abc")),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("600");
  });

  it("rate-limits subscribe but leaves unsubscribe working", async () => {
    for (let index = 0; index < 20; index += 1) {
      const response = await subscribe(
        post("subscribe", subscription(`https://fcm.googleapis.com/fcm/send/${index}`)),
      );
      expect(response.status).toBe(200);
    }
    const blocked = await subscribe(
      post("subscribe", subscription("https://fcm.googleapis.com/fcm/send/blocked")),
    );
    expect(blocked.status).toBe(429);
    expect(state.save).toHaveBeenCalledTimes(20);

    const deleted = await unsubscribe(
      remove({ endpoint: "https://fcm.googleapis.com/fcm/send/0" }),
    );
    expect(deleted.status).toBe(200);
    expect(state.remove).toHaveBeenCalledTimes(1);
  });

  it("rate-limits the test notification endpoint", async () => {
    for (let index = 0; index < 5; index += 1) {
      const response = await testPush(post("test"));
      expect(response.status).toBe(200);
    }
    const blocked = await testPush(post("test"));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("600");
    expect(state.send).toHaveBeenCalledTimes(5);
  });

  it("answers 503 without a database", async () => {
    state.db = null;
    expect(
      (await subscribe(post("subscribe", subscription("https://fcm.googleapis.com/x")))).status,
    ).toBe(503);
    expect((await testPush(post("test"))).status).toBe(503);
  });
});
