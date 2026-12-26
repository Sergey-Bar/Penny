import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { counterFor, totpCode } from "../../packages/db/src";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

describe("v3 PostgreSQL auth cutover", () => {
  let testDb: TestDatabase;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-auth-"));
  const envBackup = {
    v3: process.env.PENNY_V3,
    url: process.env.PENNY_DATABASE_URL,
    appUrl: process.env.PENNY_DATABASE_APP_URL,
    dataDir: process.env.PENNY_DATA_DIR,
    key: process.env.PENNY_V3_DATA_KEY,
  };
  let route: typeof import("@/app/api/access/route");
  let proxy: typeof import("@/proxy").proxy;

  const cookieOf = (response: Response): string => {
    const raw = response.headers.get("set-cookie") ?? "";
    const match = raw.match(/penny-user=([^;]+)/);
    expect(match, `session cookie in ${raw}`).not.toBeNull();
    return `penny-user=${match![1]}`;
  };
  const post = (body: unknown, cookie?: string, extraHeaders: Record<string, string> = {}) =>
    new Request("http://127.0.0.1/api/access", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(cookie ? { cookie } : {}),
        ...extraHeaders,
      },
      body: JSON.stringify(body),
    });
  const get = (cookie?: string) =>
    new Request("http://127.0.0.1/api/access", { headers: cookie ? { cookie } : {} });
  const proxyReq = (
    pathname: string,
    method = "GET",
    cookie?: string,
    extra: Record<string, string> = {},
  ) => {
    const headers: Record<string, string> = {
      host: "127.0.0.1:3000",
      ...(cookie ? { cookie } : {}),
      ...(method === "POST"
        ? { origin: "http://127.0.0.1:3000", "content-type": "application/json" }
        : {}),
      ...extra,
    };
    return new NextRequest(`http://127.0.0.1:3000${pathname}`, {
      method,
      headers,
      ...(method === "POST" ? { body: "{}" } : {}),
    });
  };

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_v3_cutover");
    await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    process.env.PENNY_DATA_DIR = dataDir;
    process.env.PENNY_V3 = "1";
    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
    process.env.PENNY_V3_DATA_KEY = crypto.randomBytes(32).toString("base64");
    route = await import("@/app/api/access/route");
    proxy = (await import("@/proxy")).proxy;
  });

  afterAll(async () => {
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    for (const [name, value] of [
      ["PENNY_V3", envBackup.v3],
      ["PENNY_DATABASE_URL", envBackup.url],
      ["PENNY_DATABASE_APP_URL", envBackup.appUrl],
      ["PENNY_DATA_DIR", envBackup.dataDir],
      ["PENNY_V3_DATA_KEY", envBackup.key],
    ] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 3 });
    await testDb?.close();
    await stopSharedPostgres();
  });

  let ownerCookie = "";
  let viewerCookie = "";
  let viewerId = 0;

  it("bootstraps the owner in PostgreSQL without creating penny.db", async () => {
    const before = (await (await route.GET(get())).json()) as { enabled: boolean; user: unknown };
    expect(before).toMatchObject({ enabled: false, user: null });

    const boot = await route.POST(
      post({ action: "bootstrap", name: "Owner", username: "owner", password: "a-long-password" }),
    );
    expect(boot.status).toBe(200);
    expect(boot.headers.get("set-cookie")).toContain("HttpOnly");
    ownerCookie = cookieOf(boot);
    expect(
      (
        await route.POST(
          post({ action: "bootstrap", name: "X", username: "other", password: "another-password" }),
        )
      ).status,
    ).toBe(409);

    const state = (await (await route.GET(get(ownerCookie))).json()) as {
      enabled: boolean;
      user: { isAdmin: boolean; username: string };
      users: unknown[];
    };
    expect(state.enabled).toBe(true);
    expect(state.user).toMatchObject({ isAdmin: true, username: "owner" });
    expect(state.users).toHaveLength(1);
    expect(fs.existsSync(path.join(dataDir, "penny.db"))).toBe(false);
    expect(state.users).toBeDefined();
  });

  it("gates proxy requests with a PostgreSQL session and member roles", async () => {
    const anonymous = await proxy(proxyReq("/api/v3/accounts"));
    expect(anonymous.status).toBe(401);
    expect(await anonymous.json()).toMatchObject({ error: "sign-in-required" });

    const owner = await proxy(proxyReq("/api/v3/accounts", "GET", ownerCookie));
    expect(owner.status).toBe(200);
    expect(owner.headers.get("x-middleware-next")).toBe("1");

    const created = await route.POST(
      post(
        { action: "create-user", name: "Viewer", username: "viewer", password: "a-long-password" },
        ownerCookie,
      ),
    );
    expect(created.status).toBe(200);
    viewerId = ((await created.json()) as { id: number }).id;
    const membership = await route.POST(
      post({ action: "membership", userId: viewerId, workspaceId: 1, role: "viewer" }, ownerCookie),
    );
    expect(membership.status).toBe(200);

    const login = await route.POST(
      post({ action: "login", username: "viewer", password: "a-long-password" }),
    );
    viewerCookie = cookieOf(login);

    const read = await proxy(proxyReq("/api/v3/accounts", "GET", viewerCookie));
    expect(read.status).toBe(200);

    const write = await proxy(proxyReq("/api/v3/accounts", "POST", viewerCookie));
    expect(write.status).toBe(403);
    expect(await write.json()).toMatchObject({ error: "workspace-access-denied" });

    const adminWrite = await proxy(proxyReq("/api/v3/accounts", "POST", ownerCookie));
    expect(adminWrite.status).toBe(200);

    const deniedPage = await proxy(
      new NextRequest("http://127.0.0.1:3000/v3", { headers: { host: "127.0.0.1:3000" } }),
    );
    expect(deniedPage.status).toBe(307);
    expect(deniedPage.headers.get("location")).toContain("/access");

    const logout = await route.POST(post({ action: "logout" }, viewerCookie));
    expect(logout.status).toBe(200);
    const afterLogout = await proxy(proxyReq("/api/v3/accounts", "GET", viewerCookie));
    expect(afterLogout.status).toBe(401);
  });

  it("resets the shared-IP failure counter after a successful PostgreSQL login", async () => {
    const saved = process.env.PENNY_REMOTE_ACCESS;
    const ip = "203.0.113.88";
    process.env.PENNY_REMOTE_ACCESS = "named";
    try {
      const headers = { "cf-connecting-ip": ip };
      for (let i = 0; i < 9; i++) {
        const failed = await route.POST(
          post(
            { action: "login", username: `pg-missing-${i}`, password: "wrong-password-1" },
            undefined,
            headers,
          ),
        );
        expect(failed.status).toBe(401);
      }
      const login = await route.POST(
        post(
          { action: "login", username: "viewer", password: "a-long-password" },
          undefined,
          headers,
        ),
      );
      expect(login.status).toBe(200);
      const rows = await testDb.owner.query(
        "SELECT failures FROM access_ip_attempts WHERE ip = $1",
        [ip],
      );
      expect(rows.rowCount).toBe(0);
      const failedAfter = await route.POST(
        post(
          { action: "login", username: "pg-missing-next", password: "wrong-password-1" },
          undefined,
          headers,
        ),
      );
      expect(failedAfter.status).toBe(401);
      const after = await testDb.owner.query(
        "SELECT failures FROM access_ip_attempts WHERE ip = $1",
        [ip],
      );
      expect(after.rows[0]).toMatchObject({ failures: 1 });
    } finally {
      if (saved === undefined) delete process.env.PENNY_REMOTE_ACCESS;
      else process.env.PENNY_REMOTE_ACCESS = saved;
    }
  });

  it("supports TOTP setup and two-factor login on PostgreSQL", async () => {
    const saved = process.env.PENNY_REMOTE_ACCESS;
    const ip = "203.0.113.89";
    process.env.PENNY_REMOTE_ACCESS = "named";
    const headers = { "cf-connecting-ip": ip };
    const setup = await route.POST(post({ action: "2fa-setup" }, ownerCookie));
    expect(setup.status).toBe(200);
    const { secret } = (await setup.json()) as { secret: string; recoveryCodes: string[] };
    const code = totpCode(secret, counterFor(Date.now()));
    const enable = await route.POST(post({ action: "2fa-enable", code }, ownerCookie));
    expect(enable.status).toBe(200);

    for (let i = 0; i < 9; i++) {
      const failed = await route.POST(
        post(
          { action: "login", username: `pg-2fa-missing-${i}`, password: "wrong-password-1" },
          undefined,
          headers,
        ),
      );
      expect(failed.status).toBe(401);
    }
    const login = await route.POST(
      post({ action: "login", username: "owner", password: "a-long-password" }, undefined, headers),
    );
    expect(login.status).toBe(200);
    const challenge = (await login.json()) as { twoFactor: boolean; challenge: string };
    expect(challenge.twoFactor).toBe(true);
    const pending = await testDb.owner.query(
      "SELECT failures FROM access_ip_attempts WHERE ip = $1",
      [ip],
    );
    expect(pending.rows[0]).toMatchObject({ failures: 9 });
    const wrong = await route.POST(
      post(
        { action: "login-2fa", challenge: challenge.challenge, code: "000000" },
        undefined,
        headers,
      ),
    );
    expect(wrong.status).toBe(401);
    const freshLogin = await route.POST(
      post({ action: "login", username: "owner", password: "a-long-password" }, undefined, headers),
    );
    const freshChallenge = (await freshLogin.json()) as { challenge: string };
    const ok = await route.POST(
      post(
        {
          action: "login-2fa",
          challenge: freshChallenge.challenge,
          code: totpCode(secret, counterFor(Date.now())),
        },
        undefined,
        headers,
      ),
    );
    expect(ok.status).toBe(200);
    const cleared = await testDb.owner.query(
      "SELECT failures FROM access_ip_attempts WHERE ip = $1",
      [ip],
    );
    expect(cleared.rowCount).toBe(0);
    if (saved === undefined) delete process.env.PENNY_REMOTE_ACCESS;
    else process.env.PENNY_REMOTE_ACCESS = saved;
    const newCookie = cookieOf(ok);
    const state = (await (await route.GET(get(newCookie))).json()) as {
      twoFactor: { enabled: boolean; recoveryCodesLeft: number };
    };
    expect(state.twoFactor.enabled).toBe(true);
    expect(state.twoFactor.recoveryCodesLeft).toBe(10);
  });
});
