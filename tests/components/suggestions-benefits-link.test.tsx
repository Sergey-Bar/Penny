import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SuggestionsCard } from "@/components/home/suggestions-card";
import type { BenefitMatch } from "@/lib/benefits";
import type { Suggestion } from "@/lib/suggestions";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const fees: Suggestion = { key: "fees:2026", type: "fees", yearly: 300, count: 6 };
const interest: Suggestion = { key: "interest:2026", type: "interest", yearly: 420 };

const partnerMatch: BenefitMatch = {
  id: "benefit-match:onezero-bank:fees",
  benefitId: "onezero-bank",
  opportunityType: "fees",
  title: "ONE ZERO",
  reason: "The bank charged ₪300 in account and card fees.",
  evidence: [],
  estimatedAnnualSaving: 300,
  savingBasis: "Based on actual fees.",
  confidence: "high",
  eligibility: "checkTerms",
  kind: "partnerOffer",
  actionHref: "https://example.com",
  dismissKey: "benefit:onezero-bank",
  stale: false,
};

const reviewMatch: BenefitMatch = {
  id: "benefit-match:review:overdraft",
  benefitId: "review:overdraft",
  opportunityType: "interest",
  title: "Overdraft interest",
  reason: "Overdraft interest cost you ₪420 a year.",
  evidence: [],
  estimatedAnnualSaving: 420,
  savingBasis: "Based on the last 12 months.",
  confidence: "medium",
  eligibility: "checkTerms",
  kind: "reviewOnly",
  actionHref: "/loans",
  dismissKey: "benefit:review:overdraft",
  stale: false,
};

describe("SuggestionsCard benefits links", () => {
  it("links a fee suggestion to the matching Benefits tab", async () => {
    stubFetch((input) => {
      const url = String(input);
      if (url.startsWith("/api/suggestions"))
        return jsonResponse({
          suggestions: [fees, interest],
          benefitMatches: [partnerMatch, reviewMatch],
          dismissed: [],
          stageHints: [],
        });
      if (url.startsWith("/api/plan")) return jsonResponse({ plan: null, goals: [] });
      return jsonResponse({});
    });
    renderWithQuery(<SuggestionsCard />);

    const link = await screen.findByRole("link", { name: "suggestions.seeBenefits" });
    expect(link).toHaveAttribute("href", "/benefits?filter=forYou");
    const review = screen.getByRole("link", { name: "suggestions.checkOptions" });
    expect(review).toHaveAttribute("href", "/loans");
  });
});
