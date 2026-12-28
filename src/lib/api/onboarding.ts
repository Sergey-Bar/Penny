import { otpTabHeaders } from "./otp-tab";
import { fetchJSON } from "./core";

export function getOnboarding() {
  return fetchJSON<{
    workspaceId: number;
    enabled: boolean;
    progress: import("../onboarding").OnboardingProgressData;
    checklist: import("../onboarding").OnboardingChecklistItem[];
  }>("/api/setup/onboarding");
}

/** Where first-run onboarding stands (resume point), or "complete". */
export function saveOnboardingStep(
  step: import("../onboarding").OnboardingStep | "complete",
  options?: {
    status?: import("../onboarding").OnboardingStepStatus;
    answers?: Record<string, unknown>;
  },
) {
  return fetchJSON<{
    success: boolean;
    progress: import("../onboarding").OnboardingProgressData;
  }>("/api/setup/onboarding", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ step, ...options }),
  });
}

export function resetOnboarding() {
  return fetchJSON<{
    success: boolean;
    progress: import("../onboarding").OnboardingProgressData;
  }>("/api/setup/onboarding", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reset: true }),
  });
}

export function saveBankCredentials(
  provider: string,
  credentials: Record<string, string>,
  options?: {
    label?: string;
    credentialId?: number;
    requiresManualTwoFactor?: boolean;
  },
) {
  return fetchJSON<{ success: boolean; credentialId: number }>("/api/setup/bank", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider,
      credentials,
      ...(options?.label !== undefined ? { label: options.label } : {}),
      ...(options?.credentialId !== undefined ? { credentialId: options.credentialId } : {}),
      ...(options?.requiresManualTwoFactor !== undefined
        ? { requiresManualTwoFactor: options.requiresManualTwoFactor }
        : {}),
    }),
  });
}

export function updateIntegrationSettings(
  credentialId: number,
  updates: {
    requiresManualTwoFactor?: boolean;
    resetTwoFactorToken?: boolean;
    rememberHapoalimDevice?: boolean;
    scheduleHapoalim?: boolean;
  },
) {
  return fetchJSON<{ success: boolean }>(`/api/integrations/${credentialId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(updates),
  });
}

export function submitSyncOtp(syncRunId: number, code: string) {
  return fetchJSON<{ success: boolean }>("/api/sync/otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ syncRunId, code }),
  });
}

export function testBankConnection(
  provider: string,
  options?: {
    credentialId?: number;
    credentials?: Record<string, string>;
    requiresManualTwoFactor?: boolean;
  },
) {
  return fetchJSON<{
    success: boolean;
    message: string;
    accountsFound?: number;
  }>("/api/setup/bank/test", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(provider === "hapoalim" ? otpTabHeaders() : {}),
    },
    body: JSON.stringify({
      provider,
      ...(options?.credentialId !== undefined ? { credentialId: options.credentialId } : {}),
      ...(options?.credentials !== undefined ? { credentials: options.credentials } : {}),
      ...(provider === "hapoalim" && options?.requiresManualTwoFactor
        ? { requiresManualTwoFactor: true }
        : {}),
    }),
  });
}
