import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { countWorkspaces, createWorkspace, deleteWorkspace } from "@/server/db/queries/workspaces";
import { startDemoWorkspace } from "@/server/demo/workspace";
import { getGlobalSetting, setGlobalSetting } from "@/server/db/queries/settings";
import { listAllWorkspaceIds } from "@/server/lib/workspace-context";
import { listProfiles } from "@/server/db/queries/profiles";
import { insertCashExpense } from "@/server/db/queries/transactions";

const count = (sql: string, ...args: unknown[]) =>
  (holder.db.prepare(sql).get(...args) as { n: number }).n;

let real: number;

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys=ON");
  real = createWorkspace("Real household").id;
  insertCashExpense(real, -4000, "Real rent", "2026-12-01", null);
  setGlobalSetting("language", "en");
  setGlobalSetting("ai_provider", "openai");
});
afterEach(() => holder.db.close());

describe("in-app demo workspace", () => {
  it("seeds an isolated household and leaves the real one and globals alone", () => {
    const beforeReal = count("SELECT COUNT(*) AS n FROM transactions WHERE workspace_id = ?", real);
    const result = startDemoWorkspace();

    expect(result.workspace.isDemo).toBe(true);
    expect(result.profile.workspaceId).toBe(result.workspace.id);
    expect(result.profile.workspaceIsDemo).toBe(true);
    expect(
      count("SELECT COUNT(*) AS n FROM transactions WHERE workspace_id = ?", result.workspace.id),
    ).toBeGreaterThan(60);
    expect(count("SELECT COUNT(*) AS n FROM transactions WHERE workspace_id = ?", real)).toBe(
      beforeReal,
    );
    expect(getGlobalSetting("language")).toBe("en");
    expect(getGlobalSetting("ai_provider")).toBe("openai");
    expect(listAllWorkspaceIds()).not.toContain(result.workspace.id);
    expect(listAllWorkspaceIds()).toContain(real);

    const progress = holder.db
      .prepare("SELECT current_step FROM onboarding_progress WHERE workspace_id = ?")
      .get(result.workspace.id) as { current_step: string };
    expect(progress.current_step).toBe("done");
    expect(
      holder.db
        .prepare(
          "SELECT value FROM workspace_settings WHERE workspace_id = ? AND key = 'recommended_setup_version'",
        )
        .get(result.workspace.id),
    ).toEqual({ value: "1" });
  });

  it("never lets the demo satisfy the last-real-workspace guard", () => {
    const first = (
      holder.db
        .prepare("SELECT id FROM workspaces WHERE is_demo = 0 ORDER BY id LIMIT 1")
        .get() as {
        id: number;
      }
    ).id;
    holder.db.prepare("DELETE FROM workspaces WHERE id = ?").run(real);
    startDemoWorkspace();
    expect(countWorkspaces()).toBe(1);
    expect(() => deleteWorkspace(first)).toThrow(/only workspace/);
  });

  it("reset replaces only the demo and keeps every real profile", () => {
    const first = startDemoWorkspace();
    const realProfiles = listProfiles().filter((profile) => profile.workspaceId === real);
    const second = startDemoWorkspace();

    expect(second.workspace.id).toBe(first.workspace.id);
    expect(count("SELECT COUNT(*) AS n FROM workspaces WHERE is_demo = 1")).toBe(1);
    expect(listProfiles().filter((profile) => profile.workspaceId === real)).toEqual(realProfiles);
    expect(
      count("SELECT COUNT(*) AS n FROM transactions WHERE workspace_id = ?", first.workspace.id),
    ).toBeGreaterThan(60);
  });
});
