import "server-only";

import { randomUUID } from "node:crypto";
import { getDb } from "../index";
import { getAppSettings } from "./settings";
import {
  applyRules,
  normalizeConditionValue,
  ruleActions,
  ruleConditions,
  validateRule as coreValidateRule,
  type Rule,
  type RuleActions,
  type RuleCondition,
  type RuleResult,
  type TxnKind,
} from "@/server/rules/engine";
import { AUTO_CATEGORY_ELIGIBLE, UNSPLIT_TRANSACTION } from "./transactions/shared";
import { normalizeMerchant } from "@/server/rules/normalize";
import { normalizeTag } from "@/lib/tags";
import { writeAudit } from "@/server/audit/audit";

export type NewRule = Omit<Rule, "id">;

interface StoredRuleRow {
  id: number;
  field: string | null;
  op: string | null;
  value: string | null;
  categoryId: number | null;
  kind: TxnKind | null;
  conditionsJson: string | null;
  actionsJson: string | null;
  matchMode: string | null;
  stopOnMatch: number | null;
  priority: number | null;
  enabled: number | null;
}

function parseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function cleanActions(actions: RuleActions | null): RuleActions {
  const out: RuleActions = {};
  if (!actions) return out;
  if (actions.setCategory != null) out.setCategory = actions.setCategory;
  if (actions.setKind != null) out.setKind = actions.setKind;
  if (actions.addTags?.length) out.addTags = actions.addTags;
  if (actions.removeTags?.length) out.removeTags = actions.removeTags;
  if (actions.setOwner !== undefined) out.setOwner = actions.setOwner;
  if (actions.setBusinessPct !== undefined) out.setBusinessPct = actions.setBusinessPct;
  if (actions.setNote !== undefined) out.setNote = actions.setNote;
  if (actions.setPayeeName !== undefined) out.setPayeeName = actions.setPayeeName;
  if (actions.excludeFromReports !== undefined) out.excludeFromReports = actions.excludeFromReports;
  if (actions.setDestination !== undefined) out.setDestination = actions.setDestination;
  return out;
}

function ruleOf(row: StoredRuleRow): Rule {
  const storedConditions = parseJson<RuleCondition[]>(row.conditionsJson);
  const conditions =
    Array.isArray(storedConditions) && storedConditions.length > 0
      ? storedConditions
      : row.field && row.op
        ? [
            {
              field: row.field as RuleCondition["field"],
              op: row.op as RuleCondition["op"],
              value: row.value ?? "",
            },
          ]
        : [];
  const storedActions = cleanActions(parseJson<RuleActions>(row.actionsJson));
  const actions: RuleActions = { ...storedActions };
  if (actions.setCategory === undefined && row.categoryId != null)
    actions.setCategory = row.categoryId;
  if (actions.setKind === undefined && row.kind != null) actions.setKind = row.kind;
  const rule: Rule = {
    id: row.id,
    conditions,
    match: row.matchMode === "any" ? "any" : "all",
    actions,
    stopOnMatch: row.stopOnMatch !== 0,
    priority: row.priority ?? 0,
    enabled: row.enabled !== 0,
  };
  if (row.field && row.op) {
    rule.field = row.field as Rule["field"];
    rule.op = row.op as Rule["op"];
    rule.value = row.value ?? "";
  }
  rule.categoryId = actions.setCategory;
  rule.kind = actions.setKind;
  return rule;
}

export function listRules(workspaceId: number): Rule[] {
  const rules = (
    getDb()
      .prepare(
        `SELECT id, field, op, value, category_id as categoryId, kind,
                conditions_json as conditionsJson, actions_json as actionsJson,
                match_mode as matchMode, stop_on_match as stopOnMatch,
                priority, enabled
           FROM rules WHERE workspace_id = ? ORDER BY priority, id`,
      )
      .all(workspaceId) as StoredRuleRow[]
  ).map(ruleOf);
  // Clean old rules whose value normalizes to nothing: before the runtime guard existed, such a
  // rule matched the entire history and stamped it as user-chosen.
  const invalid = rules.filter((rule) =>
    ruleConditions(rule).some(
      (condition) =>
        ((condition.field === "merchant" || condition.field === "account") &&
          (condition.op === "contains" ||
            condition.op === "equals" ||
            condition.op === "startsWith") &&
          typeof condition.value === "string" &&
          normalizeMerchant(condition.value) === "") ||
        (condition.op === "regex" &&
          typeof condition.value === "string" &&
          condition.value.trim() === ""),
    ),
  );
  if (invalid.length > 0) {
    const remove = getDb().prepare("DELETE FROM rules WHERE workspace_id = ? AND id = ?");
    getDb().transaction(() => {
      for (const rule of invalid) remove.run(workspaceId, rule.id);
    })();
  }
  return invalid.length > 0 ? rules.filter((rule) => !invalid.includes(rule)) : rules;
}

export function validateRule(workspaceId: number, rule: NewRule): void {
  const error = coreValidateRule(rule);
  if (error) throw new Error(error);
  const actions = ruleActions(rule);
  const conditions = ruleConditions(rule);
  for (const condition of conditions) {
    if (
      condition.op === "regex" &&
      typeof condition.value === "string" &&
      condition.value.trim() === ""
    )
      throw new Error("Regex pattern must not be empty");
  }
  const categoryIds = new Set<number>();
  if (actions.setCategory != null) categoryIds.add(actions.setCategory);
  for (const condition of conditions) {
    if (condition.field !== "categoryId" || condition.value == null) continue;
    const values = Array.isArray(condition.value)
      ? condition.value
      : String(condition.value).split(",");
    for (const value of values) {
      const id = Number(value);
      if (Number.isInteger(id)) categoryIds.add(id);
    }
  }
  const check = getDb().prepare("SELECT 1 FROM categories WHERE id = ? AND workspace_id = ?");
  for (const id of categoryIds) {
    if (!check.get(id, workspaceId)) throw new Error("Unknown category");
  }
}

interface StoredRuleInput {
  conditionsJson: string;
  actionsJson: string;
  matchMode: "all" | "any";
  stopOnMatch: number;
  priority: number;
  enabled: number;
  legacyField: string | null;
  legacyOp: string | null;
  legacyValue: string | null;
  categoryId: number | null;
  kind: TxnKind | null;
}

function storedInput(rule: NewRule): StoredRuleInput {
  const conditions = ruleConditions(rule);
  const actions = cleanActions(ruleActions(rule));
  const first = conditions[0];
  const legacyField =
    first && ["merchant", "amount", "account"].includes(first.field) ? first.field : null;
  const legacyOp =
    first && ["contains", "equals", "regex", "gt", "lt"].includes(first.op) ? first.op : null;
  const legacyValue =
    legacyField && legacyOp
      ? Array.isArray(first.value)
        ? first.value.join(",")
        : first.value == null
          ? ""
          : String(first.value)
      : null;
  return {
    conditionsJson: JSON.stringify(conditions.map(normalizeConditionValue)),
    actionsJson: JSON.stringify(actions),
    matchMode: rule.match === "any" ? "any" : "all",
    stopOnMatch: rule.stopOnMatch === false ? 0 : 1,
    priority: rule.priority ?? 0,
    enabled: rule.enabled === false ? 0 : 1,
    legacyField,
    legacyOp,
    legacyValue: legacyValue != null && legacyValue.length <= 200 ? legacyValue : null,
    categoryId: actions.setCategory ?? null,
    kind: actions.setKind ?? null,
  };
}

export function createRule(workspaceId: number, rule: NewRule): number {
  validateRule(workspaceId, rule);
  const stored = storedInput(rule);
  return getDb()
    .prepare(
      `INSERT INTO rules (
         workspace_id, field, op, value, category_id, kind,
         conditions_json, actions_json, match_mode, stop_on_match, priority, enabled
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      workspaceId,
      stored.legacyField,
      stored.legacyOp,
      stored.legacyValue,
      stored.categoryId,
      stored.kind,
      stored.conditionsJson,
      stored.actionsJson,
      stored.matchMode,
      stored.stopOnMatch,
      stored.priority,
      stored.enabled,
    ).lastInsertRowid as number;
}

export function updateRule(workspaceId: number, id: number, rule: NewRule): boolean {
  validateRule(workspaceId, rule);
  const stored = storedInput(rule);
  return (
    getDb()
      .prepare(
        `UPDATE rules SET field = ?, op = ?, value = ?, category_id = ?, kind = ?,
                conditions_json = ?, actions_json = ?, match_mode = ?, stop_on_match = ?,
                priority = ?, enabled = ?
          WHERE id = ? AND workspace_id = ?`,
      )
      .run(
        stored.legacyField,
        stored.legacyOp,
        stored.legacyValue,
        stored.categoryId,
        stored.kind,
        stored.conditionsJson,
        stored.actionsJson,
        stored.matchMode,
        stored.stopOnMatch,
        stored.priority,
        stored.enabled,
        id,
        workspaceId,
      ).changes > 0
  );
}

export function deleteRule(workspaceId: number, id: number): void {
  getDb().prepare("DELETE FROM rules WHERE workspace_id = ? AND id = ?").run(workspaceId, id);
}

interface RuleTxnRow {
  id: number;
  description: string;
  chargedAmount: number;
  accountNumber: string;
  categoryId: number | null;
  kind: TxnKind | null;
}

type RulePatch = RuleResult;

/**
 * Applies one rule result's actions to a row and, when `snapshot` is supplied, returns the row's
 * previous values so the caller can undo them. No destructive action exists in the rule language.
 */
function applyPatch(
  workspaceId: number,
  rowId: number,
  patch: RulePatch,
  reviewMode: boolean,
  preserveReview = false,
  eligibilityGuard = "",
): number {
  const db = getDb();
  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  const hasCategory = patch.categoryId != null;
  if (hasCategory) {
    sets.push("category_id = ?", "category_source = 'user'", "category_origin = 'rule'");
    values.push(patch.categoryId!);
    if (!preserveReview || reviewMode) {
      sets.push("needs_review = ?");
      values.push(reviewMode ? 1 : 0);
    }
  }
  if (patch.kind != null) {
    sets.push("kind = ?");
    values.push(patch.kind);
  }
  if (patch.owner !== undefined) {
    sets.push("owner = ?");
    values.push(patch.owner);
  }
  if (patch.businessPct !== undefined) {
    sets.push("business_share_pct = ?");
    values.push(patch.businessPct);
  }
  if (patch.note !== undefined) {
    sets.push("memo = ?", "memo_source = 'user'");
    values.push(patch.note);
  }
  if (patch.payeeName !== undefined) {
    sets.push("description = ?", "description_source = 'user'");
    values.push(patch.payeeName);
  }
  if (patch.excludeFromReports !== undefined) {
    sets.push("is_excluded = ?");
    values.push(patch.excludeFromReports ? 1 : 0);
  }
  let changed = 0;
  if (sets.length > 0) {
    sets.push("updated_at = datetime('now')");
    const guard = eligibilityGuard ? ` AND ${eligibilityGuard}` : "";
    const result = db
      .prepare(
        `UPDATE transactions SET ${sets.join(", ")} WHERE id = ? AND workspace_id = ?${guard}`,
      )
      .run(...values, rowId, workspaceId);
    changed = result.changes;
    if (changed === 0) return 0;
  } else if (eligibilityGuard) {
    const eligible = db
      .prepare(
        `SELECT 1 FROM transactions WHERE id = ? AND workspace_id = ? AND ${eligibilityGuard}`,
      )
      .get(rowId, workspaceId);
    if (!eligible) return 0;
  }
  let tagOps = 0;
  for (const tag of patch.removeTags ?? []) {
    const clean = normalizeTag(tag);
    if (clean) {
      db.prepare(
        "DELETE FROM transaction_tags WHERE workspace_id = ? AND transaction_id = ? AND tag = ?",
      ).run(workspaceId, rowId, clean);
      tagOps++;
    }
  }
  for (const tag of patch.addTags ?? []) {
    const clean = normalizeTag(tag);
    if (clean) {
      db.prepare(
        "INSERT OR IGNORE INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (?, ?, ?)",
      ).run(workspaceId, rowId, clean);
      tagOps++;
    }
  }
  return Math.max(changed, tagOps > 0 ? 1 : 0);
}

/** Applies rules to this run's rows the user has not categorized by hand. Returns how many rows changed. */
export function applyRulesToSyncRun(workspaceId: number, syncRunId: number): number {
  const rules = listRules(workspaceId);
  if (rules.length === 0) return 0;
  // Review mode treats an automated rule like any other suggestion: the row lands in the inbox.
  const reviewMode = getAppSettings(workspaceId).categorizationMode === "review";

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, description, charged_amount as chargedAmount, account_number as accountNumber,
              category_id as categoryId, kind
       FROM transactions
       WHERE workspace_id = ? AND sync_run_id = ? AND category_source IS NULL
         AND ${AUTO_CATEGORY_ELIGIBLE}`,
    )
    .all(workspaceId, syncRunId) as RuleTxnRow[];

  let changed = 0;
  db.transaction(() => {
    for (const row of rows) {
      const hit = applyRules(row, rules);
      if (!hit) continue;
      changed += applyPatch(
        workspaceId,
        row.id,
        hit,
        reviewMode,
        true,
        `category_source IS NULL AND ${AUTO_CATEGORY_ELIGIBLE}`,
      );
    }
  })();
  return changed;
}

function matchPast(workspaceId: number, rule: NewRule): RuleTxnRow[] {
  const rows = getDb()
    .prepare(
      `SELECT id, description, charged_amount as chargedAmount, account_number as accountNumber,
              category_id as categoryId, kind
       FROM transactions
       WHERE workspace_id = ? AND ${AUTO_CATEGORY_ELIGIBLE}
       ORDER BY date DESC, id DESC`,
    )
    .all(workspaceId) as RuleTxnRow[];
  const asRule = [{ ...rule, id: 0 }];
  return rows.filter((row) => applyRules(row, asRule));
}

export function previewRule(
  workspaceId: number,
  rule: NewRule,
): { count: number; sample: string[] } {
  const hits = matchPast(workspaceId, rule);
  return { count: hits.length, sample: [...new Set(hits.map((h) => h.description))].slice(0, 5) };
}

interface RuleSnapshotRow {
  id: number;
  categoryId: number | null;
  categorySource: string | null;
  categoryOrigin: string | null;
  needsReview: number;
  kind: string | null;
  owner: string | null;
  businessPct: number;
  memo: string | null;
  memoSource: string | null;
  description: string;
  descriptionSource: string | null;
  isExcluded: number | null;
  tags: string[];
}

const SNAPSHOT_SQL = `SELECT id, category_id as categoryId, category_source as categorySource,
       category_origin as categoryOrigin, needs_review as needsReview, kind,
       owner, business_share_pct as businessPct, memo, memo_source as memoSource,
       description, description_source as descriptionSource, is_excluded as isExcluded
  FROM transactions WHERE workspace_id = ? AND id = ?`;

/**
 * Applies one rule to existing transactions it matches (see matchPast for what is skipped).
 * The matched rows are snapshotted before the update so `undoRuleApplication` can restore them.
 */
export function applyRuleToPastWithUndo(
  workspaceId: number,
  rule: NewRule,
): { applied: number; undoToken: string | null } {
  const hits = matchPast(workspaceId, rule);
  if (hits.length === 0) return { applied: 0, undoToken: null };
  const db = getDb();
  const snap = db.prepare(SNAPSHOT_SQL);
  const tagSnap = db.prepare(
    "SELECT tag FROM transaction_tags WHERE workspace_id = ? AND transaction_id = ? ORDER BY tag",
  );
  const undoToken = randomUUID();
  db.transaction(() => {
    const rows = hits.map((row) => ({
      ...(snap.get(workspaceId, row.id) as Omit<RuleSnapshotRow, "tags">),
      tags: (tagSnap.all(workspaceId, row.id) as { tag: string }[]).map((r) => r.tag),
    }));
    db.prepare("INSERT INTO reconcile_undo (token,workspace_id,before_json) VALUES (?,?,?)").run(
      undoToken,
      workspaceId,
      JSON.stringify({ rows }),
    );
    db.prepare("DELETE FROM reconcile_undo WHERE created_at<datetime('now','-1 day')").run();
    const asRule = [{ ...rule, id: 0 }];
    for (const row of hits) {
      const hit = applyRules(row, asRule);
      if (!hit) continue;
      applyPatch(workspaceId, row.id, hit, false);
      void writeAudit({
        workspaceId,
        actor: "user",
        action: "transaction.rule_apply",
        entityType: "transactions",
        entityId: row.id,
        before: row,
        after: hit,
      });
    }
  })();
  return { applied: hits.length, undoToken };
}

/** Applies one rule to past rows and returns how many changed. Kept for callers that do not need the undo token. */
export function applyRuleToPast(workspaceId: number, rule: NewRule): number {
  return applyRuleToPastWithUndo(workspaceId, rule).applied;
}

/** Restores the row fields captured by `applyRuleToPastWithUndo`, within the same one-day window as reconcile undo. */
export function undoRuleApplication(workspaceId: number, token: string): void {
  const db = getDb();
  db.transaction(() => {
    const entry = db
      .prepare(
        `SELECT before_json FROM reconcile_undo
         WHERE token = ? AND workspace_id = ? AND created_at >= datetime('now','-1 day')`,
      )
      .get(token, workspaceId) as { before_json: string } | undefined;
    if (!entry) throw new Error("Undo expired or already used");
    const { rows } = JSON.parse(entry.before_json) as { rows: RuleSnapshotRow[] };
    const restore = db.prepare(
      `UPDATE transactions
       SET category_id = ?, category_source = ?, category_origin = ?,
           needs_review = ?, kind = ?, owner = ?, business_share_pct = ?,
           memo = ?, memo_source = ?, description = ?, description_source = ?,
           is_excluded = ?, updated_at = datetime('now')
       WHERE id = ? AND workspace_id = ? AND ${UNSPLIT_TRANSACTION}`,
    );
    const clearTags = db.prepare(
      "DELETE FROM transaction_tags WHERE workspace_id = ? AND transaction_id = ?",
    );
    const addTag = db.prepare(
      "INSERT OR IGNORE INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (?, ?, ?)",
    );
    for (const row of rows) {
      const result = restore.run(
        row.categoryId,
        row.categorySource,
        row.categoryOrigin,
        row.needsReview,
        row.kind,
        row.owner ?? null,
        row.businessPct ?? 0,
        row.memo ?? null,
        row.memoSource ?? "bank",
        row.description,
        row.descriptionSource ?? "bank",
        row.isExcluded ?? 0,
        row.id,
        workspaceId,
      );
      if (!result.changes) throw new Error("Cannot undo after a transaction was split or removed");
      clearTags.run(workspaceId, row.id);
      for (const tag of row.tags ?? []) addTag.run(workspaceId, row.id, tag);
    }
    db.prepare("DELETE FROM reconcile_undo WHERE token = ?").run(token);
  })();
}
