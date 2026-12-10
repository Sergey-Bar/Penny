import "server-only";

import { getDb } from "@/server/db";

export type AccountVisibility = "private" | "totals" | "shared";

export interface AccountShare {
  accountId: number;
  ownerMemberId: string | null;
  visibility: AccountVisibility;
  updatedAt: string;
}

export function listAccountShares(workspaceId: number): AccountShare[] {
  return getDb()
    .prepare(
      "SELECT account_id as accountId, owner_member_id as ownerMemberId, visibility, updated_at as updatedAt FROM account_shares WHERE workspace_id = ? ORDER BY account_id",
    )
    .all(workspaceId) as AccountShare[];
}

/** Upsert one account's visibility; the caller has already checked the account belongs here. */
export function setAccountShare(
  workspaceId: number,
  accountId: number,
  visibility: AccountVisibility,
  ownerMemberId: string | null,
): AccountShare {
  getDb()
    .prepare(
      `INSERT INTO account_shares (workspace_id, account_id, owner_member_id, visibility, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(workspace_id, account_id) DO UPDATE SET
         owner_member_id = excluded.owner_member_id,
         visibility = excluded.visibility,
         updated_at = datetime('now')`,
    )
    .run(workspaceId, accountId, ownerMemberId, visibility);
  const row = getDb()
    .prepare(
      "SELECT account_id as accountId, owner_member_id as ownerMemberId, visibility, updated_at as updatedAt FROM account_shares WHERE workspace_id = ? AND account_id = ?",
    )
    .get(workspaceId, accountId) as AccountShare;
  return row;
}

/** The household member linked to a signed-in user, when access control is on. */
export function memberIdForUser(userId: number, workspaceId: number): string | null {
  const row = getDb()
    .prepare("SELECT member_id FROM workspace_member_links WHERE user_id = ? AND workspace_id = ?")
    .get(userId, workspaceId) as { member_id: string | null } | undefined;
  return row?.member_id?.trim() || null;
}

export interface AccountPrivacy {
  /** Account numbers another member keeps private: hide the rows and their amounts. */
  hidden: string[];
  /** Account numbers shown as a total only: keep the amount, hide the rows. */
  totalsOnly: string[];
}

/** What a viewer may see. An admin or an unlinked viewer sees everything. */
export function accountPrivacy(
  workspaceId: number,
  viewerMemberId: string | null,
  isAdmin: boolean,
): AccountPrivacy {
  if (isAdmin || !viewerMemberId) return { hidden: [], totalsOnly: [] };
  const shares = listAccountShares(workspaceId);
  const numbers = new Map(
    (
      getDb()
        .prepare("SELECT id, number FROM accounts WHERE workspace_id = ?")
        .all(workspaceId) as { id: number; number: string }[]
    ).map((row) => [row.id, row.number]),
  );
  const numbersOf = (visibility: AccountVisibility) =>
    shares
      .filter((share) => share.visibility === visibility && share.ownerMemberId !== viewerMemberId)
      .map((share) => numbers.get(share.accountId))
      .filter((number): number is string => Boolean(number));
  return { hidden: numbersOf("private"), totalsOnly: numbersOf("totals") };
}
