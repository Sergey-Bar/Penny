import { describe, expect, it } from "vitest";
import { EMPTY_HOUSEHOLD, parseHousehold, type Household } from "@/lib/household";
import {
  LIFE_PROFILES,
  applyLifeAnswer,
  householdRights,
  lifeAnswerOf,
  situationOf,
} from "@/lib/life-profile";
import { relevantStages } from "@/lib/life-stages";

const name = (role: string, n: number) => `${role} ${n}`;
const today = new Date("2026-12-23");
const from = (
  profile: (typeof LIFE_PROFILES)[number],
  children = 0,
  base: Household = EMPTY_HOUSEHOLD,
) => applyLifeAnswer(base, { profile, children, selfEmployed: false }, name);

describe("life profile", () => {
  it.each(LIFE_PROFILES)("%s is stored in a valid household and read back", (profile) => {
    const h = from(profile, 2);
    expect(parseHousehold(h)).toMatchObject(h);
    expect(
      lifeAnswerOf(h, situationOf({ profile, children: 2, selfEmployed: false }))?.profile,
    ).toBe(profile);
  });

  it("gives every life profile a stage of its own", () => {
    expect(relevantStages(from("single"), today)).toEqual(["single"]);
    expect(relevantStages(from("couple"), today)).toEqual(["couple"]);
    expect(relevantStages(from("married"), today)).toEqual(["couple"]);
    expect(relevantStages(from("parents", 2), today)[0]).toBe("kids");
    expect(relevantStages(from("singleParent", 1), today)[0]).toBe("kids");
    expect(relevantStages(from("retired"), today)).toContain("retirement");
  });

  it("keeps the details of people already listed and never invents a marriage", () => {
    const base: Household = {
      ...EMPTY_HOUSEHOLD,
      members: [
        { id: "a", name: "Kid", role: "child", birthYear: 2019 },
        { id: "p", name: "Gran", role: "parent", birthYear: 1950 },
      ],
    };
    const h = from("parents", 2, base);
    expect(h.members.find((m) => m.id === "a")).toMatchObject({ name: "Kid", birthYear: 2019 });
    expect(h.members.some((m) => m.id === "p")).toBe(true);
    expect(h.members.filter((m) => m.role === "child")).toHaveLength(2);
    expect(h.relationshipStatus).toBeNull();
  });

  it("does not drop a pensioner's partner or children", () => {
    const h = from("retired", 0, from("parents", 2));
    expect(h.members.map((m) => m.role)).toEqual(["me", "partner", "child", "child"]);
  });

  it("has no answer for an empty household", () => {
    expect(lifeAnswerOf(EMPTY_HOUSEHOLD)).toBeNull();
  });
});

describe("rights by household", () => {
  it("is empty until the household says something", () => {
    expect(householdRights(EMPTY_HOUSEHOLD, 2026)).toEqual([]);
  });
  it("fits parents, single parents and singles", () => {
    expect(householdRights(from("parents", 1), 2026)).toEqual(["childAllowance", "childSavings"]);
    expect(householdRights(from("singleParent", 1), 2026)).toEqual(
      expect.arrayContaining(["childAllowance", "arnona", "studyGrant"]),
    );
    expect(householdRights(from("married"), 2026)).toEqual([]);
  });
  it("stops counting children at 18", () => {
    const h: Household = {
      ...EMPTY_HOUSEHOLD,
      members: [
        { id: "me", name: "", role: "me", birthYear: null },
        { id: "p", name: "", role: "partner", birthYear: null },
        { id: "c", name: "", role: "child", birthYear: 2005 },
      ],
    };
    expect(householdRights(h, 2026)).not.toContain("childAllowance");
  });
});

describe("changing the answer", () => {
  it("keeps what an earlier answer said about marriage", () => {
    const base = (relationshipStatus: Household["relationshipStatus"]): Household => ({
      ...EMPTY_HOUSEHOLD,
      relationshipStatus,
    });
    expect(from("singleParent", 1, base("widowed")).relationshipStatus).toBe("widowed");
    expect(from("couple", 0, base("commonLaw")).relationshipStatus).toBe("commonLaw");
    expect(from("parents", 1, base("married")).relationshipStatus).toBe("married");
    expect(from("parents", 1, base("commonLaw")).relationshipStatus).toBe("commonLaw");
  });

  it("tells a divorced parent from a divorced person without children", () => {
    expect(from("divorced", 2).structure).toBe("single_parent");
    expect(from("divorced", 0).structure).toBe("single");
  });

  it("drops self-employment and a pension when they no longer apply", () => {
    const base = (incomeShape: Household["incomeShape"]): Household => ({
      ...EMPTY_HOUSEHOLD,
      incomeShape,
    });
    expect(from("single", 0, base("freelancer")).incomeShape).toBeNull();
    expect(from("single", 0, base("pension")).incomeShape).toBeNull();
    const answer = { profile: "single", children: 0, selfEmployed: true } as const;
    expect(applyLifeAnswer(EMPTY_HOUSEHOLD, answer, name).incomeShape).toBe("freelancer");
    expect(situationOf(answer)).toBe("selfEmployed");
  });
});
