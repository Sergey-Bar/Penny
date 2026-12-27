import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { addWorkspaceMember, type PlatformUser } from "@penny/db";
import { setAuthHeaders } from "@/server/lib/auth-headers";
import {
  allowedMemberRoute,
  clientIp,
  createUser,
  currentUser,
  loginUser,
  membership,
  newSession,
  USER_COOKIE,
} from "@/server/lib/user-access";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { GET as getPreference, PUT as putPreference } from "@/app/api/preferences/route";
import { proxy } from "@/proxy";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_user_access");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-user-access-"));
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
});

it("viewers cannot mutate financial data and editors cannot reach admin routes", () => {
  expect(allowedMemberRoute("/api/transactions/edit", "POST", "viewer")).toBe(false);
  expect(allowedMemberRoute("/api/transactions/edit", "POST", "editor")).toBe(true);
  expect(allowedMemberRoute("/api/settings", "GET", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/data/wipe", "POST", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/sync", "POST", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/import/folder", "PATCH", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/import/folder", "POST", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/import/folder", "GET", "editor")).toBe(true);
  expect(allowedMemberRoute("/api/import/parse", "POST", "editor")).toBe(true);
  // The proxy admits preferences so a member can read their own; the route enforces the write role.
  expect(allowedMemberRoute("/api/preferences", "PUT", "viewer")).toBe(true);
  expect(allowedMemberRoute("/api/pip/consent", "POST", "viewer")).toBe(false);
  expect(allowedMemberRoute("/api/pip/memory", "POST", "viewer")).toBe(false);
  expect(allowedMemberRoute("/api/pip/consent", "POST", "editor")).toBe(true);
  expect(allowedMemberRoute("/api/pip/status", "GET", "viewer")).toBe(true);
  expect(allowedMemberRoute("/api/pip/chat", "POST", "viewer")).toBe(true);
  expect(allowedMemberRoute("/api/v3/health", "GET", "viewer")).toBe(true);
  expect(allowedMemberRoute("/api/v3/health", "POST", "viewer")).toBe(true);
  expect(allowedMemberRoute("/api/v3/today", "GET", "viewer")).toBe(true);
  expect(allowedMemberRoute("/api/v3/today", "GET", "editor")).toBe(true);
  expect(allowedMemberRoute("/api/v3/transactions", "POST", "viewer")).toBe(false);
  expect(allowedMemberRoute("/api/v3/transactions", "POST", "editor")).toBe(true);
  // Admin-only on v3, as in v1: a member may not dump, wipe or reconfigure the install.
  expect(allowedMemberRoute("/api/v3/data/export", "GET", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/v3/data/wipe", "POST", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/v3/diagnostics", "GET", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/v3/audit", "GET", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/v3/audit", "GET", "viewer")).toBe(false);
  expect(allowedMemberRoute("/api/v3/devices", "POST", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/v3/devices/7", "DELETE", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/v3/push/test", "POST", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/v3/settings", "PUT", "editor")).toBe(false);
  expect(allowedMemberRoute("/api/v3/settings", "GET", "viewer")).toBe(true);
  expect(allowedMemberRoute("/api/v3/push/subscribe", "POST", "editor")).toBe(true);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM workspace_members");
  await testDb.owner.query("DELETE FROM user_sessions");
  await testDb.owner.query("DELETE FROM access_attempts");
  await testDb.owner.query("DELETE FROM access_audit");
  await testDb.owner.query("DELETE FROM two_factor_challenges");
  await testDb.owner.query("DELETE FROM synced_preferences");
  await testDb.owner.query("DELETE FROM profiles WHERE workspace_id = 1 AND name = 'Kid'");
  await testDb.owner.query("DELETE FROM app_users");
});

const trustedHeaders = (
  user: { id: number; name: string; username: string; isAdmin: boolean },
  ws: number,
  role: "admin" | "editor" | "viewer",
) => {
  const headers = new Headers({ "x-workspace-id": String(ws) });
  setAuthHeaders(headers, { enabled: true, user, workspaceId: String(ws), role });
  return headers;
};

/** Headers the proxy forwards to the route (Next stores them as x-middleware-request-*). */
const forwarded = (response: Response) => {
  const headers = new Headers();
  for (const name of [
    "x-workspace-id",
    "x-penny-access",
    "x-penny-user",
    "x-penny-user-name",
    "x-penny-user-username",
    "x-penny-user-admin",
    "x-penny-role",
  ]) {
    const value = response.headers.get(`x-middleware-request-${name}`);
    if (value !== null) headers.set(name, value);
  }
  return headers;
};

const proxyGet = (cookie: string, workspace?: number, userAgent?: string) =>
  proxy(
    new NextRequest("http://localhost/api/control", {
      headers: {
        host: "localhost",
        ...(cookie ? { cookie: `${USER_COOKIE}=${cookie}` } : {}),
        ...(workspace === undefined ? {} : { "x-workspace-id": String(workspace) }),
        ...(userAgent ? { "user-agent": userAgent } : {}),
      },
    }),
  );

describe("PostgreSQL platform sessions", () => {
  it("hashes credentials, authenticates sessions and enforces workspace isolation", async () => {
    const owner = await createUser("Owner", "owner", "long-passphrase-123", true);
    const id = await createUser("Member", "member", "another-passphrase-123");
    const token = await loginUser("member", "another-passphrase-123");

    const denied = await proxyGet(token, 1);
    expect(denied.status).toBe(403);
    expect((await proxyGet(token)).status).toBe(403);

    await addWorkspaceMember(testDb.owner, id, 1, "viewer");
    const allowed = await proxyGet(token, 1);
    expect(allowed.status).toBe(200);
    const user = currentUser(new Request("http://localhost", { headers: forwarded(allowed) }))!;
    expect(user.id).toBe(id);
    expect(user.isAdmin).toBe(false);
    expect(membership(user, 1)).toBe("viewer");
    expect(
      getWorkspaceIdFromRequest(new Request("http://localhost", { headers: forwarded(allowed) })),
    ).toBe(1);
    expect(membership(user, 99)).toBeNull();
    expect(() =>
      getWorkspaceIdFromRequest(
        new Request("http://localhost", { headers: { "x-workspace-id": "99" } }),
      ),
    ).not.toThrow(); // format is valid; the proxy is the workspace boundary
    expect(() =>
      getWorkspaceIdFromRequest(
        new Request("http://localhost", { headers: { "x-workspace-id": "nope" } }),
      ),
    ).toThrow();
    expect(currentUser(new Request("http://localhost"))).toBeNull();

    const stored = await testDb.owner.get<{ password_hash: string }>(
      "SELECT password_hash FROM app_users WHERE id = $1",
      [id],
    );
    expect(stored?.password_hash).not.toContain("another-passphrase-123");
    expect(stored?.password_hash).toMatch(/^scrypt\$17\$/);
    expect(owner).toBeGreaterThan(0);
  });

  it("rehashes a legacy password hash with the current scrypt cost on login", async () => {
    const id = await createUser("Legacy", "legacy", "long-passphrase-123");
    const salt = crypto.randomBytes(16).toString("hex");
    const legacy = `${salt}:${crypto.scryptSync("long-passphrase-123", salt, 64).toString("hex")}`;
    await testDb.owner.query("UPDATE app_users SET password_hash = $1 WHERE id = $2", [legacy, id]);
    await loginUser("legacy", "long-passphrase-123");
    const stored = await testDb.owner.get<{ password_hash: string }>(
      "SELECT password_hash FROM app_users WHERE id = $1",
      [id],
    );
    expect(stored?.password_hash).toMatch(/^scrypt\$17\$/);
    expect(stored?.password_hash).not.toBe(legacy);
  });

  it("viewers cannot mutate financial data and editors cannot reach admin routes", () => {
    expect(allowedMemberRoute("/api/transactions/edit", "POST", "viewer")).toBe(false);
    expect(allowedMemberRoute("/api/transactions/edit", "POST", "editor")).toBe(true);
    expect(allowedMemberRoute("/api/settings", "GET", "editor")).toBe(false);
    expect(allowedMemberRoute("/api/data/wipe", "POST", "editor")).toBe(false);
    expect(allowedMemberRoute("/api/sync", "POST", "editor")).toBe(false);
    expect(allowedMemberRoute("/api/import/folder", "PATCH", "editor")).toBe(false);
    expect(allowedMemberRoute("/api/import/folder", "POST", "editor")).toBe(false);
    expect(allowedMemberRoute("/api/import/folder", "GET", "editor")).toBe(true);
    expect(allowedMemberRoute("/api/import/parse", "POST", "editor")).toBe(true);
    // The proxy admits preferences so a member can read their own; the route enforces the write role.
    expect(allowedMemberRoute("/api/preferences", "PUT", "viewer")).toBe(true);
    expect(allowedMemberRoute("/api/pip/consent", "POST", "viewer")).toBe(false);
    expect(allowedMemberRoute("/api/pip/memory", "POST", "viewer")).toBe(false);
    expect(allowedMemberRoute("/api/pip/consent", "POST", "editor")).toBe(true);
    expect(allowedMemberRoute("/api/pip/status", "GET", "viewer")).toBe(true);
    expect(allowedMemberRoute("/api/pip/chat", "POST", "viewer")).toBe(true);
    expect(allowedMemberRoute("/api/v3/health", "GET", "viewer")).toBe(true);
    expect(allowedMemberRoute("/api/v3/health", "POST", "viewer")).toBe(true);
    expect(allowedMemberRoute("/api/v3/today", "GET", "viewer")).toBe(true);
    expect(allowedMemberRoute("/api/v3/today", "GET", "editor")).toBe(true);
    expect(allowedMemberRoute("/api/v3/transactions", "POST", "viewer")).toBe(false);
    expect(allowedMemberRoute("/api/v3/transactions", "POST", "editor")).toBe(true);
    // Admin-only on v3, as in v1: a member may not dump, wipe or reconfigure the install.
    expect(allowedMemberRoute("/api/v3/data/export", "GET", "editor")).toBe(false);
    expect(allowedMemberRoute("/api/v3/data/wipe", "POST", "editor")).toBe(false);
    expect(allowedMemberRoute("/api/v3/diagnostics", "GET", "editor")).toBe(false);
    expect(allowedMemberRoute("/api/v3/devices", "POST", "editor")).toBe(false);
    expect(allowedMemberRoute("/api/v3/devices/7", "DELETE", "editor")).toBe(false);
    expect(allowedMemberRoute("/api/v3/push/test", "POST", "editor")).toBe(false);
    expect(allowedMemberRoute("/api/v3/settings", "PUT", "editor")).toBe(false);
    expect(allowedMemberRoute("/api/v3/settings", "GET", "viewer")).toBe(true);
    expect(allowedMemberRoute("/api/v3/push/subscribe", "POST", "editor")).toBe(true);
  });

  it("protects routes in proxy, including missing credentials and forged workspace headers", async () => {
    const id = await createUser("Member", "member", "another-passphrase-123");
    await addWorkspaceMember(testDb.owner, id, 1, "viewer");
    const token = await newSession(id);
    const make = (path: string, method: string, workspace: string, cookie: string) =>
      new NextRequest(`http://localhost${path}`, {
        method,
        headers: {
          host: "localhost",
          origin: "http://localhost",
          "x-workspace-id": workspace,
          cookie,
        },
      });
    expect((await proxy(make("/api/control", "GET", "1", ""))).status).toBe(401);
    expect((await proxy(make("/api/control", "POST", "1", `${USER_COOKIE}=${token}`))).status).toBe(
      403,
    );
    expect((await proxy(make("/api/control", "GET", "99", `${USER_COOKIE}=${token}`))).status).toBe(
      403,
    );
    expect((await proxy(make("/api/control", "GET", "1", `${USER_COOKIE}=${token}`))).status).toBe(
      200,
    );
  });

  it("persists preferences per identity and rejects stale revisions", async () => {
    const owner = await createUser("Owner", "owner", "long-passphrase-123", true);
    const other = await createUser("Other", "other", "another-passphrase-123");
    await addWorkspaceMember(testDb.owner, other, 1, "viewer");
    const a = await newSession(owner);
    const b = await newSession(other);
    const ownerUser = { id: owner, name: "Owner", username: "owner", isAdmin: true };
    const viewerUser = { id: other, name: "Other", username: "other", isAdmin: false };
    const put = (user: typeof ownerUser, role: "admin" | "viewer", revision: number) =>
      new Request("http://localhost/api/preferences", {
        method: "PUT",
        headers: (() => {
          const headers = trustedHeaders(user, 1, role);
          headers.set("content-type", "application/json");
          return headers;
        })(),
        body: JSON.stringify({ key: "studio", value: { theme: "glass" }, revision }),
      });
    expect((await putPreference(put(ownerUser, "admin", 0))).status).toBe(200);
    expect((await putPreference(put(ownerUser, "admin", 0))).status).toBe(409);
    const result = await getPreference(
      new Request("http://localhost/api/preferences?key=studio", {
        headers: (() => {
          const h = trustedHeaders(viewerUser, 1, "viewer");
          return h;
        })(),
      }),
    );
    expect(await result.json()).toEqual({ value: null, revision: 0 });

    // A viewer cannot write preferences at all.
    expect((await putPreference(put(viewerUser, "viewer", 1))).status).toBe(403);

    const profileId = Number(
      (await testDb.owner.get<{ id: string }>(
        "INSERT INTO profiles (workspace_id, name) VALUES (1, 'Kid') RETURNING id::text AS id",
      ))!.id,
    );
    const profilePut = (token: string, user: PlatformUser) =>
      new Request("http://localhost/api/preferences", {
        method: "PUT",
        headers: (() => {
          const headers = trustedHeaders(user, 1, "admin");
          headers.set("content-type", "application/json");
          headers.set("x-profile-id", String(profileId));
          return headers;
        })(),
        body: JSON.stringify({ key: "studio", value: { theme: "kid" }, revision: 0 }),
      });
    expect((await putPreference(profilePut(a, ownerUser))).status).toBe(200);
    // The owner (admin) may target the profile; the viewer may not use the header to read it.
    const asOwner = await getPreference(
      new Request("http://localhost/api/preferences?key=studio", {
        headers: (() => {
          const h = trustedHeaders(ownerUser, 1, "admin");
          h.set("x-profile-id", String(profileId));
          return h;
        })(),
      }),
    );
    expect(await asOwner.json()).toMatchObject({ value: { theme: "kid" } });
    const asViewer = await getPreference(
      new Request("http://localhost/api/preferences?key=studio", {
        headers: (() => {
          const h = trustedHeaders(viewerUser, 1, "viewer");
          h.set("x-profile-id", String(profileId));
          return h;
        })(),
      }),
    );
    expect(await asViewer.json()).toEqual({ value: null, revision: 0 });
    expect(b).toMatch(/^[0-9a-f]{64}$/);
  });

  it("serves folder-import settings and history only to the owner", async () => {
    const admin = await createUser("Owner2", "owner2", "long-passphrase-123", true);
    const viewer = await createUser("Viewer2", "viewer2", "another-passphrase-123");
    const { GET } = await import("@/app/api/import/folder/route");
    const get = (
      user: { id: number; name: string; username: string; isAdmin: boolean },
      role: "admin" | "viewer",
    ) =>
      new Request("http://localhost/api/import/folder", {
        headers: trustedHeaders(user, 1, role),
      });
    expect(
      (
        await GET(
          get({ id: viewer, name: "Viewer2", username: "viewer2", isAdmin: false }, "viewer"),
        )
      ).status,
    ).toBe(403);
    expect(
      (await GET(get({ id: admin, name: "Owner2", username: "owner2", isAdmin: true }, "admin")))
        .status,
    ).toBe(200);
  });

  it("trusts cf-connecting-ip only for a Cloudflare remote mode", () => {
    const previous = process.env.PENNY_REMOTE_ACCESS;
    const request = () =>
      new Request("http://localhost", {
        headers: {
          "cf-connecting-ip": "203.0.113.9",
          "x-forwarded-for": "198.51.100.7, 10.0.0.2",
        },
      });
    try {
      delete process.env.PENNY_REMOTE_ACCESS;
      expect(clientIp(request())).toBe("198.51.100.7");
      process.env.PENNY_REMOTE_ACCESS = "named";
      expect(clientIp(request())).toBe("203.0.113.9");
      process.env.PENNY_REMOTE_ACCESS = "proxy";
      expect(clientIp(request())).toBe("198.51.100.7");
    } finally {
      if (previous === undefined) delete process.env.PENNY_REMOTE_ACCESS;
      else process.env.PENNY_REMOTE_ACCESS = previous;
    }
  });
});
