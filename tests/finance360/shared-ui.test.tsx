import { describe, expect, it } from "vitest";
import {
  CoverageMeter,
  EvidenceList,
  MissingFactPrompt,
  RecommendationCard,
  ReviewPackHeader,
  SourceBadge,
} from "@/components/finance360/shared";

describe("finance360 shared UI building blocks", () => {
  it("renders recommendation, evidence and missing-fact blocks without throwing", () => {
    const evidence = [
      {
        kind: "fact" as const,
        label: "children.count",
        value: 2,
        source: "user",
        asOf: "2026-12-23",
      },
    ];
    expect(SourceBadge({ label: "BTL", asOf: "2026-12-23", href: "/rights" })).toBeTruthy();
    expect(EvidenceList({ evidence })).toBeTruthy();
    expect(EvidenceList({ evidence: [] })).toBeNull();
    expect(MissingFactPrompt({ facts: ["income.monthly"] })).toBeTruthy();
    expect(MissingFactPrompt({ facts: [] })).toBeNull();
    expect(CoverageMeter({ covered: 2, total: 5, label: "Facts complete" })).toBeTruthy();
    expect(
      RecommendationCard({
        title: "Review Child allowance",
        why: "The facts match an initial check.",
        nextAction: "Open the rights page",
        deepLink: "/rights",
        source: "https://www.btl.gov.il/benefits/Pages/default.aspx",
        asOf: "2026-12-23",
        evidence,
        missingFacts: [],
        estimate: { min: 300, max: 400, note: "estimate only" },
      }),
    ).toBeTruthy();
    expect(
      ReviewPackHeader({
        title: "360 review pack",
        asOf: "2026-12-23",
        disclaimer: { he: "הערכה בלבד", en: "Estimates only" },
      }),
    ).toBeTruthy();
  });
});
