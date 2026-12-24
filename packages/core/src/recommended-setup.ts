/**
 * One source of truth for the "recommended professional setup". The onboarding preset and the
 * one-time Settings card both read these values, so a change lands in both places at once.
 */
export const RECOMMENDED_VERSION = 1;

export const RISK_PROFILES = ["conservative", "balanced", "growth"] as const;
export type RiskProfile = (typeof RISK_PROFILES)[number];

export interface RiskPreset {
  allocation: { equity: number; bonds: number; cash: number };
  emergencyMonths: number;
}

const RISK_PROFILE_PRESETS: Record<RiskProfile, RiskPreset> = {
  conservative: {
    allocation: { equity: 50, bonds: 35, cash: 15 },
    emergencyMonths: 9,
  },
  balanced: {
    allocation: { equity: 70, bonds: 20, cash: 10 },
    emergencyMonths: 6,
  },
  growth: {
    allocation: { equity: 85, bonds: 10, cash: 5 },
    emergencyMonths: 6,
  },
};

export const DEFAULT_RISK_PROFILE: RiskProfile = "balanced";

export const RECOMMENDED_RETIREMENT_AGE = 67;
export const RECOMMENDED_AUTO_SYNC_TIME = "06:00";
export const RECOMMENDED_MONTHS_TO_SYNC = 6;
export const RECOMMENDED_BILL_REMINDER_DAYS = 3;
export const RECOMMENDED_QUIET_START = "22:00";
export const RECOMMENDED_QUIET_END = "07:00";

/** The six groups the onboarding preset can apply, each independently selectable. */
export const RECOMMENDED_OPTIONS = [
  "allocation",
  "emergencyFund",
  "retirement",
  "moneyMonth",
  "sync",
  "reminders",
] as const;
export type RecommendedOption = (typeof RECOMMENDED_OPTIONS)[number];

export const DEFAULT_RECOMMENDED_OPTIONS: Record<RecommendedOption, boolean> = {
  allocation: true,
  emergencyFund: true,
  retirement: true,
  moneyMonth: true,
  sync: true,
  reminders: true,
};

export function isRiskProfile(value: unknown): value is RiskProfile {
  return (RISK_PROFILES as readonly unknown[]).includes(value);
}

export function riskPreset(profile: RiskProfile): RiskPreset {
  return RISK_PROFILE_PRESETS[profile];
}

/** Parse an untrusted options object, defaulting every group to on. */
export function parseRecommendedOptions(raw: unknown): Record<RecommendedOption, boolean> {
  const input = (raw ?? {}) as Record<string, unknown>;
  const result = { ...DEFAULT_RECOMMENDED_OPTIONS };
  for (const key of RECOMMENDED_OPTIONS) {
    if (typeof input[key] === "boolean") result[key] = input[key];
  }
  return result;
}

function finiteNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
}

/** Payday is a day of the month we can always represent, clamped like the settings API. */
export function clampPayday(value: unknown, fallback = 1): number {
  const n = finiteNumber(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(28, Math.round(n)));
}

export function recommendedSetupVersion(value: unknown): number {
  const n = finiteNumber(value);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}
