import { withWorkspace, type SqlClient } from "../client";

/** The keys the synced-preference API accepts. */
export const PREFERENCE_KEYS = [
  "studio",
  "a11y",
  "home-desktop",
  "home-mobile",
  "goal-focus",
  "activation",
  "sidebar-accounts",
  "investments-markets",
  "home-board",
  "trackers",
  "transaction-views",
  "control-tower-views",
  "transactions-upcoming",
  "card-limits",
  "ventures",
  "transaction-templates",
  "transaction-defaults",
  "import-profiles",
  "journal",
  "beneficiary-review",
] as const;

export type PreferenceKey = (typeof PREFERENCE_KEYS)[number];

const KEY_SET: ReadonlySet<string> = new Set(PREFERENCE_KEYS);

export function isPreferenceKey(key: unknown): key is PreferenceKey {
  return typeof key === "string" && KEY_SET.has(key);
}

export class PreferenceError extends Error {
  constructor(readonly code: "conflict" | "invalid") {
    super(
      code === "conflict"
        ? "Changed on another device. Reload before saving."
        : "Invalid preference",
    );
    this.name = "PreferenceError";
  }
}

export interface PreferenceValue {
  value: unknown;
  revision: number;
}

/** The household key is shared; a profile header binds the rest to one profile. */
export async function preferenceProfile(
  client: SqlClient,
  workspaceId: string,
  key: string,
  profileId: number | null,
): Promise<string> {
  if (key === "activation") return "household";
  if (profileId == null) return "local";
  return withWorkspace(client, workspaceId, async (tx) => {
    const profile = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM profiles WHERE workspace_id = $1 AND id = $2",
      [workspaceId, profileId],
    );
    return profile ? `p${profileId}` : "local";
  });
}

export async function getPreference(
  client: SqlClient,
  workspaceId: string,
  profile: string,
  key: PreferenceKey,
): Promise<PreferenceValue> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ value: string; revision: number }>(
      "SELECT value, revision FROM synced_preferences WHERE workspace_id = $1 AND profile = $2 AND key = $3",
      [workspaceId, profile, key],
    );
    if (!row) return { value: null, revision: 0 };
    return { value: JSON.parse(row.value), revision: row.revision };
  });
}

export async function setPreference(
  client: SqlClient,
  workspaceId: string,
  profile: string,
  key: PreferenceKey,
  expectedRevision: number,
  value: unknown,
): Promise<number> {
  const serialized = JSON.stringify(value ?? null);
  if (serialized.length > 64000) throw new PreferenceError("invalid");
  return withWorkspace(client, workspaceId, async (tx) => {
    const old = await tx.get<{ revision: number }>(
      "SELECT revision FROM synced_preferences WHERE workspace_id = $1 AND profile = $2 AND key = $3",
      [workspaceId, profile, key],
    );
    if ((old?.revision ?? 0) !== expectedRevision) throw new PreferenceError("conflict");
    const revision = expectedRevision + 1;
    // Re-checked under the row lock: two writers with the same expected revision cannot both win.
    const written = await tx.query(
      `INSERT INTO synced_preferences (workspace_id, profile, key, value, revision)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (workspace_id, profile, key)
       DO UPDATE SET value = excluded.value, revision = excluded.revision, updated_at = now()
       WHERE synced_preferences.revision = $6`,
      [workspaceId, profile, key, serialized, revision, expectedRevision],
    );
    if (written.rowCount !== 1) throw new PreferenceError("conflict");
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, 'user', 'preference.set', 'synced_preferences', $2, $3, $4)`,
      [
        workspaceId,
        `${profile}:${key}`,
        old ? JSON.stringify({ revision: old.revision }) : null,
        JSON.stringify({ revision, key, profile }),
      ],
    );
    return revision;
  });
}
