import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const webpush = vi.hoisted(() => ({
  generateVAPIDKeys: vi.fn(() => ({ publicKey: "pub", privateKey: "priv" })),
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));
const db = vi.hoisted(() => ({
  list: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("web-push", () => ({ default: webpush }));
vi.mock("@penny/db", () => ({
  listPushSubscriptions: db.list,
  deletePushSubscription: db.remove,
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

  it("sends a JSON payload with VAPID details", async () => {
    const { sendPush } = await loadPush();
    await sendPush(
      { endpoint: "https://push.example/1", p256dh: "p", auth: "a" },
      { title: "Penny", body: "Synced", url: "/v3" },
    );
    expect(webpush.setVapidDetails).toHaveBeenCalledWith("mailto:push@penny.local", "pub", "priv");
    expect(webpush.sendNotification).toHaveBeenCalledWith(
      { endpoint: "https://push.example/1", keys: { p256dh: "p", auth: "a" } },
      JSON.stringify({ title: "Penny", body: "Synced", url: "/v3" }),
      { TTL: 86400 },
    );
  });

  it("drops expired endpoints and reports the counts", async () => {
    db.list.mockResolvedValue([
      { endpoint: "https://push.example/ok", p256dh: "p", auth: "a" },
      { endpoint: "https://push.example/gone", p256dh: "p", auth: "a" },
    ]);
    webpush.sendNotification
      .mockResolvedValueOnce({ statusCode: 201 })
      .mockRejectedValueOnce(Object.assign(new Error("gone"), { statusCode: 410 }));
    const { sendPushToWorkspace } = await loadPush();
    await expect(sendPushToWorkspace("1", { title: "Penny", body: "Hi" })).resolves.toEqual({
      sent: 1,
      removed: 1,
    });
    expect(db.remove).toHaveBeenCalledWith(expect.anything(), "1", "https://push.example/gone");
  });
});
