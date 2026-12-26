import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

const cookie = vi.hoisted(() => ({ value: "1", session: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: cookie.value }) }),
  headers: async () =>
    new Headers(cookie.session ? { cookie: `penny-user=${cookie.session}` } : {}),
}));

let testDb: TestDatabase;
let first: number;
let second: number;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_active_workspace");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  process.env.PENNY_V3_DATA_KEY = crypto.randomBytes(32).toString("base64");
  first = Number(
    (await testDb.owner.get<{ id: string }>(
      "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home') RETURNING id::text AS id",
    ))!.id,
  );
  await testDb.owner.query(
    "SELECT setval(pg_get_serial_sequence('workspaces', 'id'), (SELECT MAX(id) FROM workspaces))",
  );
  second = Number(
    (await testDb.owner.get<{ id: string }>(
      "INSERT INTO workspaces (name, slug) VALUES ('Second', 'second') RETURNING id::text AS id",
    ))!.id,
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_V3_DATA_KEY;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("server active workspace", () => {
  it("uses the cookie when it names a real workspace and falls back to the first", async () => {
    const { activeWorkspaceId } = await import("@/server/lib/active-workspace");
    cookie.value = String(second);
    expect(await activeWorkspaceId()).toBe(second);
    cookie.value = "999999";
    expect(await activeWorkspaceId()).toBe(first);
    cookie.value = "";
    expect(await activeWorkspaceId()).toBe(first);
  });

  it("redirects an unfinished workspace and lets a completed one through", async () => {
    const { requireOnboardingComplete } = await import("@/server/lib/active-workspace");
    const { setOnboardingStep } = await import("@/server/db/queries/onboarding");
    cookie.value = String(second);
    await expect(requireOnboardingComplete()).rejects.toThrow();
    await setOnboardingStep(second, "complete");
    await expect(requireOnboardingComplete()).resolves.toBeUndefined();
  });

  // Runs last: creating a user turns access control on for the rest of the file.
  it("with access on, a cookie naming another household falls back to the user's own", async () => {
    const { activeWorkspaceId } = await import("@/server/lib/active-workspace");
    const { createUser, loginUser } = await import("@/server/lib/user-access");
    const { addWorkspaceMember } = await import("@penny/db");
    await createUser("Owner", "owner", "owner-password-123", true);
    const viewer = await createUser("Viewer", "viewer", "viewer-password-123");
    await addWorkspaceMember(testDb.owner, viewer, second, "viewer");
    cookie.session = await loginUser("viewer", "viewer-password-123");

    cookie.value = String(first);
    expect(await activeWorkspaceId()).toBe(second);
    cookie.value = String(second);
    expect(await activeWorkspaceId()).toBe(second);

    // A member of no household is sent to the access screen, never to the cookie's workspace.
    await createUser("Loner", "loner", "loner-password-123");
    cookie.session = await loginUser("loner", "loner-password-123");
    await expect(activeWorkspaceId()).rejects.toThrow(/\/access/);

    cookie.session = "";
    await expect(activeWorkspaceId()).rejects.toThrow(/\/access/);
  });
});
