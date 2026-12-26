import "server-only";

import {
  applyAutomaticGoalRules,
  applyMerchantRulesToSyncRun,
  applyRulesToSyncRun,
  countExcludedMerchantMatches,
  enqueueChildJob,
  getAppSettings,
  getUncategorizedIdsByKind,
  insertShadowAudit,
  isAiProviderConfigured,
  markImportSyncPostProcessing,
  reconcileImportFlows,
  type SqlClient,
} from "@penny/db";
import { v3Database } from "@/server/v3/db";
import { logError } from "@/server/lib/log";
import { israelToday } from "@/server/lib/date-utils";
import { categorizeWorkspaceLocally } from "@/server/lib/import/save";

type PostProcessStep =
  "merchant-rules" | "rules" | "flow-pairing" | "local-categorization" | "goal-rules";

export interface PostProcessResult {
  stepsDone: PostProcessStep[];
  counts: Record<string, number>;
}

export interface PostProcessContext {
  workspaceId: number;
  syncRunId?: number | null;
  shadow: boolean;
  state: Record<string, unknown>;
  saveState: (patch: Record<string, unknown>) => void;
  emit: (event: string, data: Record<string, unknown>) => void;
}

/**
 * Durable post-processing shared by the sync job and the manual SSE route. Steps checkpoint in
 * `state.stepsDone`, so an interrupted job resumes where it stopped.
 */
export async function runPostProcess(context: PostProcessContext): Promise<PostProcessResult> {
  const { workspaceId, syncRunId, shadow, state, saveState, emit } = context;
  const db = v3Database();
  const done = new Set<string>(Array.isArray(state.stepsDone) ? (state.stepsDone as string[]) : []);
  const counts: Record<string, number> = {
    ...((state.counts as Record<string, number> | undefined) ?? {}),
  };
  if (!db) return { stepsDone: [...done] as PostProcessStep[], counts };
  const workspace = String(workspaceId);

  if (syncRunId != null && !shadow)
    await markImportSyncPostProcessing(db, workspace, syncRunId, "running");

  const finish = (step: PostProcessStep, value: number) => {
    done.add(step);
    counts[step] = value;
    saveState({ stepsDone: [...done], counts });
    emit("post-process-step", { step, done: true });
  };

  const begin = (step: PostProcessStep) => {
    if (done.has(step)) return false;
    emit("post-process-step", { step, done: false });
    return true;
  };

  try {
    if (begin("merchant-rules")) {
      const value =
        shadow || syncRunId == null
          ? syncRunId == null
            ? 0
            : await countExcludedMerchantMatches(db, workspace, syncRunId)
          : await applyMerchantRulesToSyncRun(db, workspace, syncRunId);
      finish("merchant-rules", value);
    }

    if (begin("rules")) {
      const value =
        shadow || syncRunId == null ? 0 : await applyRulesToSyncRun(db, workspace, syncRunId);
      finish("rules", value);
    }

    if (begin("flow-pairing")) {
      if (shadow) {
        // Counting candidates without writing would duplicate the pairing engine; shadow records
        // that the pass is deferred instead.
        finish("flow-pairing", 0);
      } else {
        const result = await reconcileImportFlows(db, workspace);
        finish("flow-pairing", result.transfersPaired + result.refundsLinked + result.loansLinked);
      }
    }

    if (begin("local-categorization")) {
      // In shadow, computing without writing would require a dry-run engine; the count of
      // unresolved rows is the useful observable instead.
      const value = shadow
        ? (await getUncategorizedIdsByKind(db, workspace, "expense")).length +
          (await getUncategorizedIdsByKind(db, workspace, "income")).length
        : await categorizeWorkspaceLocally(workspaceId, db);
      finish("local-categorization", value);
    }

    if (begin("goal-rules")) {
      if (!shadow) await applyAutomaticGoalRules(db, workspace);
      finish("goal-rules", 0);
    }

    if (!shadow) {
      if (syncRunId != null)
        await markImportSyncPostProcessing(db, workspace, syncRunId, "completed");
      await auditShadow(db, workspace, syncRunId, counts, false);
      await enqueueChildren(db, workspaceId, workspace);
    } else {
      await auditShadow(db, workspace, syncRunId, counts, true);
    }

    return { stepsDone: [...done] as PostProcessStep[], counts };
  } catch (error) {
    if (!shadow && syncRunId != null) {
      const code = (error as { code?: unknown } | null)?.code;
      await markImportSyncPostProcessing(
        db,
        workspace,
        syncRunId,
        "failed",
        typeof code === "string" ? code : "failed",
      );
    }
    throw error;
  }
}

async function auditShadow(
  db: SqlClient,
  workspace: string,
  syncRunId: number | null | undefined,
  counts: Record<string, number>,
  shadow: boolean,
): Promise<void> {
  if (!shadow) return;
  try {
    await insertShadowAudit(db, workspace, syncRunId, counts);
  } catch (error) {
    logError("sync/post-process-audit", error);
  }
}

async function enqueueChildren(
  db: SqlClient,
  workspaceId: number,
  workspace: string,
): Promise<void> {
  try {
    const unresolved =
      (await getUncategorizedIdsByKind(db, workspace, "expense")).length +
      (await getUncategorizedIdsByKind(db, workspace, "income")).length;
    if (unresolved > 0) {
      const settings = await getAppSettings(db, workspace);
      if (settings.aiProvider && (await isAiProviderConfigured(db, workspace))) {
        const bucket = new Date().toISOString().slice(0, 13);
        await enqueueChildJob(db, workspace, {
          type: "ai.categorize",
          idempotencyKey: `ai.categorize:${workspaceId}:${bucket}`,
          payload: { workspaceId },
          lane: "maintenance",
          priority: 50,
          maxAttempts: 5,
        });
      }
    }
    const asOf = israelToday();
    await enqueueChildJob(db, workspace, {
      type: "intelligence.refresh",
      idempotencyKey: `intelligence.refresh:${workspaceId}:${asOf}`,
      payload: { workspaceId, asOf },
      lane: "maintenance",
      priority: 60,
      maxAttempts: 3,
    });
  } catch (error) {
    // A child job is an optimization; post-processing itself already succeeded.
    logError("sync/post-process-children", error);
  }
}
