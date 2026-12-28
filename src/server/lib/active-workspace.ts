import "server-only";

import { redirect } from "next/navigation";
import { onboardingStep } from "@/server/lib/onboarding";
import { pageAccess } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

/**
 * The workspace a server page should render before the client store hydrates. The PostgreSQL
 * workspace/cookie resolution runs in pageAccess; without a user (access disabled) an unknown
 * cookie falls back to the first workspace.
 */
export async function activeWorkspaceId(): Promise<number> {
  const access = await pageAccess();
  const id = Number(access.workspaceId);
  const db = v3Database();
  if (db && Number.isSafeInteger(id) && id > 0) {
    const exists = await db.get("SELECT 1 FROM workspaces WHERE id = $1", [String(id)]);
    if (exists) return id;
  }
  if (db) {
    const first = await db.get<{ id: string }>(
      "SELECT id::text AS id FROM workspaces ORDER BY id LIMIT 1",
    );
    if (first) return Number(first.id);
  }
  if (Number.isSafeInteger(id) && id > 0) return id;
  throw new Error("No workspace exists in PostgreSQL.");
}

/**
 * Sends a half-configured app page to the journey. The journey always offers skip, so this never
 * traps the person; /help, /lock and /settings stay outside this guard.
 */
export async function requireOnboardingComplete(): Promise<void> {
  const workspaceId = await activeWorkspaceId();
  if (await onboardingStep(workspaceId)) redirect("/setup");
}
