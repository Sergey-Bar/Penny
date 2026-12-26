import * as LocalAuthentication from "expo-local-authentication";

export interface UnlockResult {
  unlocked: boolean;
  method: "biometric" | "passcode" | "unavailable" | "cancelled";
}

/**
 * Local app-lock prompt. Face ID / fingerprint is preferred, device passcode fallback is allowed.
 * There is no remote unlock and no PIN stored by the app.
 */
export async function authenticateLocally(reason: string): Promise<UnlockResult> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    const supported = await LocalAuthentication.supportedAuthenticationTypesAsync();
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      cancelLabel: "Annuler",
      disableDeviceFallback: false,
      requireConfirmation: false,
    });
    if (result.success) {
      const biometric = hasHardware && enrolled && supported.length > 0;
      return { unlocked: true, method: biometric ? "biometric" : "passcode" };
    }
    return {
      unlocked: false,
      method: result.error === "user_cancel" ? "cancelled" : "unavailable",
    };
  } catch {
    return { unlocked: false, method: "unavailable" };
  }
}

/** Whether a device-level lock can actually be presented. */
export async function canAuthenticateLocally(): Promise<boolean> {
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    return level !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}
