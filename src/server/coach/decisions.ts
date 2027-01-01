import "server-only";

import { insertDecision } from "@penny/db";
import { requireV3Database, v3Database } from "@/server/v3/db";
import { getDb } from "@/server/db";
import { addDays, israelToday } from "@/lib/dates";

type DecisionAction = "seen" | "planned" | "done" | "dismissed" | "snoozed";

export interface DecisionInput {
  insightKey: string;
  action: DecisionAction;
  expectedImpact?: number | null;
  note?: string | null;
}

/**
 * The plan behind every tap: what was expected, when to look again, and what actually happened.
 * A dismissal is recorded too, so the coach does not repeat it.
 */
export async function recordDecision(workspaceId: number, input: DecisionInput): Promise<number> {
  const reviewAt =
    input.action === "done" || input.action === "planned" ? addDays(israelToday(), 30) : null;
  const insightKey = input.insightKey.slice(0, 300);
  const client = v3Database();
  if (!client) {
    return Number(
      getDb()
        .prepare(
          `INSERT INTO decision_log
             (workspace_id, insight_key, action, expected_impact, review_at, note)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(
          workspaceId,
          insightKey,
          input.action,
          input.expectedImpact ?? null,
          reviewAt,
          input.note ?? null,
        ).lastInsertRowid,
    );
  }
  return insertDecision(requireV3Database(), String(workspaceId), {
    insightKey,
    action: input.action,
    expectedImpact: input.expectedImpact ?? null,
    reviewAt,
    note: input.note ?? null,
  });
}
