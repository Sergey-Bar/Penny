import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { underRateLimit } from "@/lib/quick-add";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "../v3/helpers/postgres";

// L6 security: brute force and token floods. Quick-add has a per-device window; sign-in has
// per-username and per-IP lockouts after repeated failures.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-ratelimit-"));

describe("quick-add device window", () => {
  it("admits the limit, refuses the next one, and frees the slot after the window", () => {
    const hits = new Map<number, number[]>();
    const start = 1_000_000;

    for (let i = 0; i < 20; i++) {
      expect(underRateLimit(hits, 7, start + i)).toBe(true);
    }
    expect(underRateLimit(hits, 7, start + 20)).toBe(false);

    // Another device is unaffected.
    expect(underRateLimit(hits, 8, start + 20)).toBe(true);

    // Once the first hit leaves the window, one more is allowed.
    expect(underRateLimit(hits, 7, start + 60_001)).toBe(true);
  });

  it("keeps the map bounded to the window instead of growing forever", () => {
    const hits = new Map<number, number[]>();
    for (let i = 0; i < 100; i++) underRateLimit(hits, 1, i * 1_000, 5, 10_000);
    expect(hits.get(1)!.length).toBeLessThanOrEqual(5);
  });
});

async function statusOf(fn: () => Promise<unknown>): Promise<number | undefined> {
  try {
    await fn();
    return undefined;
  } catch (error) {
    return (error as { status?: number }).status;
  }
}

describe("sign-in lockout", () => {
  let userAccess: typeof import("@/server/lib/user-access");
  let testDb: TestDatabase;

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_ratelimit");
    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
    userAccess = await import("@/server/lib/user-access");
    await userAccess.createUser("Owner", "lockout-owner", "a-long-owner-password", true);
  });

  afterAll(async () => {
    await closeV3Databases();
    delete process.env.PENNY_DATABASE_URL;
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("blocks after five wrong passwords and keeps blocking", async () => {
    for (let i = 0; i < 5; i++) {
      await expect(userAccess.loginUser("lockout-owner", "wrong-password-1")).rejects.toThrow();
    }
    expect(await statusOf(() => userAccess.loginUser("lockout-owner", "wrong-password-1"))).toBe(
      429,
    );
  });

  it("still refuses the correct password while blocked", async () => {
    expect(
      await statusOf(() => userAccess.loginUser("lockout-owner", "a-long-owner-password")),
    ).toBe(429);
  });

  it("does not reveal whether a username exists", async () => {
    await expect(userAccess.loginUser("no-such-user", "wrong-password-1")).rejects.toThrow(
      "Invalid credentials",
    );
  });

  it("reads the client IP from Cloudflare only behind a Cloudflare tunnel, then the first hop", () => {
    const from = (headers: Record<string, string>) =>
      userAccess.clientIp(new Request("http://localhost/api/access", { headers }));
    const saved = process.env.PENNY_REMOTE_ACCESS;
    try {
      process.env.PENNY_REMOTE_ACCESS = "named";
      expect(from({ "cf-connecting-ip": "203.0.113.9" })).toBe("203.0.113.9");
      process.env.PENNY_REMOTE_ACCESS = "off";
      // A LAN client can set the Cloudflare header itself; it must not choose its own bucket.
      expect(from({ "cf-connecting-ip": "203.0.113.9" })).toBe("local");
      expect(from({ "x-forwarded-for": "198.51.100.4, 10.0.0.1" })).toBe("198.51.100.4");
      expect(from({})).toBe("local");
    } finally {
      if (saved === undefined) delete process.env.PENNY_REMOTE_ACCESS;
      else process.env.PENNY_REMOTE_ACCESS = saved;
    }
  });

  it("blocks an IP across usernames after ten failures, and another IP still works", async () => {
    await userAccess.createUser("IP Owner", "ip-owner", "a-long-ip-password", true);
    const ip = "203.0.113.55";
    for (let i = 0; i < 10; i++)
      await expect(userAccess.loginUser(`missing-${i}`, "wrong-password-1", ip)).rejects.toThrow();
    expect(await statusOf(() => userAccess.loginUser("ip-owner", "a-long-ip-password", ip))).toBe(
      429,
    );
    await expect(
      userAccess.loginUser("ip-owner", "a-long-ip-password", "203.0.113.56"),
    ).resolves.toBeTruthy();
  });

  it("issues a session that works, then stops working after sign-out", async () => {
    await testDb.owner.query("DELETE FROM access_attempts WHERE username = $1", ["lockout-owner"]);
    await testDb.owner.query("DELETE FROM access_ip_attempts");

    const token = await userAccess.loginUser("lockout-owner", "a-long-owner-password");
    const request = new Request("http://localhost/api/home", {
      headers: { cookie: `${userAccess.USER_COOKIE}=${token}` },
    });
    expect((await userAccess.resolveRequestUser(request))?.username).toBe("lockout-owner");

    await userAccess.endUserSession(request);
    expect(await userAccess.resolveRequestUser(request)).toBeNull();
  });
});
