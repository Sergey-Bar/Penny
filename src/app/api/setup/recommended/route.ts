import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { getPlan, savePlan } from "@/server/db/queries/plan";
import { getAppSettings, updateAppSettings } from "@/server/db/queries/settings";
import { isDemoWorkspace } from "@/server/demo/workspace";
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
} from "@/lib/recommended-setup";
import type { AppSettings } from "@/lib/types";
import { normalizeBudgetSchedule } from "@/lib/finance-period";

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

/** Applies the same professional preset the onboarding offers, group by group. */
export const POST = handle("setup/recommended", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  if (isDemoWorkspace(workspaceId)) {
    return NextResponse.json(
      { error: "The demo workspace cannot change global settings" },
      { status: 403 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    riskProfile?: unknown;
    paydayDay?: unknown;
    monthlyTarget?: unknown;
    options?: unknown;
    budgetSchedule?: unknown;
  } | null;
  if (!body) return bad("invalid body");

  const risk: RiskProfile = isRiskProfile(body.riskProfile)
    ? body.riskProfile
    : DEFAULT_RISK_PROFILE;
  const options = parseRecommendedOptions(body.options);
  const preset = riskPreset(risk);
  const current = getAppSettings(workspaceId);
  const hasPayday = body.paydayDay !== undefined && body.paydayDay !== null;
  const payday = clampPayday(hasPayday ? body.paydayDay : current.paydayDay);

  let monthlyTarget: number | null | undefined;
  if (body.monthlyTarget !== undefined) {
    if (body.monthlyTarget === null || body.monthlyTarget === "") monthlyTarget = null;
    else {
      const n =
        typeof body.monthlyTarget === "number"
          ? body.monthlyTarget
          : typeof body.monthlyTarget === "string" && body.monthlyTarget.trim() !== ""
            ? Number(body.monthlyTarget)
            : Number.NaN;
      if (!Number.isFinite(n) || n < 0) return bad("monthlyTarget must be a positive amount");
      monthlyTarget = n > 0 ? Math.round(n) : null;
    }
  }

  const plan = getPlan(workspaceId);
  if (options.allocation) plan.allocation = { ...preset.allocation };
  if (options.emergencyFund) plan.emergencyMonths = preset.emergencyMonths;
  if (options.retirement) plan.retirementAge = RECOMMENDED_RETIREMENT_AGE;
  const schedule =
    body.budgetSchedule != null
      ? normalizeBudgetSchedule(body.budgetSchedule, payday)
      : plan.budgetSchedule;
  if (body.budgetSchedule != null || options.moneyMonth || hasPayday) {
    plan.budgetSchedule =
      body.budgetSchedule != null ? schedule : { ...plan.budgetSchedule, anchorDay: payday };
    plan.monthStartDay = plan.budgetSchedule.anchorDay;
  }
  savePlan(workspaceId, plan);

  const patch: Partial<AppSettings> = {};
  if (options.moneyMonth || hasPayday || body.budgetSchedule != null)
    patch.paydayDay = plan.budgetSchedule.anchorDay;
  if (options.sync) {
    patch.monthsToSync = RECOMMENDED_MONTHS_TO_SYNC;
    patch.autoSyncEnabled = true;
    patch.autoSyncTime = RECOMMENDED_AUTO_SYNC_TIME;
  }
  if (options.reminders) {
    patch.billReminderDays = RECOMMENDED_BILL_REMINDER_DAYS;
    patch.notifyQuietEnabled = true;
    patch.notifyQuietStart = RECOMMENDED_QUIET_START;
    patch.notifyQuietEnd = RECOMMENDED_QUIET_END;
    patch.notifyDigest = true;
    patch.notifyDesktop = true;
  }
  if (monthlyTarget !== undefined) patch.monthlyTarget = monthlyTarget;
  patch.recommendedSetupVersion = RECOMMENDED_VERSION;

  // updateAppSettings runs every write in one transaction, so a bad value never leaves half a preset.
  const settings = updateAppSettings(workspaceId, patch);

  // The financial plan and the settings row must never disagree about the month's first day.
  if (
    (options.moneyMonth || hasPayday || body.budgetSchedule != null) &&
    plan.monthStartDay !== settings.paydayDay
  ) {
    plan.monthStartDay = settings.paydayDay;
    plan.budgetSchedule = { ...plan.budgetSchedule, anchorDay: settings.paydayDay };
    savePlan(workspaceId, plan);
  }

  return NextResponse.json({
    success: true,
    version: RECOMMENDED_VERSION,
    riskProfile: risk,
    options,
    plan,
    settings,
  });
});
