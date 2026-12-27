import { derivePlaybooks, type PlaybookContext } from "../playbooks";
import { deriveDimensions } from "../facts";
import type {
  HouseholdEventType,
  MemberDimensions,
  MemberProfile,
  PersonaCoverage,
} from "../types";

function memberFor(persona: PersonaCoverage): MemberProfile {
  const facts: PersonaCoverage["facts"] = { ...(persona.facts ?? {}) };
  const dims = persona.dimensions;
  for (const [key, value] of Object.entries(dims)) {
    if (value !== undefined) facts[`dimension.${key}`] = value as never;
  }
  return {
    id: persona.id,
    name: persona.title.en,
    relation: undefined,
    facts,
  } as MemberProfile;
}

function contextFor(persona: PersonaCoverage): PlaybookContext {
  // Map explicit dimensions into the same fact keys the engine reads.
  const dimensionFacts: Record<string, string> = {};
  if (persona.dimensions.household) dimensionFacts["household.kind"] = persona.dimensions.household;
  if (persona.dimensions.transition)
    dimensionFacts["household.transition"] = persona.dimensions.transition;
  if (persona.dimensions.stage) dimensionFacts["person.stage"] = persona.dimensions.stage;
  if (persona.dimensions.income) dimensionFacts["income.kind"] = persona.dimensions.income;
  if (persona.dimensions.status) dimensionFacts["status.residency"] = persona.dimensions.status;
  if (persona.dimensions.service) dimensionFacts["service.status"] = persona.dimensions.service;
  if (persona.dimensions.health) dimensionFacts["health.status"] = persona.dimensions.health;
  if (persona.dimensions.housing) dimensionFacts["housing.kind"] = persona.dimensions.housing;
  if (persona.dimensions.dependants)
    dimensionFacts["dependants.kind"] = persona.dimensions.dependants;
  const allFacts = { ...dimensionFacts, ...(persona.facts ?? {}) } as Record<string, never>;
  const member: MemberProfile = { id: persona.id, facts: allFacts };
  const dimensions: MemberDimensions = deriveDimensions(member);
  return {
    memberId: persona.id,
    dimensions,
    facts: allFacts,
    events: (persona.events ?? []) as HouseholdEventType[],
  };
}

/**
 * Required persona matrix from the plan. Every row is a dimension combination, not a separate
 * product silo, and must produce a playbook with no empty state.
 */
export const REQUIRED_PERSONAS: PersonaCoverage[] = [
  {
    id: "single",
    title: { he: "משק בית יחיד", en: "Single household" },
    dimensions: {
      household: "single",
      transition: "together",
      stage: "career",
      income: "salaried",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "renter",
      dependants: "none",
    },
    facts: { "income.monthly": 9_000, age: 34 },
  },
  {
    id: "couple",
    title: { he: "זוג", en: "Couple" },
    dimensions: {
      household: "couple",
      transition: "together",
      stage: "career",
      income: "salaried",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "renter",
      dependants: "none",
    },
    facts: { "income.monthly": 18_000, age: 36 },
  },
  {
    id: "married",
    title: { he: "נשואים", en: "Married" },
    dimensions: {
      household: "married",
      transition: "together",
      stage: "career",
      income: "salaried",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "mortgage",
      dependants: "children",
    },
    facts: { "income.monthly": 22_000, age: 40, "children.count": 2, "mortgage.balance": 900_000 },
  },
  {
    id: "parent",
    title: { he: "הורים", en: "Parents" },
    dimensions: {
      household: "couple",
      transition: "together",
      stage: "career",
      income: "salaried",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "renter",
      dependants: "children",
    },
    facts: { "income.monthly": 16_000, age: 33, "children.count": 3, "rent.monthly": 6_000 },
  },
  {
    id: "separated_two_households",
    title: { he: "פרודים בשני בתים", en: "Separated across two households" },
    dimensions: {
      household: "single_parent",
      transition: "separated",
      stage: "career",
      income: "salaried",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "renter",
      dependants: "shared_custody",
    },
    facts: { "income.monthly": 10_000, age: 38, "children.count": 2, "rent.monthly": 4_500 },
    events: ["separation"],
  },
  {
    id: "divorced_two_households",
    title: { he: "גרושים בשני בתים", en: "Divorced across two households" },
    dimensions: {
      household: "single_parent",
      transition: "divorced",
      stage: "career",
      income: "salaried",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "renter",
      dependants: "shared_custody",
    },
    facts: { "income.monthly": 11_000, age: 42, "children.count": 2, "rent.monthly": 5_000 },
    events: ["divorce", "pension_division"],
  },
  {
    id: "pensioner",
    title: { he: "גמלאי", en: "Pensioner" },
    dimensions: {
      household: "couple",
      transition: "together",
      stage: "pensioner",
      income: "pension",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "owner",
      dependants: "none",
    },
    facts: { age: 69, "income.monthly": 8_000 },
  },
  {
    id: "reservist",
    title: { he: "משרת מילואים", en: "Reservist" },
    dimensions: {
      household: "single",
      transition: "together",
      stage: "career",
      income: "salaried",
      status: "resident",
      service: "reservist",
      health: "none_known",
      housing: "renter",
      dependants: "none",
    },
    facts: { "income.monthly": 12_000, age: 27, "reserve.days": 30, "reserve.active": true },
    events: ["reservist_call_up"],
  },
  {
    id: "new_immigrant",
    title: { he: "עולה חדש", en: "New immigrant" },
    dimensions: {
      household: "single",
      transition: "together",
      stage: "career",
      income: "salaried",
      status: "new_immigrant",
      service: "regular",
      health: "none_known",
      housing: "renter",
      dependants: "none",
    },
    facts: { "income.monthly": 9_500, age: 29, "aliyah.date": "2026-03-01" },
    events: ["aliyah"],
  },
  {
    id: "returning_resident",
    title: { he: "תושב חוזר", en: "Returning resident" },
    dimensions: {
      household: "single",
      transition: "together",
      stage: "career",
      income: "salaried",
      status: "returning_resident",
      service: "regular",
      health: "none_known",
      housing: "renter",
      dependants: "none",
    },
    facts: { "income.monthly": 14_000, age: 35, "aliyah.date": "2026-06-01" },
    events: ["returning_resident"],
  },
  {
    id: "self_employed",
    title: { he: "עצמאי", en: "Self-employed" },
    dimensions: {
      household: "married",
      transition: "together",
      stage: "career",
      income: "self_employed",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "renter",
      dependants: "children",
    },
    facts: { "income.monthly": 17_000, age: 41, "children.count": 1 },
  },
  {
    id: "salaried",
    title: { he: "שכיר", en: "Salaried" },
    dimensions: {
      household: "single",
      transition: "together",
      stage: "first_job",
      income: "salaried",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "living_with_parents",
      dependants: "none",
    },
    facts: { "income.monthly": 10_000, age: 24 },
  },
  {
    id: "unemployed",
    title: { he: "מחוסר עבודה", en: "Unemployed" },
    dimensions: {
      household: "single",
      transition: "together",
      stage: "career",
      income: "none",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "renter",
      dependants: "none",
    },
    facts: { "income.monthly": 0, age: 37, "employment.unemployed": true },
    events: ["job_loss"],
  },
  {
    id: "student",
    title: { he: "סטודנט", en: "Student" },
    dimensions: {
      household: "single",
      transition: "together",
      stage: "student",
      income: "none",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "renter",
      dependants: "none",
    },
    facts: { age: 23, "student.enrolled": true, "income.monthly": 2_500 },
  },
  {
    id: "soldier",
    title: { he: "חייל", en: "Soldier" },
    dimensions: {
      household: "single",
      transition: "together",
      stage: "soldier",
      income: "allowance",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "living_with_parents",
      dependants: "none",
    },
    facts: { age: 19, "income.monthly": 1_200 },
  },
  {
    id: "caregiver",
    title: { he: "מטפל", en: "Caregiver" },
    dimensions: {
      household: "multigenerational",
      transition: "together",
      stage: "career",
      income: "mixed",
      status: "resident",
      service: "regular",
      health: "caregiver",
      housing: "renter",
      dependants: "supporting_parents",
    },
    facts: { age: 44, "income.monthly": 12_000, "caregiving.hours_weekly": 20 },
    events: ["caregiving"],
  },
  {
    id: "widowed",
    title: { he: "אלמן או אלמנה", en: "Widowed" },
    dimensions: {
      household: "single",
      transition: "widowed",
      stage: "pre_retirement",
      income: "pension",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "owner",
      dependants: "none",
    },
    facts: { age: 64, "income.monthly": 6_000, "widow.status": true },
    events: ["bereavement"],
  },
  {
    id: "bereaved",
    title: { he: "משפחה שכולה", en: "Bereaved family" },
    dimensions: {
      household: "single",
      transition: "widowed",
      stage: "career",
      income: "mixed",
      status: "resident",
      service: "bereaved_family",
      health: "none_known",
      housing: "renter",
      dependants: "children",
    },
    facts: {
      age: 47,
      "income.monthly": 9_000,
      "children.count": 1,
      "bereavement.date": "2026-02-10",
    },
    events: ["bereavement"],
  },
  {
    id: "disabled",
    title: { he: "אדם עם מוגבלות", en: "Person with a disability" },
    dimensions: {
      household: "single",
      transition: "together",
      stage: "career",
      income: "allowance",
      status: "resident",
      service: "disabled_veteran",
      health: "disability",
      housing: "sheltered_housing",
      dependants: "none",
    },
    facts: {
      age: 52,
      "income.monthly": 4_000,
      "disability.mobility": true,
      "disability.level": 60,
    },
    events: ["disability"],
  },
  {
    id: "low_income",
    title: { he: "הכנסה נמוכה", en: "Low income" },
    dimensions: {
      household: "single_parent",
      transition: "together",
      stage: "career",
      income: "irregular",
      status: "resident",
      service: "regular",
      health: "none_known",
      housing: "renter",
      dependants: "children",
    },
    facts: {
      age: 31,
      "income.monthly": 4_500,
      "children.count": 2,
      "rent.monthly": 3_800,
      "donations.annual": 300,
    },
  },
];

export interface PersonaProblem {
  personaId: string;
  problem: string;
}

/** Every persona row must derive a non-empty playbook with a concrete first check. */
export function validatePersonaManifest(): PersonaProblem[] {
  const problems: PersonaProblem[] = [];
  for (const persona of REQUIRED_PERSONAS) {
    const playbooks = derivePlaybooks(contextFor(persona));
    if (playbooks.length === 0) {
      problems.push({ personaId: persona.id, problem: "no playbook derived" });
      continue;
    }
    for (const playbook of playbooks) {
      if (playbook.checklist.length === 0) {
        problems.push({
          personaId: persona.id,
          problem: `playbook ${playbook.id} has an empty checklist`,
        });
      }
      const hasAction =
        playbook.rightsIds.length > 0 ||
        playbook.protectionChecks.length > 0 ||
        playbook.pensionActions.length > 0;
      if (!hasAction) {
        problems.push({
          personaId: persona.id,
          problem: `playbook ${playbook.id} has no right, protection or pension action`,
        });
      }
    }
  }
  const ids = new Set<string>();
  for (const persona of REQUIRED_PERSONAS) {
    if (ids.has(persona.id))
      problems.push({ personaId: persona.id, problem: "duplicate persona id" });
    ids.add(persona.id);
    if (!persona.title.he.trim() || !persona.title.en.trim()) {
      problems.push({ personaId: persona.id, problem: "title needs he and en" });
    }
  }
  return problems;
}

export function personaPlaybooks(personaId: string) {
  const persona = REQUIRED_PERSONAS.find((row) => row.id === personaId);
  if (!persona) return [];
  return derivePlaybooks(contextFor(persona));
}

export function personaMember(persona: PersonaCoverage): MemberProfile {
  return memberFor(persona);
}
