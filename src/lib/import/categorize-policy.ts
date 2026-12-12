import type { CategoryDecision, CategorySource } from "@/lib/import/types";

/** How much Penny writes on its own. Hybrid is the safe default: only certain sources write. */
export type CategorizationMode = "hybrid" | "review" | "auto";

export const CATEGORIZATION_MODES: readonly CategorizationMode[] = ["hybrid", "review", "auto"];
export const DEFAULT_CATEGORIZATION_MODE: CategorizationMode = "hybrid";

/** The source shown to a person: the plan's vocabulary, not the legacy column values. */
export type SuggestionSource =
  | "user"
  | "file"
  | "dictionary"
  | "rule"
  | "memory"
  | "local-model"
  | "ollama"
  | "cloud";

export function parseCategorizationMode(value: unknown): CategorizationMode {
  return value === "review" || value === "auto" || value === "hybrid"
    ? value
    : DEFAULT_CATEGORIZATION_MODE;
}

/** Map the engine's sources to the label a person sees. Ollama is a local model, not the cloud. */
export function suggestionSource(
  source: CategorySource,
  provider?: "ollama" | "cloud",
): SuggestionSource {
  switch (source) {
    case "user":
      return "user";
    case "file":
      return "file";
    case "dictionary":
      return "dictionary";
    case "rule":
      return "rule";
    case "pattern":
      return "local-model";
    case "memory":
      return "memory";
    case "ai":
      return provider === "ollama" ? "ollama" : "cloud";
    default:
      return "local-model";
  }
}

/** A dictionary hit or a rule is certain enough to write without a person when hybrid is on. */
export const HYBRID_WRITE_CONFIDENCE = 0.8;

const EXPLICIT_SOURCES: readonly CategorySource[] = ["user"];
const HYBRID_SOURCES: readonly CategorySource[] = ["file", "rule"];

export interface CategorizationPlan {
  mode: CategorizationMode;
  categoryId: number | null;
  source: CategorySource;
  /** True when the category may be written without a review flag. */
  autoWrite: boolean;
  /** True when a category is proposed but stays in the Review Inbox. */
  needsReview: boolean;
  /** Why the row is in its current state, for the stored reasons and the review UI. */
  reason: "auto" | "suggested" | "none";
}

/**
 * One policy for every lane. `review` never writes an inferred category; `hybrid` writes the
 * certain sources and suggests the rest; `auto` writes everything the engine produced. An explicit
 * user choice (the grid pick) is always applied, because it is a decision, not a suggestion.
 */
export function planCategorization(
  decision: CategoryDecision,
  mode: CategorizationMode,
): CategorizationPlan {
  if (decision.categoryId == null || decision.source === "none") {
    return {
      mode,
      categoryId: null,
      source: decision.source,
      autoWrite: false,
      needsReview: false,
      reason: "none",
    };
  }

  const autoWrite =
    EXPLICIT_SOURCES.includes(decision.source) ||
    (mode === "auto"
      ? true
      : mode === "hybrid" &&
        (HYBRID_SOURCES.includes(decision.source) ||
          (decision.source === "dictionary" &&
            decision.confidence >= HYBRID_WRITE_CONFIDENCE)));

  return {
    mode,
    categoryId: decision.categoryId,
    source: decision.source,
    autoWrite,
    needsReview: !autoWrite,
    reason: autoWrite ? "auto" : "suggested",
  };
}
