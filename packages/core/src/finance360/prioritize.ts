import type { Evidence, Recommendation, RecommendationKind, RecommendationStatus } from "./types";

/** Words that turn an evidence-backed result into regulated advice; never allowed in copy. */
export const ADVICE_FORBIDDEN: readonly string[] = [
  "buy",
  "switch now",
  "best fund",
  "guaranteed",
  "recommended fund",
  "must buy",
];

const FORBIDDEN_RE = /\b(buy|switch now|best fund|guaranteed|recommended fund|must buy)\b/i;

export function containsAdviceLanguage(text: string): boolean {
  return FORBIDDEN_RE.test(text);
}

export interface RecommendationInput {
  kind: RecommendationKind;
  title: string;
  why: string;
  evidence: Evidence[];
  missingFacts?: string[];
  estimate?: { min: number | null; max: number | null; note?: string } | null;
  confidence: number;
  nextAction: string;
  deepLink: string;
  source: string;
  asOf: string;
  expiresAt?: string | null;
  status?: RecommendationStatus;
  dueDate?: string | null;
  memberId?: string | null;
  dedupeKey?: string;
  /** How many household members the action affects; defaults to 1. */
  membersAffected?: number;
  /** 0..1, lower is easier. Defaults to 0.5. */
  effort?: number;
}

const DAY_MS = 86_400_000;
const DEFAULT_EXPIRY_DAYS = 30;

function addDays(asOf: string, days: number): string {
  const parsed = Date.parse(`${asOf}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return new Date(Date.now() + days * DAY_MS).toISOString();
  return new Date(parsed + days * DAY_MS).toISOString();
}

/**
 * Deterministic priority: safety and deadlines first, then estimated cash impact, certainty,
 * effort and how many members are affected. Partner compensation is never an input.
 */
export function priorityScore(input: {
  kind: RecommendationKind;
  dueDate?: string | null;
  asOf: string;
  estimate?: { min: number | null; max: number | null } | null;
  confidence: number;
  effort?: number;
  membersAffected?: number;
}): number {
  const safety = input.kind === "safety" || input.kind === "deadline" ? 1_000 : 0;
  let urgency = 0;
  if (input.dueDate) {
    const due = Date.parse(`${input.dueDate}T00:00:00Z`);
    const now = Date.parse(`${input.asOf}T00:00:00Z`);
    if (Number.isFinite(due) && Number.isFinite(now)) {
      const days = Math.max(0, Math.round((due - now) / DAY_MS));
      urgency = Math.max(0, 400 - days * 5);
    }
  }
  const maxEstimate = Math.max(0, input.estimate?.max ?? 0);
  const impact = Math.min(300, Math.log10(1 + maxEstimate) * 45);
  const certainty = Math.max(0, Math.min(1, input.confidence)) * 100;
  const effort = (1 - Math.max(0, Math.min(1, input.effort ?? 0.5))) * 40;
  const members = Math.min(5, Math.max(1, input.membersAffected ?? 1)) * 10;
  const raw = safety + urgency + impact + certainty + effort + members;
  return Math.round(raw * 10_000) / 10_000;
}

export function buildRecommendation(
  input: RecommendationInput,
  asOfFallback = new Date().toISOString().slice(0, 10),
): Recommendation {
  const asOf = /^\d{4}-\d{2}-\d{2}$/.test(input.asOf) ? input.asOf : asOfFallback;
  const title = input.title.trim();
  const why = input.why.trim();
  const nextAction = input.nextAction.trim();
  if (!title || !why || !nextAction) {
    throw new Error("Recommendation needs title, why and nextAction");
  }
  for (const [field, text] of [
    ["title", title],
    ["why", why],
    ["nextAction", nextAction],
  ] as const) {
    if (containsAdviceLanguage(text)) {
      throw new Error(`Recommendation ${field} contains forbidden advice language`);
    }
  }
  if (input.evidence.length === 0) {
    throw new Error("Recommendation needs at least one evidence entry");
  }
  const estimate = input.estimate ?? null;
  return {
    kind: input.kind,
    title,
    why,
    evidence: input.evidence,
    missingFacts: input.missingFacts ?? [],
    estimate,
    confidence: Math.max(0, Math.min(1, input.confidence)),
    nextAction,
    deepLink: input.deepLink,
    source: input.source,
    asOf,
    expiresAt: input.expiresAt ?? addDays(asOf, DEFAULT_EXPIRY_DAYS),
    status: input.status ?? "open",
    priority: priorityScore({
      kind: input.kind,
      dueDate: input.dueDate ?? null,
      asOf,
      estimate,
      confidence: input.confidence,
      effort: input.effort,
      membersAffected: input.membersAffected,
    }),
    dueDate: input.dueDate ?? null,
    memberId: input.memberId ?? null,
    dedupeKey: input.dedupeKey ?? `${input.kind}:${input.deepLink}:${title}`,
  };
}

export function prioritizeRecommendations(
  recommendations: Recommendation[],
  today: string = new Date().toISOString().slice(0, 10),
): Recommendation[] {
  return [...recommendations].sort((a, b) => {
    const aDue = a.dueDate ?? "9999-12-31";
    const bDue = b.dueDate ?? "9999-12-31";
    const aOpen = a.status === "open" && (a.expiresAt === null || a.expiresAt >= today) ? 0 : 1;
    const bOpen = b.status === "open" && (b.expiresAt === null || b.expiresAt >= today) ? 0 : 1;
    if (aOpen !== bOpen) return aOpen - bOpen;
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (aDue !== bDue) return aDue.localeCompare(bDue);
    return (a.dedupeKey ?? a.title).localeCompare(b.dedupeKey ?? b.title);
  });
}

/** Home shows at most three evidence-backed next actions. */
export function homeTopActions(
  recommendations: Recommendation[],
  today: string = new Date().toISOString().slice(0, 10),
  max = 3,
): Recommendation[] {
  const limit = Math.max(0, Math.min(3, max));
  return prioritizeRecommendations(recommendations, today)
    .filter((item) => item.status === "open" && item.evidence.length > 0)
    .filter((item) => item.expiresAt === null || item.expiresAt >= today)
    .slice(0, limit);
}

/** Minimum set of evidence fields for a recommendation to be shown. */
export function hasCompleteEvidence(recommendation: Recommendation): boolean {
  return (
    recommendation.evidence.length > 0 &&
    recommendation.evidence.every(
      (entry) => entry.kind && entry.label && entry.label.trim().length > 0,
    ) &&
    Boolean(recommendation.source) &&
    /^\d{4}-\d{2}-\d{2}$/.test(recommendation.asOf) &&
    !containsAdviceLanguage(
      `${recommendation.title} ${recommendation.why} ${recommendation.nextAction}`,
    )
  );
}
