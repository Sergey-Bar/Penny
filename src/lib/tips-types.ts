/** Shared tip vocabulary. Kept type-only so the data table does not import the selector. */
export const TIP_CATEGORIES = [
  "budget",
  "emergency",
  "debt",
  "pension",
  "savings",
  "tax",
  "insurance",
  "banking",
  "mortgage",
  "investing",
  "kids",
  "shopping",
  "seasonal",
  "income",
  "retirement",
] as const;

export type TipCategory = (typeof TIP_CATEGORIES)[number];

export type TipTrigger =
  | "overdraft"
  | "fees"
  | "fx"
  | "taxRefund"
  | "noEmergency"
  | "debt"
  | "kids"
  | "leak"
  | "spike"
  | "idle"
  | "policy"
  | "portfolio"
  | "price"
  | "duplicate"
  | "taxSeason"
  | "holidays"
  | "summer"
  | "backToSchool"
  | "yearStart"
  | "salesSeason";
