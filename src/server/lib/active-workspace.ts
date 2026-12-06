import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/server/db";
import { WORKSPACE_COOKIE } from "@/lib/workspace-cookie";
import { onboardingStep } from "@/server/lib/onboarding";

/**
 * The workspace a server page should render before the client store hydrates. Falls back to the
 * first workspace, matching `getWorkspaceIdFromRequest` when no header is present.
 */
export async function activeWorkspaceId(): Promise<number> {
  const raw = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  const id = Number(raw);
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
