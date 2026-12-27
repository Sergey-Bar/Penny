import "server-only";

import { getDb } from "../../server/db";
import { addDays, israelToday } from "@/lib/dates";
import type { DecisionInput } from "./decisions";

export function recordDecisionLegacy(workspaceId: number, input: DecisionInput): number {
  const reviewAt =
    input.action === "done" || input.action === "planned" ? addDays(israelToday(), 30) : null;
  return Number(
    getDb()
      .prepare(
        `INSERT INTO decision_log
           (workspace_id, insight_key, action, expected_impact, review_at, note)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        workspaceId,
        input.insightKey.slice(0, 300),
        input.action,
        input.expectedImpact ?? null,
        reviewAt,
        input.note ?? null,
      ).lastInsertRowid,
  );
}
