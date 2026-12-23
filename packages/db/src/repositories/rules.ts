import { randomUUID } from "node:crypto";
import { normalizeMerchantV1 as normalizeMerchant } from "@penny/core/merchant-normalize";
import { applyRules, isSafeRegex, type Rule, type TxnKind } from "@penny/core/rules";
import { withWorkspace, type SqlClient } from "../client";

export type NewRule = Omit<Rule, "id">;

export type RuleFailure =
  "invalid-rule" | "unknown-category" | "unsafe-regex" | "undo-expired" | "not-found";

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

const OPS_BY_FIELD: Record<Rule["field"], Rule["op"][]> = {
  merchant: ["contains", "equals", "regex"],
  account: ["contains", "equals", "regex"],
  amount: ["gt", "lt"],
};

interface RuleRow {
  id: string;
  field: Rule["field"];
  op: Rule["op"];
  value: string;
  category_id: string | null;
  kind: TxnKind | null;
}

const ruleOf = (row: RuleRow): Rule => ({
  id: Number(row.id),
  field: row.field,
  op: row.op,
  value: row.value,
  categoryId: row.category_id == null ? undefined : Number(row.category_id),
  kind: row.kind ?? undefined,
});

export async function listRules(client: SqlClient, workspaceId: string): Promise<Rule[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<RuleRow>(
      `SELECT id::text AS id, field, op, value, category_id::text AS category_id, kind
         FROM rules WHERE workspace_id = $1 ORDER BY id`,
      [workspaceId],
    );
    // A value that normalizes to nothing would match the entire history; hide it like v2.2 does.
    return rows.map(ruleOf).filter((rule) => {
      if (
        (rule.field === "merchant" || rule.field === "account") &&
        (rule.op === "contains" || rule.op === "equals")
      )
        return normalizeMerchant(rule.value) !== "";
      if (rule.op === "regex" && rule.value.trim() === "") return false;
      return true;
    });
  });
}

async function validateRule(tx: SqlClient, workspaceId: string, rule: NewRule): Promise<void> {
  if (!OPS_BY_FIELD[rule.field]?.includes(rule.op)) {
    throw new RuleError("invalid-rule", `The ${rule.op} operator cannot be used on ${rule.field}`);
  }
  if (rule.field === "amount") {
    const limit = Number(rule.value);
    if (rule.value.trim() === "" || !Number.isFinite(limit) || limit < 0)
      throw new RuleError("invalid-rule", "Amount must be a non-negative number");
  }
  if (
    (rule.field === "merchant" || rule.field === "account") &&
    (rule.op === "contains" || rule.op === "equals") &&
    normalizeMerchant(rule.value) === ""
  ) {
    throw new RuleError("invalid-rule", "Rule value must contain a merchant name");
  }
  if (rule.op === "regex" && rule.value.trim() === "") {
    throw new RuleError("invalid-rule", "Regex pattern must not be empty");
  }
  if (rule.op === "regex" && !isSafeRegex(rule.value)) {
    throw new RuleError("unsafe-regex", "Unsafe or invalid regex pattern");
  }
  if (rule.categoryId != null) {
    const category = await tx.get<{ id: string }>(
      "SELECT id FROM categories WHERE workspace_id = $1 AND id = $2",
      [workspaceId, rule.categoryId],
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

export async function createRule(
  client: SqlClient,
  workspaceId: string,
  rule: NewRule,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    await validateRule(tx, workspaceId, rule);
    const row = await tx.get<{ id: string }>(
      `INSERT INTO rules (workspace_id, field, op, value, category_id, kind)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id::text AS id`,
      [workspaceId, rule.field, rule.op, rule.value, rule.categoryId ?? null, rule.kind ?? null],
    );
    if (!row) throw new RuleError("invalid-rule", "Rule was not created");
    await audit(tx, workspaceId, "rule.create", "rules", row.id, null, rule);
    return Number(row.id);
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
      `SELECT id::text AS id, field, op, value, category_id::text AS category_id, kind
         FROM rules WHERE workspace_id = $1 AND id = $2`,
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
}

async function matchPast(tx: SqlClient, workspaceId: string, rule: NewRule): Promise<PastRow[]> {
  const rows = await tx.all<{
    id: string;
    description: string;
    chargedAmount: string;
    accountNumber: string;
  }>(
    `SELECT id::text AS id, description, charged_amount::text AS "chargedAmount",
            account_number AS "accountNumber"
       FROM transactions
      WHERE workspace_id = $1 AND category_source IS DISTINCT FROM 'user'
      ORDER BY date DESC, id DESC`,
    [workspaceId],
  );
  const asRule = [{ ...rule, id: 0 }];
  return rows
    .map((row) => ({ ...row, chargedAmount: Number(row.chargedAmount) }))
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
        category_id: string | null;
        category_source: string | null;
        category_origin: string | null;
        needs_review: boolean;
        kind: string | null;
      }>(
        `SELECT id::text AS id, category_id::text AS category_id,
                category_source, category_origin, needs_review, kind
           FROM transactions WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, hit.id],
      );
      if (!row) continue;
      rows.push({
        id: row.id,
        categoryId: row.category_id,
        categorySource: row.category_source,
        categoryOrigin: row.category_origin,
        needsReview: row.needs_review,
        kind: row.kind,
      });
    }
    const undoToken = randomUUID();
    const category = rule.categoryId ?? null;
    await tx.query(
      `INSERT INTO reconcile_undo (token, workspace_id, before_json)
       VALUES ($1, $2, $3)`,
      [undoToken, workspaceId, JSON.stringify({ rows })],
    );
    await tx.query("DELETE FROM reconcile_undo WHERE created_at < now() - interval '1 day'");
    await tx.query(
      `UPDATE transactions
          SET category_id = COALESCE($3, category_id),
              category_source = CASE WHEN $3::bigint IS NULL THEN category_source ELSE 'user' END,
              category_origin = CASE WHEN $3::bigint IS NULL THEN category_origin ELSE 'rule' END,
              kind = COALESCE($4, kind),
              needs_review = CASE WHEN $3::bigint IS NULL THEN needs_review ELSE false END,
              updated_at = now()
        WHERE workspace_id = $1 AND id = ANY($2::bigint[])`,
      [workspaceId, hits.map((hit) => Number(hit.id)), category, rule.kind ?? null],
    );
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
      await tx.query(
        `UPDATE transactions
            SET category_id = $3, category_source = $4, category_origin = $5,
                needs_review = $6, kind = $7, updated_at = now()
          WHERE workspace_id = $1 AND id = $2`,
        [
          workspaceId,
          row.id,
          row.categoryId,
          row.categorySource,
          row.categoryOrigin,
          row.needsReview,
          row.kind,
        ],
      );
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
