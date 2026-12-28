import type {
  DimensionKey,
  FactGrant,
  FactValue,
  HouseholdProfile,
  MemberDimensions,
  MemberFact,
  MemberProfile,
  Visibility,
} from "./types";

/** Fact keys are stable dotted identifiers so a fact can be referenced by catalog rules. */
export const FACT_KEY_RE = /^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)*$/;
const MAX_FACT_KEY_LENGTH = 80;

/**
 * Categories that must never enter the fact graph. National ID numbers, medical records and bank
 * credentials are either kept in the encrypted credentials store or not stored at all.
 */
export const FORBIDDEN_FACT_KEYS: readonly string[] = [
  "national_id",
  "id_number",
  "teudat_zehut",
  "medical.record",
  "medical.diagnosis",
  "medical.file",
  "bank.password",
  "bank.username",
  "bank.credentials",
  "password",
  "pin",
  "otp",
  "token",
  "secret",
  "credit_card.number",
  "cvv",
];

const FORBIDDEN_PATTERNS: readonly RegExp[] = [
  /(?:^|[._])(?:password|passcode|pin|otp|cvv|secret|token|api_key)$/i,
  /national[_.]?id/i,
  /id[_.]?number/i,
  /bank[_.]?(?:username|password|credentials)/i,
  /medical[_.]?(?:record|diagnosis|file|notes?)/i,
];

/** Sensitive keys are encrypted at rest and hidden from logs, push, partner views and AI. */
const SENSITIVE_PATTERNS: readonly RegExp[] = [
  /(?:^|\.)health\b/i,
  /(?:^|\.)medical\b/i,
  /(?:^|\.)(?:disability|care_need|caregiver_medical|illness)\b/i,
  /(?:^|\.)(?:salary|income\.exact|net_worth\.exact)$/i,
  /(?:^|\.)bereavement\b/i,
  /(?:^|\.)(?:citizenship|visa_status|immigration_file)\b/i,
  /(?:^|\.)(?:credit_card|account_number|iban)\b/i,
];

export interface FactValidation {
  ok: boolean;
  errors: string[];
  sensitive: boolean;
}

export function isForbiddenFactKey(key: string): boolean {
  const clean = key.trim();
  if (!clean) return true;
  if (FORBIDDEN_FACT_KEYS.includes(clean)) return true;
  return FORBIDDEN_PATTERNS.some((pattern) => pattern.test(clean));
}

export function isSensitiveFactKey(key: string): boolean {
  return SENSITIVE_PATTERNS.some((pattern) => pattern.test(key.trim()));
}

export function validateFactKey(key: string): string[] {
  const errors: string[] = [];
  const clean = typeof key === "string" ? key.trim() : "";
  if (!clean) return ["fact key is required"];
  if (clean.length > MAX_FACT_KEY_LENGTH) errors.push("fact key is too long");
  if (!FACT_KEY_RE.test(clean)) errors.push("fact key must be lower-case dotted ASCII");
  if (isForbiddenFactKey(clean)) errors.push("fact key category is never stored in the fact graph");
  return errors;
}

export function validateFactValue(value: unknown): string[] {
  const errors: string[] = [];
  if (value === null || value === undefined) return errors;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) errors.push("numeric fact must be finite");
    else if (Math.abs(value) > 1e12) errors.push("numeric fact is out of range");
    return errors;
  }
  if (typeof value === "string") {
    if (value.length > 500) errors.push("text fact is too long");
    return errors;
  }
  if (typeof value === "boolean") return errors;
  if (Array.isArray(value)) {
    if (value.length > 100) errors.push("list fact has too many entries");
    if (value.some((entry) => typeof entry !== "string" || entry.length > 200))
      errors.push("list facts contain short text entries only");
    return errors;
  }
  if (typeof value === "object") {
    if (JSON.stringify(value).length > 20_000) errors.push("object fact is too large");
    return errors;
  }
  errors.push("unsupported fact value");
  return errors;
}

export function validateFact(fact: MemberFact): FactValidation {
  const errors = [...validateFactKey(fact.key), ...validateFactValue(fact.value)];
  if (
    fact.confidence !== undefined &&
    (typeof fact.confidence !== "number" ||
      !Number.isFinite(fact.confidence) ||
      fact.confidence < 0 ||
      fact.confidence > 1)
  ) {
    errors.push("confidence must be between 0 and 1");
  }
  return {
    ok: errors.length === 0,
    errors,
    sensitive: fact.sensitive === true || isSensitiveFactKey(fact.key),
  };
}

export function normalizeFact(fact: MemberFact): MemberFact {
  const key = fact.key.trim();
  let value = fact.value;
  if (typeof value === "string") value = value.trim();
  if (typeof value === "number") value = Math.round(value * 10_000) / 10_000;
  return {
    ...fact,
    key,
    value,
    sensitive: fact.sensitive === true || isSensitiveFactKey(key),
  };
}

/** Validates and merges incoming facts over a base map; invalid keys reject the whole incoming set. */
export function mergeFacts(
  base: Record<string, FactValue>,
  incoming: MemberFact[],
): { facts: Record<string, FactValue>; rejected: string[] } {
  const facts = { ...base };
  const rejected: string[] = [];
  for (const fact of incoming) {
    const normalized = normalizeFact(fact);
    if (!validateFact(normalized).ok) {
      rejected.push(normalized.key);
      continue;
    }
    facts[normalized.key] = normalized.value;
  }
  return { facts, rejected };
}

export function factListOf(member: MemberProfile): MemberFact[] {
  const out: MemberFact[] = [];
  for (const [key, value] of Object.entries(member.facts ?? {})) {
    out.push({ key, value, sensitive: isSensitiveFactKey(key) });
  }
  for (const fact of member.factList ?? []) out.push(fact);
  return out;
}

export function factsMapOf(member: MemberProfile): Record<string, FactValue> {
  const map: Record<string, FactValue> = { ...(member.facts ?? {}) };
  for (const fact of member.factList ?? []) map[fact.key] = fact.value;
  return map;
}

export function getFact(facts: Record<string, FactValue>, key: string): FactValue | undefined {
  if (key in facts) return facts[key];
  return undefined;
}

export function isMissing(value: FactValue | undefined): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

export function ageFrom(
  birthDate: string | null | undefined,
  today: Date = new Date(),
): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [year, month, day] = birthDate.split("-").map(Number);
  const birth = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(birth.getTime())) return null;
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth() + 1;
  const d = today.getUTCDate();
  let age = y - year;
  if (m < month || (m === month && d < day)) age -= 1;
  if (age < 0 || age > 130) return null;
  return age;
}

export function memberAge(member: MemberProfile, today: Date = new Date()): number | null {
  const fromBirth = ageFrom(member.birthDate, today);
  if (fromBirth !== null) return fromBirth;
  const fact = factsMapOf(member)["age"];
  return typeof fact === "number" && Number.isFinite(fact) && fact >= 0 && fact <= 130
    ? fact
    : null;
}

function asString(value: FactValue | undefined): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNumber(value: FactValue | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function pick<T extends string>(
  value: FactValue | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  const clean = asString(value);
  return clean && (allowed as readonly string[]).includes(clean) ? (clean as T) : fallback;
}

const HOUSEHOLD_KINDS = [
  "single",
  "couple",
  "married",
  "common_law",
  "single_parent",
  "blended",
  "multigenerational",
  "roommates",
] as const;
const TRANSITIONS = ["together", "separated", "divorced", "widowed", "new_relationship"] as const;
const STAGES = [
  "child",
  "teen",
  "soldier",
  "student",
  "first_job",
  "career",
  "pre_retirement",
  "pensioner",
  "late_life",
] as const;
const INCOMES = [
  "salaried",
  "self_employed",
  "mixed",
  "pension",
  "allowance",
  "irregular",
  "none",
  "multiple_employers",
] as const;
const STATUSES = [
  "resident",
  "new_immigrant",
  "returning_resident",
  "foreign_worker",
  "student_visa",
  "temporary_resident",
] as const;
const SERVICES = [
  "regular",
  "career",
  "reservist",
  "discharged",
  "disabled_veteran",
  "bereaved_family",
] as const;
const HEALTHS = [
  "none_known",
  "disability",
  "chronic_illness",
  "caregiver",
  "long_term_care_need",
] as const;
const HOUSINGS = [
  "renter",
  "owner",
  "mortgage",
  "landlord",
  "living_with_parents",
  "sheltered_housing",
] as const;
const DEPENDANTS = [
  "none",
  "children",
  "shared_custody",
  "supporting_parents",
  "other_dependants",
] as const;

function inferStage(age: number | null, income: string): MemberDimensions["stage"] {
  if (income === "pension") return "pensioner";
  if (age === null) return "career";
  if (age < 18) return age <= 12 ? "child" : "teen";
  if (age < 21) return "soldier";
  if (age < 26) return "student";
  if (age < 30) return "first_job";
  if (age < 62) return "career";
  if (age < 68) return "pre_retirement";
  if (age < 80) return "pensioner";
  return "late_life";
}

/**
 * Dimensions are derived from facts, not from isolated personas, so any combination produces a
 * complete playbook instead of falling into an empty bucket.
 */
export function deriveDimensions(
  member: MemberProfile,
  today: Date = new Date(),
): MemberDimensions {
  const facts = factsMapOf(member);
  const age = memberAge(member, today);
  const income = pick(facts["income.kind"], INCOMES, "none");
  const stage = pick(facts["person.stage"], STAGES, inferStage(age, income));
  const relationship = (member.relationship ?? "").toLowerCase();
  const dependantsFact = pick(
    facts["dependants.kind"],
    DEPENDANTS,
    asNumber(facts["children.count"]) && Number(facts["children.count"]) > 0
      ? asString(facts["household.kind"]) === "single_parent"
        ? "shared_custody"
        : "children"
      : "none",
  );
  const service = pick(
    facts["service.status"],
    SERVICES,
    asString(facts["reserve.active"]) === "true" || facts["reserve.days"] !== undefined
      ? "reservist"
      : "regular",
  );
  const health = pick(
    facts["health.status"],
    HEALTHS,
    asString(facts["health.caregiver"]) === "true" ? "caregiver" : "none_known",
  );
  const housing = pick(
    facts["housing.kind"],
    HOUSINGS,
    asNumber(facts["mortgage.balance"]) && Number(facts["mortgage.balance"]) > 0
      ? "mortgage"
      : asNumber(facts["rent.monthly"]) && Number(facts["rent.monthly"]) > 0
        ? "renter"
        : "owner",
  );
  const householdDefault =
    relationship === "partner" || relationship === "spouse"
      ? "couple"
      : relationship === "child"
        ? "multigenerational"
        : "single";
  return {
    household: pick(facts["household.kind"], HOUSEHOLD_KINDS, householdDefault),
    transition: pick(
      facts["household.transition"],
      TRANSITIONS,
      asString(facts["relationship.divorced"]) === "true" ? "divorced" : "together",
    ),
    stage,
    income,
    status: pick(facts["status.residency"], STATUSES, "resident"),
    service,
    health,
    housing,
    dependants: pick(
      facts["dependants.kind"],
      DEPENDANTS,
      relationship === "child" ? "none" : dependantsFact,
    ),
  };
}

export function householdDimensions(
  household: HouseholdProfile,
  today: Date = new Date(),
): Record<string, MemberDimensions> {
  const out: Record<string, MemberDimensions> = {};
  for (const member of household.members) out[member.id] = deriveDimensions(member, today);
  return out;
}

const SUMMARY_MASK = "•••";
const SUMMARY_KEYS = new Set([
  "summary.income_range",
  "income.bracket",
  "household.kind",
  "dependants.kind",
  "housing.kind",
]);

/** What a viewer may read from a member's facts, honoring private/summary/caregiver visibility. */
export function visibleFactsFor(
  member: MemberProfile,
  viewer: { role: "self" | "partner" | "caregiver" | "advisor" | "viewer"; memberId?: string },
  grants: FactGrant[] = [],
): Record<string, FactValue> {
  const facts = factsMapOf(member);
  const visibility: Visibility = member.visibility ?? "shared";
  const isSelf = viewer.role === "self" || viewer.memberId === member.id;
  if (isSelf) return facts;
  const out: Record<string, FactValue> = {};
  const grantFor = (key: string) =>
    grants.find(
      (grant) =>
        grant.granteeRole === (viewer.role === "caregiver" ? "caregiver" : viewer.role) &&
        (grant.factKey === key || grant.factKey === "*" || grant.factKey == null),
    );
  for (const [key, value] of Object.entries(facts)) {
    const sensitive = isSensitiveFactKey(key);
    const grant = grantFor(key);
    if (visibility === "private") {
      if (grant?.access === "full" && !isForbiddenFactKey(key)) out[key] = value;
      continue;
    }
    if (visibility === "summary") {
      if (grant?.access === "full") out[key] = value;
      else if (grant?.access === "summary" || SUMMARY_KEYS.has(key)) {
        out[key] = sensitive || !SUMMARY_KEYS.has(key) ? SUMMARY_MASK : value;
      }
      continue;
    }
    if (visibility === "caregiver") {
      if (viewer.role === "caregiver") {
        if (grant?.access === "full") out[key] = value;
        else if (!sensitive) out[key] = value;
      } else if (grant?.access === "full" || (!sensitive && key !== "health.status")) {
        out[key] = value;
      }
      continue;
    }
    // shared: partner sees everything except explicitly private sensitive categories unless granted.
    if (sensitive && viewer.role !== "partner") continue;
    if (sensitive && viewer.role === "partner" && grant?.access === "summary") {
      out[key] = SUMMARY_MASK;
      continue;
    }
    out[key] = value;
  }
  // Grants with a specific key re-expose that key even when its category was filtered.
  for (const grant of grants) {
    if (!grant.factKey || grant.factKey === "*") continue;
    if (grant.access !== "full") continue;
    if (grant.factKey in facts && !isForbiddenFactKey(grant.factKey))
      out[grant.factKey] = facts[grant.factKey];
  }
  return out;
}

/** Redacts sensitive values for logs, AI context and push notifications. */
export function redactFactsForLog(facts: Record<string, FactValue>): Record<string, FactValue> {
  const out: Record<string, FactValue> = {};
  for (const [key, value] of Object.entries(facts)) {
    out[key] = isSensitiveFactKey(key) || isForbiddenFactKey(key) ? "[redacted]" : value;
  }
  return out;
}

export {
  asNumber,
  asString,
  HOUSEHOLD_KINDS,
  TRANSITIONS,
  STAGES,
  INCOMES,
  STATUSES,
  SERVICES,
  HEALTHS,
  HOUSINGS,
  DEPENDANTS,
};
export type { DimensionKey };
export { factListOf as toFactList };
