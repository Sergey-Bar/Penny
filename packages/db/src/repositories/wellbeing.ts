import { parseWellbeingHistory, wellbeingScore, type WellbeingEntry } from "@penny/core/wellbeing";
import { withWorkspace, type SqlClient } from "../client";

const KEY = "wellbeing_history";

async function readHistory(tx: SqlClient, workspaceId: string): Promise<WellbeingEntry[]> {
  const row = await tx.get<{ value: string }>(
    "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = $2",
    [workspaceId, KEY],
  );
  if (!row?.value) return [];
  try {
    return parseWellbeingHistory(JSON.parse(row.value));
  } catch {
    return [];
  }
}

export async function getWellbeingHistory(
  client: SqlClient,
  workspaceId: string,
): Promise<WellbeingEntry[]> {
  return withWorkspace(client, workspaceId, (tx) => readHistory(tx, workspaceId));
}

/** Scores the five answers server-side and replaces today's entry, like the v2.2 route. */
export async function recordWellbeing(
  client: SqlClient,
  workspaceId: string,
  answers: unknown[],
  today: string,
): Promise<WellbeingEntry[] | null> {
  if (!Array.isArray(answers) || !answers.every((a) => typeof a === "number")) return null;
  const score = wellbeingScore(answers as number[]);
  if (score == null) return null;
  return withWorkspace(client, workspaceId, async (tx) => {
    const existing = await readHistory(tx, workspaceId);
    const history = parseWellbeingHistory([
      ...existing.filter((entry) => entry.date !== today),
      { date: today, score },
    ]);
    await tx.query(
      `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (workspace_id, key)
       DO UPDATE SET value = excluded.value, updated_at = now()`,
      [workspaceId, KEY, JSON.stringify(history)],
    );
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'wellbeing.update', 'workspace_settings', $2, $3)`,
      [workspaceId, KEY, JSON.stringify({ date: today, score })],
    );
    return history;
  });
}
