import "server-only";

import { requestAccessEnabled } from "@/server/lib/auth-headers";
import { currentUser } from "@/server/lib/user-access";
import { memberIdForUser, accountPrivacy } from "@/server/db/queries/account-shares";

/**
 * The account numbers a signed-in viewer may not see. With access control off, or for the owner,
 * nothing is hidden. A linked member sees their own accounts and any shared/totals-only account;
 * another member's private account disappears entirely.
 */
export async function viewerExcludedAccounts(
  request: Request,
  workspaceId: number,
): Promise<{ hidden: string[]; totalsOnly: string[] }> {
  if (!requestAccessEnabled(request)) return { hidden: [], totalsOnly: [] };
  const user = currentUser(request);
  if (!user || user.isAdmin) return { hidden: [], totalsOnly: [] };
  const memberId = await memberIdForUser(user.id, workspaceId);
  return accountPrivacy(workspaceId, memberId, false);
}

/** Rows a viewer may see: both private and totals-only accounts are hidden row by row. */
export async function viewerHiddenRows(request: Request, workspaceId: number): Promise<string[]> {
  const privacy = await viewerExcludedAccounts(request, workspaceId);
  return [...privacy.hidden, ...privacy.totalsOnly];
}
