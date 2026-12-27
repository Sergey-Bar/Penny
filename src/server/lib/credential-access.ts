import "server-only";

import { requestAccessEnabled } from "@/server/lib/auth-headers";
import { currentUser } from "@/server/lib/user-access";
import { memberIdForUser } from "@/server/db/queries/account-shares";
import {
  getBankCredentialMeta,
  type BankCredentialMeta,
} from "@/server/db/queries/bank-credentials";

export interface CredentialViewer {
  /** The linked household member, or null for an admin / single-user install / unlinked user. */
  memberId: string | null;
  isAdmin: boolean;
}

/**
 * Mirrors account privacy: with access control off, or for an admin or unlinked viewer, nothing is
 * hidden. A linked member sees shared credentials, unowned legacy credentials, and their own.
 */
export async function credentialViewer(
  request: Request,
  workspaceId: number,
): Promise<CredentialViewer> {
  if (!requestAccessEnabled(request)) return { memberId: null, isAdmin: true };
  const user = currentUser(request);
  if (!user) return { memberId: null, isAdmin: true };
  if (user.isAdmin) return { memberId: null, isAdmin: true };
  return { memberId: await memberIdForUser(user.id, workspaceId), isAdmin: false };
}

export function canSeeCredential(viewer: CredentialViewer, meta: BankCredentialMeta): boolean {
  if (viewer.isAdmin || viewer.memberId === null) return true;
  if (meta.visibility === "shared") return true;
  return meta.ownerProfileId === null || meta.ownerProfileId === viewer.memberId;
}

/** Only the owner or an admin may change who sees a credential. */
export function canManageCredential(viewer: CredentialViewer, meta: BankCredentialMeta): boolean {
  if (viewer.isAdmin || viewer.memberId === null) return true;
  return meta.ownerProfileId === null || meta.ownerProfileId === viewer.memberId;
}

export async function visibleCredentials(
  request: Request,
  workspaceId: number,
  credentials: BankCredentialMeta[],
): Promise<BankCredentialMeta[]> {
  const viewer = await credentialViewer(request, workspaceId);
  return credentials.filter((credential) => canSeeCredential(viewer, credential));
}

/** A hidden credential is indistinguishable from a missing one, so a private id cannot be probed. */
export async function visibleCredentialMeta(
  request: Request,
  workspaceId: number,
  credentialId: number,
): Promise<BankCredentialMeta | null> {
  const meta = getBankCredentialMeta(workspaceId, credentialId);
  if (!meta) return null;
  return canSeeCredential(await credentialViewer(request, workspaceId), meta) ? meta : null;
}

/** The member a new credential belongs to; null keeps it workspace-owned (single-user install). */
export async function currentCredentialOwner(
  request: Request,
  workspaceId: number,
): Promise<string | null> {
  return (await credentialViewer(request, workspaceId)).memberId;
}
