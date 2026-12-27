import "server-only";

import {
  RULE_CONDITION_FIELDS,
  RULE_OPS_BY_FIELD,
  ruleActions,
  ruleConditions,
  validateRule,
  type Rule,
  type RuleActions,
  type RuleCondition,
  type RuleField,
  type RuleOp,
  type TxnKind,
} from "./engine";

const FIELDS = ["merchant", "amount", "account"] as const;
const OPS = ["contains", "equals", "regex", "gt", "lt"] as const;
const KINDS = ["expense", "income", "transfer"] as const;

function parseCondition(raw: unknown): RuleCondition | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const body = raw as Record<string, unknown>;
  const field = body.field as RuleField;
  const op = body.op as RuleOp;
  if (!RULE_CONDITION_FIELDS.includes(field)) return null;
  if (!RULE_OPS_BY_FIELD[field].includes(op)) return null;
  const value = body.value;
  if (value === undefined || value === null) {
    if (op === "empty" || op === "notEmpty") return { field, op };
    return null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length === 0 || trimmed.length > 200) return null;
    return { field, op, value: trimmed };
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    return { field, op, value };
  }
  if (Array.isArray(value)) {
    if (value.length === 0 || value.length > 50) return null;
    const clean: string[] = [];
    for (const item of value) {
      if (typeof item === "string") {
        const trimmed = item.trim();
        if (!trimmed || trimmed.length > 200) return null;
        clean.push(trimmed);
      } else if (typeof item === "number" && Number.isFinite(item) && item >= 0) {
        clean.push(String(item));
      } else {
        return null;
      }
    }
    return { field, op, value: clean };
  }
  return null;
}

function parseActions(raw: unknown): RuleActions | null {
  if (raw == null) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) return null;
  const body = raw as Record<string, unknown>;
  const actions: RuleActions = {};
  if (body.setCategory !== undefined && body.setCategory !== null) {
    if (!Number.isInteger(body.setCategory)) return null;
    actions.setCategory = body.setCategory as number;
  }
  if (body.setKind !== undefined && body.setKind !== null) {
    if (!KINDS.includes(body.setKind as (typeof KINDS)[number])) return null;
    actions.setKind = body.setKind as TxnKind;
  }
  for (const key of ["addTags", "removeTags"] as const) {
    const rawTags = body[key];
    if (rawTags === undefined) continue;
    if (!Array.isArray(rawTags) || rawTags.length > 20) return null;
    const tags: string[] = [];
    for (const tag of rawTags) {
      if (typeof tag !== "string") return null;
      const trimmed = tag.trim();
      if (!trimmed || trimmed.length > 50) return null;
      tags.push(trimmed);
    }
    actions[key] = tags;
  }
  if (body.setOwner !== undefined) {
    if (body.setOwner !== null && (typeof body.setOwner !== "string" || body.setOwner.length > 200))
      return null;
    actions.setOwner = body.setOwner as string | null;
  }
  if (body.setBusinessPct !== undefined) {
    if (
      !Number.isInteger(body.setBusinessPct) ||
      (body.setBusinessPct as number) < 0 ||
      (body.setBusinessPct as number) > 100
    )
      return null;
    actions.setBusinessPct = body.setBusinessPct as number;
  }
  for (const key of ["setNote", "setPayeeName"] as const) {
    const value = body[key];
    if (value === undefined) continue;
    if (value !== null && (typeof value !== "string" || value.length > 200)) return null;
    actions[key] = value as string | null;
  }
  if (body.excludeFromReports !== undefined) {
    if (typeof body.excludeFromReports !== "boolean") return null;
    actions.excludeFromReports = body.excludeFromReports;
  }
  if (body.setDestination !== undefined) {
    if (
      body.setDestination !== null &&
      (!Number.isInteger(body.setDestination) || (body.setDestination as number) <= 0)
    )
      return null;
    actions.setDestination = body.setDestination as number | null;
  }
  return actions;
}

/** Shape-checks a rule from a request body; returns null when invalid. Deeper checks live in validateRule. */
export function parseRuleBody(body: Record<string, unknown> | null): Omit<Rule, "id"> | null {
  if (!body) return null;
  const hasLegacyField =
    body.field !== undefined || body.op !== undefined || body.value !== undefined;
  let conditions: RuleCondition[];
  if (Array.isArray(body.conditions)) {
    if (body.conditions.length === 0 || body.conditions.length > 20) return null;
    const parsed = body.conditions.map(parseCondition);
    if (parsed.some((condition) => condition === null)) return null;
    conditions = parsed as RuleCondition[];
  } else if (hasLegacyField) {
    if (
      !FIELDS.includes(body.field as (typeof FIELDS)[number]) ||
      !OPS.includes(body.op as (typeof OPS)[number]) ||
      typeof body.value !== "string" ||
      body.value.trim() === "" ||
      body.value.length > 200
    )
      return null;
    conditions = [
      {
        field: body.field as RuleField,
        op: body.op as RuleOp,
        value: body.value.trim(),
      },
    ];
  } else {
    return null;
  }

  const actions = parseActions(body.actions);
  if (!actions) return null;
  if (body.categoryId != null) {
    if (!Number.isInteger(body.categoryId) || (body.categoryId as number) <= 0) return null;
    if (actions.setCategory === undefined) actions.setCategory = body.categoryId as number;
  }
  if (body.kind != null) {
    if (!KINDS.includes(body.kind as (typeof KINDS)[number])) return null;
    if (actions.setKind === undefined) actions.setKind = body.kind as TxnKind;
  }
  if (body.match != null && body.match !== "all" && body.match !== "any") return null;
  if (body.stopOnMatch != null && typeof body.stopOnMatch !== "boolean") return null;
  if (
    body.priority != null &&
    (!Number.isInteger(body.priority) || Math.abs(body.priority as number) > 10_000)
  )
    return null;
  if (body.enabled != null && typeof body.enabled !== "boolean") return null;

  const rule: Omit<Rule, "id"> = {
    conditions,
    match: (body.match as "all" | "any" | undefined) ?? "all",
    actions,
    stopOnMatch: (body.stopOnMatch as boolean | undefined) ?? true,
    priority: (body.priority as number | undefined) ?? 0,
    enabled: (body.enabled as boolean | undefined) ?? true,
  };
  // Keep the legacy columns populated when the caller used the v2.2 shape, so old readers and
  // previews keep working.
  const first = ruleConditions(rule)[0];
  if (first && FIELDS.includes(first.field as (typeof FIELDS)[number])) {
    rule.field = first.field as "merchant" | "amount" | "account";
    rule.op = first.op as RuleOp;
    rule.value = Array.isArray(first.value) ? first.value.join(",") : String(first.value ?? "");
  }
  const resolved = ruleActions(rule);
  rule.categoryId = resolved.setCategory;
  rule.kind = resolved.setKind;
  if (validateRule(rule)) return null;
  return rule;
}
