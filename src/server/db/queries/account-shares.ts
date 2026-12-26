import "server-only";

import {
  accountExists as accountExistsInDb,
  accountPrivacy as accountPrivacyInDb,
  getHouseholdShares as getHouseholdSharesInDb,
  listAccountShares as listAccountSharesInDb,
  memberIdForUser as memberIdForUserInDb,
  setAccountShare as setAccountShareInDb,
  type AccountPrivacy,
  type AccountShare,
  type AccountVisibility,
  type HouseholdShares,
  type SqlClient,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

export type { AccountPrivacy, AccountShare, AccountVisibility, HouseholdShares };

export async function getHouseholdShares(
  workspaceId: number,
  client: SqlClient = requireV3Database(),
): Promise<HouseholdShares> {
  return getHouseholdSharesInDb(client, String(workspaceId));
}

export async function listAccountShares(
  workspaceId: number,
  client: SqlClient = requireV3Database(),
): Promise<AccountShare[]> {
  return listAccountSharesInDb(client, String(workspaceId));
}

/** Upsert one account's visibility; the caller has already checked the account belongs here. */
export async function setAccountShare(
  workspaceId: number,
  accountId: number,
  visibility: AccountVisibility,
  ownerMemberId: string | null,
  client: SqlClient = requireV3Database(),
): Promise<AccountShare> {
  const share = await setAccountShareInDb(
    client,
    String(workspaceId),
    accountId,
    visibility,
    ownerMemberId,
  );
  if (!share) throw new Error("Unable to save the account share");
  return share;
}

export async function accountExists(
  workspaceId: number,
  accountId: number,
  client: SqlClient = requireV3Database(),
): Promise<boolean> {
  return accountExistsInDb(client, String(workspaceId), accountId);
}

/** The household member linked to a signed-in user, when access control is on. */
export async function memberIdForUser(
  userId: number,
  workspaceId: number,
  client: SqlClient = requireV3Database(),
): Promise<string | null> {
  return memberIdForUserInDb(client, userId, String(workspaceId));
}

/** What a viewer may see. An admin or an unlinked viewer sees everything. */
export async function accountPrivacy(
  workspaceId: number,
  viewerMemberId: string | null,
  isAdmin: boolean,
  client: SqlClient = requireV3Database(),
): Promise<AccountPrivacy> {
  return accountPrivacyInDb(client, String(workspaceId), viewerMemberId, isAdmin);
}
