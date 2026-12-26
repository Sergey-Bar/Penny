import { describe, expect, it } from "vitest";
import {
  selectInsights,
  suggestionToInsight,
  validateInsightEvidence,
  type InsightDraft,
} from "@/lib/insight-evidence";
import type { Suggestion } from "@/lib/suggestions";

const today = "2026-12-10";

const CASES: { type: string; suggestion: Suggestion }[] = [
  {
    type: "policy",
    suggestion: {
      key: "policy:1",
      type: "policy",
      name: "Health",
      policyKind: "health",
      monthly: 120,
    },
  },
  {
    type: "debt",
    suggestion: { key: "debt:1", type: "debt", name: "Home", debtType: "mortgage", monthly: 900 },
  },
  {
    type: "portfolio",
    suggestion: { key: "portfolio:1", type: "portfolio", name: "Broker", monthly: 300 },
  },
  { type: "fees", suggestion: { key: "fees:1", type: "fees", yearly: 240, count: 4 } },
  {
    type: "commissions",
    suggestion: { key: "commissions:1", type: "commissions", yearly: 300, count: 5 },
  },
  { type: "interest", suggestion: { key: "interest:1", type: "interest", yearly: 300 } },
  { type: "fx", suggestion: { key: "fx:1", type: "fx", yearly: 150 } },
  {
    type: "duplicate",
    suggestion: {
      key: "duplicate:1",
      type: "duplicate",
      name: "Shop",
      amount: 120,
      date: "2026-12-01",
    },
  },
  {
    type: "price",
    suggestion: { key: "price:1", type: "price", name: "Plan", from: 100, to: 120 },
  },
  { type: "payday", suggestion: { key: "payday:1", type: "payday", day: 10 } },
  {
    type: "rule",
    suggestion: {
      key: "rule:1",
      type: "rule",
      merchant: "Shop",
      categoryId: 3,
      categoryName: "Food",
      count: 4,
    },
  },
  {
    type: "fxMarkup",
    suggestion: { key: "fxMarkup:1", type: "fxMarkup", total: 120, avgPct: 2.5, count: 4 },
  },
  {
    type: "leak",
    suggestion: { key: "leak:1", type: "leak", name: "Coffee", count: 7, monthly: 45 },
  },
  {
    type: "taxRefund",
    suggestion: {
      key: "taxRefund:1",
      type: "taxRefund",
      year: 2025,
      reason: "twoEmployers",
      payers: 2,
      months: 12,
    },
  },
  {
    type: "spike",
    suggestion: {
      key: "spike:1",
      type: "spike",
      category: "Food",
      current: 300,
      avg: 100,
      pct: 200,
    },
  },
  {
    type: "emergency",
    suggestion: { key: "emergency:1", type: "emergency", months: 1.5, target: 30_000 },
  },
  { type: "idle", suggestion: { key: "idle:1", type: "idle", amount: 10_000, buffer: 3000 } },
  {
    type: "pensionGap",
    suggestion: {
      key: "pensionGap:1",
      type: "pensionGap",
      name: "Fund",
      member: null,
      expectedMonth: "2026-11",
      lastDeposit: "2026-08",
      monthsMissing: 3,
      thresholdMonths: 2,
      regularDeposit: 1000,
    },
  },
];

const validDraft = (): InsightDraft =>
  suggestionToInsight(
    { key: "fees:42", type: "fees", yearly: 240, count: 4 } satisfies Suggestion,
    today,
  );

describe("evidence contract", () => {
  for (const entry of CASES) {
    it(`grounds every ${entry.type} insight with a source, an as-of date and a formula`, () => {
      const draft = suggestionToInsight(entry.suggestion, today);

      expect(validateInsightEvidence(draft)).toEqual([]);
      expect(draft.evidence.length).toBeGreaterThan(0);
      for (const evidence of draft.evidence) {
        expect(evidence.id).toBeTruthy();
        expect(evidence.label).toBeTruthy();
        expect(evidence.asOf).toMatch(/^\d{4}-\d{2}(-\d{2})?$/);
        expect(evidence.href.startsWith("/")).toBe(true);
      }
    });
  }

  it("rejects an insight with no evidence", () => {
    const draft = validDraft();
    draft.evidence = [];

    expect(validateInsightEvidence(draft)).toContainEqual(
      expect.objectContaining({ code: "no_evidence" }),
    );
  });

  it("rejects a money insight without a formula or citation", () => {
    const draft = validDraft();
    draft.evidence[0].formula = "";

    expect(validateInsightEvidence(draft)).toContainEqual(
      expect.objectContaining({ code: "missing_formula" }),
    );
  });

  it("rejects an evidence row without a usable as-of date", () => {
    const draft = validDraft();
    draft.evidence[0].asOf = "last month";

    expect(validateInsightEvidence(draft)).toContainEqual(
      expect.objectContaining({ code: "bad_as_of", evidenceIndex: 0 }),
    );
    for (const impossible of ["2026-13", "2026-00", "2026-02-30", "2026-04-31"]) {
      draft.evidence[0].asOf = impossible;
      expect(validateInsightEvidence(draft)).toContainEqual(
        expect.objectContaining({ code: "bad_as_of", evidenceIndex: 0 }),
      );
    }
  });

  it("rejects a draft-level confidence outside the 0..1 contract", () => {
    const draft = validDraft();
    draft.confidence = 2;

    expect(validateInsightEvidence(draft)).toContainEqual(
      expect.objectContaining({ code: "bad_confidence" }),
    );
  });

  it("rejects an evidence row with no source identity", () => {
    const draft = validDraft();
    draft.evidence[0].label = "";

    expect(validateInsightEvidence(draft)).toContainEqual(
      expect.objectContaining({ code: "missing_source", evidenceIndex: 0 }),
    );
  });

  it("rejects an evidence row with no as-of date at all", () => {
    const draft = validDraft();
    draft.evidence[0].asOf = "";

    expect(validateInsightEvidence(draft)).toContainEqual(
      expect.objectContaining({ code: "missing_as_of", evidenceIndex: 0 }),
    );
  });

  it("rejects a confidence outside the 0..1 contract", () => {
    const draft = validDraft();
    draft.evidence[0].confidence = 1.4;

    expect(validateInsightEvidence(draft)).toContainEqual(
      expect.objectContaining({ code: "bad_confidence" }),
    );
  });

  it("rejects evidence that leaves the local app", () => {
    const draft = validDraft();
    draft.evidence[0].href = "https://example.com";

    expect(validateInsightEvidence(draft)).toContainEqual(
      expect.objectContaining({ code: "bad_href" }),
    );
    for (const external of ["//evil.example", "/\\evil.example"]) {
      draft.evidence[0].href = external;
      expect(validateInsightEvidence(draft)).toContainEqual(
        expect.objectContaining({ code: "bad_href" }),
      );
    }
  });

  it("keeps an invalid draft out of the feed", () => {
    const draft = validDraft();
    draft.evidence[0].formula = "";

    expect(selectInsights([draft])).toEqual([]);
  });
});
