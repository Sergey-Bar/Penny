import { describe, expect, it } from "vitest";
import {
  evaluateEntitlements,
  evaluateMemberRights,
  estimateFor,
  RIGHTS_BY_ID,
  RIGHTS_CATALOG,
  RIGHTS_MANIFEST,
  topMissingFacts,
  unreferencedRightsCatalogIds,
  validateCatalog,
  validateRightsManifest,
} from "../../packages/core/src/finance360";
import { REQUIRED_PERSONAS } from "../../packages/core/src/finance360/manifests/personas";

describe("finance360 rights catalog", () => {
  it("validates every catalog row with source, date, locale, status and test", () => {
    expect(validateCatalog(RIGHTS_CATALOG)).toEqual([]);
    expect(RIGHTS_CATALOG.length).toBeGreaterThan(30);
  });

  it("maps every manifest row to a disposition with a reason when not supported", () => {
    expect(validateRightsManifest()).toEqual([]);
    const groups = new Set(RIGHTS_MANIFEST.map((row) => row.group));
    for (const group of [
      "old_age_survivors",
      "disability_injury",
      "pregnancy_birth",
      "family_children",
      "work_interruption",
      "service",
      "tax",
      "housing",
    ]) {
      expect(groups.has(group)).toBe(true);
    }
  });

  it("covers every BTL index item named in the plan", () => {
    const ids = new Set(RIGHTS_MANIFEST.map((row) => row.id));
    for (const id of [
      "btl.old_age_pension",
      "btl.survivors",
      "btl.death_grant",
      "btl.general_disability",
      "btl.disabled_child",
      "btl.work_injury",
      "btl.birth_grant",
      "btl.maternity_pay",
      "btl.child_allowance",
      "btl.child_savings",
      "btl.unemployment",
      "btl.income_support",
      "btl.reserve_pay",
      "btl.discharged_soldier_grant",
      "tax.credit_points_refund",
      "housing.arnona_discount",
      "housing.rent_assistance",
      "aliyah.absorption",
      "bereavement.widow_rights",
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it("references catalog ids that exist and keeps informational rows with a reason", () => {
    expect(unreferencedRightsCatalogIds()).toEqual([]);
    for (const row of RIGHTS_MANIFEST) {
      if (row.catalogId) expect(RIGHTS_BY_ID.has(row.catalogId), row.catalogId).toBe(true);
      if (row.disposition !== "supported") expect(row.reason, row.id).toBeTruthy();
    }
  });

  it("marks a single salaried worker as a tax-refund pre-check and needs facts for the rest", () => {
    const results = evaluateEntitlements({
      age: 34,
      "income.kind": "salaried",
      "income.monthly": 12_000,
      "status.residency": "resident",
      "housing.kind": "renter",
      "rent.monthly": 4_000,
      "tax.credit_points": 2.25,
    });
    const tax = results.find((item) => item.catalogId === "tax.credit_points_refund");
    expect(tax?.status).toBe("likely");
    expect(tax?.estimate.min).toBe(Math.round(2.25 * 242 * 12));
    const rent = results.find((item) => item.catalogId === "housing.rent_assistance");
    expect(rent?.status).not.toBe("not_applicable");
  });

  it("returns needs_facts rather than a determination when required facts are missing", () => {
    const results = evaluateEntitlements({ "dependants.kind": "children" });
    const child = results.find((item) => item.catalogId === "btl.child_allowance");
    expect(child?.status).toBe("needs_facts");
    expect(child?.missingFacts).toContain("children.count");
    expect(topMissingFacts(results)[0]?.unlocks).toBeGreaterThanOrEqual(1);
  });

  it("marks receiving items and excludes non-matching items", () => {
    const results = evaluateEntitlements(
      { "service.status": "regular", "status.residency": "resident", "dependants.kind": "none" },
      { receiving: ["btl.child_allowance"] },
    );
    expect(results.find((item) => item.catalogId === "btl.child_allowance")?.status).toBe(
      "already_receiving",
    );
    expect(results.find((item) => item.catalogId === "btl.child_savings")?.status).toBe(
      "not_applicable",
    );
  });

  it("estimates reserve pay in shekels from reserve days", () => {
    const results = evaluateEntitlements({ "reserve.days": 30, "service.status": "reservist" });
    const reserve = results.find((item) => item.catalogId === "btl.reserve_pay");
    expect(reserve?.status).toBe("looks_eligible");
    expect(reserve?.estimate.min).toBe(30 * 250);
    expect(reserve?.estimate.max).toBe(30 * 1_200);
    expect(reserve?.estimate.period).toBe("once");
  });

  it("uses cannot-estimate with a reason for rare items", () => {
    const item = RIGHTS_BY_ID.get("btl.survivors")!;
    const estimate = estimateFor(item, {});
    expect(estimate.min).toBeNull();
    expect(estimate.max).toBeNull();
    expect(estimate.note.length).toBeGreaterThan(10);
  });

  it("evaluates every required persona without an exception and gives an honest status", () => {
    for (const persona of REQUIRED_PERSONAS) {
      const member = { id: persona.id, facts: persona.facts ?? {} };
      const results = evaluateMemberRights(member, { events: persona.events ?? [] });
      expect(results.length).toBeGreaterThan(30);
      for (const result of results) {
        if (result.status === "needs_facts") expect(result.missingFacts.length).toBeGreaterThan(0);
        if (result.status === "looks_eligible" || result.status === "likely") {
          expect(result.factsUsed.length).toBeGreaterThan(0);
        }
        expect(result.source).toMatch(/^https?:\/\//);
        expect(result.officialLink).toMatch(/^https?:\/\//);
      }
    }
  });

  it("never uses advice language in catalog copy", () => {
    for (const item of RIGHTS_CATALOG) {
      const text = `${item.title.en} ${item.summary.en} ${item.reason?.en ?? ""}`.toLowerCase();
      expect(text, item.id).not.toMatch(/\b(buy|switch now|best fund|guaranteed)\b/);
    }
  });
});
