/** Semantic v3 tokens. Components use these names, never a raw palette value. */

export interface ColorTokens {
  background: string;
  surface: string;
  surfaceRaised: string;
  ink: string;
  inkMuted: string;
  line: string;
  brand: string;
  brandInk: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  focusRing: string;
  overlay: string;
}

export const lightColors: ColorTokens = {
  background: "#f7f7f4",
  surface: "#ffffff",
  surfaceRaised: "#fdfdfb",
  ink: "#1e2321",
  inkMuted: "#5b6460",
  line: "#dfe3df",
  brand: "#1f7a5c",
  brandInk: "#ffffff",
  success: "#2f7d4f",
  warning: "#a4631a",
  danger: "#a33b2f",
  info: "#2b5f8a",
  focusRing: "#1f7a5c",
  overlay: "rgba(18, 23, 21, 0.42)",
} as const;

export const darkColors: ColorTokens = {
  background: "#121715",
  surface: "#18201d",
  surfaceRaised: "#1e2824",
  ink: "#edf2ef",
  inkMuted: "#a6b0ab",
  line: "#2b3632",
  brand: "#54c39b",
  brandInk: "#0d1512",
  success: "#67c78d",
  warning: "#e2b368",
  danger: "#f08a7e",
  info: "#8bc3ee",
  focusRing: "#54c39b",
  overlay: "rgba(0, 0, 0, 0.58)",
} as const;

/**
 * Eight categorical colors for charts. They are deliberately not used for text; the pair order
 * keeps adjacent series distinguishable in light and dark surfaces.
 */
export const chartPalette = [
  "#1f7a5c",
  "#2b5f8a",
  "#a4631a",
  "#8a4e7d",
  "#4f7a2f",
  "#a33b2f",
  "#3f7f86",
  "#6b6a3a",
] as const;

export const space = {
  0: "0",
  1: "0.25rem",
  2: "0.5rem",
  3: "0.75rem",
  4: "1rem",
  5: "1.25rem",
  6: "1.5rem",
  8: "2rem",
  10: "2.5rem",
  12: "3rem",
  16: "4rem",
  20: "5rem",
} as const;

export const radius = {
  sm: "0.5rem",
  md: "0.75rem",
  lg: "1rem",
  xl: "1.25rem",
  full: "9999px",
} as const;

export const typeScale = {
  caption: { size: "0.75rem", line: "1.1rem", weight: 500 },
  body: { size: "0.9375rem", line: "1.45rem", weight: 400 },
  bodyStrong: { size: "0.9375rem", line: "1.45rem", weight: 600 },
  title: { size: "1.25rem", line: "1.6rem", weight: 650 },
  display: { size: "2rem", line: "2.2rem", weight: 700 },
  hero: { size: "2.75rem", line: "2.9rem", weight: 700 },
} as const;

export const motion = {
  fast: "120ms",
  base: "200ms",
  slow: "320ms",
  easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
  reduced: "0ms",
} as const;

export const breakpoints = {
  sm: "40rem",
  md: "48rem",
  lg: "64rem",
  xl: "80rem",
  wide: "120rem",
} as const;

export const zIndex = {
  base: 0,
  sticky: 10,
  overlay: 20,
  dialog: 30,
  toast: 40,
  upgrade: 50,
} as const;

export interface Theme {
  colors: ColorTokens;
  chart: typeof chartPalette;
  space: typeof space;
  radius: typeof radius;
  type: typeof typeScale;
  motion: typeof motion;
  breakpoints: typeof breakpoints;
  z: typeof zIndex;
}

export const lightTheme: Theme = {
  colors: lightColors,
  chart: chartPalette,
  space,
  radius,
  type: typeScale,
  motion,
  breakpoints,
  z: zIndex,
};

export const darkTheme: Theme = {
  colors: darkColors,
  chart: chartPalette,
  space,
  radius,
  type: typeScale,
  motion,
  breakpoints,
  z: zIndex,
};
