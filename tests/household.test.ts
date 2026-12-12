import { describe, expect, it } from "vitest";
import {
  EMPTY_HOUSEHOLD,
  isGentle,
  newId,
  parseHousehold,
  shouldShowWelcome,
  shouldSuggestGentle,
  structureChecks,
} from "@/lib/household";

describe("parseHousehold", () => {
  it("fills defaults from empty input", () => {
    expect(parseHousehold(null)).toEqual(EMPTY_HOUSEHOLD);
  });
  it("parses a household structure and returns its three checks", () => {
    const household = parseHousehold({ structure: "single_parent" });
    expect(household.structure).toBe("single_parent");
    expect(structureChecks(household.structure)).toHaveLength(3);
    expect(structureChecks(null)).toEqual([]);
    expect(() => parseHousehold({ structure: "castle" })).toThrow();
  });

  it("rejects bad roles, dates and amounts", () => {
    expect(() => parseHousehold({ members: [{ id: "a", name: "x", role: "boss" }] })).toThrow();
    expect(() => parseHousehold({ events: [{ id: "a", type: "birth", date: "soon" }] })).toThrow();
  });
  it("suggests gentle mode once after a hard event", () => {
    const h = parseHousehold({ events: [{ id: "a", type: "divorce", date: "2026-01-01" }] });
    expect(shouldSuggestGentle(h)).toBe(true);
    expect(shouldSuggestGentle({ ...h, gentleSuggestionDismissed: true })).toBe(false);
    expect(shouldSuggestGentle({ ...h, gentleMode: true })).toBe(false);
  });
});

describe("isGentle", () => {
  const today = new Date("2026-11-06");
  const ev = (type: "loss" | "wedding", date: string) => ({
    ...EMPTY_HOUSEHOLD,
    events: [{ id: "a", type, date }],
  });
  it("follows gentleMode or a recent hard event", () => {
    expect(isGentle({ ...EMPTY_HOUSEHOLD, gentleMode: true }, today)).toBe(true);
    expect(isGentle(ev("loss", "2026-06-01"), today)).toBe(true);
    expect(isGentle(ev("loss", ""), today)).toBe(true);
    expect(isGentle(ev("loss", "2016-01-01"), today)).toBe(false);
    expect(isGentle(ev("wedding", "2026-10-01"), today)).toBe(false);
    expect(isGentle(ev("loss", "2025-11-06"), today)).toBe(true);
    expect(isGentle(ev("loss", "2025-11-05"), today)).toBe(false);
  });

  it("clamps the 12-month cutoff on a leap day instead of rolling into March", () => {
    const leapDay = new Date("2028-02-29");
    expect(isGentle(ev("loss", "2027-02-28"), leapDay)).toBe(true);
    expect(isGentle(ev("loss", "2027-02-27"), leapDay)).toBe(false);
  });
});

describe("parseHousehold validation details", () => {
  it("keeps valid members, trims text, rounds birth years and honors booleans", () => {
    const household = parseHousehold({
      members: [{ id: "m1", name: "  Dana  ", role: "partner", birthYear: 1985.6 }],
      incomeShape: "freelancer",
      moneyStyle: "joint",
      gentleMode: true,
      gentleSuggestionDismissed: true,
      welcomeDismissed: true,
      events: [{ id: "e1", type: "movedIn", date: "2026-02-03" }],
    });

    expect(household).toEqual({
      members: [
        {
          id: "m1",
          name: "Dana",
          role: "partner",
          birthYear: 1986,
          allowanceRecipientId: null,
        },
      ],
      incomeShape: "freelancer",
      moneyStyle: "joint",
      relationshipStatus: null,
      structure: null,
      aliyahDate: null,
      gentleMode: true,
      gentleSuggestionDismissed: true,
      welcomeDismissed: true,
      events: [{ id: "e1", type: "movedIn", date: "2026-02-03" }],
    });
  });

  it("loads old JSON and the new household fields", () => {
    const old = parseHousehold({ members: [{ id: "m1", name: "Dana", role: "me" }] });
    expect(old.relationshipStatus).toBeNull();
    expect(old.aliyahDate).toBeNull();
    expect(old.members[0].allowanceRecipientId).toBeNull();

    const current = parseHousehold({
      relationshipStatus: "commonLaw",
      aliyahDate: "2024-01-15",
      members: [
        { id: "m1", name: "Dana", role: "me" },
        { id: "c1", name: "Noa", role: "child", allowanceRecipientId: "m1" },
      ],
    });
    expect(current.relationshipStatus).toBe("commonLaw");
    expect(current.aliyahDate).toBe("2024-01-15");
    expect(current.members[1].allowanceRecipientId).toBe("m1");
    expect(() => parseHousehold({ aliyahDate: "15/01/2024" })).toThrow();
    expect(() => parseHousehold({ relationshipStatus: "engaged" })).toThrow();
    expect(() =>
      parseHousehold({
        members: [{ id: "c", name: "Noa", role: "child", allowanceRecipientId: 3 }],
      }),
    ).toThrow();
  });

  it("treats non-true booleans as false and accepts a member without a birth year", () => {
    const household = parseHousehold({
      members: [{ id: "m1", name: "Dana", role: "me", birthYear: null }],
      gentleMode: "yes",
      welcomeDismissed: 1,
    });

    expect(household.members[0].birthYear).toBeNull();
    expect(household.gentleMode).toBe(false);
    expect(household.welcomeDismissed).toBe(false);
  });

  it("rejects empty or oversized text, unknown values and bad limits", () => {
    expect(() => parseHousehold({ members: [] })).not.toThrow();
    expect(() => parseHousehold({ members: [{ id: "", name: "x", role: "me" }] })).toThrow();
    expect(() =>
      parseHousehold({ members: [{ id: "x".repeat(41), name: "x", role: "me" }] }),
    ).toThrow();
    expect(() => parseHousehold({ members: [{ id: "1", name: "   ", role: "me" }] })).toThrow();
    expect(() => parseHousehold({ incomeShape: "lottery" })).toThrow();
    expect(() => parseHousehold({ moneyStyle: "solo" })).toThrow();
    expect(() =>
      parseHousehold({
        members: Array.from({ length: 101 }, (_, i) => ({ id: String(i), name: "x", role: "me" })),
      }),
    ).toThrow();
  });

  it("rejects negative or non-finite amounts and members that are not objects", () => {
    expect(() =>
      parseHousehold({ members: [{ id: "1", name: "x", role: "me", birthYear: -1 }] }),
    ).toThrow();
    expect(() =>
      parseHousehold({ members: [{ id: "1", name: "x", role: "me", birthYear: Infinity }] }),
    ).toThrow();
    expect(() =>
      parseHousehold({ members: [{ id: "1", name: "x", role: "me", birthYear: 1e11 }] }),
    ).toThrow();
    expect(() => parseHousehold({ members: "not a list" })).toThrow();
    expect(() => parseHousehold({ events: "not a list" })).toThrow();
    expect(() => parseHousehold({ members: [{ id: 1, name: "x", role: "me" }] })).toThrow();
    expect(() =>
      parseHousehold({ members: [{ id: "1", name: "x", role: "me", birthYear: "1985" }] }),
    ).toThrow();
    expect(() =>
      parseHousehold({ events: [{ id: "e", type: "birth", date: 20260101 }] }),
    ).toThrow();
  });
});

describe("shouldShowWelcome", () => {
  it("shows the welcome only before the household has any detail", () => {
    expect(shouldShowWelcome(EMPTY_HOUSEHOLD)).toBe(true);
    expect(shouldShowWelcome({ ...EMPTY_HOUSEHOLD, welcomeDismissed: true })).toBe(false);
    expect(
      shouldShowWelcome({
        ...EMPTY_HOUSEHOLD,
        members: [{ id: "m", name: "Dana", role: "me", birthYear: null }],
      }),
    ).toBe(false);
    expect(shouldShowWelcome({ ...EMPTY_HOUSEHOLD, incomeShape: "salaried" })).toBe(false);
    expect(shouldShowWelcome({ ...EMPTY_HOUSEHOLD, moneyStyle: "joint" })).toBe(false);
  });
});

describe("newId", () => {
  it("returns a short alphanumeric id", () => {
    const id = newId();
    expect(id).toMatch(/^[a-z0-9]+$/);
    expect(id.length).toBeGreaterThan(0);
    expect(id.length).toBeLessThanOrEqual(8);
  });
});
