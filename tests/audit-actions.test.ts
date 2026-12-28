import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { auditWorkspaceAction } from "@/server/audit/actions";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;
let workspaceId = 0;
const envBackup = {
  url: process.env.PENNY_DATABASE_URL,
  appUrl: process.env.PENNY_DATABASE_APP_URL,
};

async function clearAudit(): Promise<void> {
  await testDb.owner.transaction(async (tx) => {
    await tx.query("SELECT set_config('app.actor', 'system', true)");
    await tx.query("DELETE FROM audit_log");
  });
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_audit_actions");
  const ws = await testDb.owner.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ('Audit actions', 'audit-actions') RETURNING id::text AS id",
  );
  workspaceId = Number(ws!.id);
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
});

beforeEach(async () => {
  await clearAudit();
});

afterAll(async () => {
  await closeV3Databases();
  for (const [name, value] of [
    ["PENNY_DATABASE_URL", envBackup.url],
    ["PENNY_DATABASE_APP_URL", envBackup.appUrl],
  ] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  await testDb?.close();
  await stopSharedPostgres();
});

describe("sensitive workspace audit", () => {
  it("records an export with a stable action and a non-secret detail", async () => {
    await auditWorkspaceAction(workspaceId, "data.export", "workspace");

    const row = await testDb.owner.get<{
      workspaceId: string;
      actor: string;
      action: string;
      entityType: string;
      entityId: string;
      afterJson: string;
    }>(
      `SELECT workspace_id::text AS "workspaceId", actor, action,
              entity_type AS "entityType", entity_id AS "entityId",
              after_json::text AS "afterJson"
         FROM audit_log ORDER BY id DESC LIMIT 1`,
    );
    expect(row).toMatchObject({
      workspaceId: String(workspaceId),
      actor: "user",
      action: "data.export",
      entityType: "workspace",
      entityId: String(workspaceId),
    });
    expect(JSON.parse(row!.afterJson)).toEqual({ detail: "workspace" });
  });

  it("records a backup and a restore separately", async () => {
    await auditWorkspaceAction(workspaceId, "backup.create", "penny-backup.penny");
    await auditWorkspaceAction(workspaceId, "backup.restore", "restored");

    const actions = (
      await testDb.owner.all<{ action: string }>("SELECT action FROM audit_log ORDER BY id")
    ).map((row) => row.action);
    expect(actions).toEqual(["backup.create", "backup.restore"]);
  });

  it("truncates a long detail instead of writing an unbounded payload", async () => {
    await auditWorkspaceAction(workspaceId, "data.export", "x".repeat(500));

    const row = await testDb.owner.get<{ afterJson: string }>(
      'SELECT after_json::text AS "afterJson" FROM audit_log ORDER BY id DESC LIMIT 1',
    );
    expect(JSON.parse(row!.afterJson).detail).toHaveLength(120);
  });
});
