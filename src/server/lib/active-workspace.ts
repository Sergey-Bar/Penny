import "server-only";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/server/db";
import { WORKSPACE_COOKIE } from "@/lib/workspace-cookie";
import { onboardingStep } from "@/server/lib/onboarding";
import { accessEnabled, currentUser, defaultWorkspace, membership } from "@/server/lib/user-access";

/**
 * The workspace a server page should render before the client store hydrates. Falls back to the
 * first workspace, matching `getWorkspaceIdFromRequest` when no header is present. With access
 * control on, the cookie counts only for a workspace the signed-in user belongs to: the proxy
 * checks membership for /api/ only, so a page must not trust the cookie on its own.
 */
export async function activeWorkspaceId(): Promise<number> {
  const raw = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  const id = Number(raw);
  if (accessEnabled()) {
    const user = currentUser(
      new Request("http://localhost", { headers: new Headers(await headers()) }),
    );
    if (!user) throw new Error("Workspace access denied: no signed-in user.");
    const exists = (ws: number) =>
      !!getDb().prepare("SELECT 1 FROM workspaces WHERE id = ?").get(ws);
    if (Number.isSafeInteger(id) && id > 0 && membership(user, id) && exists(id)) return id;
    const fallback = defaultWorkspace(user);
    if (fallback && exists(fallback)) return fallback;
    throw new Error("Workspace access denied: the user belongs to no workspace.");
  }
  if (Number.isSafeInteger(id) && id > 0) {
    const row = getDb().prepare("SELECT id FROM workspaces WHERE id = ?").get(id) as
      { id: number } | undefined;
    if (row) return row.id;
  }
  const first = getDb().prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as
    { id: number } | undefined;
  if (!first) throw new Error("No workspace exists. Migration 013_workspaces did not run.");
  return first.id;
}

/**
 * Sends a half-configured app page to the journey. The journey always offers skip, so this never
 * traps the person; /help, /lock and /settings stay outside this guard.
 */
export async function requireOnboardingComplete(): Promise<void> {
  const workspaceId = await activeWorkspaceId();
  if (onboardingStep(workspaceId)) redirect("/setup");
}
