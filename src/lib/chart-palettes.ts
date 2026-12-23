/** Categorical palettes belong in data modules, not in TSX, so theming stays in one place. */
/** The app's blue first, then hues that stay apart from each other and readable on both backgrounds. */
export const CHART_PALETTE = [
  "#3f6fd8",
  "#d9705a",
  "#2f9484",
  "#b98324",
  "#c25f86",
  "#4a93c4",
  "#6f8a3c",
  "#7d6bb8",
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
