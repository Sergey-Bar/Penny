import {
  LEGACY_ONBOARDING_STEP_MAP,
  ONBOARDING_STEPS,
  OPTIONAL_ONBOARDING_STEPS,
  isOnboardingStep,
  nextOnboardingStep,
  normalizeOnboardingStep,
  type OnboardingStep,
  type OnboardingStepStatus,
} from "@penny/core/onboarding";
import { withWorkspace, type SqlClient } from "../client";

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
  workspace_id: string;
  version: number;
  current_step: string;
  step_statuses: string;
  answers: string;
  completed_at: string | null;
  skipped_at: string | null;
}

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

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
    workspaceId: toNumber(row.workspace_id),
    version: row.version,
    currentStep,
    statuses: normalizeStatuses(parseJson(row.step_statuses, {}), completed),
    answers: parseJson(row.answers, {}),
    completedAt: row.completed_at,
    skippedAt: row.skipped_at,
  };
}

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
  legacy: string,
  hasData: boolean,
): Pick<OnboardingProgress, "currentStep" | "statuses" | "completedAt"> {
  const statuses: Partial<Record<OnboardingStep, OnboardingStepStatus>> = {};
  if (Object.hasOwn(LEGACY_DONE, legacy) || hasData) {
    const done = Object.hasOwn(LEGACY_DONE, legacy) ? LEGACY_DONE[legacy] : LEGACY_DONE.complete;
    for (const step of done) statuses[step] = "done";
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

async function readProgress(tx: SqlClient, workspaceId: string): Promise<OnboardingProgress> {
  const row = await tx.get<Row>(
    `SELECT workspace_id::text AS workspace_id, version, current_step, step_statuses, answers,
            to_char(completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS completed_at,
            to_char(skipped_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS skipped_at
       FROM onboarding_progress WHERE workspace_id = $1`,
    [workspaceId],
  );
  if (row) {
    const progress = decode(row);
    const storedStatuses = parseJson<Record<string, unknown>>(row.step_statuses, {});
    const needsRewrite =
      row.version < PROGRESS_VERSION ||
      row.current_step !== progress.currentStep ||
      JSON.stringify(storedStatuses) !== JSON.stringify(progress.statuses);
    if (needsRewrite) {
      await tx.query(
        `UPDATE onboarding_progress SET version = $1, current_step = $2, step_statuses = $3,
           updated_at = now() WHERE workspace_id = $4`,
        [PROGRESS_VERSION, progress.currentStep, JSON.stringify(progress.statuses), workspaceId],
      );
      return { ...progress, version: PROGRESS_VERSION };
    }
    return progress;
  }

  const global = await tx.get<{ value: string }>("SELECT value FROM settings WHERE key = $1", [
    LEGACY_KEY,
  ]);
  const legacy = global?.value ?? "";
  const hasData = Boolean(
    (
      await tx.get<{ has: boolean }>(
        `SELECT (EXISTS(SELECT 1 FROM bank_credentials WHERE workspace_id = $1)
              OR EXISTS(SELECT 1 FROM transactions WHERE workspace_id = $1)) AS has`,
        [workspaceId],
      )
    )?.has,
  );
  const legacyProgress = hasData ? legacyStatuses("complete", true) : legacyStatuses(legacy, false);
  await tx.query(
    `INSERT INTO onboarding_progress
       (workspace_id, version, current_step, step_statuses, answers, completed_at)
     VALUES ($1, $2, $3, $4, '{}', $5::timestamptz)
     ON CONFLICT (workspace_id) DO NOTHING`,
    [
      workspaceId,
      PROGRESS_VERSION,
      legacyProgress.currentStep,
      JSON.stringify(legacyProgress.statuses),
      legacyProgress.completedAt,
    ],
  );
  await tx.query("DELETE FROM settings WHERE key = $1", [LEGACY_KEY]);
  const inserted = await tx.get<Row>(
    `SELECT workspace_id::text AS workspace_id, version, current_step, step_statuses, answers,
            to_char(completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS completed_at,
            to_char(skipped_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS skipped_at
       FROM onboarding_progress WHERE workspace_id = $1`,
    [workspaceId],
  );
  return inserted
    ? decode(inserted)
    : {
        workspaceId: toNumber(workspaceId),
        version: PROGRESS_VERSION,
        currentStep: legacyProgress.currentStep,
        statuses: legacyProgress.statuses,
        answers: {},
        completedAt: legacyProgress.completedAt,
        skippedAt: null,
      };
}

export async function getOnboardingProgress(
  client: SqlClient,
  workspaceId: string,
): Promise<OnboardingProgress> {
  return withWorkspace(client, workspaceId, (tx) => readProgress(tx, workspaceId));
}

async function recordEvent(
  tx: SqlClient,
  workspaceId: string,
  step: string,
  event: "enter" | "complete" | "skip" | "leave",
  durationMs?: number,
): Promise<void> {
  await tx.query(
    "INSERT INTO onboarding_events (workspace_id, step, event, duration_ms) VALUES ($1, $2, $3, $4)",
    [workspaceId, step, event, durationMs ?? null],
  );
  await tx.query(
    `DELETE FROM onboarding_events WHERE created_at < now() - ($1::text || ' days')::interval`,
    [String(EVENT_RETENTION_DAYS)],
  );
}

export async function setOnboardingStep(
  client: SqlClient,
  workspaceId: string,
  step: OnboardingStep | "complete",
  status: OnboardingStepStatus = "active",
  answers?: Record<string, unknown>,
): Promise<OnboardingProgress> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const progress = await readProgress(tx, workspaceId);
    const statuses = { ...progress.statuses };
    const mergedAnswers = answers ? { ...progress.answers, ...answers } : progress.answers;

    if (step === "complete") {
      for (const s of ONBOARDING_STEPS)
        statuses[s] = statuses[s] === "skipped" ? "skipped" : "done";
      await tx.query(
        `UPDATE onboarding_progress SET current_step = 'done', step_statuses = $1, answers = $2,
           updated_at = now(), completed_at = COALESCE(completed_at, now())
         WHERE workspace_id = $3`,
        [JSON.stringify(statuses), JSON.stringify(mergedAnswers), workspaceId],
      );
      await recordEvent(tx, workspaceId, "done", "complete");
      await tx.query(
        `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
         VALUES ($1, 'user', 'onboarding.step.update', 'onboarding', 'done', $2, $3)`,
        [workspaceId, JSON.stringify(progress), JSON.stringify(statuses)],
      );
      return readProgress(tx, workspaceId);
    }

    statuses[step] = status;
    const nextCurrent: OnboardingStep =
      status === "done" && step === "done"
        ? "done"
        : status === "done" || status === "skipped"
          ? nextOnboardingStep(step)
          : step;
    const allFinished = ONBOARDING_STEPS.every(
      (s) => statuses[s] === "done" || statuses[s] === "skipped",
    );
    await tx.query(
      `UPDATE onboarding_progress SET current_step = $1, step_statuses = $2, answers = $3,
         updated_at = now(),
         skipped_at = CASE WHEN $4 = 'skipped' THEN now() ELSE skipped_at END,
         completed_at = CASE WHEN $5 THEN COALESCE(completed_at, now()) ELSE completed_at END
       WHERE workspace_id = $6`,
      [
        nextCurrent,
        JSON.stringify(statuses),
        JSON.stringify(mergedAnswers),
        status,
        allFinished,
        workspaceId,
      ],
    );
    await recordEvent(
      tx,
      workspaceId,
      step,
      status === "skipped" ? "skip" : status === "active" ? "enter" : "complete",
    );
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, 'user', 'onboarding.step.update', 'onboarding', $2, $3, $4)`,
      [
        workspaceId,
        step,
        JSON.stringify(progress.statuses),
        JSON.stringify({ status, currentStep: nextCurrent, statuses }),
      ],
    );
    return readProgress(tx, workspaceId);
  });
}

export async function onboardingChecklist(
  client: SqlClient,
  workspaceId: string,
): Promise<{ step: OnboardingStep; status: OnboardingStepStatus }[]> {
  const progress = await getOnboardingProgress(client, workspaceId);
  return OPTIONAL_ONBOARDING_STEPS.map((step) => ({
    step,
    status: progress.statuses[step] ?? "pending",
  })).filter((item) => item.status !== "done");
}

export async function resetOnboarding(
  client: SqlClient,
  workspaceId: string,
): Promise<OnboardingProgress> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await readProgress(tx, workspaceId);
    await tx.query(
      `INSERT INTO onboarding_progress
         (workspace_id, version, current_step, step_statuses, answers, completed_at, skipped_at, updated_at)
       VALUES ($1, $2, 'welcome', '{"welcome":"active"}', '{}', NULL, NULL, now())
       ON CONFLICT (workspace_id) DO UPDATE SET
         version = $2,
         current_step = 'welcome',
         step_statuses = '{"welcome":"active"}',
         answers = '{}',
         completed_at = NULL,
         skipped_at = NULL,
         updated_at = now()`,
      [workspaceId, PROGRESS_VERSION],
    );
    await recordEvent(tx, workspaceId, "welcome", "enter");
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, 'user', 'onboarding.reset', 'onboarding', 'progress', $2, $3)`,
      [workspaceId, JSON.stringify(before), JSON.stringify({ currentStep: "welcome" })],
    );
    return readProgress(tx, workspaceId);
  });
}

export async function isOnboardingV2Enabled(
  client: SqlClient,
  workspaceId: string,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = 'flag_onboarding_v2'",
      [workspaceId],
    );
    if (row?.value === "true") return true;
    if (row?.value === "false") return false;
    const env = process.env.PENNY_ONBOARDING_V2;
    return env === undefined || env === "" ? true : env === "1" || env === "true";
  });
}

/** Resume step or null when done/skipped/not needed. */
export async function onboardingStep(
  client: SqlClient,
  workspaceId: string,
): Promise<OnboardingStep | null> {
  const enabled = await isOnboardingV2Enabled(client, workspaceId);
  if (enabled) {
    const progress = await getOnboardingProgress(client, workspaceId);
    if (progress.completedAt || progress.currentStep === "done") return null;
    return progress.currentStep;
  }
  return withWorkspace(client, workspaceId, async (tx) => {
    const stored = await tx.get<{ value: string }>("SELECT value FROM settings WHERE key = $1", [
      LEGACY_KEY,
    ]);
    if (stored?.value === "complete") return null;
    const normalized = normalizeOnboardingStep(stored?.value);
    if (normalized) return normalized;
    const has = await tx.get<{ has: boolean }>(
      `SELECT (EXISTS(SELECT 1 FROM bank_credentials WHERE workspace_id = $1)
            OR EXISTS(SELECT 1 FROM transactions WHERE workspace_id = $1)) AS has`,
      [workspaceId],
    );
    return has?.has ? null : "welcome";
  });
}

export interface SetupStatus {
  isConfigured: boolean;
  hasBankCredentials: boolean;
  hasAIProvider: boolean;
}

export async function getSetupStatus(client: SqlClient, workspaceId: string): Promise<SetupStatus> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const bank = await tx.get<{ has: boolean }>(
      "SELECT EXISTS(SELECT 1 FROM bank_credentials WHERE workspace_id = $1) AS has",
      [workspaceId],
    );
    const ai = await tx.get<{ value: string }>(
      "SELECT value FROM settings WHERE key = 'ai_provider'",
    );
    const hasBank = Boolean(bank?.has);
    return {
      isConfigured: hasBank,
      hasBankCredentials: hasBank,
      hasAIProvider: ai?.value != null && ai.value !== "none",
    };
  });
}

async function writeSetting(
  tx: SqlClient,
  table: "settings" | "workspace_settings",
  workspaceId: string,
  key: string,
  value: string,
): Promise<void> {
  if (table === "settings") {
    await tx.query(
      `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [key, value],
    );
  } else {
    await tx.query(
      `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (workspace_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [workspaceId, key, value],
    );
  }
}

export interface RecommendedSetupInput {
  plan: {
    allocation?: { equity: number; bonds: number; cash: number };
    emergencyMonths?: number;
    retirementAge?: number;
    monthStartDay?: number;
  };
  settings: {
    paydayDay?: number;
    monthsToSync?: number;
    autoSyncEnabled?: boolean;
    autoSyncTime?: string;
    billReminderDays?: number;
    notifyQuietEnabled?: boolean;
    notifyQuietStart?: string;
    notifyQuietEnd?: string;
    notifyDigest?: boolean;
    notifyDesktop?: boolean;
    monthlyTarget?: number | null;
    recommendedSetupVersion: number;
  };
}

export async function applyRecommendedSetup(
  client: SqlClient,
  workspaceId: string,
  input: RecommendedSetupInput,
): Promise<{ planRaw: string; plan: Record<string, unknown> }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const existing = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = 'financial_plan'",
      [workspaceId],
    );
    let plan: Record<string, unknown> = {};
    try {
      plan = existing ? (JSON.parse(existing.value) as Record<string, unknown>) : {};
    } catch {
      plan = {};
    }
    const nextPlan = { ...plan, ...input.plan };
    const planRaw = JSON.stringify(nextPlan);
    await writeSetting(tx, "workspace_settings", workspaceId, "financial_plan", planRaw);

    const s = input.settings;
    if (s.paydayDay !== undefined)
      await writeSetting(tx, "workspace_settings", workspaceId, "payday_day", String(s.paydayDay));
    if (s.monthsToSync !== undefined)
      await writeSetting(
        tx,
        "workspace_settings",
        workspaceId,
        "months_to_sync",
        String(s.monthsToSync),
      );
    if (s.autoSyncEnabled !== undefined)
      await writeSetting(tx, "settings", "", "auto_sync_enabled", String(s.autoSyncEnabled));
    if (s.autoSyncTime !== undefined)
      await writeSetting(tx, "settings", "", "auto_sync_time", s.autoSyncTime);
    if (s.billReminderDays !== undefined)
      await writeSetting(
        tx,
        "workspace_settings",
        workspaceId,
        "bill_reminder_days",
        String(s.billReminderDays),
      );
    if (s.notifyQuietEnabled !== undefined)
      await writeSetting(
        tx,
        "workspace_settings",
        workspaceId,
        "notify_quiet_enabled",
        String(s.notifyQuietEnabled),
      );
    if (s.notifyQuietStart !== undefined)
      await writeSetting(
        tx,
        "workspace_settings",
        workspaceId,
        "notify_quiet_start",
        s.notifyQuietStart,
      );
    if (s.notifyQuietEnd !== undefined)
      await writeSetting(
        tx,
        "workspace_settings",
        workspaceId,
        "notify_quiet_end",
        s.notifyQuietEnd,
      );
    if (s.notifyDigest !== undefined)
      await writeSetting(
        tx,
        "workspace_settings",
        workspaceId,
        "notify_digest",
        String(s.notifyDigest),
      );
    if (s.notifyDesktop !== undefined)
      await writeSetting(
        tx,
        "workspace_settings",
        workspaceId,
        "notify_desktop",
        String(s.notifyDesktop),
      );
    if (s.monthlyTarget !== undefined) {
      if (s.monthlyTarget == null || s.monthlyTarget <= 0) {
        await tx.query(
          "DELETE FROM workspace_settings WHERE workspace_id = $1 AND key = 'monthly_target'",
          [workspaceId],
        );
      } else {
        await writeSetting(
          tx,
          "workspace_settings",
          workspaceId,
          "monthly_target",
          String(Math.round(s.monthlyTarget)),
        );
      }
    }
    await writeSetting(
      tx,
      "workspace_settings",
      workspaceId,
      "recommended_setup_version",
      String(s.recommendedSetupVersion),
    );
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, 'user', 'setup.recommended.apply', 'setup', 'recommended', $2, $3)`,
      [
        workspaceId,
        JSON.stringify({ plan, settings: existing ? undefined : null }),
        JSON.stringify({ plan: nextPlan, settings: s }),
      ],
    );
    return { planRaw, plan: nextPlan };
  });
}
