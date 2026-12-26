/** Categorical palettes belong in data modules, not in TSX, so theming stays in one place. */
/** The app's blue first, then hues that stay apart from each other and readable on both backgrounds. */
export const CHART_PALETTE = [
  "#1657ff",
  "#e8603c",
  "#12907f",
  "#c98700",
  "#d13d63",
  "#2b8fd6",
  "#5b7a1f",
  "#8a5a3c",
];

/** Category chips are stored as hex in the database; this is the palette offered for new ones. */
export const CATEGORY_COLORS = [
  "#3f7ff0",
  "#35a9d6",
  "#16a394",
  "#3fa35c",
  "#8aa62f",
  "#e0a21a",
  "#ef7f45",
  "#dd5560",
  "#e0759c",
  "#a9714b",
  "#6b7f9e",
  "#2f4a7d",
];

export const LOAN_COLORS = CHART_PALETTE.slice(0, 6);

/** Ink colours for a monogram with a user-chosen background. */
export const INK_ON_LIGHT = "#111111";
export const INK_ON_DARK = "#ffffff";

/** Default colour of a custom pet or avatar; inputs need a concrete hex value. */
export const DEFAULT_PET_COLOR = "#0a84ff";
