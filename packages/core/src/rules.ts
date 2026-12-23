import { normalizeMerchantV1 as normalizeMerchant } from "./merchant-normalize";

export type TxnKind = "expense" | "income" | "transfer";

export type RuleField = "merchant" | "description" | "account" | "amount" | "categoryId" | "kind";
export type RuleOp =
  | "contains"
  | "equals"
  | "startsWith"
  | "regex"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "in"
  | "empty"
  | "notEmpty";

export type RuleMatch = "all" | "any";

export interface RuleCondition {
  field: RuleField;
  op: RuleOp;
  value?: string | number | string[];
}

export interface RuleActions {
  setCategory?: number;
  setKind?: TxnKind;
  addTags?: string[];
  removeTags?: string[];
  setOwner?: string | null;
  setBusinessPct?: number;
  setNote?: string | null;
  setPayeeName?: string | null;
  excludeFromReports?: boolean;
  setDestination?: number | null;
}

/**
 * Rules keep the v2.2 single-condition fields for compatibility. New rules use `conditions` and
 * `actions`; a legacy rule is read as one all-condition with its category/kind action.
 */
export interface Rule {
  id: number;
  /** Legacy single-condition fields; still present on rows created before Rules v2. */
  field?: "merchant" | "amount" | "account";
  op?: RuleOp;
  value?: string;
  categoryId?: number;
  kind?: TxnKind;
  conditions?: RuleCondition[];
  match?: RuleMatch;
  actions?: RuleActions;
  stopOnMatch?: boolean;
  priority?: number;
  enabled?: boolean;
}

export interface RuleTxn {
  description: string;
  chargedAmount: number;
  accountNumber: string;
  categoryId?: number | null;
  kind?: TxnKind | null;
}

export interface RuleResult {
  categoryId?: number;
  kind?: TxnKind;
  addTags?: string[];
  removeTags?: string[];
  owner?: string | null;
  businessPct?: number;
  note?: string | null;
  payeeName?: string | null;
  excludeFromReports?: boolean;
  destinationId?: number | null;
}

export const RULE_CONDITION_FIELDS: readonly RuleField[] = [
  "merchant",
  "description",
  "account",
  "amount",
  "categoryId",
  "kind",
];

export const RULE_OPS_BY_FIELD: Record<RuleField, readonly RuleOp[]> = {
  merchant: ["contains", "equals", "startsWith", "regex", "empty", "notEmpty"],
  description: ["contains", "equals", "startsWith", "regex", "empty", "notEmpty"],
  account: ["contains", "equals", "startsWith", "regex", "in", "empty", "notEmpty"],
  amount: ["gt", "gte", "lt", "lte", "equals", "in", "empty", "notEmpty"],
  categoryId: ["equals", "in", "empty", "notEmpty"],
  kind: ["equals", "in", "empty", "notEmpty"],
};

// shortcut: conservative heuristic, rejects any quantified group that contains a quantifier or alternation (so also `(foo|bar)+`); upgrade to a linear-time regex engine (re2) if rules need more.
export function isSafeRegex(pattern: string): boolean {
  if (typeof pattern !== "string" || pattern.length > 100) return false;
  try {
    new RegExp(pattern);
  } catch {
    return false;
  }
  const open: number[] = [];
  let inClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\") {
      i++;
    } else if (inClass) {
      if (c === "]") inClass = false;
    } else if (c === "[") {
      inClass = true;
    } else if (c === "(") {
      open.push(i);
    } else if (c === ")") {
      const from = open.pop() ?? 0;
      if (/[+*{]/.test(pattern[i + 1] ?? "") && /[+*{|]/.test(pattern.slice(from + 1, i)))
        return false;
    }
  }
  return true;
}

function numberFrom(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
}

function listFrom(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === "number" && Number.isFinite(value)) return [String(value)];
  return [];
}

function isEmpty(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === "number") return Number.isNaN(value);
  return String(value).trim() === "";
}

function matchesCondition(condition: RuleCondition, txn: RuleTxn): boolean {
  const field = condition.field;
  const op = condition.op;

  if (op === "empty" || op === "notEmpty") {
    let raw: unknown;
    if (field === "merchant" || field === "description") raw = txn.description;
    else if (field === "account") raw = txn.accountNumber;
    else if (field === "amount") raw = txn.chargedAmount;
    else if (field === "categoryId") raw = txn.categoryId;
    else raw = txn.kind;
    const empty =
      isEmpty(raw) || (field === "merchant" && normalizeMerchant(txn.description) === "");
    return op === "empty" ? empty : !empty;
  }

  if (field === "amount") {
    const amount = Math.abs(txn.chargedAmount);
    if (Number.isNaN(amount)) return false;
    if (op === "in") {
      return listFrom(condition.value).some((item) => numberFrom(item) === amount);
    }
    const limit = numberFrom(condition.value);
    if (Number.isNaN(limit)) return false;
    switch (op) {
      case "gt":
        return amount > limit;
      case "gte":
        return amount >= limit;
      case "lt":
        return amount < limit;
      case "lte":
        return amount <= limit;
      case "equals":
        return amount === limit;
      default:
        return false;
    }
  }

  if (field === "categoryId") {
    const current = txn.categoryId == null ? null : numberFrom(txn.categoryId);
    if (op === "in") return listFrom(condition.value).some((item) => numberFrom(item) === current);
    const expected = numberFrom(condition.value);
    if (Number.isNaN(expected)) return false;
    return current === expected;
  }

  if (field === "kind") {
    const current = txn.kind ?? "";
    if (op === "in")
      return listFrom(condition.value).some((item) => item.toLowerCase() === current.toLowerCase());
    return (
      String(condition.value ?? "")
        .trim()
        .toLowerCase() === current.toLowerCase()
    );
  }

  const merchant = field === "merchant";
  // Account numbers (and IBANs) are compared as typed, ignoring only case. The merchant normalizer
  // strips trailing digits, which would corrupt an IBAN.
  const rawSubject = field === "account" ? txn.accountNumber : txn.description;
  const subject = merchant ? normalizeMerchant(rawSubject) : rawSubject.trim().toLowerCase();
  const rawNeedle =
    typeof condition.value === "string" ? condition.value : String(condition.value ?? "");
  const needle = merchant ? normalizeMerchant(rawNeedle) : rawNeedle.trim().toLowerCase();
  // A value that normalizes to nothing ("." "-" "סניף") would make includes("") match every row.
  if ((op === "contains" || op === "equals" || op === "startsWith") && needle === "") return false;
  switch (op) {
    case "contains":
      return subject.includes(needle);
    case "equals":
      return subject === needle;
    case "startsWith":
      return subject.startsWith(needle);
    case "regex":
      return isSafeRegex(rawNeedle) && new RegExp(rawNeedle, "i").test(subject);
    case "in":
      return listFrom(condition.value).some((item) => {
        const normalized = merchant ? normalizeMerchant(item) : item.toLowerCase();
        return normalized === subject;
      });
    default:
      return false;
  }
}

function matchesRule(rule: Rule, txn: RuleTxn): boolean {
  const conditions = ruleConditions(rule);
  if (conditions.length === 0) return false;
  if (
    conditions.some(
      (condition) =>
        condition.value === undefined &&
        condition.op !== "empty" &&
        condition.op !== "notEmpty" &&
        condition.field !== "categoryId" &&
        condition.field !== "kind",
    )
  )
    return false;
  return rule.match === "any"
    ? conditions.some((condition) => matchesCondition(condition, txn))
    : conditions.every((condition) => matchesCondition(condition, txn));
}

/** The conditions a rule matches on, deriving the legacy single condition when needed. */
export function ruleConditions(
  rule: Pick<Rule, "conditions" | "field" | "op" | "value">,
): RuleCondition[] {
  if (rule.conditions && rule.conditions.length > 0) return rule.conditions;
  if (!rule.field || !rule.op) return [];
  return [{ field: rule.field, op: rule.op, value: rule.value }];
}

/** The actions a rule applies, merging legacy category/kind fields with the new action map. */
export function ruleActions(rule: Pick<Rule, "actions" | "categoryId" | "kind">): RuleActions {
  const actions: RuleActions = { ...(rule.actions ?? {}) };
  if (rule.categoryId != null && actions.setCategory === undefined)
    actions.setCategory = rule.categoryId;
  if (rule.kind != null && actions.setKind === undefined) actions.setKind = rule.kind;
  return actions;
}

function dedupe(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function mergeResult(target: RuleResult, actions: RuleActions): RuleResult {
  if (actions.setCategory != null) target.categoryId = actions.setCategory;
  if (actions.setKind != null) target.kind = actions.setKind;
  if (actions.addTags && actions.addTags.length > 0)
    target.addTags = dedupe([...(target.addTags ?? []), ...actions.addTags]);
  if (actions.removeTags && actions.removeTags.length > 0)
    target.removeTags = dedupe([...(target.removeTags ?? []), ...actions.removeTags]);
  if (actions.setOwner !== undefined) target.owner = actions.setOwner;
  if (actions.setBusinessPct !== undefined) target.businessPct = actions.setBusinessPct;
  if (actions.setNote !== undefined) target.note = actions.setNote;
  if (actions.setPayeeName !== undefined) target.payeeName = actions.setPayeeName;
  if (actions.excludeFromReports !== undefined)
    target.excludeFromReports = actions.excludeFromReports;
  if (actions.setDestination !== undefined) target.destinationId = actions.setDestination;
  return target;
}

/**
 * Sorted by explicit priority (default 0) and then id. A matching rule stops the chain unless
 * `stopOnMatch === false`, in which case its actions are merged with the next matching rule.
 */
export function applyRules(txn: RuleTxn, rules: Rule[]): RuleResult | null {
  const ordered = rules
    .filter((rule) => rule.enabled !== false)
    .map((rule, index) => ({ rule, index }))
    .sort(
      (a, b) =>
        (a.rule.priority ?? 0) - (b.rule.priority ?? 0) ||
        a.rule.id - b.rule.id ||
        a.index - b.index,
    );
  let result: RuleResult | null = null;
  for (const { rule } of ordered) {
    if (!matchesRule(rule, txn)) continue;
    result = mergeResult(result ?? {}, ruleActions(rule));
    if (rule.stopOnMatch !== false) break;
  }
  return result;
}

/** Normalizes condition values before storage: trims strings/lists and keeps numbers numeric. */
export function normalizeConditionValue(condition: RuleCondition): RuleCondition {
  const { field, op, value } = condition;
  if (value === undefined) return { field, op };
  if (typeof value === "string") return { field, op, value: value.trim() };
  if (typeof value === "number") return { field, op, value };
  return { field, op, value: value.map((item) => String(item).trim()).filter(Boolean) };
}

/** Shape validation shared by both storage backends. Returns the first human message, or null. */
export function validateRuleCondition(condition: RuleCondition): string | null {
  if (!RULE_CONDITION_FIELDS.includes(condition.field))
    return `Unknown rule field ${String(condition.field)}`;
  const allowed = RULE_OPS_BY_FIELD[condition.field];
  if (!allowed.includes(condition.op))
    return `The ${condition.op} operator cannot be used on ${condition.field}`;
  if (condition.op === "empty" || condition.op === "notEmpty") return null;
  if (
    condition.value === undefined ||
    condition.value === null ||
    (typeof condition.value === "string" && condition.value.trim() === "") ||
    (Array.isArray(condition.value) && condition.value.length === 0)
  ) {
    if (condition.field === "amount") return "Amount must be a non-negative number";
    if (condition.op === "regex") return "Regex pattern must not be empty";
    return "Rule value must contain a merchant name";
  }
  if (condition.field === "amount") {
    if (condition.op === "in") {
      const items = listFrom(condition.value);
      if (
        items.length === 0 ||
        items.some((item) => !Number.isFinite(numberFrom(item)) || numberFrom(item) < 0)
      )
        return "Amount must be a non-negative number";
      return null;
    }
    const limit = numberFrom(condition.value);
    if (!Number.isFinite(limit) || limit < 0) return "Amount must be a non-negative number";
  }
  if (condition.field === "categoryId") {
    const items = condition.op === "in" ? listFrom(condition.value) : [condition.value];
    if (items.some((item) => !Number.isInteger(numberFrom(item)) || numberFrom(item) <= 0))
      return "Invalid category";
  }
  if (condition.field === "kind") {
    const items = condition.op === "in" ? listFrom(condition.value) : [String(condition.value)];
    if (
      items.some((item) => !["expense", "income", "transfer"].includes(item.trim().toLowerCase()))
    )
      return "Unknown transaction kind";
  }
  if (condition.op === "regex") {
    if (typeof condition.value !== "string" || !isSafeRegex(condition.value))
      return "Unsafe or invalid regex pattern";
  }
  if (
    (condition.field === "merchant" || condition.field === "account") &&
    typeof condition.value === "string"
  ) {
    if (
      (condition.op === "contains" || condition.op === "equals" || condition.op === "startsWith") &&
      normalizeMerchant(condition.value) === ""
    )
      return "Rule value must contain a merchant name";
  }
  if (
    condition.field === "account" &&
    typeof condition.value === "string" &&
    condition.value.length > 200
  )
    return "Rule value is too long";
  if (typeof condition.value === "string" && condition.value.length > 200)
    return "Rule value is too long";
  return null;
}

export function validateRuleActions(actions: RuleActions): string | null {
  if (actions.setCategory !== undefined) {
    if (!Number.isInteger(actions.setCategory) || actions.setCategory <= 0)
      return "Invalid category";
  }
  if (actions.setKind !== undefined) {
    if (!["expense", "income", "transfer"].includes(actions.setKind))
      return "Unknown transaction kind";
  }
  for (const key of ["addTags", "removeTags"] as const) {
    const tags = actions[key];
    if (tags === undefined) continue;
    if (!Array.isArray(tags) || tags.length > 20) return "Tags must be a list of up to 20";
    if (tags.some((tag) => typeof tag !== "string" || tag.trim().length === 0 || tag.length > 50))
      return "Invalid tag";
  }
  if (actions.setBusinessPct !== undefined) {
    if (
      !Number.isInteger(actions.setBusinessPct) ||
      actions.setBusinessPct < 0 ||
      actions.setBusinessPct > 100
    )
      return "Business percentage must be 0-100";
  }
  for (const key of ["setNote", "setPayeeName", "setOwner"] as const) {
    const value = actions[key];
    if (value === undefined || value === null) continue;
    if (typeof value !== "string" || value.length > 200) return "Value is too long";
  }
  if (actions.excludeFromReports !== undefined && typeof actions.excludeFromReports !== "boolean")
    return "excludeFromReports must be boolean";
  if (actions.setDestination !== undefined && actions.setDestination !== null) {
    if (!Number.isInteger(actions.setDestination) || actions.setDestination <= 0)
      return "Invalid transfer destination";
  }
  return null;
}

export function hasRuleAction(actions: RuleActions): boolean {
  return Object.values(actions).some((value) => value !== undefined);
}

/** Full rule validation for creation: conditions, actions, match mode and priority. */
export function validateRule(rule: Omit<Rule, "id">): string | null {
  const conditions = ruleConditions(rule);
  if (conditions.length === 0) return "Rule needs at least one condition";
  for (const condition of conditions) {
    const error = validateRuleCondition(condition);
    if (error) return error;
  }
  const actions = ruleActions(rule);
  if (!hasRuleAction(actions)) return "Rule needs at least one action";
  const actionError = validateRuleActions(actions);
  if (actionError) return actionError;
  if (rule.match !== undefined && rule.match !== "all" && rule.match !== "any")
    return "Invalid rule match mode";
  if (
    rule.priority !== undefined &&
    (!Number.isInteger(rule.priority) || Math.abs(rule.priority) > 10_000)
  )
    return "Invalid rule priority";
  return null;
}
