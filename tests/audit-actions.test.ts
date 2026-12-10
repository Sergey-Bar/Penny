import { beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { createWorkspace } from "@/server/db/queries/workspaces";
import { auditWorkspaceAction } from "@/server/audit/actions";

let workspaceId = 1;

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys = ON");
  workspaceId = createWorkspace("Audit actions").id;
});

describe("sensitive workspace audit", () => {
  it("records an export with a stable action and a non-secret detail", () => {
    auditWorkspaceAction(workspaceId, "data.export", "workspace");

    const row = holder.db
      .prepare(
        "SELECT workspace_id AS workspaceId, actor, action, entity_type AS entityType, entity_id AS entityId, after_json AS afterJson FROM audit_log ORDER BY id DESC LIMIT 1",
      )
      .get();
    expect(row).toMatchObject({
      workspaceId,
      actor: "user",
      action: "data.export",
      entityType: "workspace",
      entityId: String(workspaceId),
    });
    expect(JSON.parse((row as { afterJson: string }).afterJson)).toEqual({ detail: "workspace" });
  });

  it("records a backup and a restore separately", () => {
    auditWorkspaceAction(workspaceId, "backup.create", "penny-backup.penny");
    auditWorkspaceAction(workspaceId, "backup.restore", "restored");

    const actions = (
      holder.db.prepare("SELECT action FROM audit_log ORDER BY id").all() as { action: string }[]
    ).map((row) => row.action);
    expect(actions).toEqual(["backup.create", "backup.restore"]);
  });

  it("truncates a long detail instead of writing an unbounded payload", () => {
    auditWorkspaceAction(workspaceId, "data.export", "x".repeat(500));

    const row = holder.db
      .prepare("SELECT after_json AS afterJson FROM audit_log ORDER BY id DESC LIMIT 1")
      .get() as { afterJson: string };
    expect(JSON.parse(row.afterJson).detail).toHaveLength(120);
  });
});
