import { beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const cookie = vi.hoisted(() => ({ value: "1", session: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: cookie.value }) }),
  headers: async () => new Headers({ cookie: `penny-user=${cookie.session}` }),
}));

let db: ReturnType<typeof import("@/server/db").getDb>;
let first: number;
let second: number;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-active-ws-"));
  db = (await import("@/server/db")).getDb();
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db);
  first = (db.prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number }).id;
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  second = createWorkspace("Second").id;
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
    setOnboardingStep(second, "complete");
    await expect(requireOnboardingComplete()).resolves.toBeUndefined();
  });

  // Runs last: creating a user turns access control on for the rest of the file.
  it("with access on, a cookie naming another household falls back to the user's own", async () => {
    const { activeWorkspaceId } = await import("@/server/lib/active-workspace");
    const { createUser, loginUser } = await import("@/server/lib/user-access");
    createUser("Owner", "owner", "owner-password-123", true);
    const viewer = createUser("Viewer", "viewer", "viewer-password-123");
    db.prepare("INSERT INTO workspace_members VALUES (?,?,'viewer')").run(viewer, second);
    cookie.session = loginUser("viewer", "viewer-password-123");

    cookie.value = String(first);
    expect(await activeWorkspaceId()).toBe(second);
    cookie.value = String(second);
    expect(await activeWorkspaceId()).toBe(second);

    // A member of no household gets no workspace at all, never the cookie's.
    createUser("Loner", "loner", "loner-password-123");
    cookie.session = loginUser("loner", "loner-password-123");
    await expect(activeWorkspaceId()).rejects.toThrow(/belongs to no workspace/);

    cookie.session = "";
    await expect(activeWorkspaceId()).rejects.toThrow(/no signed-in user/);
  });
});
