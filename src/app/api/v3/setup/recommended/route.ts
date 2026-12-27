import { applyRecommendedSetup, getAppSettings, type AppSettingsRecord } from "@penny/db";
import {
  clampPayday,
  DEFAULT_RISK_PROFILE,
  isRiskProfile,
  parseRecommendedOptions,
  RECOMMENDED_AUTO_SYNC_TIME,
  RECOMMENDED_BILL_REMINDER_DAYS,
  RECOMMENDED_MONTHS_TO_SYNC,
  RECOMMENDED_QUIET_END,
  RECOMMENDED_QUIET_START,
  RECOMMENDED_RETIREMENT_AGE,
  RECOMMENDED_VERSION,
  riskPreset,
  type RiskProfile,
} from "@penny/core/recommended-setup";
import { parsePlan } from "@/lib/plan";
import { normalizeBudgetSchedule } from "@/lib/finance-period";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { finiteNumber } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

const bad = (error: string) => new ApiError(error, 400, "bad_request");

/** Applies the same professional preset onboarding offers, group by group. */
export const POST = defineRoute({
  route: "v3/setup/recommended",
  method: "POST",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = body as {
      riskProfile?: unknown;
      paydayDay?: unknown;
      monthlyTarget?: unknown;
      options?: unknown;
      budgetSchedule?: unknown;
    } | null;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw bad("invalid body");

    const risk: RiskProfile = isRiskProfile(raw.riskProfile)
      ? raw.riskProfile
      : DEFAULT_RISK_PROFILE;
    const options = parseRecommendedOptions(raw.options);
    const preset = riskPreset(risk);
    const current = await getAppSettings(client, workspace.workspaceId);
    const hasPayday = raw.paydayDay !== undefined && raw.paydayDay !== null;
    const payday = clampPayday(hasPayday ? raw.paydayDay : current.paydayDay);

    let monthlyTarget: number | null | undefined;
    if (raw.monthlyTarget !== undefined) {
      if (raw.monthlyTarget === null || raw.monthlyTarget === "") monthlyTarget = null;
      else {
        const n = finiteNumber(raw.monthlyTarget);
        if (n == null || n < 0) throw bad("monthlyTarget must be a positive amount");
        monthlyTarget = n > 0 ? Math.round(n) : null;
      }
    }

    const plan: {
      allocation?: { equity: number; bonds: number; cash: number };
      emergencyMonths?: number;
      retirementAge?: number;
      monthStartDay?: number;
      budgetSchedule?: ReturnType<typeof normalizeBudgetSchedule>;
    } = {};
    if (options.allocation) plan.allocation = { ...preset.allocation };
    if (options.emergencyFund) plan.emergencyMonths = preset.emergencyMonths;
    if (options.retirement) plan.retirementAge = RECOMMENDED_RETIREMENT_AGE;
    const schedule =
      raw.budgetSchedule != null ? normalizeBudgetSchedule(raw.budgetSchedule, payday) : null;
    if (schedule) plan.budgetSchedule = schedule;
    if (schedule || options.moneyMonth || hasPayday) {
      plan.monthStartDay = schedule ? schedule.anchorDay : payday;
      if (!schedule)
        plan.budgetSchedule = normalizeBudgetSchedule(
          { kind: "monthly", anchorDay: payday, weekStart: 0 },
          payday,
        );
    }

    const settingsPatch: {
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
    } = { recommendedSetupVersion: RECOMMENDED_VERSION };
    if (options.moneyMonth || hasPayday || schedule)
      settingsPatch.paydayDay = plan.budgetSchedule?.anchorDay ?? payday;
    if (options.sync) {
      settingsPatch.monthsToSync = RECOMMENDED_MONTHS_TO_SYNC;
      settingsPatch.autoSyncEnabled = true;
      settingsPatch.autoSyncTime = RECOMMENDED_AUTO_SYNC_TIME;
    }
    if (options.reminders) {
      settingsPatch.billReminderDays = RECOMMENDED_BILL_REMINDER_DAYS;
      settingsPatch.notifyQuietEnabled = true;
      settingsPatch.notifyQuietStart = RECOMMENDED_QUIET_START;
      settingsPatch.notifyQuietEnd = RECOMMENDED_QUIET_END;
      settingsPatch.notifyDigest = true;
      settingsPatch.notifyDesktop = true;
    }
    if (monthlyTarget !== undefined) settingsPatch.monthlyTarget = monthlyTarget;

    const applied = await applyRecommendedSetup(client, workspace.workspaceId, {
      plan,
      settings: settingsPatch,
    });
    const settings: AppSettingsRecord = await getAppSettings(client, workspace.workspaceId);
    // The financial plan and settings row must never disagree about the month's first day.
    if (
      (options.moneyMonth || hasPayday || schedule) &&
      plan.monthStartDay !== settings.paydayDay
    ) {
      await applyRecommendedSetup(client, workspace.workspaceId, {
        plan: { monthStartDay: settings.paydayDay },
        settings: { recommendedSetupVersion: RECOMMENDED_VERSION },
      });
    }
    return {
      success: true,
      version: RECOMMENDED_VERSION,
      riskProfile: risk,
      options,
      plan: parsePlan(JSON.parse(applied.planRaw)),
      settings,
    };
  },
});
