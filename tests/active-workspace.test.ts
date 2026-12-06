import { beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const cookie = vi.hoisted(() => ({ value: "1" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: cookie.value }) }),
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
});
