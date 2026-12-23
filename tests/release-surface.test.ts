import { beforeEach, describe, expect, it, vi } from "vitest";
import * as misc from "@/lib/api/misc";
import {
  COPY,
  confidenceFor,
  fill,
  offerForMatch,
  shortDate,
  sortBenefitMatches,
} from "@/lib/benefits/display";
import {
  parseCategorizationMode,
  planCategorization,
  suggestionSource,
} from "@/lib/import/categorize-policy";
import type { BenefitMatch, BenefitOffer } from "@/lib/benefits/types";
import type { CategoryDecision } from "@/lib/import/types";

const response = (body: unknown = { ok: true }) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

const calls: { url: string; init?: RequestInit }[] = [];

vi.stubGlobal(
  "fetch",
  vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return response();
  }),
);

beforeEach(() => {
  calls.length = 0;
});

describe("api misc wrappers", () => {
  it("calls every endpoint, including query and form variants", async () => {
    await misc.getBusinessProfile();
    await misc.saveBusinessProfile({ enabled: true, profile: {} });
    await misc.getBusinessVat();
    await misc.getBusinessVat("2026-01-01", "2026-01-31");
    await misc.getBusinessReport("2026-01-01", "2026-01-31");
    await misc.askQuestion("can I afford it?");
    await misc.getLifeProgress();
    await misc.saveLifeProgress({ step: ["done"] });
    await misc.getCreditScores();
    await misc.addCreditScore({ date: "2026-01-01", score: 700, bureau: "bdi" });
    await misc.deleteCreditScore(3);
    await misc.getSavingsDone();
    await misc.setSavingDone("fees", 1200, true);
    await misc.getVaultDocuments();
    const file = new File(["data"], "id.pdf", { type: "application/pdf" });
    await misc.uploadVaultDocument(file, "identity", {
      name: "ID",
      tags: "family",
      expiresAt: "2030-01-01",
      owner: "Dana",
      linkedType: "person",
      linkedId: 7,
    });
    await misc.uploadVaultDocument(file, "tax");
    await misc.deleteVaultDocument(9);

    const urls = calls.map((call) => call.url);
    expect(urls).toContain("/api/v3/business/profile");
    expect(urls).toContain("/api/v3/business/vat?from=2026-01-01&to=2026-01-31");
    expect(urls).toContain("/api/v3/business?from=2026-01-01&to=2026-01-31");
    expect(urls).toContain("/api/vault/9");
    expect(calls.filter((call) => call.url === "/api/vault")).toHaveLength(3);
    const form = calls.find((call) => call.init?.body instanceof FormData)?.init?.body as FormData;
    expect(form.get("linkedId")).toBe("7");
    expect(form.get("owner")).toBe("Dana");
    expect(form.get("category")).toBe("identity");
    expect(calls.find((call) => call.url === "/api/vault/9")?.init?.method).toBe("DELETE");
  });
});

function match(overrides: Partial<BenefitMatch> = {}): BenefitMatch {
  return {
    id: "m1",
    benefitId: "o1",
    opportunityType: "fees",
    title: "t",
    reason: "r",
    evidence: [],
    estimatedAnnualSaving: 500,
    savingBasis: "b",
    confidence: "high",
    eligibility: "likely",
    kind: "partnerOffer",
    actionHref: "/x",
    dismissKey: "k",
    stale: false,
    ...overrides,
  };
}

function offer(id: string, sortValue = 1, steps = 2): BenefitOffer {
  return {
    id,
    category: "bank",
    partner: id,
    eligibility: {
      newCustomerOnly: false,
      minDeposit: null,
      minMonthlyTransfer: null,
      minActivityDays: null,
      requiresCode: null,
      earlyClosurePenalty: false,
    },
    ctaUrl: "/",
    termsUrl: "/",
    sourceUrl: "/",
    validFrom: "2026-01-01",
    validUntil: null,
    lastVerified: "2026-12-01",
    affiliate: false,
    disclosure: { he: "", en: "", ru: "", fr: "" },
    translations: {
      he: {
        title: id,
        summary: "",
        valueLabel: "",
        steps: Array(steps).fill("s"),
        terms: "",
        eligibilityNote: "",
      },
      en: { title: id, summary: "", valueLabel: "", steps: [], terms: "", eligibilityNote: "" },
      ru: { title: id, summary: "", valueLabel: "", steps: [], terms: "", eligibilityNote: "" },
      fr: { title: id, summary: "", valueLabel: "", steps: [], terms: "", eligibilityNote: "" },
    },
    match: { opportunityTypes: [], categories: [], maxSaving: 1000, estimatedValue: 500 },
    sortValue,
  };
}

describe("benefit display helpers", () => {
  it("fills placeholders and keeps unknown ones", () => {
    expect(fill("{a}-{b}", { a: 1 })).toBe("1-{b}");
    expect(fill("no placeholders", {})).toBe("no placeholders");
  });

  it("formats a short date in every supported locale", () => {
    for (const locale of ["he", "en", "ru"] as const) {
      expect(shortDate("2026-12-01", locale)).toContain("2026");
    }
  });

  it("assigns confidence at every threshold", () => {
    expect(confidenceFor(300, 6)).toBe("high");
    expect(confidenceFor(299, 12)).toBe("medium");
    expect(confidenceFor(100, 3)).toBe("medium");
    expect(confidenceFor(99, 12)).toBe("low");
  });

  it("finds an offer and returns undefined when it is missing", () => {
    expect(offerForMatch(match(), [offer("o1")])?.id).toBe("o1");
    expect(offerForMatch(match({ benefitId: "o2" }), [offer("o1")])).toBeUndefined();
  });

  it("orders by saving first, then confidence", () => {
    const sorted = sortBenefitMatches(
      [
        match({ id: "1", benefitId: "a", estimatedAnnualSaving: 900, confidence: "high" }),
        match({ id: "2", benefitId: "b", estimatedAnnualSaving: 500, confidence: "high" }),
        match({ id: "3", benefitId: "c", estimatedAnnualSaving: 500, confidence: "low" }),
        match({ id: "4", benefitId: "d", estimatedAnnualSaving: 100, confidence: "high" }),
      ],
      [offer("a"), offer("b"), offer("c"), offer("d")],
    );
    expect(sorted.map((row) => row.id)).toEqual(["1", "2", "3", "4"]);
  });

  it("breaks ties by fewer steps, catalogue order and then id", () => {
    const bySteps = sortBenefitMatches(
      [
        match({ id: "1", benefitId: "long", confidence: "high" }),
        match({ id: "2", benefitId: "short", confidence: "high" }),
      ],
      [offer("long", 9, 3), offer("short", 9, 1)],
    );
    expect(bySteps.map((row) => row.id)).toEqual(["2", "1"]);

    const byOrder = sortBenefitMatches(
      [
        match({ id: "1", benefitId: "later", confidence: "high" }),
        match({ id: "2", benefitId: "first", confidence: "high" }),
      ],
      [offer("later", 5, 1), offer("first", 1, 1)],
    );
    expect(byOrder.map((row) => row.id)).toEqual(["2", "1"]);

    const byId = sortBenefitMatches(
      [match({ id: "b", benefitId: "x" }), match({ id: "a", benefitId: "x" })],
      [],
    );
    expect(byId.map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("ships copy for all three locales", () => {
    expect(COPY.he.feesTitle).toBeTruthy();
    expect(COPY.en.feesTitle).toBeTruthy();
    expect(COPY.ru.feesTitle).toBeTruthy();
  });
});

describe("categorization labels", () => {
  const decision = (source: CategoryDecision["source"]): CategoryDecision => ({
    categoryId: 1,
    source,
    confidence: 1,
    alternatives: [],
    reasons: [],
  });

  it("maps every engine source, including the fallback", () => {
    expect(suggestionSource("user")).toBe("user");
    expect(suggestionSource("file")).toBe("file");
    expect(suggestionSource("rule")).toBe("rule");
    expect(suggestionSource("unknown" as never)).toBe("local-model");
  });

  it("defaults a nonsense mode and keeps valid ones", () => {
    expect(parseCategorizationMode("review")).toBe("review");
    expect(parseCategorizationMode("nonsense")).toBe("hybrid");
    expect(planCategorization(decision("memory"), "hybrid").needsReview).toBe(true);
  });
});
