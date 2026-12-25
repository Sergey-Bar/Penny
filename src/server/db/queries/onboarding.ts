import "server-only";

import { getDb } from "@/server/db";
import { getGlobalSetting } from "@/server/db/queries/settings";
import {
  LEGACY_ONBOARDING_STEP_MAP,
  ONBOARDING_STEPS,
  OPTIONAL_ONBOARDING_STEPS,
  isOnboardingStep,
  nextOnboardingStep,
  normalizeOnboardingStep,
  type OnboardingStep,
  type OnboardingStepStatus,
} from "@/lib/onboarding";

const LEGACY_KEY = "onboarding_step";
const EVENT_RETENTION_DAYS = 90;
const PROGRESS_VERSION = 2;

const STATUSES: readonly OnboardingStepStatus[] = ["pending", "active", "done", "skipped"];
const STATUS_RANK: Record<OnboardingStepStatus, number> = {
  pending: 0,
  skipped: 1,
  active: 2,
  done: 3,
};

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

function strongest(
  current: OnboardingStepStatus | undefined,
  next: OnboardingStepStatus,
): OnboardingStepStatus {
  if (!current) return next;
  return STATUS_RANK[next] > STATUS_RANK[current] ? next : current;
}

/** Old v1 statuses (target, lock, ai…) folded into the eight new steps. */
function normalizeStatuses(
  raw: Record<string, unknown>,
  completed: boolean,
): Partial<Record<OnboardingStep, OnboardingStepStatus>> {
  const statuses: Partial<Record<OnboardingStep, OnboardingStepStatus>> = {};
  const protectLegacy: Partial<Record<string, OnboardingStepStatus>> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!STATUSES.includes(value as OnboardingStepStatus)) continue;
    const status = value as OnboardingStepStatus;
    if (isOnboardingStep(key)) {
      statuses[key] = strongest(statuses[key], status);
      continue;
    }
    const mapped = LEGACY_ONBOARDING_STEP_MAP[key];
    if (!mapped) continue;
    if (mapped === "protect") protectLegacy[key] = status;
    statuses[mapped] = strongest(statuses[mapped], status);
  }
  if (Object.keys(protectLegacy).length > 0) {
    // The old protective steps were separate. Claim "done" only when all three really finished;
    // otherwise leave the combined Protect screen available so backup/phone are not silently claimed.
    const allDone = ["lock", "backup", "remote"].every((key) => protectLegacy[key] === "done");
    statuses.protect = allDone ? "done" : "active";
  }
  if (!completed && !statuses.household) statuses.household = "skipped";
  return statuses;
}

function decode(row: Row): OnboardingProgress {
  const completed = !!row.completed_at || row.current_step === "done";
  const currentStep =
    normalizeOnboardingStep(row.current_step, completed) ?? (completed ? "done" : "welcome");
  return {
    workspaceId: row.workspace_id,
    version: row.version,
    currentStep,
    statuses: normalizeStatuses(parseJson(row.step_statuses, {}), completed),
    answers: parseJson(row.answers, {}),
    completedAt: row.completed_at,
    skippedAt: row.skipped_at,
  };
}

/** Which new steps an old flow had actually reached (new steps were not in v1.1.3). */
const LEGACY_DONE: Record<string, readonly OnboardingStep[]> = {
  welcome: [],
  profile: ["welcome"],
  connect: ["welcome", "profile"],
  target: ["welcome", "profile", "connect"],
  budgets: ["welcome", "profile", "connect"],
  ai: ["welcome", "profile", "connect"],
  tour: ["welcome", "profile", "connect"],
  done: ["welcome", "profile", "connect"],
  complete: ["welcome", "profile", "connect"],
};

function legacyStatuses(
  workspaceId: number,
): Pick<OnboardingProgress, "currentStep" | "statuses" | "completedAt"> {
  const legacy = getGlobalSetting(LEGACY_KEY) ?? "";
  const hasLegacy = Object.hasOwn(LEGACY_DONE, legacy);
  const statuses: Partial<Record<OnboardingStep, OnboardingStepStatus>> = {};
  // A workspace that already has money in it never gets pushed into first-run onboarding.
  const hasData =
    !hasLegacy &&
    Boolean(
      (
        getDb()
          .prepare(
            "SELECT EXISTS(SELECT 1 FROM bank_credentials WHERE workspace_id = ?) OR EXISTS(SELECT 1 FROM transactions WHERE workspace_id = ?) AS has",
          )
          .get(workspaceId, workspaceId) as { has: number }
      ).has,
    );

  if (hasLegacy || hasData) {
    const done = hasLegacy ? LEGACY_DONE[legacy] : LEGACY_DONE.complete;
    for (const step of done) statuses[step] = "done";
    // New steps did not exist in the old flow: never claim them as done. Skipped keeps them in
    // the Home checklist without trapping the person in setup.
    statuses.household = "skipped";
    statuses.review = "skipped";
    statuses.essentials = "skipped";
    statuses.protect = "skipped";

    const completed = legacy === "tour" || legacy === "done" || legacy === "complete" || hasData;
    const mapped = normalizeOnboardingStep(legacy, completed) ?? (completed ? "done" : "welcome");
    if (mapped === "done") statuses.done = "done";
    else statuses[mapped] = "active";

    return {
      currentStep: mapped,
      statuses,
      completedAt: completed ? new Date().toISOString() : null,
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
  if (row) {
    const progress = decode(row);
    const storedStatuses = parseJson<Record<string, unknown>>(row.step_statuses, {});
    // Rows written by 1.2.0 already say version 2 but still contain v1 step keys; persist the
    // normalized shape on the first read instead of re-normalizing it forever.
    const needsRewrite =
      row.version < PROGRESS_VERSION ||
      row.current_step !== progress.currentStep ||
      JSON.stringify(storedStatuses) !== JSON.stringify(progress.statuses);
    if (needsRewrite) {
      db.prepare(
        `UPDATE onboarding_progress SET version = ?, current_step = ?, step_statuses = ?,
           updated_at = datetime('now') WHERE workspace_id = ?`,
      ).run(PROGRESS_VERSION, progress.currentStep, JSON.stringify(progress.statuses), workspaceId);
      return { ...progress, version: PROGRESS_VERSION };
    }
    return progress;
  }

  const legacy = legacyStatuses(workspaceId);
  // The new row and removal of the global key are one transaction: a crash cannot leave the key
  // behind to steer a second workspace later. Another process may win the insert; in that case this
  // process still removes the key it just consumed and reads the winner's row.
  db.transaction(() => {
    db.prepare(
      `INSERT INTO onboarding_progress
         (workspace_id, version, current_step, step_statuses, answers, completed_at)
       VALUES (?, ?, ?, ?, '{}', ?)
       ON CONFLICT(workspace_id) DO NOTHING`,
    ).run(
      workspaceId,
      PROGRESS_VERSION,
      legacy.currentStep,
      JSON.stringify(legacy.statuses),
      legacy.completedAt,
    );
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
         (workspace_id, version, current_step, step_statuses, answers, completed_at, skipped_at, updated_at)
       VALUES (?, ?, 'welcome', '{"welcome":"active"}', '{}', NULL, NULL, datetime('now'))
       ON CONFLICT(workspace_id) DO UPDATE SET
         version = ?,
         current_step = 'welcome',
         step_statuses = '{"welcome":"active"}',
         answers = '{}',
         completed_at = NULL,
         skipped_at = NULL,
         updated_at = datetime('now')`,
    )
    .run(workspaceId, PROGRESS_VERSION, PROGRESS_VERSION);
  recordOnboardingEvent(workspaceId, "welcome", "enter");
  return getOnboardingProgress(workspaceId);
}
