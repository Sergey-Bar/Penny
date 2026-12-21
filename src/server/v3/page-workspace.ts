import "server-only";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  accessEnabledInPostgres,
  chooseWorkspaceId,
  currentPlatformUser,
  defaultPlatformWorkspace,
  platformMembershipRole,
} from "@penny/db";
import type { WorkspaceRole } from "@penny/contracts";
import { WORKSPACE_COOKIE } from "@/lib/workspace-cookie";
import { cookieToken, isV3PostgresAuthMode } from "@/server/v3/auth/proxy-auth";
import { v3Database } from "@/server/v3/db";
import { currentUser, defaultWorkspace, membership } from "@/server/lib/user-access";

export interface PageAccess {
  workspaceId: string;
  role: WorkspaceRole;
  /** True only for a platform administrator (the workspace role is admin as well). */
  isAdmin: boolean;
  user: { id: number; name: string; username: string; isAdmin: boolean } | null;
}

/**
 * Resolves the workspace and role a v3 server page may render. In PostgreSQL auth mode it uses the
 * platform session (from the proxy header or the session cookie) and membership; it never opens
 * the legacy SQLite auth database when PENNY_V3=1.
 */
export async function pageAccess(): Promise<PageAccess> {
  if (isV3PostgresAuthMode()) {
    const db = v3Database();
    const requestHeaders = new Headers(await headers());
    const jar = await cookies();
    const cookieWorkspace = jar.get(WORKSPACE_COOKIE)?.value;
    const fallbackWorkspace =
      cookieWorkspace && /^\d+$/.test(cookieWorkspace)
        ? cookieWorkspace
        : String(process.env.PENNY_WORKSPACE_ID ?? "1");
    if (!db) {
      return { workspaceId: fallbackWorkspace, role: "admin", isAdmin: true, user: null };
    }
    const enabled = await accessEnabledInPostgres(db).catch(() => false);
    if (!enabled) {
      return { workspaceId: fallbackWorkspace, role: "admin", isAdmin: true, user: null };
    }
    const token = cookieToken(new Request("http://localhost", { headers: requestHeaders }));
    const session = token ? await currentPlatformUser(db, token) : null;
    if (!session) redirect("/access");
    const user = session.user;
    const candidate = requestHeaders.get("x-workspace-id") || fallbackWorkspace;
    let workspaceId = candidate;
    let role = await platformMembershipRole(db, user, workspaceId);
    if (!role) {
      const fallback = await defaultPlatformWorkspace(db, user);
      if (fallback) {
        workspaceId = fallback;
        role = await platformMembershipRole(db, user, workspaceId);
      }
    }
    if (!role) redirect("/access");
    return {
      workspaceId: String(workspaceId),
      role,
      isAdmin: user.isAdmin === true && role === "admin",
      user,
    };
  }

  // v2.2 rollback process: legacy SQLite auth remains available for the legacy pages.
  const user = currentUser(
    new Request("http://localhost", { headers: new Headers(await headers()) }),
  );
  const workspaceId = String(
    chooseWorkspaceId({
      cookie: Number((await cookies()).get(WORKSPACE_COOKIE)?.value),
      env: Number(process.env.PENNY_WORKSPACE_ID ?? 1),
      defaultWorkspace: user ? defaultWorkspace(user) : null,
      hasUser: user !== null,
      isAdmin: user?.isAdmin === true,
      isMember: (ws) => (user ? membership(user, ws) !== null : false),
    }),
  );
  const member = user ? membership(user, Number(workspaceId)) : null;
  const role: WorkspaceRole = user?.isAdmin || !user ? "admin" : (member ?? "viewer");
  return {
    workspaceId,
    role,
    isAdmin: user !== null && user.isAdmin === true,
    user,
  };
}

/**
 * The workspace a v3 server page may render. Kept as the small helper existing pages import.
 */
export async function pageWorkspaceId(): Promise<string> {
  return (await pageAccess()).workspaceId;
}
