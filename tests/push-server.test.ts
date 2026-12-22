import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const MAX = 10;

const webpush = vi.hoisted(() => ({
  generateVAPIDKeys: vi.fn(() => ({ publicKey: "pub", privateKey: "priv" })),
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));
const db = vi.hoisted(() => ({
  list: vi.fn(),
  remove: vi.fn(),
  settings: vi.fn(),
}));

vi.mock("web-push", () => ({
  generateVAPIDKeys: webpush.generateVAPIDKeys,
  setVapidDetails: webpush.setVapidDetails,
  sendNotification: webpush.sendNotification,
}));
vi.mock("@penny/db", () => ({
  MAX_PUSH_SUBSCRIPTIONS: MAX,
  listPushSubscriptions: db.list,
  deletePushSubscription: db.remove,
  getAppSettings: db.settings,
}));
vi.mock("@/server/lib/data-dir", () => ({
  dataDir: () => process.env.PENNY_DATA_DIR ?? os.tmpdir(),
}));
vi.mock("@/server/v3/db", () => ({
  v3Database: () => ({ query: vi.fn(), all: vi.fn(), get: vi.fn() }),
}));
vi.mock("server-only", () => ({}));

async function loadPush() {
  vi.resetModules();
  return import("@/server/push");
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-push-"));
  webpush.generateVAPIDKeys.mockReturnValue({ publicKey: "pub", privateKey: "priv" });
  db.list.mockResolvedValue([]);
  db.settings.mockResolvedValue({
    notifyQuietEnabled: false,
    notifyQuietStart: "22:00",
    notifyQuietEnd: "07:00",
  });
});

describe("push server", () => {
  it("generates the VAPID pair once and reuses it", async () => {
    const { publicVapidKey } = await loadPush();
    expect(publicVapidKey()).toBe("pub");
    expect(publicVapidKey()).toBe("pub");
    expect(webpush.generateVAPIDKeys).toHaveBeenCalledTimes(1);
    const file = path.join(process.env.PENNY_DATA_DIR!, "push-vapid.json");
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({
      publicKey: "pub",
      privateKey: "priv",
    });
  });

  it("reads an existing VAPID file instead of generating a new pair", async () => {
    const file = path.join(process.env.PENNY_DATA_DIR!, "push-vapid.json");
    fs.writeFileSync(file, JSON.stringify({ publicKey: "existing", privateKey: "secret" }));
    const { publicVapidKey } = await loadPush();
    expect(publicVapidKey()).toBe("existing");
    expect(webpush.generateVAPIDKeys).not.toHaveBeenCalled();
  });

  it.skipIf(process.platform === "win32")(
    "tightens an existing VAPID file to owner-only",
    async () => {
      const file = path.join(process.env.PENNY_DATA_DIR!, "push-vapid.json");
      fs.writeFileSync(file, JSON.stringify({ publicKey: "existing", privateKey: "secret" }), {
        mode: 0o644,
      });
      fs.chmodSync(file, 0o644);
      const { publicVapidKey } = await loadPush();
      expect(publicVapidKey()).toBe("existing");
      expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    },
  );

  it("sends only the documented fields, never amounts or account names", async () => {
    const { sendPush, safePushPayload } = await loadPush();
    await sendPush({ endpoint: "https://fcm.googleapis.com/fcm/send/1", p256dh: "p", auth: "a" }, {
      title: "Penny",
      body: "Synced",
      url: "/v3",
      amount: "1234.00",
      account: "Leumi 123",
    } as never);
    expect(webpush.setVapidDetails).toHaveBeenCalledWith("mailto:push@penny.local", "pub", "priv");
    expect(webpush.sendNotification).toHaveBeenCalledWith(
      {
        endpoint: "https://fcm.googleapis.com/fcm/send/1",
        keys: { p256dh: "p", auth: "a" },
      },
      JSON.stringify({ title: "Penny", body: "Synced", url: "/v3" }),
      { TTL: 86400 },
    );
    expect(safePushPayload({ title: "x", body: "y", url: "https://evil.example" })).toEqual({
      title: "x",
      body: "y",
    });
  });

  it("refuses to POST a subscription outside the provider allowlist", async () => {
    const { sendPush } = await loadPush();
    await expect(
      sendPush(
        { endpoint: "https://127.0.0.1/push", p256dh: "p", auth: "a" },
        { title: "Penny", body: "Hi" },
      ),
    ).rejects.toThrow(/allowed provider/);
    expect(webpush.sendNotification).not.toHaveBeenCalled();
  });

  it("drops expired endpoints and skips blocked or non-https endpoints", async () => {
    db.list.mockResolvedValue([
      { endpoint: "https://fcm.googleapis.com/fcm/send/ok", p256dh: "p", auth: "a" },
      { endpoint: "https://fcm.googleapis.com/fcm/send/gone", p256dh: "p", auth: "a" },
      { endpoint: "https://evil.example/push", p256dh: "p", auth: "a" },
      { endpoint: "http://fcm.googleapis.com/fcm/send/plain", p256dh: "p", auth: "a" },
    ]);
    webpush.sendNotification
      .mockResolvedValueOnce({ statusCode: 201 })
      .mockRejectedValueOnce(Object.assign(new Error("gone"), { statusCode: 410 }));
    const { sendPushToWorkspace } = await loadPush();
    await expect(sendPushToWorkspace("1", { title: "Penny", body: "Hi" })).resolves.toEqual({
      sent: 1,
      removed: 1,
      skipped: 2,
    });
    expect(db.remove).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      "https://fcm.googleapis.com/fcm/send/gone",
    );
    expect(webpush.sendNotification).toHaveBeenCalledTimes(2);
  });

  it("silences pushes inside quiet hours unless it is an explicit test", async () => {
    db.list.mockResolvedValue([
      { endpoint: "https://fcm.googleapis.com/fcm/send/ok", p256dh: "p", auth: "a" },
    ]);
    db.settings.mockResolvedValue({
      notifyQuietEnabled: true,
      notifyQuietStart: "22:00",
      notifyQuietEnd: "07:00",
    });
    webpush.sendNotification.mockResolvedValue({ statusCode: 201 });
    const { sendPushToWorkspace } = await loadPush();
    const night = new Date(2026, 11, 1, 23, 30);
    await expect(
      sendPushToWorkspace("1", { title: "Penny", body: "Hi" }, { now: night }),
    ).resolves.toEqual({ sent: 0, removed: 0, skipped: 0, quiet: true });
    expect(webpush.sendNotification).not.toHaveBeenCalled();

    const noon = new Date(2026, 11, 1, 12, 0);
    await expect(
      sendPushToWorkspace("1", { title: "Penny", body: "Hi" }, { now: noon }),
    ).resolves.toEqual({ sent: 1, removed: 0, skipped: 0 });

    await expect(
      sendPushToWorkspace(
        "1",
        { title: "Penny", body: "Test" },
        { now: night, ignoreQuietHours: true },
      ),
    ).resolves.toEqual({ sent: 1, removed: 0, skipped: 0 });
    expect(webpush.sendNotification).toHaveBeenCalledTimes(2);
  });

  it("caps a workspace fan-out even when the table has more rows", async () => {
    db.list.mockResolvedValue(
      Array.from({ length: MAX + 5 }, (_, index) => ({
        endpoint: `https://fcm.googleapis.com/fcm/send/${index}`,
        p256dh: "p",
        auth: "a",
      })),
    );
    webpush.sendNotification.mockResolvedValue({ statusCode: 201 });
    const { sendPushToWorkspace } = await loadPush();
    await expect(sendPushToWorkspace("1", { title: "Penny", body: "Hi" })).resolves.toEqual({
      sent: MAX,
      removed: 0,
      skipped: 0,
    });
  });
});
