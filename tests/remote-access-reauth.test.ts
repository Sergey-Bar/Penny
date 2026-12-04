import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";

let dataDir: string;

beforeAll(() => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-remote-reauth-"));
  process.env.PENNY_DATA_DIR = dataDir;
  delete process.env.PENNY_REMOTE_ACCESS;
  delete process.env.PENNY_REMOTE_HOST;
  delete process.env.PENNY_REMOTE_USERS;
  vi.resetModules();
  globalThis.__pennyDataKey = undefined;
  globalThis.__pennySessions = undefined;
  globalThis.__pennyUnlockFails = undefined;
});

afterAll(() => {
  fs.rmSync(path.join(dataDir, "remote-access.json"), { force: true });
  fs.rmSync(path.join(dataDir, ".app-lock.json"), { force: true });
});

const put = (body: unknown) =>
  new Request("http://localhost/api/remote-access", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("enabling remote access", () => {
  it("asks for the app-lock passphrase again", async () => {
    const enc = await import("@/server/lib/encryption");
    const lock = await import("@/server/lib/app-lock");
    enc.getKey();
    await lock.enableLock("12345678", 15);
    const { PUT } = await import("@/app/api/remote-access/route");

    const body = { mode: "quick", host: "penny.example.com" };
    expect((await PUT(put(body))).status).toBe(401);
    lock.succeeded();
    expect((await PUT(put({ ...body, secret: "wrong-pass" }))).status).toBe(401);
    lock.succeeded();
    expect((await PUT(put({ ...body, secret: "12345678" }))).status).toBe(200);
  });
});

describe("Tailscale Serve and phone access", () => {
  it("refuses proxy mode while phone access is on", async () => {
    const lan = await import("@/server/lib/lan-access");
    const remote = await import("@/server/remote-access/config");
    lan.setLanEnabled(true);
    try {
      expect(() =>
        remote.setRemoteAccess({
          mode: "proxy",
          host: "penny.tailnet.ts.net",
          users: ["owner@example.com"],
        }),
      ).toThrowError(/phone access/i);
    } finally {
      lan.setLanEnabled(false);
    }
  });
});
