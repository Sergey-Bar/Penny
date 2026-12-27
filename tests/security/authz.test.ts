import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ROUTE_POLICIES, type HttpMethod, type RouteRole } from "../fixtures/route-policy";

// L6 security: the generated authorization matrix. Every route and method in the manifest is
// exercised through the real proxy for each role, so a policy change cannot pass silently and a
// new route without a declaration fails the manifest test before it can reach this one.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-authz-"));
process.env.PENNY_DEMO = "0";
process.env.PENNY_UPDATE_CHECK = "0";

const DENIED = new Set([401, 403]);
const PUBLIC = new Set(["/api/access", "/api/health", "/api/health/ready", "/api/lock/unlock"]);

type Cookies = { anon: null; viewer: string; editor: string; admin: string; foreign: string };

let cookies: Cookies;
let foreignWorkspace = 1;
let testDb: import("../v3/helpers/postgres").TestDatabase;

beforeAll(async () => {
  const { createTestDatabase } = await import("../v3/helpers/postgres");
  testDb = await createTestDatabase("penny_security_authz");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  await testDb.owner.query(
    "SELECT setval(pg_get_serial_sequence('workspaces', 'id'), (SELECT MAX(id) FROM workspaces))",
  );
  const { createUser, newSession, USER_COOKIE } = await import("@/server/lib/user-access");

  const adminId = await createUser("Owner", "matrix-owner", "a-long-owner-password", true);
  const viewerId = await createUser("Viewer", "matrix-viewer", "a-long-viewer-password");
  const editorId = await createUser("Editor", "matrix-editor", "a-long-editor-password");
  const foreignId = await createUser("Foreign", "matrix-foreign", "a-long-foreign-password");

  await testDb.owner.query(
    "INSERT INTO workspace_members (user_id, workspace_id, role) VALUES ($1, 1, 'viewer')",
    [viewerId],
  );
  await testDb.owner.query(
    "INSERT INTO workspace_members (user_id, workspace_id, role) VALUES ($1, 1, 'editor')",
    [editorId],
  );

  foreignWorkspace = Number(
    (await testDb.owner.get<{ id: string }>(
      "INSERT INTO workspaces (name, slug) VALUES ('Foreign', 'matrix-foreign') RETURNING id::text AS id",
    ))!.id,
  );
  await testDb.owner.query(
    "INSERT INTO workspace_members (user_id, workspace_id, role) VALUES ($1, $2, 'editor')",
    [foreignId, foreignWorkspace],
  );

  cookies = {
    anon: null,
    viewer: `${USER_COOKIE}=${await newSession(viewerId)}`,
    editor: `${USER_COOKIE}=${await newSession(editorId)}`,
    admin: `${USER_COOKIE}=${await newSession(adminId)}`,
    foreign: `${USER_COOKIE}=${await newSession(foreignId)}`,
  };
});

afterAll(async () => {
  const { closeV3Databases } = await import("@/server/v3/db");
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  const { stopSharedPostgres } = await import("../v3/helpers/postgres");
  await stopSharedPostgres();
});

async function call(
  apiPath: string,
  method: HttpMethod,
  cookie: string | null,
  workspace = "1",
): Promise<Response> {
  const { proxy } = await import("@/proxy");
  return proxy(
    new NextRequest(`http://127.0.0.1${apiPath}`, {
      method,
      headers: {
        host: "127.0.0.1",
        origin: "http://127.0.0.1",
        "content-type": "application/json",
        "x-workspace-id": workspace,
        ...(cookie ? { cookie } : {}),
      },
    }),
  );
}

const ROLE_COOKIE: Record<Exclude<RouteRole, "device" | "companion">, keyof Cookies> = {
  anon: "anon",
  viewer: "viewer",
  editor: "editor",
  admin: "admin",
};

const routes = Object.entries(ROUTE_POLICIES).flatMap(([apiPath, policy]) =>
  policy.methods.map((method) => ({ apiPath, method, policy })),
);

describe("authz matrix: manifest roles match the proxy for every route and method", () => {
  it("has a matrix large enough to be meaningful", () => {
    expect(routes.length).toBeGreaterThan(250);
  });

  for (const { apiPath, method, policy } of routes) {
    it(`${method} ${apiPath}`, async () => {
      const methodRoles = policy.roles[method] ?? [];
      const companionOnly = methodRoles.length === 1 && methodRoles[0] === "companion";
      for (const role of ["anon", "viewer", "editor", "admin"] as const) {
        const res = await call(apiPath, method, cookies[ROLE_COOKIE[role]]);
        expect(res.status, `${role} ${method} ${apiPath}`).toBeLessThan(500);
        // Companion routes never accept a browser session; their signature/nonce/lock rules are
        // covered by the companion route suite.
        if (companionOnly) continue;
        // Public paths skip the session check for everyone; a device-token path bypasses cookies
        // entirely, so even an owner without the bearer token is refused there.
        const allowed = methodRoles.includes("anon")
          ? true
          : methodRoles.includes("device")
            ? false
            : methodRoles.includes(role) || role === "admin";
        if (allowed)
          expect(DENIED.has(res.status), `${role} should pass ${method} ${apiPath}`).toBe(false);
        else
          expect(DENIED.has(res.status), `${role} should be denied ${method} ${apiPath}`).toBe(
            true,
          );
      }

      if (methodRoles.includes("device")) {
        const res = await call(apiPath, method, null);
        expect(res.status, `device ${method} ${apiPath}`).toBe(401);
      }
    });
  }
});

describe("authz matrix: workspace isolation", () => {
  const scoped = routes.filter((r) => r.policy.workspaceScoped);

  it("covers every workspace-scoped route", () => {
    expect(scoped.length).toBeGreaterThan(200);
  });

  for (const { apiPath, method } of scoped) {
    it(`foreign workspace is 403 on ${method} ${apiPath}`, async () => {
      const res = await call(apiPath, method, cookies.foreign, "1");
      expect(res.status, `foreign ${method} ${apiPath}`).toBe(403);
    });
  }
});

describe("authz matrix: public surface", () => {
  it("admits exactly the documented endpoints without a session", async () => {
    const publicPaths = Object.entries(ROUTE_POLICIES)
      .filter(([, policy]) => Object.values(policy.roles).flat().includes("anon"))
      .map(([apiPath]) => apiPath)
      .sort();
    expect(publicPaths).toEqual([...PUBLIC].sort());
  });
});
