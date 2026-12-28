import { describe, expect, it } from "vitest";
import {
  derivePlaybooks,
  derivePlaybooksForMember,
  playbookDefinitionIds,
  validatePersonaManifest,
} from "../../packages/core/src/finance360";
import {
  personaPlaybooks,
  REQUIRED_PERSONAS,
} from "../../packages/core/src/finance360/manifests/personas";
import type { MemberProfile } from "../../packages/core/src/finance360/types";

describe("finance360 persona playbooks", () => {
  it("gives every required persona a playbook with no empty state", () => {
    expect(validatePersonaManifest()).toEqual([]);
    for (const persona of REQUIRED_PERSONAS) {
      const playbooks = personaPlaybooks(persona.id);
      expect(playbooks.length, persona.id).toBeGreaterThan(0);
      expect(
        playbooks.some((playbook) => playbook.id === "household_360"),
        persona.id,
      ).toBe(true);
      for (const playbook of playbooks) {
        expect(playbook.checklist.length, `${persona.id}:${playbook.id}`).toBeGreaterThan(0);
        expect(
          playbook.rightsIds.length +
            playbook.protectionChecks.length +
            playbook.pensionActions.length,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("covers every named playbook from the plan", () => {
    const manifest = derivePlaybooks({
      dimensions: {
        household: "single_parent",
        transition: "divorced",
        stage: "pensioner",
        income: "pension",
        status: "new_immigrant",
        service: "reservist",
        health: "caregiver",
        housing: "owner",
        dependants: "shared_custody",
      },
      facts: {
        "income.monthly": 4_000,
        "reserve.days": 10,
        "caregiving.hours_weekly": 15,
        age: 67,
      },
      events: ["divorce", "pension_division", "reservist_call_up", "caregiving"],
    }).map((playbook) => playbook.id);
    for (const required of [
      "two_household_divorce",
      "pension_division",
      "child_support",
      "reservist_pay",
      "pensioner_income_calendar",
      "caregiver_documents",
      "household_360",
    ]) {
      expect(manifest.includes(required), required).toBe(true);
    }
    expect(manifest.includes("new_parent")).toBe(false);
    expect(manifest.includes("job_loss")).toBe(false);
  });

  it("triggers stay inside the documented definition list", () => {
    const known = new Set(playbookDefinitionIds());
    const playbooks = derivePlaybooks({
      dimensions: {
        household: "couple",
        transition: "together",
        stage: "career",
        income: "salaried",
        status: "resident",
        service: "regular",
        health: "none_known",
        housing: "owner",
        dependants: "children",
      },
      facts: { "children.count": 2, "income.monthly": 20_000, age: 40 },
      events: ["birth"],
    });
    for (const playbook of playbooks) expect(known.has(playbook.id)).toBe(true);
  });

  it("opens gentle mode for hard events and ranks safety, cash and documents first", () => {
    const playbooks = derivePlaybooks({
      dimensions: {
        household: "single_parent",
        transition: "divorced",
        stage: "career",
        income: "none",
        status: "resident",
        service: "regular",
        health: "none_known",
        housing: "renter",
        dependants: "shared_custody",
      },
      facts: { "income.monthly": 0 },
      events: ["job_loss", "divorce"],
    });
    const jobLoss = playbooks.find((playbook) => playbook.id === "job_loss");
    expect(jobLoss?.gentle).toBe(true);
    const first = jobLoss?.checklist[0]?.id;
    expect(["safety", "cash", "documents"]).toContain(first);
  });

  it("derives the same playbooks for a member profile", () => {
    const member: MemberProfile = {
      id: "m1",
      facts: {
        "service.status": "reservist",
        "reserve.days": 21,
        "household.kind": "single",
        "income.kind": "salaried",
        "income.monthly": 11_000,
        age: 27,
      },
    };
    const ids = derivePlaybooksForMember(member).map((playbook) => playbook.id);
    expect(ids).toContain("reservist_pay");
    expect(ids).toContain("household_360");
  });
});
