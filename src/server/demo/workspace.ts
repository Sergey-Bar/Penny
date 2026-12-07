import "server-only";

import { ApiError } from "@/server/lib/api-error";
import { getDb } from "@/server/db";
import { createWorkspace, getWorkspace, recreateWorkspace } from "@/server/db/queries/workspaces";
import { listProfiles } from "@/server/db/queries/profiles";
import type { Profile, Workspace } from "@/lib/types";
import type { AppUser } from "@/server/lib/user-access";
import { seedDemoWorkspace } from "./seed";

export interface DemoSwitch {
  workspace: Workspace;
  profile: Profile;
}

export function isDemoWorkspace(workspaceId: number): boolean {
  return !!getDb()
    .prepare("SELECT 1 FROM workspaces WHERE id = ? AND is_demo = 1")
    .get(workspaceId);
}

function firstProfile(workspaceId: number): Profile | null {
  return (
    listProfiles()
      .filter((profile) => profile.workspaceId === workspaceId)
      .sort((a, b) => a.id - b.id)[0] ?? null
  );
}

function grantEditor(user: AppUser | null, workspaceId: number): void {
  if (!user) return;
  getDb()
    .prepare(
      "INSERT INTO workspace_members (user_id, workspace_id, role) VALUES (?, ?, 'editor') ON CONFLICT(user_id, workspace_id) DO UPDATE SET role = 'editor'",
    )
    .run(user.id, workspaceId);
}

function removeOtherDemoWorkspaces(keepId: number): void {
  getDb().prepare("DELETE FROM workspaces WHERE is_demo = 1 AND id <> ?").run(keepId);
}

/**
 * Builds a complete demo household in an isolated workspace. An existing demo is rebuilt under
 * the same id, so tabs still holding that id can never fall back to the real household.
 */
export function startDemoWorkspace(user: AppUser | null = null): DemoSwitch {
  const db = getDb();
  const previous = db
    .prepare(
      "SELECT id, name, slug, avatar_emoji, avatar_color FROM workspaces WHERE is_demo = 1 ORDER BY id LIMIT 1",
    )
    .get() as
    | {
        id: number;
        name: string;
        slug: string;
        avatar_emoji: string | null;
        avatar_color: string | null;
      }
    | undefined;

  let workspace: Workspace | null;
  if (previous) {
    workspace = recreateWorkspace(previous.id, previous.name, previous.slug, {
      avatarEmoji: previous.avatar_emoji,
      avatarColor: previous.avatar_color,
    });
  } else {
    const created = createWorkspace("דנה ויואב · הדגמה");
    db.prepare("UPDATE workspaces SET is_demo = 1 WHERE id = ?").run(created.id);
    workspace = getWorkspace(created.id);
  }
  if (!workspace) throw new ApiError("The demo workspace could not be prepared", 500);

  // On failure the demo row stays in place: a stale tab resolves here, never to real data.
  seedDemoWorkspace(db, workspace.id);
  grantEditor(user, workspace.id);

  const profile = firstProfile(workspace.id);
  if (!profile) throw new ApiError("The demo workspace could not be prepared", 500);
  removeOtherDemoWorkspaces(workspace.id);
  return { workspace, profile };
}

/** Rebuilds only demo rows: the real household is never touched. */
export function resetDemoWorkspace(user: AppUser | null = null): DemoSwitch {
  return startDemoWorkspace(user);
}
