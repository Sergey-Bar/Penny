import { describe, expect, it } from "vitest";
import {
  DEFAULT_CATEGORIZATION_MODE,
  HYBRID_WRITE_CONFIDENCE,
  parseCategorizationMode,
  planCategorization,
  suggestionSource,
} from "@/lib/import/categorize-policy";
import type { CategoryDecision, CategorySource } from "@/lib/import/types";

function decision(source: CategorySource, confidence = 0.8): CategoryDecision {
  return {
    categoryId: source === "none" ? null : 12,
    source,
    confidence,
    alternatives: [],
    reasons: [],
  };
}

describe("categorization policy", () => {
  it("defaults unknown values to hybrid", () => {
    expect(parseCategorizationMode(undefined)).toBe("hybrid");
    expect(parseCategorizationMode("nonsense")).toBe("hybrid");
    expect(parseCategorizationMode("auto")).toBe("auto");
    expect(DEFAULT_CATEGORIZATION_MODE).toBe("hybrid");
  });

  it("writes certain sources and suggests the rest in hybrid", () => {
    for (const source of ["dictionary", "rule", "file", "user"] as const) {
      const plan = planCategorization(decision(source), "hybrid");
      expect(plan.autoWrite).toBe(true);
      expect(plan.needsReview).toBe(false);
    }
    for (const source of ["memory", "pattern", "ai"] as const) {
      const plan = planCategorization(decision(source), "hybrid");
      expect(plan.autoWrite).toBe(false);
      expect(plan.needsReview).toBe(true);
      expect(plan.reason).toBe("suggested");
    }
  });

  it("does not write an uncertain dictionary hit in hybrid", () => {
    const plan = planCategorization(
      decision("dictionary", HYBRID_WRITE_CONFIDENCE - 0.01),
      "hybrid",
    );
    expect(plan.autoWrite).toBe(false);
    expect(plan.needsReview).toBe(true);
  });

  it("queues every inferred category in review and keeps an explicit user pick", () => {
    for (const source of ["dictionary", "rule", "file", "memory", "pattern", "ai"] as const) {
      const plan = planCategorization(decision(source), "review");
      expect(plan.autoWrite).toBe(false);
      expect(plan.needsReview).toBe(true);
    }
    expect(planCategorization(decision("user"), "review").autoWrite).toBe(true);
  });

  it("writes every produced category in auto", () => {
    for (const source of ["dictionary", "rule", "file", "memory", "pattern", "ai"] as const) {
      const plan = planCategorization(decision(source), "auto");
      expect(plan.autoWrite).toBe(true);
      expect(plan.needsReview).toBe(false);
    }
  });

  it("does nothing without a category", () => {
    const plan = planCategorization(decision("none", 0), "auto");
    expect(plan.categoryId).toBeNull();
    expect(plan.autoWrite).toBe(false);
    expect(plan.needsReview).toBe(false);
    expect(plan.reason).toBe("none");
  });

  it("maps engine sources to the label a person sees", () => {
    expect(suggestionSource("dictionary")).toBe("dictionary");
    expect(suggestionSource("pattern")).toBe("local-model");
    expect(suggestionSource("memory")).toBe("memory");
    expect(suggestionSource("ai", "ollama")).toBe("ollama");
    expect(suggestionSource("ai", "cloud")).toBe("cloud");
    expect(suggestionSource("ai")).toBe("cloud");
  });
});
