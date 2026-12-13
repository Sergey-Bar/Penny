import { describe, expect, it } from "vitest";
import {
  FEATURE_FLAGS,
  FEATURE_FLAG_IDS,
  featureFlag,
  resolveFeatureFlag,
} from "@/lib/feature-flag-registry";

describe("feature flag registry", () => {
  it("has one definition per id and no duplicates", () => {
    expect(new Set(FEATURE_FLAG_IDS).size).toBe(FEATURE_FLAGS.length);
    expect(FEATURE_FLAGS.length).toBeGreaterThanOrEqual(15);
    for (const flag of FEATURE_FLAGS) {
      expect(flag.env).toMatch(/^PENNY_/);
      expect(flag.gate.length).toBeGreaterThan(0);
      expect(featureFlag(flag.id)).toBe(flag);
    }
  });

  it("resolves explicit values before the default", () => {
    expect(resolveFeatureFlag("1", false)).toBe(true);
    expect(resolveFeatureFlag("true", false)).toBe(true);
    expect(resolveFeatureFlag("0", true)).toBe(false);
    expect(resolveFeatureFlag("false", true)).toBe(false);
    expect(resolveFeatureFlag(undefined, true)).toBe(true);
    expect(resolveFeatureFlag("", false)).toBe(false);
  });

  it("keeps the v3 gates discoverable", () => {
    for (const id of [
      "tax_center",
      "pension_layer",
      "monte_carlo",
      "safe_to_spend",
      "daily_analytics",
      "device_sync",
      "liquid_glass",
      "russian",
    ])
      expect(featureFlag(id as never).default).toBe(true);
    expect(featureFlag("bank_open_banking").default).toBe(false);
    expect(featureFlag("capacitor_shell").default).toBe(false);
  });

  it("throws on an unknown flag instead of silently disabling", () => {
    expect(() => featureFlag("not_a_flag" as never)).toThrow(/Unknown feature flag/);
  });
});
