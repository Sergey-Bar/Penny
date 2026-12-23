import { describe, expect, it } from "vitest";
import {
  ONBOARDING_STEPS,
  SETUP_FLOW,
  setupStepFor,
  OPTIONAL_ONBOARDING_STEPS,
  isOnboardingStep,
  nextOnboardingStep,
  normalizeOnboardingStep,
  phaseFor,
} from "@/lib/onboarding";

describe("onboarding journey model", () => {
  it("maps every step to exactly one phase", () => {
    for (const step of ONBOARDING_STEPS) {
      expect(["firstValue", "setup", "ready"]).toContain(phaseFor(step));
    }
    expect(phaseFor("welcome")).toBe("firstValue");
    expect(phaseFor("household")).toBe("firstValue");
    expect(phaseFor("essentials")).toBe("setup");
    expect(phaseFor("protect")).toBe("setup");
    expect(phaseFor("done")).toBe("ready");
  });

  it("advances in order and stays on the last step", () => {
    for (let i = 0; i < ONBOARDING_STEPS.length - 1; i++) {
      expect(nextOnboardingStep(ONBOARDING_STEPS[i])).toBe(ONBOARDING_STEPS[i + 1]);
    }
    expect(nextOnboardingStep("done")).toBe("done");
  });

  it("only accepts real steps and keeps every non-welcome step optional", () => {
    expect(isOnboardingStep("lock")).toBe(false);
    expect(normalizeOnboardingStep("lock")).toBe("protect");
    expect(normalizeOnboardingStep("target")).toBe("essentials");
    expect(normalizeOnboardingStep("lock", true)).toBe("done");
    expect(isOnboardingStep("budgets")).toBe(false);
    expect(isOnboardingStep(null)).toBe(false);
    expect(OPTIONAL_ONBOARDING_STEPS).not.toContain("welcome");
    expect(OPTIONAL_ONBOARDING_STEPS).toContain("protect");
  });

  it("continues every stored step on a screen first-run still shows", () => {
    for (const step of ONBOARDING_STEPS) expect(SETUP_FLOW).toContain(setupStepFor(step));
    expect(setupStepFor("connect")).toBe("connect");
    expect(setupStepFor("profile")).toBe("welcome");
    expect(setupStepFor("review")).toBe("essentials");
  });
});
