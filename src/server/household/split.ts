import "server-only";

import { getDb } from "@/server/db";
import { createWorkspace } from "@/server/db/queries/workspaces";
import { listAccounts } from "@/server/db/queries/accounts";
import { writeAudit } from "@/server/audit/audit";

/**
 * Split one workspace on separation. A preview names what moves, what stays and what is copied;
 * nothing changes until the admin applies it in one transaction. Applying also removes the other
 * household members from the old workspace and deletes their sessions, so an ex-partner loses
 * access without touching the data that stays.
 */
export interface SplitSelection {
  accountIds: number[];
  assetIds?: number[];
  goalIds?: number[];
}

export interface SplitPreview {
  accounts: { total: number; moving: number; staying: number };
  transactions: { total: number; moving: number; staying: number };
  assets: { total: number; moving: number; staying: number };
  goals: { total: number; moving: number; staying: number };
  membersRemoved: { userId: number; name: string }[];
  warnings: string[];
}

const ids = (values: number[] | undefined) => [
  ...new Set((values ?? []).filter((value) => Number.isInteger(value) && value > 0)),
];

function accountNumbersFor(workspaceId: number, selection: SplitSelection): string[] {
  const selected = new Set(ids(selection.accountIds));
  return listAccounts(workspaceId, { includeArchived: true })
    .filter((account) => selected.has(account.id))
    .map((account) => account.number);
}

export function previewSplit(workspaceId: number, selection: SplitSelection): SplitPreview {
  const db = getDb();
  const numbers = accountNumbersFor(workspaceId, selection);
  const placeholders = numbers.length ? numbers.map(() => "?").join(",") : null;
  const movingTransactions = placeholders
    ? (
        db
          .prepare(
            `SELECT COUNT(*) as count FROM transactions WHERE workspace_id = ? AND deleted_at IS NULL AND account_number IN (${placeholders})`,
          )
          .get(workspaceId, ...numbers) as { count: number }
      ).count
    : 0;
  const totalTransactions = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM transactions WHERE workspace_id = ? AND deleted_at IS NULL",
      )
      .get(workspaceId) as { count: number }
  ).count;
  const accounts = listAccounts(workspaceId, { includeArchived: true });
  const selectedAccounts = new Set(ids(selection.accountIds));
  const selectedAssets = new Set(ids(selection.assetIds));
  const selectedGoals = new Set(ids(selection.goalIds));
  const totalAssets = (
    db.prepare("SELECT COUNT(*) as count FROM assets WHERE workspace_id = ?").get(workspaceId) as {
      count: number;
    }
  ).count;
  const movingAssets = (
    db
      .prepare(
        `SELECT COUNT(*) as count FROM assets WHERE workspace_id = ? AND id IN (${[...selectedAssets].map(() => "?").join(",") || "0"})`,
      )
      .get(workspaceId, ...selectedAssets) as { count: number }
  ).count;
  const totalGoals = (
    db.prepare("SELECT COUNT(*) as count FROM goals WHERE workspace_id = ?").get(workspaceId) as {
      count: number;
    }
  ).count;
  const movingGoals = (
    db
      .prepare(
        `SELECT COUNT(*) as count FROM goals WHERE workspace_id = ? AND id IN (${[...selectedGoals].map(() => "?").join(",") || "0"})`,
      )
      .get(workspaceId, ...selectedGoals) as { count: number }
  ).count;
  const members = db
    .prepare(
      `SELECT u.id, u.name FROM workspace_members m JOIN app_users u ON u.id = m.user_id
       WHERE m.workspace_id = ?`,
    )
    .all(workspaceId) as { id: number; name: string }[];
  const warnings: string[] = [];
  if (numbers.length === 0)
    warnings.push("No account is selected; only assets and goals would move.");
  if (members.length === 0)
    warnings.push("There is no second member to remove from this workspace.");
  return {
    accounts: {
      total: accounts.length,
      moving: accounts.filter((account) => selectedAccounts.has(account.id)).length,
      staying: accounts.filter((account) => !selectedAccounts.has(account.id)).length,
    },
    transactions: {
      total: totalTransactions,
      moving: movingTransactions,
      staying: totalTransactions - movingTransactions,
    },
    assets: {
      total: totalAssets,
      moving: movingAssets,
      staying: totalAssets - movingAssets,
    },
    goals: {
      total: totalGoals,
      moving: movingGoals,
      staying: totalGoals - movingGoals,
    },
    membersRemoved: members.map((member) => ({ userId: member.id, name: member.name })),
    warnings,
  };
}

export interface SplitResult {
  workspaceId: number;
  workspaceName: string;
  moved: SplitPreview;
}

/** Apply the split in one transaction: new workspace, move rows, then revoke the other members. */
export function applySplit(
  workspaceId: number,
  selection: SplitSelection,
  name: string,
  actor: string,
): SplitResult {
  const preview = previewSplit(workspaceId, selection);
  const numbers = accountNumbersFor(workspaceId, selection);
  const selectedAccounts = listAccounts(workspaceId, { includeArchived: true })
    .filter((account) => selection.accountIds.includes(account.id))
    .map((account) => account.id);
  const selectedAssets = ids(selection.assetIds);
  const selectedGoals = ids(selection.goalIds);
  const target = createWorkspace(name.trim() || "My share");
  const db = getDb();
  const move = db.transaction(() => {
    if (numbers.length > 0) {
      const placeholders = numbers.map(() => "?").join(",");
      db.prepare(
        `UPDATE transactions SET workspace_id = ? WHERE workspace_id = ? AND account_number IN (${placeholders})`,
      ).run(target.id, workspaceId, ...numbers);
      db.prepare(
        `UPDATE accounts SET workspace_id = ? WHERE workspace_id = ? AND number IN (${placeholders})`,
      ).run(target.id, workspaceId, ...numbers);
      // The chosen accounts' share rows belong with the moved rows.
      if (selectedAccounts.length > 0) {
        const accountPlaceholders = selectedAccounts.map(() => "?").join(",");
        db.prepare(
          `UPDATE OR IGNORE account_shares SET workspace_id = ?
           WHERE workspace_id = ? AND account_id IN (${accountPlaceholders})`,
        ).run(target.id, workspaceId, ...selectedAccounts);
      }
    }
    if (selectedAssets.length > 0) {
      const placeholders = selectedAssets.map(() => "?").join(",");
      db.prepare(
        `UPDATE assets SET workspace_id = ? WHERE workspace_id = ? AND id IN (${placeholders})`,
      ).run(target.id, workspaceId, ...selectedAssets);
    }
    if (selectedGoals.length > 0) {
      const placeholders = selectedGoals.map(() => "?").join(",");
      db.prepare(
        `UPDATE goals SET workspace_id = ? WHERE workspace_id = ? AND id IN (${placeholders})`,
      ).run(target.id, workspaceId, ...selectedGoals);
    }
    // Remove every other member and their sessions from the old workspace.
    const removed = db
      .prepare("SELECT user_id FROM workspace_members WHERE workspace_id = ?")
      .all(workspaceId) as { user_id: number }[];
    if (removed.length > 0) {
      const placeholders = removed.map(() => "?").join(",");
      db.prepare(`DELETE FROM user_sessions WHERE user_id IN (${placeholders})`).run(
        ...removed.map((row) => row.user_id),
      );
      db.prepare(
        `DELETE FROM workspace_member_links WHERE workspace_id = ? AND user_id IN (${placeholders})`,
      ).run(workspaceId, ...removed.map((row) => row.user_id));
      db.prepare("DELETE FROM workspace_members WHERE workspace_id = ?").run(workspaceId);
    }
  });
  move();
  writeAudit({
    workspaceId,
    actor,
    action: "workspace.split",
    entityType: "workspaces",
    entityId: workspaceId,
    after: { targetWorkspaceId: target.id, selection, preview },
  });
  writeAudit({
    workspaceId: target.id,
    actor,
    action: "workspace.split_in",
    entityType: "workspaces",
    entityId: target.id,
    after: { fromWorkspaceId: workspaceId, selection, preview },
  });
  return { workspaceId: target.id, workspaceName: target.name, moved: preview };
}
