import "server-only";

import {
  goalPace as goalPaceRepo,
  goalProgress as goalProgressRepo,
  listGoalAccountShares as listGoalAccountSharesRepo,
  setGoalAccountShares as setGoalAccountSharesRepo,
  type GoalAccountShare as GoalAccountShareRecord,
  type GoalProgress as GoalProgressRecord,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

/** A goal can draw a percentage of several accounts; the same account may back several goals. */
export type GoalAccountShare = GoalAccountShareRecord;
export type GoalProgress = GoalProgressRecord;

export async function listGoalAccountShares(
  workspaceId: number,
  goalId: number,
): Promise<GoalAccountShare[]> {
  return listGoalAccountSharesRepo(requireV3Database(), String(workspaceId), goalId);
}

/** Replaces a goal's links. The DB trigger is the final guard; this validates before any write. */
export async function setGoalAccountShares(
  workspaceId: number,
  goalId: number,
  shares: { accountId: number; sharePct: number }[],
): Promise<boolean> {
  return setGoalAccountSharesRepo(requireV3Database(), String(workspaceId), goalId, shares);
}

export async function goalProgress(
  workspaceId: number,
  goal: { id: number; targetAmount: number },
): Promise<GoalProgress> {
  return goalProgressRepo(requireV3Database(), String(workspaceId), goal);
}

/**
 * Median monthly contribution over the last six complete months. Fewer than six complete months of
 * history returns null ("no pace"); it never turns a missing month into zero.
 */
export async function goalPace(
  workspaceId: number,
  goalId: number,
  today: string,
): Promise<number | null> {
  return goalPaceRepo(requireV3Database(), String(workspaceId), goalId, today);
}
