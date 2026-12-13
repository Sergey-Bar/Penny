/**
 * One registry for every product feature flag. The server reads the workspace/env value; this
 * module is pure so the settings UI, tests and scripts can list names, defaults and owners.
 */

export type FeatureFlag =
  | "autopilot_inbox"
  | "autopilot_coach"
  | "business_mode"
  | "doc_ai"
  | "onboarding_v2"
  | "tax_center"
  | "pension_layer"
  | "monte_carlo"
  | "safe_to_spend"
  | "daily_analytics"
  | "device_sync"
  | "bank_open_banking"
  | "liquid_glass"
  | "russian"
  | "capacitor_shell";

export interface FeatureFlagDefinition {
  id: FeatureFlag;
  env: string;
  default: boolean;
  owner: "Money" | "Pip" | "Platform" | "Design" | "Localization" | "Sync";
  /** What the flag gates; used by settings and the release audit. */
  gate: string;
}

export const FEATURE_FLAGS: readonly FeatureFlagDefinition[] = [
  {
    id: "autopilot_inbox",
    env: "PENNY_FLAG_INBOX",
    default: true,
    owner: "Pip",
    gate: "Autopilot document inbox",
  },
  {
    id: "autopilot_coach",
    env: "PENNY_FLAG_COACH",
    default: true,
    owner: "Pip",
    gate: "Autopilot coach suggestions",
  },
  {
    id: "business_mode",
    env: "PENNY_FLAG_BUSINESS",
    default: false,
    owner: "Money",
    gate: "Business accounts and expenses",
  },
  {
    id: "doc_ai",
    env: "PENNY_FLAG_DOC_AI",
    default: false,
    owner: "Pip",
    gate: "Cloud document extraction",
  },
  {
    id: "onboarding_v2",
    env: "PENNY_ONBOARDING_V2",
    default: true,
    owner: "Platform",
    gate: "v2 onboarding wizard",
  },
  {
    id: "tax_center",
    env: "PENNY_FLAG_TAX_CENTER",
    default: true,
    owner: "Money",
    gate: "Israeli tax center: salary, self-employed, rent, capital gains",
  },
  {
    id: "pension_layer",
    env: "PENNY_FLAG_PENSION_LAYER",
    default: true,
    owner: "Money",
    gate: "Pension as a separate asset layer",
  },
  {
    id: "monte_carlo",
    env: "PENNY_FLAG_MONTE_CARLO",
    default: true,
    owner: "Money",
    gate: "Monte Carlo retirement ranges",
  },
  {
    id: "safe_to_spend",
    env: "PENNY_FLAG_SAFE_TO_SPEND",
    default: true,
    owner: "Money",
    gate: "One safe-to-spend number and per-day view",
  },
  {
    id: "daily_analytics",
    env: "PENNY_FLAG_DAILY_ANALYTICS",
    default: true,
    owner: "Money",
    gate: "Daily spend, burn rate, anomalies and month-end projection",
  },
  {
    id: "device_sync",
    env: "PENNY_FLAG_DEVICE_SYNC",
    default: true,
    owner: "Sync",
    gate: "Encrypted device-to-device sync API",
  },
  {
    id: "bank_open_banking",
    env: "PENNY_FLAG_BANK_OPEN_BANKING",
    default: false,
    owner: "Sync",
    gate: "Open Banking providers beyond the existing scrapers",
  },
  {
    id: "liquid_glass",
    env: "PENNY_FLAG_LIQUID_GLASS",
    default: true,
    owner: "Design",
    gate: "Penny Glass translucent surfaces",
  },
  {
    id: "russian",
    env: "PENNY_FLAG_RUSSIAN",
    default: true,
    owner: "Localization",
    gate: "Russian interface (fallback to English until native review)",
  },
  {
    id: "capacitor_shell",
    env: "PENNY_FLAG_CAPACITOR",
    default: false,
    owner: "Platform",
    gate: "Capacitor native shell (PWA remains the default)",
  },
] as const;

export const FEATURE_FLAG_IDS = FEATURE_FLAGS.map((flag) => flag.id);

export function featureFlag(id: FeatureFlag): FeatureFlagDefinition {
  const flag = FEATURE_FLAGS.find((candidate) => candidate.id === id);
  if (!flag) throw new Error(`Unknown feature flag: ${id}`);
  return flag;
}

/** A workspace setting or environment value wins; otherwise the registry default. */
export function resolveFeatureFlag(value: string | undefined, fallback: boolean): boolean {
  if (value === "1" || value === "true") return true;
  if (value === "0" || value === "false") return false;
  return fallback;
}
