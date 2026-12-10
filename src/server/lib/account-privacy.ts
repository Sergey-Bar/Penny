import "server-only";

import { accessEnabled, currentUser } from "@/server/lib/user-access";
import { memberIdForUser, accountPrivacy } from "@/server/db/queries/account-shares";

/**
 * The account numbers a signed-in viewer may not see. With access control off, or for the owner,
 * nothing is hidden. A linked member sees their own accounts and any shared/totals-only account;
 * another member's private account disappears entirely.
 */
export function viewerExcludedAccounts(
  request: Request,
  workspaceId: number,
): { hidden: string[]; totalsOnly: string[] } {
  if (!accessEnabled()) return { hidden: [], totalsOnly: [] };
  const user = currentUser(request);
  if (!user || user.isAdmin) return { hidden: [], totalsOnly: [] };
  return accountPrivacy(workspaceId, memberIdForUser(user.id, workspaceId), false);
}

/** Rows a viewer may see: both private and totals-only accounts are hidden row by row. */
export function viewerHiddenRows(request: Request, workspaceId: number): string[] {
  const privacy = viewerExcludedAccounts(request, workspaceId);
  return [...privacy.hidden, ...privacy.totalsOnly];
}
