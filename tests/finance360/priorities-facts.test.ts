import { describe, expect, it } from "vitest";
import {
  buildRecommendation,
  containsAdviceLanguage,
  hasCompleteEvidence,
  homeTopActions,
  prioritizeRecommendations,
} from "../../packages/core/src/finance360/prioritize";
import {
  redactFactsForLog,
  validateFact,
  visibleFactsFor,
  mergeFacts,
  isForbiddenFactKey,
  isSensitiveFactKey,
} from "../../packages/core/src/finance360/facts";

const base = {
  title: "Check the birth grant",
  why: "A birth was recorded; the birth grant may apply.",
  evidence: [
    { kind: "fact" as const, label: "children.count", value: 1, factKey: "children.count" },
  ],
  missingFacts: [],
  estimate: { min: 1_700, max: 2_100 },
  confidence: 0.8,
  nextAction: "Open the rights page and review the documents.",
  deepLink: "/rights",
  source: "https://www.btl.gov.il/benefits/Pages/default.aspx",
  asOf: "2026-12-23",
};

describe("finance360 prioritization", () => {
  it("orders by safety and deadline, then impact and certainty", () => {
    const safety = buildRecommendation({
      ...base,
      kind: "safety",
      title: "Cover food and housing first",
    });
    const benefit = buildRecommendation({
      ...base,
      kind: "rights",
      title: "Check a benefit",
      estimate: { min: 0, max: 500 },
    });
    const deadline = buildRecommendation({
      ...base,
      kind: "deadline",
      title: "Submit before the deadline",
      dueDate: "2026-12-25",
    });
    const sorted = prioritizeRecommendations([benefit, safety, deadline], "2026-12-23");
    expect(sorted[0].kind).toBe("deadline");
    expect(sorted[1].kind).toBe("safety");
    expect(sorted[2].kind).toBe("rights");
  });

  it("caps Home at three evidence-backed actions and hides closed or expired ones", () => {
    const items = [
      buildRecommendation({ ...base, kind: "rights", title: "One", deepLink: "/1" }),
      buildRecommendation({ ...base, kind: "rights", title: "Two", deepLink: "/2" }),
      buildRecommendation({ ...base, kind: "rights", title: "Three", deepLink: "/3" }),
      buildRecommendation({ ...base, kind: "rights", title: "Four", deepLink: "/4" }),
      buildRecommendation({
        ...base,
        kind: "rights",
        title: "Done",
        deepLink: "/5",
        status: "done",
      }),
      buildRecommendation({
        ...base,
        kind: "rights",
        title: "Expired",
        deepLink: "/6",
        expiresAt: "2026-01-01T00:00:00.000Z",
      }),
    ];
    const top = homeTopActions(items, "2026-12-23");
    expect(top).toHaveLength(3);
    expect(top.every((item) => item.status === "open")).toBe(true);
    expect(homeTopActions(items, "2026-12-23", 10)).toHaveLength(3);
  });

  it("requires evidence and neutral wording", () => {
    expect(() => buildRecommendation({ ...base, kind: "rights", evidence: [] })).toThrow(
      /evidence/,
    );
    expect(() =>
      buildRecommendation({ ...base, kind: "rights", title: "Buy the best fund now" }),
    ).toThrow(/forbidden/);
    expect(containsAdviceLanguage("Switch now to this product")).toBe(true);
    expect(containsAdviceLanguage("This may be eligible; worth checking")).toBe(false);
    const rec = buildRecommendation({ ...base, kind: "rights" });
    expect(hasCompleteEvidence(rec)).toBe(true);
    expect(rec.expiresAt).toBeTruthy();
    expect(rec.priority).toBeGreaterThan(0);
  });
});

describe("finance360 facts and privacy", () => {
  it("rejects national IDs, medical records and credentials from the fact graph", () => {
    for (const key of [
      "national_id",
      "medical.diagnosis",
      "bank.password",
      "api_token",
      "credit_card.number",
    ]) {
      expect(isForbiddenFactKey(key), key).toBe(true);
      expect(validateFact({ key, value: "x" }).ok, key).toBe(false);
    }
    expect(validateFact({ key: "income.monthly", value: 10_000 }).ok).toBe(true);
    expect(validateFact({ key: "age", value: Number.NaN }).ok).toBe(false);
    expect(mergeFacts({}, [{ key: "password", value: "secret" }]).rejected).toEqual(["password"]);
  });

  it("marks sensitive categories and redacts them for logs", () => {
    expect(isSensitiveFactKey("health.status")).toBe(true);
    expect(isSensitiveFactKey("income.monthly")).toBe(false);
    const redacted = redactFactsForLog({ "health.status": "disability", "income.monthly": 9_000 });
    expect(redacted["health.status"]).toBe("[redacted]");
    expect(redacted["income.monthly"]).toBe(9_000);
  });

  it("keeps private facts away from partners and redacts summary sensitive facts", () => {
    const member = {
      id: "m1",
      visibility: "private" as const,
      facts: { "income.monthly": 12_000, "health.status": "disability" },
    };
    expect(visibleFactsFor(member, { role: "partner" })).toEqual({});
    expect(visibleFactsFor(member, { role: "self" })).toEqual(member.facts);
    expect(visibleFactsFor({ ...member, visibility: "shared" }, { role: "partner" })).toEqual(
      member.facts,
    );
    const summary = visibleFactsFor({ ...member, visibility: "summary" }, { role: "partner" }, [
      { granteeRole: "partner", factKey: "income.monthly", access: "summary" },
    ]);
    expect(summary["income.monthly"]).toBe("•••");
  });
});
