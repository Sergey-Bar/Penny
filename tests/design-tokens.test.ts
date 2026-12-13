import { describe, expect, it } from "vitest";
import { chartPalette, darkColors, lightColors } from "@penny/design/tokens";
import { contrastRatio, meetsWcag } from "@penny/design/contrast";

describe("design tokens", () => {
  it("keeps body and muted text readable in both themes", () => {
    expect(meetsWcag(contrastRatio(lightColors.ink, lightColors.background), "AAA")).toBe(true);
    expect(meetsWcag(contrastRatio(lightColors.inkMuted, lightColors.background))).toBe(true);
    expect(meetsWcag(contrastRatio(darkColors.ink, darkColors.background), "AAA")).toBe(true);
    expect(meetsWcag(contrastRatio(darkColors.inkMuted, darkColors.background))).toBe(true);
  });

  it("keeps the brand button label readable", () => {
    expect(meetsWcag(contrastRatio(lightColors.brandInk, lightColors.brand))).toBe(true);
    expect(meetsWcag(contrastRatio(darkColors.brandInk, darkColors.brand))).toBe(true);
    expect(
      meetsWcag(contrastRatio(lightColors.focusRing, lightColors.background), "AA", true),
    ).toBe(true);
  });

  it("has eight distinct categorical chart colors", () => {
    expect(chartPalette).toHaveLength(8);
    expect(new Set(chartPalette).size).toBe(8);
    for (const color of chartPalette) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});
