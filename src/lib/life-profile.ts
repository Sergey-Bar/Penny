import type { Household, HouseholdMember, MemberRole } from "./household";
import { likelyRights, type Right } from "./life-tools";
import type { UserProfile } from "./plan";

/** The one question first-run asks about life: a tap on one of these fills the household in. */
export const LIFE_PROFILES = [
  "single",
  "couple",
  "married",
  "parents",
  "singleParent",
  "divorced",
  "student",
  "retired",
] as const;
export type LifeProfile = (typeof LIFE_PROFILES)[number];

/** Profiles that ask how many children there are. */
export const WITH_CHILDREN: readonly LifeProfile[] = ["parents", "singleParent", "divorced"];
const WITH_PARTNER: readonly LifeProfile[] = ["couple", "married", "parents"];

export interface LifeAnswer {
  profile: LifeProfile;
  children: number;
  selfEmployed: boolean;
}

/** The profile a stored household already describes, so reopening setup starts from it. */
export function lifeAnswerOf(
  h: Household,
  situation: UserProfile["situation"] = null,
): LifeAnswer | null {
  const children = h.members.filter((m) => m.role === "child").length;
  const partner =
    h.members.some((m) => m.role === "partner") ||
    h.relationshipStatus === "married" ||
    h.relationshipStatus === "commonLaw";
  const profile: LifeProfile | null =
    h.incomeShape === "pension"
      ? "retired"
      : h.relationshipStatus === "divorced"
        ? "divorced"
        : children > 0
          ? partner
            ? "parents"
            : "singleParent"
          : h.relationshipStatus === "married"
            ? "married"
            : partner
              ? "couple"
              : situation === "student"
                ? "student"
                : h.relationshipStatus === "single"
                  ? "single"
                  : null;
  return profile && { profile, children, selfEmployed: h.incomeShape === "freelancer" };
}

/** Writes the answer into the household. People already listed keep their details, and roles the question does not ask about stay. */
export function applyLifeAnswer(
  h: Household,
  { profile, children, selfEmployed }: LifeAnswer,
  nameOf: (role: MemberRole, n: number) => string,
): Household {
  const keep = (role: MemberRole, count: number): HouseholdMember[] => {
    const have = h.members.filter((m) => m.role === role).slice(0, count);
    const ids = new Set(h.members.map((m) => m.id));
    for (let n = have.length + 1; n <= count; n++) {
      let id = role === "child" ? `child-${n}` : role;
      while (ids.has(id)) id += "-new";
      ids.add(id);
      have.push({ id, name: nameOf(role, n), role, birthYear: null });
    }
    return have;
  };
  const partner = WITH_PARTNER.includes(profile);
  const hadPartner = h.members.filter((m) => m.role === "partner").length;
  // A pensioner may well live with a partner and have children; the question does not ask, so nothing is dropped.
  const partners = partner ? 1 : profile === "retired" ? hadPartner : 0;
  const kids = WITH_CHILDREN.includes(profile)
    ? Math.max(profile === "divorced" ? 0 : 1, children)
    : profile === "retired"
      ? h.members.filter((m) => m.role === "child").length
      : 0;
  const status = {
    single: "single",
    student: "single",
    singleParent: h.relationshipStatus === "widowed" ? "widowed" : "single",
    divorced: "divorced",
    married: "married",
    // Living together or raising children says nothing about marriage: only an earlier answer is kept.
    couple: h.relationshipStatus === "commonLaw" ? "commonLaw" : null,
    parents:
      h.relationshipStatus === "married" || h.relationshipStatus === "commonLaw"
        ? h.relationshipStatus
        : null,
    retired: h.relationshipStatus,
  } as const;
  const structure = {
    single: "single",
    student: "single",
    divorced: kids ? "single_parent" : "single",
    singleParent: "single_parent",
    couple: "couple",
    married: "couple",
    parents: "family",
    retired: h.structure,
  } as const;
  return {
    ...h,
    members: [
      ...keep("me", 1),
      ...keep("partner", partners),
      ...keep("child", kids),
      ...h.members.filter((m) => !["me", "partner", "child"].includes(m.role)),
    ],
    relationshipStatus: status[profile],
    structure: structure[profile],
    incomeShape:
      profile === "retired"
        ? "pension"
        : selfEmployed
          ? "freelancer"
          : h.incomeShape === "freelancer" || h.incomeShape === "pension"
            ? null
            : h.incomeShape,
    moneyStyle: partners ? h.moneyStyle : null,
  };
}

/** Which wording the app's guidance uses for this answer. */
export const situationOf = ({ profile, selfEmployed }: LifeAnswer): UserProfile["situation"] =>
  profile === "student"
    ? "student"
    : profile === "retired"
      ? "retired"
      : selfEmployed
        ? "selfEmployed"
        : profile === "parents"
          ? "family"
          : null;

/**
 * State and city rights worth checking for this household. Only what the household itself says: income, rent and
 * reserve duty are asked in the full rights check, never assumed here.
 */
export function householdRights(h: Household, year: number): Right[] {
  if (h.members.length === 0 && !h.relationshipStatus && !h.incomeShape) return [];
  const children = h.members.filter((m) => m.role === "child");
  const adults = h.members.filter((m) => m.role === "me" || m.role === "partner");
  const childAges = children.flatMap((m) => (m.birthYear == null ? [] : [year - m.birthYear]));
  // Grown children no longer count for child rights; a child without a birth year does.
  const kids = children.length - childAges.filter((age) => age >= 18).length;
  const partner = adults.some((m) => m.role === "partner");
  return likelyRights({
    worked: false,
    income: 0,
    kids,
    childAges: childAges.filter((age) => age < 18),
    age55:
      h.incomeShape === "pension" ||
      adults.some((m) => m.birthYear != null && year - m.birthYear >= 55),
    reserveDays: 0,
    renting: false,
    lostJob: false,
    singleParent: kids > 0 && !partner,
    disability: false,
    relationshipStatus: partner ? null : h.relationshipStatus,
  });
}
