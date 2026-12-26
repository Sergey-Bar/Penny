// Platform workspaces, export/wipe, jobs, diagnostics and legacy support repository.
import { withWorkspace, type SqlClient } from "../client";
import { ensureWorkspace } from "./core";

export interface WorkspaceRecord {
  id: number;
  name: string;
  slug: string;
  avatarEmoji: string | null;
  avatarColor: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

interface WorkspaceRow {
  id: string;
  name: string;
  slug: string;
  avatar_emoji: string | null;
  avatar_color: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

const WORKSPACE_SELECT = `SELECT id::text AS id, name, slug, avatar_emoji, avatar_color, is_demo,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS created_at,
  to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS updated_at
  FROM workspaces`;

function workspaceOf(row: WorkspaceRow): WorkspaceRecord {
  return {
    id: toNumber(row.id),
    name: row.name,
    slug: row.slug,
    avatarEmoji: row.avatar_emoji,
    avatarColor: row.avatar_color,
    isDemo: row.is_demo,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listWorkspaces(client: SqlClient): Promise<WorkspaceRecord[]> {
  const rows = await client.all<WorkspaceRow>(`${WORKSPACE_SELECT} ORDER BY id`);
  return rows.map(workspaceOf);
}

export async function getWorkspace(client: SqlClient, id: string): Promise<WorkspaceRecord | null> {
  const row = await client.get<WorkspaceRow>(`${WORKSPACE_SELECT} WHERE id = $1`, [id]);
  return row ? workspaceOf(row) : null;
}

function slugify(name: string): string {
  let slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40);
  while (slug.startsWith("-")) slug = slug.slice(1);
  while (slug.endsWith("-")) slug = slug.slice(0, -1);
  return slug || "workspace";
}

async function uniqueSlug(client: SqlClient, base: string): Promise<string> {
  let candidate = base;
  let n = 2;
  for (;;) {
    const existing = await client.get<{ id: string }>(
      "SELECT id::text AS id FROM workspaces WHERE slug = $1",
      [candidate],
    );
    if (!existing) return candidate;
    candidate = `${base}-${n++}`;
  }
}

export async function createWorkspaceRecord(
  client: SqlClient,
  input: { name: string; avatarEmoji?: string | null; avatarColor?: string | null },
): Promise<WorkspaceRecord> {
  const trimmed = input.name.trim();
  if (!trimmed) throw new Error("Workspace name is required");
  if (trimmed.length > 60) throw new Error("Workspace name too long");
  const slug = await uniqueSlug(client, slugify(trimmed));
  const boot = await ensureWorkspace(client, { name: trimmed, slug });
  await client.query(`UPDATE workspaces SET avatar_emoji = $2, avatar_color = $3 WHERE id = $1`, [
    boot.workspaceId,
    input.avatarEmoji === undefined ? null : input.avatarEmoji,
    input.avatarColor === undefined ? null : input.avatarColor,
  ]);
  const row = await getWorkspace(client, boot.workspaceId);
  if (!row) throw new Error("Workspace creation failed");
  return row;
}

export async function updateWorkspaceRecord(
  client: SqlClient,
  id: string,
  input: { name: string; avatarEmoji?: string | null; avatarColor?: string | null },
): Promise<WorkspaceRecord> {
  const trimmed = input.name.trim();
  if (!trimmed) throw new Error("Workspace name is required");
  if (trimmed.length > 60) throw new Error("Workspace name too long");
  const existing = await getWorkspace(client, id);
  if (!existing) throw new Error("Workspace not found");
  if (existing.isDemo) throw new Error("The demo workspace cannot be renamed");
  return withWorkspace(client, id, async (tx) => {
    const slug =
      trimmed.toLowerCase() !== existing.name.toLowerCase()
        ? await uniqueSlugTx(tx, slugify(trimmed))
        : existing.slug;
    await tx.query(
      `UPDATE workspaces SET name = $2, slug = $3, updated_at = now(),
         avatar_emoji = CASE WHEN $4::boolean THEN $5 ELSE avatar_emoji END,
         avatar_color = CASE WHEN $6::boolean THEN $7 ELSE avatar_color END
       WHERE id = $1`,
      [
        id,
        trimmed,
        slug,
        input.avatarEmoji !== undefined,
        input.avatarEmoji ?? null,
        input.avatarColor !== undefined,
        input.avatarColor ?? null,
      ],
    );
    await audit(tx, id, "workspace.update", "workspace", id, existing, {
      name: trimmed,
      slug,
    });
    const row = await tx.get<WorkspaceRow>(`${WORKSPACE_SELECT} WHERE id = $1`, [id]);
    if (!row) throw new Error("Workspace update failed");
    return workspaceOf(row);
  });
}

async function uniqueSlugTx(tx: SqlClient, base: string): Promise<string> {
  let candidate = base;
  let n = 2;
  for (;;) {
    const existing = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM workspaces WHERE slug = $1",
      [candidate],
    );
    if (!existing) return candidate;
    candidate = `${base}-${n++}`;
  }
}

function audit(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  entityType: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
) {
  return tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, 'user', $2, $3, $4, $5, $6)`,
    [
      workspaceId,
      action,
      entityType,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

export async function deleteWorkspaceRecord(client: SqlClient, id: string): Promise<void> {
  const existing = await getWorkspace(client, id);
  if (existing?.isDemo) throw new Error("The demo workspace cannot be deleted here");
  const count = await client.get<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM workspaces WHERE NOT is_demo",
  );
  if (toNumber(count?.count) <= 1) throw new Error("Cannot delete the only workspace");
  await client.query("DELETE FROM workspaces WHERE id = $1", [id]);
}

export async function readSetting(
  client: SqlClient,
  workspaceId: string,
  key: string,
): Promise<string | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = $2",
      [workspaceId, key],
    );
    return row?.value ?? null;
  });
}

export async function writeSetting(
  client: SqlClient,
  workspaceId: string,
  key: string,
  value: string,
  action: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = $2",
      [workspaceId, key],
    );
    await tx.query(
      `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (workspace_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [workspaceId, key, value],
    );
    await audit(tx, workspaceId, action, "setting", key, before?.value ?? null, value);
  });
}

export async function getLegacyNotes(
  client: SqlClient,
  workspaceId: string,
): Promise<string | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ data: string }>(
      "SELECT data FROM legacy_notes WHERE workspace_id = $1",
      [workspaceId],
    );
    return row?.data ?? null;
  });
}

export async function saveLegacyNotes(
  client: SqlClient,
  workspaceId: string,
  data: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ data: string }>(
      "SELECT data FROM legacy_notes WHERE workspace_id = $1",
      [workspaceId],
    );
    await tx.query(
      `INSERT INTO legacy_notes (workspace_id, data) VALUES ($1, $2)
       ON CONFLICT (workspace_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [workspaceId, data],
    );
    await audit(
      tx,
      workspaceId,
      "legacy.notes.update",
      "legacy",
      "notes",
      before?.data ?? null,
      data,
    );
  });
}
