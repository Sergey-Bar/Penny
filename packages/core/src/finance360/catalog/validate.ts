import type { CatalogItem, Localized } from "../types";

export interface CatalogProblem {
  id: string;
  problem: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function hasLocalized(value: Localized | undefined): boolean {
  return (
    !!value &&
    typeof value.he === "string" &&
    value.he.trim().length > 0 &&
    typeof value.en === "string" &&
    value.en.trim().length > 0
  );
}

/**
 * A catalog row is releasable only when it is sourced, dated, localized, has a disposition and a
 * pinning test. The `check:finance360-catalog` gate calls this function on every manifest.
 */
export function validateCatalog(
  items: readonly CatalogItem[],
  options: { knownTests?: Set<string> } = {},
): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const push = (problem: string) => problems.push({ id: item.id || "(no id)", problem });
    if (!item.id || !/^[a-z0-9][a-z0-9_.-]{2,}$/.test(item.id)) push("id is missing or invalid");
    if (seen.has(item.id)) push("duplicate id");
    seen.add(item.id);
    if (!item.domain) push("domain is required");
    if (!hasLocalized(item.title)) push("title needs he and en");
    if (!hasLocalized(item.summary)) push("summary needs he and en");
    if (!["supported", "informational", "out_of_scope"].includes(item.status))
      push("status is invalid");
    if (
      (item.status === "informational" || item.status === "out_of_scope") &&
      !hasLocalized(item.reason)
    ) {
      push(`${item.status} rows need an explicit he/en reason`);
    }
    if (item.status === "supported" && !item.estimate)
      push("supported rows need an estimate policy");
    if (item.status === "supported" && !item.rule) push("supported rows need a rule");
    if (!item.source || !/^https?:\/\//.test(item.source)) push("source must be a verified URL");
    if (!item.checkedDate || !DATE_RE.test(item.checkedDate))
      push("checkedDate must be YYYY-MM-DD");
    if (!Number.isInteger(item.year) || item.year < 2020 || item.year > 2100)
      push("year is invalid");
    if (!item.testRef || item.testRef.trim().length === 0) push("testRef is required");
    if (!item.officialLink || !/^https?:\/\//.test(item.officialLink))
      push("officialLink is required");
    if (item.rule) {
      const conditions = [
        ...(item.rule.all ?? []),
        ...(item.rule.any ?? []),
        ...(item.rule.none ?? []),
      ];
      if (conditions.length === 0) push("rule has no conditions");
      for (const condition of conditions) {
        if (!condition.fact || !/^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)*$/.test(condition.fact)) {
          push(`rule condition has invalid fact key: ${String(condition.fact)}`);
        }
      }
    }
    if (options.knownTests && item.testRef && !options.knownTests.has(item.testRef)) {
      push(`testRef ${item.testRef} does not exist`);
    }
  }
  return problems;
}

export function assertCatalogValid(items: readonly CatalogItem[], label: string): void {
  const problems = validateCatalog(items);
  if (problems.length > 0) {
    throw new Error(
      `${label} catalog invalid:\n${problems.map((p) => `- ${p.id}: ${p.problem}`).join("\n")}`,
    );
  }
}
