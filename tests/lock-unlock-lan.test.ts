import { beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

beforeAll(() => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-unlock-lan-"));
  vi.resetModules();
  globalThis.__pennyDataKey = undefined;
  globalThis.__pennySessions = undefined;
  globalThis.__pennyUnlockFails = undefined;
});

const unlock = (host: string, extra: Record<string, string> = {}) =>
  new Request(`http://${host}/api/lock/unlock`, {
    method: "POST",
    headers: { host, "content-type": "application/json", ...extra },
    body: JSON.stringify({ secret: "not-the-secret" }),
  });

describe("POST /api/lock/unlock over a network", () => {
  it("refuses a plain-HTTP LAN address, but allows loopback and a TLS-terminated proxy", async () => {
    const { POST } = await import("@/app/api/lock/unlock/route");

    const lan = await POST(unlock("192.168.1.20:41234"));
    expect(lan.status).toBe(403);
    expect(await lan.json()).toMatchObject({ error: "insecure_unlock" });

    // Loopback is not exposed to the Wi-Fi; the request reaches the route (and is just wrong).
    expect((await POST(unlock("127.0.0.1:41234"))).status).toBe(401);

    // Tailscale Serve and Cloudflare terminate TLS before the loopback hop.
    const proxied = await POST(unlock("192.168.1.20:41234", { "x-forwarded-proto": "https" }));
    expect(proxied.status).toBe(401);
  });

  it("does not let forwarding headers disguise a plain-HTTP LAN address", async () => {
    const { POST } = await import("@/app/api/lock/unlock/route");
    const spoofedHost = await POST(
      unlock("192.168.1.20:41234", { "x-forwarded-host": "penny.example.com" }),
    );
    expect(spoofedHost.status).toBe(403);
    expect(await spoofedHost.json()).toMatchObject({ error: "insecure_unlock" });
  });

  it("marks the session cookie Secure when TLS terminates at a proxy", async () => {
    const { NextResponse } = await import("next/server");
    const { SESSION_COOKIE } = await import("@/server/lib/app-lock");
    const { withSession } = await import("@/app/api/lock/session-cookie");

    const proxied = withSession(
      NextResponse.json({ ok: true }),
      new Request("http://192.168.1.20:41234/api/lock/unlock", {
        headers: { "x-forwarded-proto": "https" },
      }),
      "token",
    );
    const cookie = proxied.cookies.get(SESSION_COOKIE);
    expect(cookie).toMatchObject({
      value: "token",
      httpOnly: true,
      sameSite: "strict",
      secure: true,
    });

    const plain = withSession(
      NextResponse.json({ ok: true }),
      new Request("http://127.0.0.1:41234/api/lock/unlock"),
      "token",
    );
    expect(plain.cookies.get(SESSION_COOKIE)?.secure).toBe(false);
  });

  it("allows the configured remote host even on the internal hop", async () => {
    const previous = process.env.PENNY_REMOTE_ACCESS;
    const previousHost = process.env.PENNY_REMOTE_HOST;
    try {
      process.env.PENNY_REMOTE_ACCESS = "named";
      process.env.PENNY_REMOTE_HOST = "penny.example.com";
      const { succeeded } = await import("@/server/lib/app-lock");
      succeeded("remote");
      const { POST } = await import("@/app/api/lock/unlock/route");
      expect((await POST(unlock("penny.example.com"))).status).toBe(401);
    } finally {
      if (previous === undefined) delete process.env.PENNY_REMOTE_ACCESS;
      else process.env.PENNY_REMOTE_ACCESS = previous;
      if (previousHost === undefined) delete process.env.PENNY_REMOTE_HOST;
      else process.env.PENNY_REMOTE_HOST = previousHost;
    }
  });
});
