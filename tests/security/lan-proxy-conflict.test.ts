import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-lan-proxy-"));
process.env.PENNY_DATA_DIR = dataDir;

const previous = {
  mode: process.env.PENNY_REMOTE_ACCESS,
  host: process.env.PENNY_REMOTE_HOST,
  users: process.env.PENNY_REMOTE_USERS,
};

const tsHost = "penny.tailnet.ts.net";
const marker = "https://tailscale.com/s/serve-headers";

beforeAll(() => {
  fs.writeFileSync(path.join(dataDir, ".app-lock.json"), "{}");
  process.env.PENNY_REMOTE_ACCESS = "proxy";
  process.env.PENNY_REMOTE_HOST = tsHost;
  process.env.PENNY_REMOTE_USERS = "owner@example.com";
});

afterAll(() => {
  fs.rmSync(path.join(dataDir, "lan-access.json"), { force: true });
  fs.rmSync(path.join(dataDir, ".app-lock.json"), { force: true });
  for (const [key, value] of Object.entries(previous)) {
    const name =
      key === "mode"
        ? "PENNY_REMOTE_ACCESS"
        : key === "host"
          ? "PENNY_REMOTE_HOST"
          : "PENNY_REMOTE_USERS";
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

const req = (host: string, headers: Record<string, string> = {}) =>
  new NextRequest(`http://127.0.0.1:3000/api/health`, {
    method: "GET",
    headers: { host, ...headers },
  });

describe("LAN and Tailscale Serve are mutually exclusive", () => {
  it("blocks a LAN host while proxy mode is active, and refuses proxy identity when LAN is on", async () => {
    vi.resetModules();
    const lan = await import("@/server/lib/lan-access");
    const { proxy } = await import("@/proxy");

    // Proxy mode alone refuses plain LAN hosts.
    expect(proxy(req("192.168.1.20:41234")).status).toBe(403);

    // Turning LAN on makes the Tailscale hop refuse its own identity headers, even with the marker.
    lan.setLanEnabled(true);
    const conflicted = proxy(
      req(tsHost, {
        "tailscale-user-login": "owner@example.com",
        "tailscale-headers-info": marker,
      }),
    );
    expect(conflicted.status).toBe(503);
    expect(await conflicted.json()).toMatchObject({ code: "remote_proxy_lan_conflict" });
  });
});
