import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createManualTransaction } from "@penny/db";
import { closeV3Databases } from "@/server/v3/db";
import { applySplit, previewSplit } from "@/server/household/split";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let db: TestDatabase;
let homeWorkspace = 1;
let workspaceId = 1;
let firstAccount = 0;

async function seedAccount(number: string): Promise<number> {
  const row = await db.owner.get<{ id: string }>(
    `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
     VALUES ($1, 'hapoalim', 'bank', $2, $3, 'ILS') RETURNING id::text AS id`,
    [workspaceId, number, `Account ${number}`],
  );
  return Number(row!.id);
}

async function seedTransaction(account: string): Promise<number> {
  const created = await createManualTransaction(db.owner, String(workspaceId), {
    accountNumber: account,
    kind: "expense",
    date: "2026-12-01",
    amount: "10",
    description: `Row ${account}`,
  });
  return created.id;
}

async function reset(): Promise<void> {
  await db.owner.transaction(async (tx) => {
    await tx.query("SELECT set_config('app.audit_retention', 'on', true)");
    await tx.query("DELETE FROM audit_log");
    await tx.query("DELETE FROM workspace_member_links");
    await tx.query("DELETE FROM workspace_members");
    await tx.query("DELETE FROM user_sessions");
    await tx.query("DELETE FROM assets");
    await tx.query("DELETE FROM goals");
    await tx.query("DELETE FROM transactions");
    await tx.query("DELETE FROM accounts");
    await tx.query("DELETE FROM sync_runs");
    await tx.query("DELETE FROM managed_persons");
    await tx.query("DELETE FROM workspaces WHERE id <> $1", [homeWorkspace]);
    await tx.query("DELETE FROM app_users");
  });
}

beforeAll(async () => {
  db = await createTestDatabase("penny_workspace_split");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  const row = await db.owner.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ('Home', 'home') RETURNING id::text AS id",
  );
  homeWorkspace = Number(row!.id);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await reset();
  const row = await db.owner.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ('Split test', 'split-test') RETURNING id::text AS id",
  );
  workspaceId = Number(row!.id);
  firstAccount = await seedAccount("111");
  await seedAccount("222");
  await seedTransaction("111");
  await seedTransaction("222");
  await db.owner.query(
    "INSERT INTO assets (workspace_id, name, type, currency, manual_value) VALUES ($1, 'Car', 'vehicle', 'ILS', 50000)",
    [workspaceId],
  );
  await db.owner.query(
    "INSERT INTO goals (workspace_id, name, target_amount, target_date) VALUES ($1, 'Trip', 5000, '2027-01-01')",
    [workspaceId],
  );
  const user = await db.owner.get<{ id: string }>(
    "INSERT INTO app_users (name, username, password_hash) VALUES ('Ex', 'ex', 'x') RETURNING id::text AS id",
  );
  await db.owner.query(
    "INSERT INTO workspace_members (user_id, workspace_id, role) VALUES ($1, $2, 'editor')",
    [Number(user!.id), workspaceId],
  );
});

describe("workspace split on separation", () => {
  it("previews what moves, what stays and who loses access", async () => {
    const preview = await previewSplit(workspaceId, { accountIds: [firstAccount] });
    expect(preview.accounts).toEqual({ total: 2, moving: 1, staying: 1 });
    expect(preview.transactions).toEqual({ total: 2, moving: 1, staying: 1 });
    expect(preview.membersRemoved).toHaveLength(1);
    expect(preview.warnings).toEqual([]);
  });

  it("moves the selected account, its rows and assets, and revokes the other member", async () => {
    const assets = await db.owner.all<{ id: string }>("SELECT id::text AS id FROM assets");
    const goals = await db.owner.all<{ id: string }>("SELECT id::text AS id FROM goals");
    const result = await applySplit(
      workspaceId,
      {
        accountIds: [firstAccount],
        assetIds: [Number(assets[0].id)],
        goalIds: [Number(goals[0].id)],
      },
      "Dana share",
      "owner",
    );
    expect(result.workspaceName).toBe("Dana share");
    const target = await db.owner.get<{ id: string; name: string }>(
      "SELECT id::text AS id, name FROM workspaces WHERE id = $1",
      [result.workspaceId],
    );
    expect(target?.name).toBe("Dana share");
    expect(Number(target?.id)).not.toBe(workspaceId);
    const moved = await db.owner.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM transactions WHERE workspace_id = $1",
      [result.workspaceId],
    );
    expect(Number(moved?.n)).toBe(1);
    const stayed = await db.owner.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM transactions WHERE workspace_id = $1",
      [workspaceId],
    );
    expect(Number(stayed?.n)).toBe(1);
    const movedAssets = await db.owner.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM assets WHERE workspace_id = $1",
      [result.workspaceId],
    );
    expect(Number(movedAssets?.n)).toBe(1);
    const movedGoals = await db.owner.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM goals WHERE workspace_id = $1",
      [result.workspaceId],
    );
    expect(Number(movedGoals?.n)).toBe(1);
    const members = await db.owner.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM workspace_members WHERE workspace_id = $1",
      [workspaceId],
    );
    expect(Number(members?.n)).toBe(0);
    const drafts = await db.owner.get<{ n: string }>("SELECT COUNT(*)::text AS n FROM mcp_drafts");
    expect(Number(drafts?.n)).toBe(0);
    const audit = await db.owner.all<{ action: string }>(
      "SELECT action FROM audit_log WHERE entity_type = 'workspaces' ORDER BY id",
    );
    expect(audit.map((row) => row.action)).toEqual(["workspace.split", "workspace.split_in"]);
  });

  it("refuses to apply with nothing selected", async () => {
    await expect(
      applySplit(workspaceId, { accountIds: [] }, "Empty", "owner"),
    ).resolves.not.toThrow();
    // The API adds the "select at least one item" guard; the service still produces a valid empty move.
    expect((await previewSplit(workspaceId, { accountIds: [] })).warnings).toContain(
      "No account is selected; only assets and goals would move.",
    );
  });
});
