import "server-only";

import { insertDecision } from "@penny/db";
import { v3Database } from "@/server/v3/db";
import { addDays, israelToday } from "@/lib/dates";
import { recordDecisionLegacy } from "./decisions-legacy";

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
  const db = v3Database();
  if (!db) return recordDecisionLegacy(workspaceId, input);
  const reviewAt =
    input.action === "done" || input.action === "planned" ? addDays(israelToday(), 30) : null;
  return insertDecision(db, String(workspaceId), {
    insightKey: input.insightKey.slice(0, 300),
    action: input.action,
    expectedImpact: input.expectedImpact ?? null,
    reviewAt,
    note: input.note ?? null,
  });
}
