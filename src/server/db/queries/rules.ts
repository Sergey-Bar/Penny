import "server-only";

import { randomUUID } from "node:crypto";
import { getDb } from "../index";
import { getAppSettings } from "./settings";
import { AUTO_CATEGORY_ELIGIBLE, UNSPLIT_TRANSACTION } from "./transactions/shared";
import { applyRules, isSafeRegex, type Rule, type TxnKind } from "@/server/rules/engine";
import { normalizeMerchant } from "@/server/rules/normalize";

export type NewRule = Omit<Rule, "id">;

export function listRules(workspaceId: number): Rule[] {
  const rules = getDb()
    .prepare(
      `SELECT id, field, op, value, category_id as categoryId, kind
       FROM rules WHERE workspace_id = ? ORDER BY id`,
    )
    .all(workspaceId)
    .map((r) => {
      const row = r as Rule & { categoryId: number | null; kind: TxnKind | null };
      return { ...row, categoryId: row.categoryId ?? undefined, kind: row.kind ?? undefined };
    });
  // Clean old rules whose value normalizes to nothing: before the runtime guard existed, such a
  // rule matched the entire history and stamped it as user-chosen.
  const invalid = rules.filter(
    (rule) =>
      ((rule.field === "merchant" || rule.field === "account") &&
        (rule.op === "contains" || rule.op === "equals") &&
        normalizeMerchant(rule.value) === "") ||
      (rule.op === "regex" && rule.value.trim() === ""),
  );
  if (invalid.length > 0) {
    const remove = getDb().prepare("DELETE FROM rules WHERE workspace_id = ? AND id = ?");
    getDb().transaction(() => {
      for (const rule of invalid) remove.run(workspaceId, rule.id);
    })();
  }
  return invalid.length > 0 ? rules.filter((rule) => !invalid.includes(rule)) : rules;
}

const OPS_BY_FIELD: Record<Rule["field"], Rule["op"][]> = {
  merchant: ["contains", "equals", "regex"],
  account: ["contains", "equals", "regex"],
  amount: ["gt", "lt"],
};

export function validateRule(workspaceId: number, rule: NewRule): void {
  if (!OPS_BY_FIELD[rule.field]?.includes(rule.op)) {
    throw new Error(`The ${rule.op} operator cannot be used on ${rule.field}`);
  }
  if (
    rule.field === "amount" &&
    (rule.value.trim() === "" || !(Number.isFinite(Number(rule.value)) && Number(rule.value) >= 0))
  ) {
    throw new Error("Amount must be a non-negative number");
  }
  if (
    (rule.field === "merchant" || rule.field === "account") &&
    (rule.op === "contains" || rule.op === "equals") &&
    normalizeMerchant(rule.value) === ""
  ) {
    throw new Error("Rule value must contain a merchant name");
  }
  if (rule.op === "regex" && rule.value.trim() === "") {
    throw new Error("Regex pattern must not be empty");
  }
  if (rule.op === "regex" && !isSafeRegex(rule.value)) {
    throw new Error("Unsafe or invalid regex pattern");
  }
  if (
    rule.categoryId != null &&
    !getDb()
      .prepare("SELECT 1 FROM categories WHERE id = ? AND workspace_id = ?")
      .get(rule.categoryId, workspaceId)
  ) {
    throw new Error("Unknown category");
  }
}

export function createRule(workspaceId: number, rule: NewRule): number {
  validateRule(workspaceId, rule);
  return getDb()
    .prepare(
      `INSERT INTO rules (workspace_id, field, op, value, category_id, kind)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(workspaceId, rule.field, rule.op, rule.value, rule.categoryId ?? null, rule.kind ?? null)
    .lastInsertRowid as number;
}

export function deleteRule(workspaceId: number, id: number): void {
  getDb().prepare("DELETE FROM rules WHERE workspace_id = ? AND id = ?").run(workspaceId, id);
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
      `SELECT id, description, charged_amount as chargedAmount, account_number as accountNumber
       FROM transactions
       WHERE workspace_id = ? AND sync_run_id = ? AND category_source IS NULL
         AND ${AUTO_CATEGORY_ELIGIBLE}`,
    )
    .all(workspaceId, syncRunId) as {
    id: number;
    description: string;
    chargedAmount: number;
    accountNumber: string;
  }[];

  const update = db.prepare(
    `UPDATE transactions
     SET category_id = COALESCE(?, category_id),
         category_source = CASE WHEN ? IS NULL THEN category_source ELSE 'user' END,
         category_origin = CASE WHEN ? IS NULL THEN category_origin ELSE 'rule' END,
         kind = COALESCE(?, kind),
         needs_review = CASE WHEN ? THEN 1 ELSE needs_review END,
         updated_at = datetime('now')
     WHERE id = ? AND workspace_id = ? AND category_source IS NULL AND ${AUTO_CATEGORY_ELIGIBLE}`,
  );

  let changed = 0;
  db.transaction(() => {
    for (const row of rows) {
      const hit = applyRules(row, rules);
      if (!hit) continue;
      changed += update.run(
        hit.categoryId ?? null,
        hit.categoryId ?? null,
        hit.categoryId ?? null,
        hit.kind ?? null,
        hit.categoryId != null && reviewMode ? 1 : 0,
        row.id,
        workspaceId,
      ).changes;
    }
  })();
  return changed;
}

type PastRow = { id: number; description: string; chargedAmount: number; accountNumber: string };

// Skips rows with category_source = 'user': hand-picked categories, and rows an earlier rule already set (rules mark theirs 'user' too, so first rule keeps winning).
function matchPast(workspaceId: number, rule: NewRule): PastRow[] {
  const rows = getDb()
    .prepare(
      `SELECT id, description, charged_amount as chargedAmount, account_number as accountNumber
       FROM transactions
       WHERE workspace_id = ? AND ${AUTO_CATEGORY_ELIGIBLE}
       ORDER BY date DESC, id DESC`,
    )
    .all(workspaceId) as PastRow[];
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

type RuleSnapshotRow = {
  id: number;
  categoryId: number | null;
  categorySource: string | null;
  categoryOrigin: string | null;
  needsReview: number;
  kind: string | null;
};

/**
 * Applies one rule to existing transactions it matches (see matchPast for what is skipped).
 * The matched rows are snapshotted before the update so `undoRuleApplication` can restore them.
 */
export function applyRuleToPastWithUndo(
  workspaceId: number,
  rule: NewRule,
): { applied: number; undoToken: string | null } {
  const db = getDb();
  const snap = db.prepare(
    `SELECT id, category_id as categoryId, category_source as categorySource,
            category_origin as categoryOrigin, needs_review as needsReview, kind
     FROM transactions WHERE workspace_id = ? AND id = ?`,
  );
  const update = db.prepare(
    `UPDATE transactions
     SET category_id = COALESCE(?, category_id),
         category_source = CASE WHEN ? IS NULL THEN category_source ELSE 'user' END,
         category_origin = CASE WHEN ? IS NULL THEN category_origin ELSE 'rule' END,
         kind = COALESCE(?, kind),
         needs_review = CASE WHEN ? IS NULL THEN needs_review ELSE 0 END,
         updated_at = datetime('now')
     WHERE id = ? AND workspace_id = ?`,
  );
  const cat = rule.categoryId ?? null;
  return db.transaction(() => {
    const hits = matchPast(workspaceId, rule);
    if (hits.length === 0) return { applied: 0, undoToken: null };
    const undoToken = randomUUID();
    const rows = hits.map((row) => snap.get(workspaceId, row.id) as RuleSnapshotRow);
    db.prepare("INSERT INTO reconcile_undo (token,workspace_id,before_json) VALUES (?,?,?)").run(
      undoToken,
      workspaceId,
      JSON.stringify({ rows }),
    );
    db.prepare("DELETE FROM reconcile_undo WHERE created_at<datetime('now','-1 day')").run();
    for (const row of hits) update.run(cat, cat, cat, rule.kind ?? null, cat, row.id, workspaceId);
    return { applied: hits.length, undoToken };
  })();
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
           needs_review = ?, kind = ?, updated_at = datetime('now')
       WHERE id = ? AND workspace_id = ? AND ${UNSPLIT_TRANSACTION}`,
    );
    for (const row of rows) {
      const result = restore.run(
        row.categoryId,
        row.categorySource,
        row.categoryOrigin,
        row.needsReview,
        row.kind,
        row.id,
        workspaceId,
      );
      if (!result.changes) throw new Error("Cannot undo after a transaction was split or removed");
    }
    db.prepare("DELETE FROM reconcile_undo WHERE token = ?").run(token);
  })();
}
