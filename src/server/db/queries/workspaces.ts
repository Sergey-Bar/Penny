import "server-only";

import { ApiError } from "@/server/lib/api-error";
import { applyCategoryHierarchy } from "../category-hierarchy";
import { applyFamilyColors } from "../category-colors";
import { seedCategoryKeysForWorkspace } from "../import-v2-backfill";

import { getDb } from "../index";
import { SEED_CATEGORIES } from "../seed-categories";
import type { Workspace } from "@/lib/types";
import type { AvatarInput } from "@/lib/profile-avatar";

export { SEED_CATEGORIES };

interface WorkspaceRow {
  id: number;
  name: string;
  slug: string;
  avatar_emoji: string | null;
  avatar_color: string | null;
  is_demo: number;
  created_at: string;
  updated_at: string;
}

function mapRow(row: WorkspaceRow): Workspace {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    avatarEmoji: row.avatar_emoji,
    avatarColor: row.avatar_color,
    isDemo: row.is_demo === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listWorkspaces(): Workspace[] {
  const rows = getDb()
    .prepare(
      "SELECT id, name, slug, avatar_emoji, avatar_color, is_demo, created_at, updated_at FROM workspaces ORDER BY id",
    )
    .all() as WorkspaceRow[];
  return rows.map(mapRow);
}

export function getWorkspace(id: number): Workspace | null {
  const row = getDb()
    .prepare(
      "SELECT id, name, slug, avatar_emoji, avatar_color, is_demo, created_at, updated_at FROM workspaces WHERE id = ?",
    )
    .get(id) as WorkspaceRow | undefined;
  return row ? mapRow(row) : null;
}

/** Real households only: the demo must never satisfy the "last workspace" guard. */
export function countWorkspaces(): number {
  const row = getDb()
    .prepare("SELECT COUNT(*) as count FROM workspaces WHERE is_demo = 0")
    .get() as { count: number };
  return row.count;
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "workspace"
  );
}

function uniqueSlug(base: string): string {
  const db = getDb();
  let candidate = base;
  let n = 2;
  while (
    db.prepare("SELECT 1 FROM workspaces WHERE slug = ?").get(candidate) as
      { 1: number } | undefined
  ) {
    candidate = `${base}-${n++}`;
  }
  return candidate;
}

function setAvatar(id: number, avatar: AvatarInput): void {
  const db = getDb();
  if (avatar.avatarEmoji !== undefined)
    db.prepare("UPDATE workspaces SET avatar_emoji = ? WHERE id = ?").run(avatar.avatarEmoji, id);
  if (avatar.avatarColor !== undefined)
    db.prepare("UPDATE workspaces SET avatar_color = ? WHERE id = ?").run(avatar.avatarColor, id);
}

function seedWorkspaceFoundation(
  db: ReturnType<typeof getDb>,
  id: number,
  avatar: AvatarInput,
): void {
  const insertCat = db.prepare(
    "INSERT INTO categories (workspace_id, name, color, icon, kind, description, need_type, cost_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  );
  for (const c of SEED_CATEGORIES) {
    insertCat.run(
      id,
      c.name,
      c.color,
      c.icon,
      c.kind,
      c.description,
      c.needType ?? "want",
      c.costType ?? "variable",
    );
  }
  applyCategoryHierarchy(db, id);
  applyFamilyColors(db, id);
  seedCategoryKeysForWorkspace(db, id);
  db.prepare(
    "INSERT OR REPLACE INTO workspace_settings (workspace_id, key, value, updated_at) VALUES (?, 'import_v2', 'true', datetime('now'))",
  ).run(id);
  setAvatar(id, avatar);
}

export function createWorkspace(name: string, avatar: AvatarInput = {}): Workspace {
  const trimmed = name.trim();
  if (!trimmed) throw new ApiError("Workspace name is required", 400);
  if (trimmed.length > 60) throw new ApiError("Workspace name too long", 400);

  const db = getDb();
  const slug = uniqueSlug(slugify(trimmed));

  const create = db.transaction(() => {
    const result = db
      .prepare("INSERT INTO workspaces (name, slug) VALUES (?, ?)")
      .run(trimmed, slug);
    const id = Number(result.lastInsertRowid);
    seedWorkspaceFoundation(db, id, avatar);
    return id;
  });

  const id = create();
  const row = getWorkspace(id);
  if (!row) throw new ApiError("Workspace creation failed", 500);
  return row;
}

/** Deletes and rebuilds a workspace under the same id, so a stale tab never falls into real data. */
export function recreateWorkspace(
  id: number,
  name: string,
  slug: string,
  avatar: AvatarInput = {},
): Workspace {
  const db = getDb();
  const rebuild = db.transaction(() => {
    db.prepare("DELETE FROM workspaces WHERE id = ?").run(id);
    db.prepare("INSERT INTO workspaces (id, name, slug, is_demo) VALUES (?, ?, ?, 1)").run(
      id,
      name,
      slug,
    );
    seedWorkspaceFoundation(db, id, avatar);
  });
  rebuild();
  const row = getWorkspace(id);
  if (!row) throw new ApiError("Workspace reset failed", 500);
  return row;
}

export function updateWorkspace(id: number, name: string, avatar: AvatarInput = {}): Workspace {
  const trimmed = name.trim();
  if (!trimmed) throw new ApiError("Workspace name is required", 400);
  if (trimmed.length > 60) throw new ApiError("Workspace name too long", 400);

  const db = getDb();
  const existing = getWorkspace(id);
  if (!existing) throw new ApiError("Workspace not found", 404);
  if (existing.isDemo) throw new ApiError("The demo workspace cannot be renamed", 403, "demo");

  let slug = existing.slug;
  if (trimmed.toLowerCase() !== existing.name.toLowerCase()) {
    slug = uniqueSlug(slugify(trimmed));
  }

  db.prepare(
    "UPDATE workspaces SET name = ?, slug = ?, updated_at = datetime('now') WHERE id = ?",
  ).run(trimmed, slug, id);
  setAvatar(id, avatar);

  const updated = getWorkspace(id);
  if (!updated) throw new ApiError("Workspace update failed", 500);
  return updated;
}

export function deleteWorkspace(id: number): void {
  const workspace = getWorkspace(id);
  if (workspace?.isDemo) {
    throw new ApiError("The demo workspace cannot be deleted here", 403, "demo");
  }
  if (countWorkspaces() <= 1) {
    throw new ApiError("Cannot delete the only workspace", 409, "last-workspace");
  }
  getDb().transaction(() => {
    // Every other table cascades from workspaces. access_audit has no foreign key, so wipe it
    // explicitly or the deleted workspace leaves a readable security trail behind.
    getDb().prepare("DELETE FROM access_audit WHERE workspace_id = ?").run(id);
    getDb().prepare("DELETE FROM workspaces WHERE id = ?").run(id);
  })();
}
