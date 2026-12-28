import { randomUUID } from "node:crypto";
import { normalizeMerchantV1 as normalizeMerchant } from "@penny/core/merchant-normalize";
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
} from "@penny/core/rules";
import { withWorkspace, type SqlClient } from "../client";

export type NewRule = Omit<Rule, "id">;

export type RuleFailure =
  | "invalid-rule"
  | "unknown-category"
  | "unsafe-regex"
  | "undo-expired"
  | "undo-conflict"
  | "not-found";

/** A rule error the API can show as a 400/409 message, mirroring the v2.2 wording. */
export class RuleError extends Error {
  constructor(
    readonly code: RuleFailure,
    message: string,
  ) {
    super(message);
    this.name = "RuleError";
  }
}

interface RuleRow {
  id: string;
  field: string | null;
  op: string | null;
  value: string | null;
  category_id: string | null;
  kind: TxnKind | null;
  conditions_json: unknown;
  actions_json: unknown;
  match_mode: string | null;
  stop_on_match: boolean | null;
  priority: number | null;
  enabled: boolean | null;
}

const RULE_COLUMNS = `id::text AS id, field, op, value, category_id::text AS category_id, kind,
       conditions_json, actions_json, match_mode, stop_on_match, priority, enabled`;

function jsonValue<T>(raw: unknown): T | null {
  if (raw == null) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  return raw as T;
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

const ruleOf = (row: RuleRow): Rule => {
  const storedConditions = jsonValue<RuleCondition[]>(row.conditions_json);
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
  const storedActions = cleanActions(jsonValue<RuleActions>(row.actions_json));
  const actions: RuleActions = { ...storedActions };
  if (actions.setCategory === undefined && row.category_id != null)
    actions.setCategory = Number(row.category_id);
  if (actions.setKind === undefined && row.kind != null) actions.setKind = row.kind;
  const rule: Rule = {
    id: Number(row.id),
    conditions,
    match: row.match_mode === "any" ? "any" : "all",
    actions,
    stopOnMatch: row.stop_on_match !== false,
    priority: row.priority ?? 0,
    enabled: row.enabled !== false,
  };
  if (row.field && row.op) {
    rule.field = row.field as Rule["field"];
    rule.op = row.op as Rule["op"];
    rule.value = row.value ?? "";
  }
  rule.categoryId = actions.setCategory;
  rule.kind = actions.setKind;
  return rule;
};

export async function listRules(client: SqlClient, workspaceId: string): Promise<Rule[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<RuleRow>(
      `SELECT ${RULE_COLUMNS} FROM rules WHERE workspace_id = $1 ORDER BY priority, id`,
      [workspaceId],
    );
    // A value that normalizes to nothing would match the entire history; hide it like v2.2 does.
    return rows.map(ruleOf).filter((rule) =>
      ruleConditions(rule).every((condition) => {
        if (
          (condition.field === "merchant" || condition.field === "account") &&
          (condition.op === "contains" ||
            condition.op === "equals" ||
            condition.op === "startsWith") &&
          typeof condition.value === "string"
        )
          return normalizeMerchant(condition.value) !== "";
        return true;
      }),
    );
  });
}

async function validateRule(tx: SqlClient, workspaceId: string, rule: NewRule): Promise<void> {
  const error = coreValidateRule(rule);
  if (error) {
    if (/unsafe/i.test(error)) throw new RuleError("unsafe-regex", error);
    throw new RuleError("invalid-rule", error);
  }
  const actions = ruleActions(rule);
  const conditions = ruleConditions(rule);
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
  for (const id of categoryIds) {
    const category = await tx.get<{ id: string }>(
      "SELECT id FROM categories WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    if (!category) throw new RuleError("unknown-category", "Unknown category");
  }
}

async function audit(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  entityType: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, 'user', $2, $3, $4, $5, $6)`,
    [
      workspaceId,
      action,
      entityType,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

interface StoredRuleInput {
  conditionsJson: string;
  actionsJson: string;
  matchMode: "all" | "any";
  stopOnMatch: boolean;
  priority: number;
  enabled: boolean;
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
    stopOnMatch: rule.stopOnMatch !== false,
    priority: rule.priority ?? 0,
    enabled: rule.enabled !== false,
    legacyField,
    legacyOp,
    legacyValue: legacyValue != null && legacyValue.length <= 200 ? legacyValue : null,
    categoryId: actions.setCategory ?? null,
    kind: actions.setKind ?? null,
  };
}

export async function createRule(
  client: SqlClient,
  workspaceId: string,
  rule: NewRule,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    await validateRule(tx, workspaceId, rule);
    const stored = storedInput(rule);
    const row = await tx.get<{ id: string }>(
      `INSERT INTO rules (
         workspace_id, field, op, value, category_id, kind,
         conditions_json, actions_json, match_mode, stop_on_match, priority, enabled
       ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11, $12)
       RETURNING id::text AS id`,
      [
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
      ],
    );
    if (!row) throw new RuleError("invalid-rule", "Rule was not created");
    await audit(tx, workspaceId, "rule.create", "rules", row.id, null, rule);
    return Number(row.id);
  });
}

export async function updateRule(
  client: SqlClient,
  workspaceId: string,
  id: number,
  rule: NewRule,
): Promise<boolean> {
  if (!Number.isInteger(id)) throw new RuleError("invalid-rule", "Invalid id");
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<RuleRow>(
      `SELECT ${RULE_COLUMNS} FROM rules WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!before) return false;
    await validateRule(tx, workspaceId, rule);
    const stored = storedInput(rule);
    await tx.query(
      `UPDATE rules
          SET field = $3, op = $4, value = $5, category_id = $6, kind = $7,
              conditions_json = $8::jsonb, actions_json = $9::jsonb, match_mode = $10,
              stop_on_match = $11, priority = $12, enabled = $13
        WHERE workspace_id = $1 AND id = $2`,
      [
        workspaceId,
        id,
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
      ],
    );
    await audit(tx, workspaceId, "rule.update", "rules", id, ruleOf(before), rule);
    return true;
  });
}

export async function deleteRule(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  if (!Number.isInteger(id)) throw new RuleError("invalid-rule", "Invalid id");
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<RuleRow>(
      `SELECT ${RULE_COLUMNS} FROM rules WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!before) return false;
    await tx.query("DELETE FROM rules WHERE workspace_id = $1 AND id = $2", [workspaceId, id]);
    await audit(tx, workspaceId, "rule.delete", "rules", id, ruleOf(before), null);
    return true;
  });
}

interface PastRow {
  id: string;
  description: string;
  chargedAmount: number;
  accountNumber: string;
  categoryId: number | null;
  kind: TxnKind | null;
}

async function matchPast(tx: SqlClient, workspaceId: string, rule: NewRule): Promise<PastRow[]> {
  const rows = await tx.all<{
    id: string;
    description: string;
    chargedAmount: string;
    accountNumber: string;
    categoryId: string | null;
    kind: TxnKind | null;
  }>(
    `SELECT id::text AS id, description, charged_amount::text AS "chargedAmount",
            account_number AS "accountNumber", category_id::text AS "categoryId", kind
       FROM transactions
      WHERE workspace_id = $1 AND category_source IS DISTINCT FROM 'user'
        AND deleted_at IS NULL AND is_excluded = false
        AND NOT EXISTS (
          SELECT 1 FROM transaction_allocations WHERE transaction_id = transactions.id
        )
      ORDER BY date DESC, id DESC`,
    [workspaceId],
  );
  const asRule = [{ ...rule, id: 0 }];
  return rows
    .map((row) => ({
      ...row,
      chargedAmount: Number(row.chargedAmount),
      categoryId: row.categoryId == null ? null : Number(row.categoryId),
    }))
    .filter((row) => applyRules(row, asRule));
}

export async function previewRule(
  client: SqlClient,
  workspaceId: string,
  rule: NewRule,
): Promise<{ count: number; sample: string[] }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    await validateRule(tx, workspaceId, rule);
    const hits = await matchPast(tx, workspaceId, rule);
    return { count: hits.length, sample: [...new Set(hits.map((h) => h.description))].slice(0, 5) };
  });
}

interface RuleSnapshotRow {
  id: string;
  categoryId: string | null;
  categorySource: string | null;
  categoryOrigin: string | null;
  needsReview: boolean;
  kind: string | null;
  owner: string | null;
  businessPct: number;
  memo: string | null;
  memoSource: string | null;
  description: string;
  descriptionSource: string | null;
  isExcluded: boolean;
  tags: string[];
}

async function applyPatch(
  tx: SqlClient,
  workspaceId: string,
  rowId: string,
  patch: RuleResult,
): Promise<void> {
  const sets: string[] = [];
  const values: (string | number | boolean | null)[] = [workspaceId, rowId];
  const bind = (value: string | number | boolean | null) => {
    values.push(value);
    return `$${values.length}`;
  };
  if (patch.categoryId != null) {
    sets.push(`category_id = ${bind(patch.categoryId)}`);
    sets.push("category_source = 'user'");
    sets.push("category_origin = 'rule'");
    sets.push(`needs_review = ${bind(false)}`);
  }
  if (patch.kind != null) sets.push(`kind = ${bind(patch.kind)}`);
  if (patch.owner !== undefined) sets.push(`owner = ${bind(patch.owner)}`);
  if (patch.businessPct !== undefined) sets.push(`business_share_pct = ${bind(patch.businessPct)}`);
  if (patch.note !== undefined) {
    sets.push(`memo = ${bind(patch.note)}`);
    sets.push("memo_source = 'user'");
  }
  if (patch.payeeName !== undefined) {
    sets.push(`description = ${bind(patch.payeeName)}`);
    sets.push("description_source = 'user'");
  }
  if (patch.excludeFromReports !== undefined)
    sets.push(`is_excluded = ${bind(patch.excludeFromReports)}`);
  if (sets.length > 0) {
    sets.push("updated_at = now()");
    await tx.query(
      `UPDATE transactions SET ${sets.join(", ")} WHERE workspace_id = $1 AND id = $2`,
      values,
    );
  }
  for (const tag of patch.removeTags ?? []) {
    const clean = tag.trim();
    if (!clean) continue;
    await tx.query(
      "DELETE FROM transaction_tags WHERE workspace_id = $1 AND transaction_id = $2 AND tag = $3",
      [workspaceId, rowId, clean],
    );
  }
  for (const tag of patch.addTags ?? []) {
    const clean = tag.trim();
    if (!clean) continue;
    await tx.query(
      `INSERT INTO transaction_tags (workspace_id, transaction_id, tag)
       VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [workspaceId, rowId, clean],
    );
  }
}

export async function applyRuleToPastWithUndo(
  client: SqlClient,
  workspaceId: string,
  rule: NewRule,
): Promise<{ applied: number; undoToken: string | null }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    await validateRule(tx, workspaceId, rule);
    const hits = await matchPast(tx, workspaceId, rule);
    if (hits.length === 0) return { applied: 0, undoToken: null };
    const rows: RuleSnapshotRow[] = [];
    for (const hit of hits) {
      const row = await tx.get<{
        id: string;
        categoryId: string | null;
        categorySource: string | null;
        categoryOrigin: string | null;
        needsReview: boolean;
        kind: string | null;
        owner: string | null;
        businessPct: number | null;
        memo: string | null;
        memoSource: string | null;
        description: string;
        descriptionSource: string | null;
        isExcluded: boolean | null;
      }>(
        `SELECT id::text AS id, category_id::text AS "categoryId",
                category_source AS "categorySource", category_origin AS "categoryOrigin",
                needs_review AS "needsReview", kind, owner,
                business_share_pct AS "businessPct", memo, memo_source AS "memoSource",
                description, description_source AS "descriptionSource",
                is_excluded AS "isExcluded"
           FROM transactions WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, hit.id],
      );
      if (!row) continue;
      const tags = await tx.all<{ tag: string }>(
        "SELECT tag FROM transaction_tags WHERE workspace_id = $1 AND transaction_id = $2 ORDER BY tag",
        [workspaceId, hit.id],
      );
      rows.push({
        id: row.id,
        categoryId: row.categoryId,
        categorySource: row.categorySource,
        categoryOrigin: row.categoryOrigin,
        needsReview: row.needsReview,
        kind: row.kind,
        owner: row.owner,
        businessPct: row.businessPct ?? 0,
        memo: row.memo,
        memoSource: row.memoSource,
        description: row.description,
        descriptionSource: row.descriptionSource,
        isExcluded: row.isExcluded ?? false,
        tags: tags.map((tag) => tag.tag),
      });
    }
    const undoToken = randomUUID();
    await tx.query(
      `INSERT INTO reconcile_undo (token, workspace_id, before_json)
       VALUES ($1, $2, $3)`,
      [undoToken, workspaceId, JSON.stringify({ rows })],
    );
    await tx.query("DELETE FROM reconcile_undo WHERE created_at < now() - interval '1 day'");
    const asRule = [{ ...rule, id: 0 }];
    for (const hit of hits) {
      const patch = applyRules(hit, asRule);
      if (!patch) continue;
      await applyPatch(tx, workspaceId, hit.id, patch);
      const before = rows.find((row) => row.id === hit.id) ?? null;
      await audit(tx, workspaceId, "transaction.rule_apply", "transactions", hit.id, before, patch);
    }
    await audit(tx, workspaceId, "rule.apply", "rules", "past", null, {
      applied: hits.length,
      undoToken,
      rule,
    });
    return { applied: hits.length, undoToken };
  });
}

export async function undoRuleApplication(
  client: SqlClient,
  workspaceId: string,
  token: string,
): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(token))
    throw new RuleError("undo-expired", "Undo expired or already used");
  await withWorkspace(client, workspaceId, async (tx) => {
    const entry = await tx.get<{ before_json: unknown }>(
      `SELECT before_json FROM reconcile_undo
        WHERE token = $1 AND workspace_id = $2 AND created_at >= now() - interval '1 day'`,
      [token, workspaceId],
    );
    if (!entry) throw new RuleError("undo-expired", "Undo expired or already used");
    const before =
      typeof entry.before_json === "string"
        ? (JSON.parse(entry.before_json) as { rows?: RuleSnapshotRow[] })
        : (entry.before_json as { rows?: RuleSnapshotRow[] });
    const rows = before.rows ?? [];
    for (const row of rows) {
      const result = await tx.query(
        `UPDATE transactions
            SET category_id = $3, category_source = $4, category_origin = $5,
                needs_review = $6, kind = $7, owner = $8, business_share_pct = $9,
                memo = $10, memo_source = $11, description = $12, description_source = $13,
                is_excluded = $14, updated_at = now()
          WHERE workspace_id = $1 AND id = $2
            AND NOT EXISTS (
              SELECT 1 FROM transaction_allocations WHERE transaction_id = transactions.id
            )`,
        [
          workspaceId,
          row.id,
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
          row.isExcluded ?? false,
        ],
      );
      if ((result.rowCount ?? 0) === 0)
        throw new RuleError(
          "undo-conflict",
          "Cannot undo after a transaction was split or removed",
        );
      await tx.query(
        "DELETE FROM transaction_tags WHERE workspace_id = $1 AND transaction_id = $2",
        [workspaceId, row.id],
      );
      for (const tag of row.tags ?? []) {
        await tx.query(
          `INSERT INTO transaction_tags (workspace_id, transaction_id, tag)
           VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [workspaceId, row.id, tag],
        );
      }
    }
    await tx.query("DELETE FROM reconcile_undo WHERE token = $1", [token]);
    await audit(tx, workspaceId, "rule.undo", "rules", "past", null, {
      token,
      restored: rows.length,
    });
  });
}

export interface ExcludedMerchant {
  id: number;
  provider: string;
  merchantKey: string;
  createdAt: string;
}

export async function listExcludedMerchants(
  client: SqlClient,
  workspaceId: string,
): Promise<ExcludedMerchant[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      provider: string;
      merchant_key: string;
      created_at: string;
    }>(
      `SELECT id::text AS id, provider, merchant_key, created_at::text AS created_at
         FROM excluded_merchants WHERE workspace_id = $1
        ORDER BY created_at DESC, id DESC`,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      provider: row.provider,
      merchantKey: row.merchant_key,
      createdAt: row.created_at,
    }));
  });
}

export async function deleteExcludedMerchant(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  if (!Number.isInteger(id)) throw new RuleError("invalid-rule", "Invalid id");
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{
      id: string;
      provider: string;
      merchant_key: string;
    }>(
      "SELECT id::text AS id, provider, merchant_key FROM excluded_merchants WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    if (!before) return false;
    await tx.query("DELETE FROM excluded_merchants WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      id,
    ]);
    await audit(
      tx,
      workspaceId,
      "excluded-merchant.delete",
      "excluded_merchants",
      id,
      before,
      null,
    );
    return true;
  });
}
