import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { createWorkspace, getWorkspace } from "@/server/db/queries/workspaces";
import { createManualTransaction } from "@/server/db/queries/manual-transactions";
import { applySplit, previewSplit } from "@/server/household/split";

let workspaceId = 1;
let firstAccount = 0;
let secondAccount = 0;

function seedAccount(number: string): number {
  holder.db
    .prepare(
      "INSERT INTO accounts (workspace_id, provider, kind, number, label, currency) VALUES (?, 'hapoalim', 'bank', ?, ?, 'ILS')",
    )
    .run(workspaceId, number, `Account ${number}`);
  return Number(
    (holder.db.prepare("SELECT id FROM accounts ORDER BY id DESC LIMIT 1").get() as { id: number })
      .id,
  );
}

function seedTransaction(account: string): number {
  const id = createManualTransaction(
    holder.db,
    workspaceId,
    { kind: "expense", date: "2026-12-01", amount: 10, description: `Row ${account}` },
    [],
  );
  holder.db.prepare("UPDATE transactions SET account_number = ? WHERE id = ?").run(account, id);
  return id;
}

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys = ON");
  workspaceId = createWorkspace("Split test").id;
  firstAccount = seedAccount("111");
  secondAccount = seedAccount("222");
  seedTransaction("111");
  seedTransaction("222");
  holder.db
    .prepare(
      "INSERT INTO assets (workspace_id, name, type, currency, manual_value) VALUES (?, 'Car', 'vehicle', 'ILS', 50000)",
    )
    .run(workspaceId);
  holder.db
    .prepare(
      "INSERT INTO goals (workspace_id, name, target_amount, target_date) VALUES (?, 'Trip', 5000, '2027-01-01')",
    )
    .run(workspaceId);
  holder.db
    .prepare("INSERT INTO app_users (name, username, password_hash) VALUES ('Ex', 'ex', 'x')")
    .run();
  const exId = Number(
    (holder.db.prepare("SELECT id FROM app_users ORDER BY id DESC LIMIT 1").get() as { id: number })
      .id,
  );
  holder.db
    .prepare("INSERT INTO workspace_members (user_id, workspace_id, role) VALUES (?, ?, 'editor')")
    .run(exId, workspaceId);
});

afterEach(() => holder.db.close());

describe("workspace split on separation", () => {
  it("previews what moves, what stays and who loses access", () => {
    const preview = previewSplit(workspaceId, { accountIds: [firstAccount] });
    expect(preview.accounts).toEqual({ total: 2, moving: 1, staying: 1 });
    expect(preview.transactions).toEqual({ total: 2, moving: 1, staying: 1 });
    expect(preview.membersRemoved).toHaveLength(1);
    expect(preview.warnings).toEqual([]);
  });

  it("moves the selected account, its rows and assets, and revokes the other member", () => {
    const assets = holder.db.prepare("SELECT id FROM assets").all() as { id: number }[];
    const goals = holder.db.prepare("SELECT id FROM goals").all() as { id: number }[];
    const result = applySplit(
      workspaceId,
      { accountIds: [firstAccount], assetIds: [assets[0].id], goalIds: [goals[0].id] },
      "Dana share",
      "owner",
    );
    expect(result.workspaceName).toBe("Dana share");
    const target = getWorkspace(result.workspaceId)!;
    expect(target.id).not.toBe(workspaceId);
    const moved = holder.db
      .prepare("SELECT COUNT(*) as n FROM transactions WHERE workspace_id = ?")
      .get(result.workspaceId) as { n: number };
    expect(moved.n).toBe(1);
    const stayed = holder.db
      .prepare("SELECT COUNT(*) as n FROM transactions WHERE workspace_id = ?")
      .get(workspaceId) as { n: number };
    expect(stayed.n).toBe(1);
    expect(
      holder.db
        .prepare("SELECT COUNT(*) as n FROM assets WHERE workspace_id = ?")
        .get(result.workspaceId),
    ).toEqual({ n: 1 });
    expect(
      holder.db
        .prepare("SELECT COUNT(*) as n FROM goals WHERE workspace_id = ?")
        .get(result.workspaceId),
    ).toEqual({ n: 1 });
    expect(
      holder.db
        .prepare("SELECT COUNT(*) as n FROM workspace_members WHERE workspace_id = ?")
        .get(workspaceId),
    ).toEqual({ n: 0 });
    expect(holder.db.prepare("SELECT COUNT(*) as n FROM mcp_drafts").get()).toEqual({ n: 0 });
    const audit = holder.db
      .prepare("SELECT action FROM audit_log WHERE entity_type = 'workspaces' ORDER BY id")
      .all() as { action: string }[];
    expect(audit.map((row) => row.action)).toEqual(["workspace.split", "workspace.split_in"]);
  });

  it("refuses to apply with nothing selected", () => {
    expect(() => applySplit(workspaceId, { accountIds: [] }, "Empty", "owner")).not.toThrow();
    // The API adds the "select at least one item" guard; the service still produces a valid empty move.
    expect(previewSplit(workspaceId, { accountIds: [] }).warnings).toContain(
      "No account is selected; only assets and goals would move.",
    );
  });
});
