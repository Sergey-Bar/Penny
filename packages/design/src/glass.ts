/**
 * Penny Glass: translucent surfaces for the v3 shell. Glass is decoration; every surface names a
 * solid fallback so text keeps its contrast when `backdrop-filter` is unsupported or disabled.
 */
import { darkColors, lightColors } from "./tokens";

export interface GlassTokens {
  background: string;
  border: string;
  highlight: string;
  shadow: string;
  blur: string;
  saturation: string;
  /** Opaque color used when the filter is unavailable; text contrast is checked against this. */
  fallbackSurface: string;
  text: string;
  mutedText: string;
}

export const lightGlass: GlassTokens = {
  background: "rgba(255, 255, 255, 0.72)",
  border: "rgba(255, 255, 255, 0.72)",
  highlight: "inset 0 1px 0 rgba(255, 255, 255, 0.9)",
  shadow: "0 18px 48px rgba(21, 30, 26, 0.14)",
  blur: "18px",
  saturation: "140%",
  fallbackSurface: "#f1f3f0",
  text: lightColors.ink,
  mutedText: lightColors.inkMuted,
} as const;

export const darkGlass: GlassTokens = {
  background: "rgba(24, 32, 29, 0.72)",
  border: "rgba(255, 255, 255, 0.12)",
  highlight: "inset 0 1px 0 rgba(255, 255, 255, 0.08)",
  shadow: "0 20px 56px rgba(0, 0, 0, 0.45)",
  blur: "20px",
  saturation: "120%",
  fallbackSurface: "#18201d",
  text: darkColors.ink,
  mutedText: darkColors.inkMuted,
} as const;

export type GlassMode = "light" | "dark";

export function glassTokens(mode: GlassMode): GlassTokens {
  return mode === "dark" ? darkGlass : lightGlass;
}

/** CSS custom properties for the glass layer; components use the variables, never the values. */
export function glassCssVariables(mode: GlassMode): string {
  const glass = glassTokens(mode);
  return [
    `--glass-bg: ${glass.background}`,
    `--glass-border: ${glass.border}`,
    `--glass-highlight: ${glass.highlight}`,
    `--glass-shadow: ${glass.shadow}`,
    `--glass-blur: ${glass.blur}`,
    `--glass-saturation: ${glass.saturation}`,
    `--glass-fallback: ${glass.fallbackSurface}`,
    `--glass-text: ${glass.text}`,
    `--glass-muted-text: ${glass.mutedText}`,
  ].join("; ");
}

/** The one declaration a glass surface adds; the fallback background is always underneath it. */
export function glassSurfaceCss(mode: GlassMode): string {
  const glass = glassTokens(mode);
  return `background: ${glass.fallbackSurface}; background: ${glass.background}; border: 1px solid ${glass.border}; box-shadow: ${glass.shadow}; -webkit-backdrop-filter: blur(${glass.blur}) saturate(${glass.saturation}); backdrop-filter: blur(${glass.blur}) saturate(${glass.saturation});`;
}
