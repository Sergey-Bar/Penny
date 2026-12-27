import { RIGHTS_CATALOG } from "./catalog/rights";
import { ratesForYear } from "./catalog/rates";
import { asNumber, deriveDimensions, factsMapOf, getFact, isMissing, memberAge } from "./facts";
import type {
  CatalogItem,
  EstimateRange,
  EvaluatedEntitlement,
  FactValue,
  MemberProfile,
  RuleCondition,
  RuleGroup,
} from "./types";

type Tri = true | false | "unknown";

export interface EntitlementInput {
  facts: Record<string, FactValue>;
  memberId?: string;
  age?: number | null;
  events?: string[];
  receiving?: string[];
  year?: number;
  checkedDate?: string;
  today?: Date;
}

function evaluateCondition(condition: RuleCondition, facts: Record<string, FactValue>): Tri {
  const fact = getFact(facts, condition.fact);
  if (condition.op === "exists") return isMissing(fact) ? "unknown" : true;
  if (condition.op === "not_exists") return isMissing(fact) ? true : false;
  if (isMissing(fact)) return "unknown";
  switch (condition.op) {
    case "eq":
      return fact === condition.value;
    case "neq":
      return fact !== condition.value;
    case "in":
      return Array.isArray(condition.value) ? condition.value.includes(fact as never) : false;
    case "contains": {
      const list = Array.isArray(fact) ? fact : [fact];
      return list.includes(condition.value as never);
    }
    case "gte":
      return typeof fact === "number" && typeof condition.value === "number"
        ? fact >= condition.value
        : "unknown";
    case "lte":
      return typeof fact === "number" && typeof condition.value === "number"
        ? fact <= condition.value
        : "unknown";
    case "gt":
      return typeof fact === "number" && typeof condition.value === "number"
        ? fact > condition.value
        : "unknown";
    case "lt":
      return typeof fact === "number" && typeof condition.value === "number"
        ? fact < condition.value
        : "unknown";
    default:
      return "unknown";
  }
}

function evaluateGroup(group: RuleGroup | undefined, facts: Record<string, FactValue>): Tri {
  if (!group) return false;
  const parts: Tri[] = [];
  const all = group.all ?? [];
  if (all.length > 0) {
    let allTri: Tri = true;
    for (const condition of all) {
      const value = evaluateCondition(condition, facts);
      if (value === false) {
        allTri = false;
        break;
      }
      if (value === "unknown") allTri = "unknown";
    }
    parts.push(allTri);
  }
  const any = group.any ?? [];
  if (any.length > 0) {
    let anyTri: Tri = false;
    for (const condition of any) {
      const value = evaluateCondition(condition, facts);
      if (value === true) {
        anyTri = true;
        break;
      }
      if (value === "unknown") anyTri = "unknown";
    }
    parts.push(anyTri);
  }
  for (const condition of group.none ?? []) {
    const value = evaluateCondition(condition, facts);
    if (value === true) parts.push(false);
    else if (value === "unknown") parts.push("unknown");
  }
  if (parts.length === 0) return false;
  if (parts.includes(false)) return false;
  if (parts.includes("unknown")) return "unknown";
  return true;
}

function missingFactsFor(
  item: CatalogItem,
  facts: Record<string, FactValue>,
  ruleMissing?: string[],
): string[] {
  const missing = new Set<string>(ruleMissing ?? []);
  for (const key of item.requiredFacts ?? []) {
    if (isMissing(getFact(facts, key))) missing.add(key);
  }
  return [...missing];
}

function ruleMissingFacts(
  group: RuleGroup | undefined,
  facts: Record<string, FactValue>,
): string[] {
  if (!group) return [];
  const missing: string[] = [];
  const collect = (condition: RuleCondition) => {
    if (isMissing(getFact(facts, condition.fact))) missing.push(condition.fact);
  };
  for (const condition of group.all ?? []) collect(condition);
  const any = group.any ?? [];
  if (any.length > 0) {
    const anyAlreadyTrue = any.some((condition) => evaluateCondition(condition, facts) === true);
    if (!anyAlreadyTrue) {
      for (const condition of any) {
        if (evaluateCondition(condition, facts) === "unknown") missing.push(condition.fact);
      }
    }
  }
  for (const condition of group.none ?? []) collect(condition);
  return [...new Set(missing)];
}

export function estimateFor(
  item: CatalogItem,
  facts: Record<string, FactValue>,
  year = item.year,
): EstimateRange {
  const rates = ratesForYear(year);
  const policy = item.estimate;
  if (!policy) {
    return {
      min: null,
      max: null,
      note: "No estimate policy is defined for this item.",
      period: "unknown",
    };
  }
  switch (policy.kind) {
    case "cannot_estimate":
      return { min: null, max: null, note: policy.reason, period: "unknown" };
    case "fixed":
      return {
        min: policy.min,
        max: policy.max,
        note: policy.note ?? "Estimate only; the official source sets the amount.",
        period: policy.period ?? "unknown",
      };
    case "per_child": {
      const count = asNumber(getFact(facts, "children.count")) ?? 0;
      return {
        min: count > 0 ? Math.round(policy.minPerChild * count) : 0,
        max: count > 0 ? Math.round(policy.maxPerChild * count) : 0,
        note: policy.note ?? "Estimate only; the official table sets the amount.",
        period: policy.period ?? "month",
      };
    }
    case "percent_of_income": {
      const income = asNumber(getFact(facts, policy.incomeFact));
      if (income === null) {
        return {
          min: null,
          max: null,
          note: "Income is needed before an estimate is possible.",
          period: "unknown",
        };
      }
      const cap = policy.capMonthly ?? Number.POSITIVE_INFINITY;
      const min = Math.max(0, Math.min(income * policy.minRate, cap));
      const max = Math.max(0, Math.min(income * policy.maxRate, cap));
      return {
        min: Math.round(min),
        max: Math.round(max),
        note: policy.note ?? "Estimate only; the official source sets the amount.",
        period: policy.period ?? "month",
      };
    }
    case "credit_points": {
      const points = asNumber(getFact(facts, policy.pointsFact ?? "tax.credit_points"));
      if (points === null) {
        return {
          min: null,
          max: null,
          note: "Credit points are needed before an estimate is possible.",
          period: "unknown",
        };
      }
      const monthly = rates.creditPointMonthly;
      return {
        min: Math.round(points * monthly * 12),
        max: Math.round(points * monthly * 12),
        note: policy.note ?? "Annual value at the year's credit point value.",
        period: "year",
      };
    }
    case "reserve_pay": {
      const days = asNumber(getFact(facts, policy.daysFact ?? "reserve.days"));
      if (days === null) {
        return {
          min: null,
          max: null,
          note: "Reserve days are needed before an estimate is possible.",
          period: "unknown",
        };
      }
      return {
        min: Math.round(days * policy.dailyMin),
        max: Math.round(days * policy.dailyMax),
        note: policy.note ?? "Estimate only; the official rate depends on the entitlement track.",
        period: "once",
      };
    }
  }
}

export function evaluateItem(item: CatalogItem, input: EntitlementInput): EvaluatedEntitlement {
  const facts = input.facts;
  const year = input.year ?? item.year;
  const estimate = estimateFor(item, facts, year);
  const base = {
    catalogId: item.id,
    domain: item.domain,
    title: item.title,
    factsUsed: [] as EvaluatedEntitlement["factsUsed"],
    documents: item.documents ?? [],
    officialLink: item.officialLink,
    source: item.source,
    checkedDate: item.checkedDate,
    year,
    estimate,
  };
  const missing = missingFactsFor(item, facts, ruleMissingFacts(item.rule, facts));
  const whyBase = (text: string): EvaluatedEntitlement["why"] => ({ he: text, en: text });

  if (input.receiving?.includes(item.id) || facts[`receiving.${item.id}`] === true) {
    return {
      ...base,
      status: "already_receiving",
      confidence: 1,
      why: { he: "מסומן כמי שמקבל כיום.", en: "Marked as currently receiving." },
      missingFacts: [],
    };
  }

  if (item.status === "out_of_scope") {
    return {
      ...base,
      status: "not_applicable",
      confidence: 1,
      why: item.reason ?? whyBase("Out of scope for Penny."),
      missingFacts: [],
    };
  }

  if (item.status === "informational") {
    if (
      missing.length > 0 &&
      item.requiredFacts &&
      item.requiredFacts.length > 0 &&
      (item.rule ?? null)
    ) {
      const triInfo = evaluateGroup(item.rule, facts);
      if (triInfo === false) {
        return {
          ...base,
          status: "not_applicable",
          confidence: 0.3,
          why: {
            he: "לא זוהה מצב רלוונטי מהנתונים הקיימים.",
            en: "No relevant situation was found in the known facts.",
          },
          missingFacts: [],
        };
      }
    }
    return {
      ...base,
      status: missing.length > 0 ? "needs_facts" : "check_with_authority",
      confidence: missing.length > 0 ? 0.3 : 0.5,
      why: item.reason ?? whyBase("Informational; confirm with the official authority."),
      missingFacts: missing,
    };
  }

  if (!item.rule) {
    return {
      ...base,
      status: missing.length > 0 ? "needs_facts" : "check_with_authority",
      confidence: 0.5,
      why: whyBase("No automatic rule is defined; check with the authority."),
      missingFacts: missing,
    };
  }

  const tri = evaluateGroup(item.rule, facts);
  if (tri === false) {
    return {
      ...base,
      status: "not_applicable",
      confidence: 0.8,
      why: {
        he: "הנתונים הקיימים אינם תואמים את תנאי הזכאות.",
        en: "The known facts do not match the eligibility conditions.",
      },
      missingFacts: [],
    };
  }
  if (tri === "unknown" || missing.length > 0) {
    const allMissing = missingFactsFor(item, facts, ruleMissingFacts(item.rule, facts));
    return {
      ...base,
      status: "needs_facts",
      confidence: 0.3,
      why: {
        he: "חסרים נתונים כדי להעריך אם הזכות רלוונטית. אין לראות בכך קביעה.",
        en: "Some facts are missing before this can be assessed. This is not a determination.",
      },
      missingFacts: allMissing.length > 0 ? allMissing : missing,
    };
  }
  const confidence = item.confidence ?? (item.matchStatus === "check_with_authority" ? 0.5 : 0.7);
  const why =
    item.matchStatus === "check_with_authority"
      ? {
          he: "הנתונים תואמים לבדיקה ראשונית; נדרש אימות מול הגוף הרשמי.",
          en: "The facts match an initial check; confirmation with the official body is required.",
        }
      : {
          he: "הנתונים שתואמים את הנתונים הידועים; זו אינה קביעת זכאות.",
          en: "The facts match what is known; this is not an eligibility determination.",
        };
  return {
    ...base,
    status: item.matchStatus ?? "looks_eligible",
    confidence,
    why,
    missingFacts: [],
  };
}

const STATUS_ORDER: Record<string, number> = {
  looks_eligible: 0,
  likely: 1,
  needs_facts: 2,
  check_with_authority: 3,
  already_receiving: 4,
  not_applicable: 5,
};

export function sortEntitlements(items: EvaluatedEntitlement[]): EvaluatedEntitlement[] {
  return [...items].sort((a, b) => {
    const diff = (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9);
    if (diff !== 0) return diff;
    return a.catalogId.localeCompare(b.catalogId);
  });
}

/**
 * Evaluates the whole catalog for one member. Deterministic and network-free; every result carries
 * facts used, missing facts, an estimate policy (or "cannot estimate") and the official link.
 */
export function evaluateEntitlements(
  facts: Record<string, FactValue>,
  options: Partial<EntitlementInput> = {},
): EvaluatedEntitlement[] {
  const input: EntitlementInput = { ...options, facts };
  // Facts used are recorded for every evaluated item so the evidence trail stays complete.
  return sortEntitlements(
    RIGHTS_CATALOG.map((item) => {
      const result = evaluateItem(item, input);
      const ruleFacts = [
        ...(item.rule?.all ?? []),
        ...(item.rule?.any ?? []),
        ...(item.rule?.none ?? []),
      ].map((condition) => condition.fact);
      const usedKeys = [...new Set([...(item.requiredFacts ?? []), ...ruleFacts])].filter(
        (key) => !isMissing(getFact(facts, key)),
      );
      const used = usedKeys.map((key) => ({
        kind: "fact" as const,
        label: key,
        factKey: key,
        value: (getFact(facts, key) ?? null) as string | number | boolean | null,
      }));
      return { ...result, factsUsed: used };
    }),
  );
}

export function evaluateMemberRights(
  member: MemberProfile,
  options: { today?: Date; year?: number; events?: string[]; receiving?: string[] } = {},
): EvaluatedEntitlement[] {
  const facts = factsMapOf(member);
  const age = memberAge(member, options.today);
  const dims = deriveDimensions(member, options.today);
  const enriched: Record<string, FactValue> = {
    ...facts,
    household: dims.household,
    "household.kind": dims.household,
    "household.transition": dims.transition,
    transition: dims.transition,
    "person.stage": dims.stage,
    stage: dims.stage,
    "income.kind": dims.income,
    income: dims.income,
    "status.residency": dims.status,
    status: dims.status,
    "service.status": dims.service,
    service: dims.service,
    "health.status": dims.health,
    health: dims.health,
    "housing.kind": dims.housing,
    housing: dims.housing,
    "dependants.kind": dims.dependants,
    dependants: dims.dependants,
  };
  if (age !== null && isMissing(enriched["age"])) enriched["age"] = age;
  return evaluateEntitlements(enriched, {
    age,
    events: options.events ?? [],
    receiving: options.receiving,
    year: options.year,
    today: options.today,
    memberId: member.id,
  });
}

/** Facts that appear in at least one needs_facts result, ordered by how often they unlock items. */
export function topMissingFacts(
  items: EvaluatedEntitlement[],
): { fact: string; unlocks: number }[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (item.status !== "needs_facts") continue;
    for (const fact of item.missingFacts) counts.set(fact, (counts.get(fact) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([fact, unlocks]) => ({ fact, unlocks }))
    .sort((a, b) => b.unlocks - a.unlocks || a.fact.localeCompare(b.fact));
}

/** Which high-level right domains apply to a member, used to build persona playbooks. */
export function relevantRightDomains(items: EvaluatedEntitlement[]): string[] {
  return [
    ...new Set(items.filter((item) => item.status !== "not_applicable").map((item) => item.domain)),
  ].sort();
}
