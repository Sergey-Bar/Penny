import "server-only";

import { getDb } from "@/server/db";
import { getGlobalSetting } from "@/server/db/queries/settings";
import {
  ONBOARDING_STEPS,
  OPTIONAL_ONBOARDING_STEPS,
  isOnboardingStep,
  nextOnboardingStep,
  type OnboardingStep,
  type OnboardingStepStatus,
} from "@/lib/onboarding";

const LEGACY_KEY = "onboarding_step";
const EVENT_RETENTION_DAYS = 90;

export interface OnboardingProgress {
  workspaceId: number;
  version: number;
  currentStep: OnboardingStep;
  statuses: Partial<Record<OnboardingStep, OnboardingStepStatus>>;
  answers: Record<string, unknown>;
  completedAt: string | null;
  skippedAt: string | null;
}

interface Row {
  workspace_id: number;
  version: number;
  current_step: string;
  step_statuses: string;
  answers: string;
  completed_at: string | null;
  skipped_at: string | null;
}

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function decode(row: Row): OnboardingProgress {
  return {
    workspaceId: row.workspace_id,
    version: row.version,
    currentStep: isOnboardingStep(row.current_step) ? row.current_step : "welcome",
    statuses: parseJson(row.step_statuses, {}),
    answers: parseJson(row.answers, {}),
    completedAt: row.completed_at,
    skippedAt: row.skipped_at,
  };
}

const NEW_IN_V2: readonly OnboardingStep[] = ["review", "lock", "backup", "remote", "investments"];

/** Which new steps an old flow had actually reached (new protective steps were not in v1.1.3). */
const LEGACY_DONE: Record<string, readonly OnboardingStep[]> = {
  welcome: [],
  profile: ["welcome"],
  connect: ["welcome", "profile"],
  target: ["welcome", "profile", "connect"],
  budgets: ["welcome", "profile", "connect"],
  ai: ["welcome", "profile", "connect", "target"],
  tour: ["welcome", "profile", "connect", "target", "ai", "done"],
  done: ["welcome", "profile", "connect", "target", "ai", "done"],
  complete: ["welcome", "profile", "connect", "target", "ai", "done"],
};

function legacyStatuses(
  workspaceId: number,
): Pick<OnboardingProgress, "currentStep" | "statuses" | "completedAt"> {
  const legacy = getGlobalSetting(LEGACY_KEY) ?? "";
  const statuses: Partial<Record<OnboardingStep, OnboardingStepStatus>> = {};
  // A workspace that already has money in it never gets pushed into first-run onboarding.
  const hasData =
    !(legacy in LEGACY_DONE) &&
    (
      getDb()
        .prepare(
          "SELECT EXISTS(SELECT 1 FROM bank_credentials WHERE workspace_id = ?) OR EXISTS(SELECT 1 FROM transactions WHERE workspace_id = ?) AS has",
        )
        .get(workspaceId, workspaceId) as { has: number }
    ).has;

  if (legacy in LEGACY_DONE || hasData) {
    const done = legacy in LEGACY_DONE ? LEGACY_DONE[legacy] : LEGACY_DONE.complete;
    for (const step of done) statuses[step] = "done";
    // The protective/depth steps did not exist in the old flow. Mark them skipped, not done, so
    // the Ready/checklist can honestly say they are still available instead of claiming them.
    for (const step of NEW_IN_V2) statuses[step] = "skipped";
    const mapped =
      legacy === "budgets"
        ? "target"
        : legacy === "tour" || legacy === "done" || legacy === "complete" || hasData
          ? "done"
          : legacy;
    if (isOnboardingStep(mapped) && mapped !== "done") statuses[mapped] = "active";
    return {
      currentStep: isOnboardingStep(mapped) ? mapped : "done",
      statuses,
      completedAt:
        mapped === "done" || legacy === "complete" || hasData ? new Date().toISOString() : null,
    };
  }

  statuses.welcome = "active";
  return { currentStep: "welcome", statuses, completedAt: null };
}

export function getOnboardingProgress(workspaceId: number): OnboardingProgress {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM onboarding_progress WHERE workspace_id = ?")
    .get(workspaceId) as Row | undefined;
  if (row) return decode(row);

  const legacy = legacyStatuses(workspaceId);
  // The new row and removal of the global key are one transaction: a crash cannot leave the key
  // behind to steer a second workspace later. Another process may win the insert; in that case this
  // process still removes the key it just consumed and reads the winner's row.
  db.transaction(() => {
    db.prepare(
      `INSERT INTO onboarding_progress
         (workspace_id, current_step, step_statuses, answers, completed_at)
       VALUES (?, ?, ?, '{}', ?)
       ON CONFLICT(workspace_id) DO NOTHING`,
    ).run(workspaceId, legacy.currentStep, JSON.stringify(legacy.statuses), legacy.completedAt);
    db.prepare("DELETE FROM settings WHERE key = ?").run(LEGACY_KEY);
  })();
  return getOnboardingProgress(workspaceId);
}

export function setOnboardingStep(
  workspaceId: number,
  step: OnboardingStep | "complete",
  status: OnboardingStepStatus = "active",
  answers?: Record<string, unknown>,
): OnboardingProgress {
  const db = getDb();
  const progress = getOnboardingProgress(workspaceId);
  const statuses = { ...progress.statuses };
  const mergedAnswers = answers ? { ...progress.answers, ...answers } : progress.answers;

  if (step === "complete") {
    for (const s of ONBOARDING_STEPS) statuses[s] = statuses[s] === "skipped" ? "skipped" : "done";
    db.prepare(
      `UPDATE onboarding_progress SET current_step = 'done', step_statuses = ?, answers = ?,
         updated_at = datetime('now'), completed_at = COALESCE(completed_at, datetime('now'))
       WHERE workspace_id = ?`,
    ).run(JSON.stringify(statuses), JSON.stringify(mergedAnswers), workspaceId);
    recordOnboardingEvent(workspaceId, "done", "complete");
    return getOnboardingProgress(workspaceId);
  }

  statuses[step] = status;
  let current: OnboardingStep = progress.currentStep;
  if (status === "done" || status === "skipped") {
    if (step === "done") current = "done";
    else current = nextOnboardingStep(step);
  } else {
    current = step;
  }
  const allFinished = ONBOARDING_STEPS.every(
    (s) => statuses[s] === "done" || statuses[s] === "skipped",
  );
  db.prepare(
    `UPDATE onboarding_progress SET current_step = ?, step_statuses = ?, answers = ?,
       updated_at = datetime('now'),
       skipped_at = CASE WHEN ? = 'skipped' THEN datetime('now') ELSE skipped_at END,
       completed_at = CASE WHEN ? THEN COALESCE(completed_at, datetime('now')) ELSE completed_at END
     WHERE workspace_id = ?`,
  ).run(
    current,
    JSON.stringify(statuses),
    JSON.stringify(mergedAnswers),
    status,
    allFinished ? 1 : 0,
    workspaceId,
  );
  recordOnboardingEvent(
    workspaceId,
    step,
    status === "skipped" ? "skip" : status === "active" ? "enter" : "complete",
  );
  return getOnboardingProgress(workspaceId);
}

function recordOnboardingEvent(
  workspaceId: number,
  step: string,
  event: "enter" | "complete" | "skip" | "leave",
  durationMs?: number,
): void {
  const db = getDb();
  db.prepare(
    "INSERT INTO onboarding_events (workspace_id, step, event, duration_ms) VALUES (?, ?, ?, ?)",
  ).run(workspaceId, step, event, durationMs ?? null);
  db.prepare(
    `DELETE FROM onboarding_events WHERE created_at < datetime('now', '-${EVENT_RETENTION_DAYS} days')`,
  ).run();
}

export function onboardingChecklist(workspaceId: number): {
  step: OnboardingStep;
  status: OnboardingStepStatus;
}[] {
  const progress = getOnboardingProgress(workspaceId);
  return OPTIONAL_ONBOARDING_STEPS.map((step) => ({
    step,
    status: progress.statuses[step] ?? "pending",
  })).filter((item) => item.status !== "done");
}

export function resetOnboarding(workspaceId: number): OnboardingProgress {
  getDb()
    .prepare(
      `INSERT INTO onboarding_progress
         (workspace_id, current_step, step_statuses, answers, completed_at, skipped_at, updated_at)
       VALUES (?, 'welcome', '{"welcome":"active"}', '{}', NULL, NULL, datetime('now'))
       ON CONFLICT(workspace_id) DO UPDATE SET
         current_step = 'welcome',
         step_statuses = '{"welcome":"active"}',
         answers = '{}',
         completed_at = NULL,
         skipped_at = NULL,
         updated_at = datetime('now')`,
    )
    .run(workspaceId);
  recordOnboardingEvent(workspaceId, "welcome", "enter");
  return getOnboardingProgress(workspaceId);
}
