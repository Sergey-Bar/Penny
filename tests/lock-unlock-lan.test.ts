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
  it("refuses a plain-HTTP LAN address and a forged https header, but allows loopback", async () => {
    const { POST } = await import("@/app/api/lock/unlock/route");

    const lan = await POST(unlock("192.168.1.20:41234"));
    expect(lan.status).toBe(403);
    expect(await lan.json()).toMatchObject({ error: "insecure_unlock" });

    // Loopback is not exposed to the Wi-Fi; the request reaches the route (and is just wrong).
    expect((await POST(unlock("127.0.0.1:41234"))).status).toBe(401);

    // A direct LAN client can send any header; X-Forwarded-Proto alone is not a TLS hop.
    const forged = await POST(unlock("192.168.1.20:41234", { "x-forwarded-proto": "https" }));
    expect(forged.status).toBe(403);
    expect(await forged.json()).toMatchObject({ error: "insecure_unlock" });
  });

  it("allows an https hop only with the configured proxy's own marker", async () => {
    const previous = process.env.PENNY_REMOTE_ACCESS;
    const previousHost = process.env.PENNY_REMOTE_HOST;
    const previousUsers = process.env.PENNY_REMOTE_USERS;
    try {
      process.env.PENNY_REMOTE_ACCESS = "proxy";
      process.env.PENNY_REMOTE_HOST = "penny.tail1234.ts.net";
      process.env.PENNY_REMOTE_USERS = "owner@example.com";
      const { POST } = await import("@/app/api/lock/unlock/route");

      const noMarker = await POST(
        unlock("penny.tail1234.ts.net", { "x-forwarded-proto": "https" }),
      );
      expect(noMarker.status).toBe(403);

      const trusted = await POST(
        unlock("penny.tail1234.ts.net", {
          "x-forwarded-proto": "https",
          "tailscale-headers-info": "https://tailscale.com/s/serve-headers",
        }),
      );
      expect(trusted.status).toBe(401);
    } finally {
      if (previous === undefined) delete process.env.PENNY_REMOTE_ACCESS;
      else process.env.PENNY_REMOTE_ACCESS = previous;
      if (previousHost === undefined) delete process.env.PENNY_REMOTE_HOST;
      else process.env.PENNY_REMOTE_HOST = previousHost;
      if (previousUsers === undefined) delete process.env.PENNY_REMOTE_USERS;
      else process.env.PENNY_REMOTE_USERS = previousUsers;
    }
  });

  it("does not let forwarding headers disguise a plain-HTTP LAN address", async () => {
    const { POST } = await import("@/app/api/lock/unlock/route");
    const spoofedHost = await POST(
      unlock("192.168.1.20:41234", { "x-forwarded-host": "penny.example.com" }),
    );
    expect(spoofedHost.status).toBe(403);
    expect(await spoofedHost.json()).toMatchObject({ error: "insecure_unlock" });
  });

  it("marks the session cookie Secure only for a trusted TLS hop", async () => {
    const previous = process.env.PENNY_REMOTE_ACCESS;
    const previousHost = process.env.PENNY_REMOTE_HOST;
    const previousUsers = process.env.PENNY_REMOTE_USERS;
    try {
      process.env.PENNY_REMOTE_ACCESS = "proxy";
      process.env.PENNY_REMOTE_HOST = "penny.tail1234.ts.net";
      process.env.PENNY_REMOTE_USERS = "owner@example.com";
      const { NextResponse } = await import("next/server");
      const { SESSION_COOKIE } = await import("@/server/lib/app-lock");
      const { withSession } = await import("@/app/api/lock/session-cookie");

      const proxied = withSession(
        NextResponse.json({ ok: true }),
        new Request("http://penny.tail1234.ts.net/api/lock/unlock", {
          headers: {
            host: "penny.tail1234.ts.net",
            "x-forwarded-proto": "https",
            "tailscale-headers-info": "https://tailscale.com/s/serve-headers",
          },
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

      const forged = withSession(
        NextResponse.json({ ok: true }),
        // Next 16 derives the URL scheme from X-Forwarded-Proto; a forged header must not yield Secure.
        new Request("https://192.168.1.20:41234/api/lock/unlock", {
          headers: { "x-forwarded-proto": "https" },
        }),
        "token",
      );
      expect(forged.cookies.get(SESSION_COOKIE)?.secure).toBe(false);
    } finally {
      if (previous === undefined) delete process.env.PENNY_REMOTE_ACCESS;
      else process.env.PENNY_REMOTE_ACCESS = previous;
      if (previousHost === undefined) delete process.env.PENNY_REMOTE_HOST;
      else process.env.PENNY_REMOTE_HOST = previousHost;
      if (previousUsers === undefined) delete process.env.PENNY_REMOTE_USERS;
      else process.env.PENNY_REMOTE_USERS = previousUsers;
    }
  });

  it("allows the configured remote host only with the Cloudflare Access marker", async () => {
    const previous = process.env.PENNY_REMOTE_ACCESS;
    const previousHost = process.env.PENNY_REMOTE_HOST;
    const previousDomain = process.env.PENNY_CF_ACCESS_TEAM_DOMAIN;
    const previousAud = process.env.PENNY_CF_ACCESS_AUD;
    try {
      process.env.PENNY_REMOTE_ACCESS = "named";
      process.env.PENNY_REMOTE_HOST = "penny.example.com";
      process.env.PENNY_CF_ACCESS_TEAM_DOMAIN = "team.cloudflareaccess.com";
      process.env.PENNY_CF_ACCESS_AUD = "aud";
      const { succeeded } = await import("@/server/lib/app-lock");
      succeeded("remote");
      const { POST } = await import("@/app/api/lock/unlock/route");

      expect((await POST(unlock("penny.example.com"))).status).toBe(403);
      const trusted = await POST(
        unlock("penny.example.com", {
          "x-forwarded-proto": "https",
          "cf-access-jwt-assertion": "verified-by-cloudflare",
        }),
      );
      expect(trusted.status).toBe(401);
    } finally {
      if (previous === undefined) delete process.env.PENNY_REMOTE_ACCESS;
      else process.env.PENNY_REMOTE_ACCESS = previous;
      if (previousHost === undefined) delete process.env.PENNY_REMOTE_HOST;
      else process.env.PENNY_REMOTE_HOST = previousHost;
      if (previousDomain === undefined) delete process.env.PENNY_CF_ACCESS_TEAM_DOMAIN;
      else process.env.PENNY_CF_ACCESS_TEAM_DOMAIN = previousDomain;
      if (previousAud === undefined) delete process.env.PENNY_CF_ACCESS_AUD;
      else process.env.PENNY_CF_ACCESS_AUD = previousAud;
    }
  });
});
