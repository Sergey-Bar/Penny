// Household profile and life events — stored as one JSON workspace setting.

export const MEMBER_ROLES = [
  "me",
  "partner",
  "child",
  "roommate",
  "exPartner",
  "parent",
  "sibling",
] as const;
export const INCOME_SHAPES = [
  "salaried",
  "freelancer",
  "mixed",
  "pension",
  "allowance",
  "irregular",
  "none",
] as const;
export const MONEY_STYLES = ["joint", "mixed", "separate"] as const;
export const RELATIONSHIP_STATUSES = [
  "married",
  "commonLaw",
  "single",
  "divorced",
  "widowed",
] as const;
/** The practical shape of the household, separate from the legal relationship status. */
export const HOUSEHOLD_STRUCTURES = [
  "single",
  "couple",
  "single_parent",
  "family",
  "multigen",
  "roommates",
] as const;
export const LIFE_EVENTS = [
  "birth",
  "firstJob",
  "armyRelease",
  "movedIn",
  "wedding",
  "homePurchase",
  "newChild",
  "jobLoss",
  "startedBusiness",
  "divorce",
  "illness",
  "caringParent",
  "retirement",
  "loss",
] as const;
// Events that trigger a one-time gentle-mode suggestion.
export const HARD_EVENTS: readonly LifeEventType[] = ["jobLoss", "divorce", "illness", "loss"];

export type MemberRole = (typeof MEMBER_ROLES)[number];
export type IncomeShape = (typeof INCOME_SHAPES)[number];
export type MoneyStyle = (typeof MONEY_STYLES)[number];
export type RelationshipStatus = (typeof RELATIONSHIP_STATUSES)[number];
export type HouseholdStructure = (typeof HOUSEHOLD_STRUCTURES)[number];
export type LifeEventType = (typeof LIFE_EVENTS)[number];

export interface HouseholdMember {
  id: string;
  name: string;
  role: MemberRole;
  birthYear: number | null;
  /** Child only: the household member who receives the child allowance. */
  allowanceRecipientId?: string | null;
}
interface LifeEvent {
  id: string;
  type: LifeEventType;
  date: string;
}

export interface Household {
  members: HouseholdMember[];
  incomeShape: IncomeShape | null;
  moneyStyle: MoneyStyle | null;
  /** Married, common-law, single (one parent), divorced/separated or widowed. */
  relationshipStatus: RelationshipStatus | null;
  /** The practical shape: single, couple, single parent, family, multigenerational or roommates. */
  structure: HouseholdStructure | null;
  /** Date of aliyah, YYYY-MM-DD, for the time-limited absorption benefits timeline. */
  aliyahDate: string | null;
  gentleMode: boolean;
  gentleSuggestionDismissed: boolean;
  /** The Home prompt for the 3-minute welcome was dismissed or completed. */
  welcomeDismissed: boolean;
  events: LifeEvent[];
}

export const EMPTY_HOUSEHOLD: Household = {
  members: [],
  incomeShape: null,
  moneyStyle: null,
  relationshipStatus: null,
  structure: null,
  aliyahDate: null,
  gentleMode: false,
  gentleSuggestionDismissed: false,
  welcomeDismissed: false,
  events: [],
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ITEMS = 100;

function str(v: unknown, max = 80): string {
  if (typeof v !== "string" || v.trim() === "" || v.length > max) throw new Error("invalid text");
  return v.trim();
}
function oneOf<T extends string>(list: readonly T[], v: unknown): T {
  if (!list.includes(v as T)) throw new Error("invalid value");
  return v as T;
}
function amount(v: unknown): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1e10)
    throw new Error("invalid amount");
  return v;
}
function list<T>(v: unknown, map: (x: Record<string, unknown>) => T): T[] {
  if (!Array.isArray(v) || v.length > MAX_ITEMS) throw new Error("invalid list");
  return v.map((x) => map((x ?? {}) as Record<string, unknown>));
}
function date(v: unknown): string {
  if (typeof v !== "string" || !DATE_RE.test(v)) throw new Error("invalid date");
  return v;
}
function optionalDate(v: unknown): string | null {
  return v == null || v === "" ? null : date(v);
}
function optionalId(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (typeof v !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(v)) throw new Error("invalid id");
  return v;
}

// Validates untrusted input (request body or stored JSON); throws on bad shape.
export function parseHousehold(raw: unknown): Household {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    members: list(o.members ?? [], (m) => ({
      id: str(m.id, 40),
      name: str(m.name),
      role: oneOf(MEMBER_ROLES, m.role),
      birthYear: m.birthYear == null ? null : Math.round(amount(m.birthYear)),
      allowanceRecipientId: optionalId(m.allowanceRecipientId),
    })),
    incomeShape: o.incomeShape == null ? null : oneOf(INCOME_SHAPES, o.incomeShape),
    moneyStyle: o.moneyStyle == null ? null : oneOf(MONEY_STYLES, o.moneyStyle),
    relationshipStatus:
      o.relationshipStatus == null ? null : oneOf(RELATIONSHIP_STATUSES, o.relationshipStatus),
    structure: o.structure == null ? null : oneOf(HOUSEHOLD_STRUCTURES, o.structure),
    aliyahDate: optionalDate(o.aliyahDate),
    gentleMode: o.gentleMode === true,
    gentleSuggestionDismissed: o.gentleSuggestionDismissed === true,
    welcomeDismissed: o.welcomeDismissed === true,
    events: list(o.events ?? [], (e) => ({
      id: str(e.id, 40),
      type: oneOf(LIFE_EVENTS, e.type),
      date: date(e.date),
    })),
  };
}

/** Stable shape for storage; the parser already drops unknown fields. */
export function serializeHousehold(h: Household): string {
  return JSON.stringify(parseHousehold(h));
}

export function shouldSuggestGentle(h: Household): boolean {
  return (
    !h.gentleMode &&
    !h.gentleSuggestionDismissed &&
    h.events.some((e) => HARD_EVENTS.includes(e.type))
  );
}

/** Gentle mode is on, or a hard event happened in the last 12 months (undated counts). */
export function isGentle(h: Household, today = new Date()): boolean {
  const cutoff = new Date(today);
  // Subtract a year without letting setMonth normalize 29 February (or a 31st) into the next
  // month. Keep the day when it exists, otherwise clamp to the last day of the target month.
  const day = cutoff.getDate();
  cutoff.setDate(1);
  cutoff.setMonth(cutoff.getMonth() - 12);
  cutoff.setDate(Math.min(day, new Date(cutoff.getFullYear(), cutoff.getMonth() + 1, 0).getDate()));
  return (
    h.gentleMode ||
    h.events.some((e) => HARD_EVENTS.includes(e.type) && (!e.date || new Date(e.date) >= cutoff))
  );
}

export function shouldShowWelcome(h: Household): boolean {
  return (
    !h.welcomeDismissed && h.members.length === 0 && h.incomeShape == null && h.moneyStyle == null
  );
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** Three practical checks per household shape; the copy and links live in the message files. */
export const STRUCTURE_CHECKS: Record<HouseholdStructure, readonly string[]> = {
  single: ["emergencyFund", "pension", "insurance"],
  couple: ["jointBudget", "beneficiaries", "emergencyFund"],
  single_parent: ["childSupport", "benefits", "guardianship"],
  family: ["educationFund", "insurance", "will"],
  multigen: ["careCosts", "powerOfAttorney", "housing"],
  roommates: ["sharedBills", "writtenAgreement", "deposits"],
};

export function structureChecks(structure: HouseholdStructure | null): readonly string[] {
  return structure ? STRUCTURE_CHECKS[structure] : [];
}
