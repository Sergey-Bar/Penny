import "server-only";

import {
  applySplit as applySplitRepo,
  previewSplit as previewSplitRepo,
  type SplitPreview,
  type SplitResult,
  type SplitSelection,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

/**
 * Split one workspace on separation. A preview names what moves, what stays and what is copied;
 * nothing changes until the admin applies it in one transaction. Applying also removes the other
 * household members from the old workspace and deletes their sessions, so an ex-partner loses
 * access without touching the data that stays.
 */
export type { SplitPreview, SplitResult, SplitSelection };

export async function previewSplit(
  workspaceId: number,
  selection: SplitSelection,
): Promise<SplitPreview> {
  return previewSplitRepo(requireV3Database(), String(workspaceId), selection);
}

/** Apply the split in one transaction: new workspace, move rows, then revoke the other members. */
export async function applySplit(
  workspaceId: number,
  selection: SplitSelection,
  name: string,
  actor: string,
): Promise<SplitResult> {
  return applySplitRepo(requireV3Database(), String(workspaceId), selection, name, actor);
}
