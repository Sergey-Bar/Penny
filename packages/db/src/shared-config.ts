import { createHash } from "node:crypto";
import { normalizeMerchantV1 as normalizeMerchant } from "@penny/core/merchant-normalize";
import { isSafeRegex } from "@penny/core/rules";
import { withWorkspace, type SqlClient } from "./client";
import { DomainError } from "./runtime/errors";

/**
 * Shared household configuration: a portable, checksummed snapshot of categories (with their
 * budgets and AI/description metadata) and automation rules. Import is always a preview first and
 * never deletes anything; existing items are kept unless the import mode is `prefer-import`.
 */
export const SHARED_CONFIG_FORMAT = "penny-shared-config";
export const SHARED_CONFIG_VERSION = 1;
export const SHARED_CONFIG_LIMITS = { categories: 500, rules: 1000 } as const;

export type SharedConfigMode = "add-only" | "prefer-import";
type Kind = "expense" | "income";
type BudgetMode = "budgeted" | "tracking";
type NeedType = "need" | "want" | "saving";
type CostType = "fixed" | "variable" | "unplanned";
type RuleField = "merchant" | "account" | "amount";
type RuleOp = "contains" | "equals" | "regex" | "gt" | "lt";
type RuleKind = "expense" | "income" | "transfer";

export interface SharedConfigCategory {
  name: string;
  parentName: string | null;
  kind: Kind;
  color: string;
  icon: string;
  description: string | null;
  budgetMode: BudgetMode;
  needType: NeedType;
  costType: CostType;
  vatDeductible: boolean;
  monthlyBudget: number | null;
}

export interface SharedConfigRule {
  field: RuleField;
  op: RuleOp;
  value: string;
  categoryName: string | null;
  kind: RuleKind | null;
}

export interface SharedConfigSnapshot {
  format: typeof SHARED_CONFIG_FORMAT;
  version: number;
  exportedAt: string;
  categories: SharedConfigCategory[];
  rules: SharedConfigRule[];
  checksum: string;
}

export interface SharedConfigChanges {
  mode: SharedConfigMode;
  checksum: string;
  categories: {
    add: string[];
    update: Array<{ name: string; fields: string[] }>;
    skip: string[];
    conflicts: Array<{ name: string; fields: string[] }>;
  };
  rules: { add: number; skip: number };
  budgets: {
    add: Array<{ category: string; amount: number }>;
    update: Array<{ category: string; from: number; to: number }>;
    skip: number;
  };
  totals: { add: number; update: number; skip: number; conflicts: number };
}

const OPS_BY_FIELD: Record<RuleField, readonly RuleOp[]> = {
  merchant: ["contains", "equals", "regex"],
  account: ["contains", "equals", "regex"],
  amount: ["gt", "lt"],
};
const CATEGORY_FIELDS = [
  "color",
  "icon",
  "description",
  "budgetMode",
  "needType",
  "costType",
  "vatDeductible",
] as const;
const UPDATABLE_FIELDS = new Set<string>(CATEGORY_FIELDS);

function bad(message: string): never {
  throw new DomainError(message, "validation", 400);
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

function payloadString(snapshot: Pick<SharedConfigSnapshot, "categories" | "rules">): string {
  return JSON.stringify({
    format: SHARED_CONFIG_FORMAT,
    version: SHARED_CONFIG_VERSION,
    categories: snapshot.categories,
    rules: snapshot.rules,
  });
}

export function sharedConfigChecksum(snapshot: Pick<SharedConfigSnapshot, "categories" | "rules">) {
  return sha256(payloadString(snapshot));
}

function parseCategory(raw: unknown, index: number): SharedConfigCategory {
  if (!isObject(raw)) bad(`category ${index + 1} must be an object`);
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name || name.length > 60) bad(`category ${index + 1} name must be 1-60 characters`);
  const kind = raw.kind === "income" ? "income" : raw.kind === "expense" ? "expense" : null;
  if (!kind) bad(`category ${name} kind must be expense or income`);
  const color = typeof raw.color === "string" ? raw.color : "";
  if (!/^#[0-9a-f]{6}$/i.test(color)) bad(`category ${name} color must be #rrggbb`);
  const parentName =
    raw.parentName === null || raw.parentName === undefined
      ? null
      : typeof raw.parentName === "string" && raw.parentName.trim()
        ? raw.parentName.trim()
        : bad(`category ${name} parentName must be text or null`);
  if (parentName && parentName.length > 60) bad(`category ${name} parentName is too long`);
  const icon =
    typeof raw.icon === "string" && raw.icon.trim() ? raw.icon.trim().slice(0, 60) : "circle-dot";
  const description =
    raw.description === null || raw.description === undefined
      ? null
      : typeof raw.description === "string"
        ? raw.description.trim().slice(0, 500) || null
        : bad(`category ${name} description must be text or null`);
  const budgetMode = raw.budgetMode === "tracking" ? "tracking" : "budgeted";
  const needType =
    raw.needType === "need" || raw.needType === "saving" || raw.needType === "want"
      ? raw.needType
      : "want";
  const costType =
    raw.costType === "fixed" || raw.costType === "unplanned" || raw.costType === "variable"
      ? raw.costType
      : "variable";
  const vatDeductible = raw.vatDeductible !== false;
  let monthlyBudget: number | null = null;
  if (raw.monthlyBudget !== null && raw.monthlyBudget !== undefined) {
    const amount = raw.monthlyBudget;
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0 || amount > 1e12)
      bad(`category ${name} monthlyBudget must be a non-negative number`);
    monthlyBudget = Math.round(amount * 100) / 100;
  }
  return {
    name,
    parentName,
    kind,
    color: color.toLowerCase(),
    icon,
    description,
    budgetMode,
    needType,
    costType,
    vatDeductible,
    monthlyBudget,
  };
}

function parseRule(raw: unknown, index: number, categoryNames: Set<string>): SharedConfigRule {
  if (!isObject(raw)) bad(`rule ${index + 1} must be an object`);
  const field = raw.field as RuleField;
  const op = raw.op as RuleOp;
  if (!OPS_BY_FIELD[field]?.includes(op)) bad(`rule ${index + 1} has an invalid field/op pair`);
  const value = typeof raw.value === "string" ? raw.value : "";
  if (!value || value.length > 200) bad(`rule ${index + 1} value must be 1-200 characters`);
  if (field === "amount") {
    const amountLimit = +value;
    if (!Number.isFinite(amountLimit) || amountLimit < 0)
      bad(`rule ${index + 1} amount must be a non-negative number`);
  }
  if (
    (field === "merchant" || field === "account") &&
    (op === "contains" || op === "equals") &&
    normalizeMerchant(value) === ""
  )
    bad(`rule ${index + 1} value must contain a merchant or account name`);
  if (op === "regex" && !isSafeRegex(value)) bad(`rule ${index + 1} regex is unsafe or invalid`);
  const categoryName =
    raw.categoryName === null || raw.categoryName === undefined
      ? null
      : typeof raw.categoryName === "string" && raw.categoryName.trim()
        ? raw.categoryName.trim()
        : bad(`rule ${index + 1} categoryName must be text or null`);
  if (categoryName && !categoryNames.has(categoryName.toLowerCase()))
    bad(`rule ${index + 1} references an unknown category ${categoryName}`);
  const kind =
    raw.kind === null || raw.kind === undefined
      ? null
      : raw.kind === "expense" || raw.kind === "income" || raw.kind === "transfer"
        ? raw.kind
        : bad(`rule ${index + 1} kind is invalid`);
  if (!categoryName && !kind) bad(`rule ${index + 1} needs a category or a kind`);
  return { field, op, value, categoryName, kind };
}

/** Validates a snapshot and verifies its checksum. Throws a 400 DomainError on any problem. */
export function parseSharedConfig(input: unknown): SharedConfigSnapshot {
  if (!isObject(input)) bad("shared config must be a JSON object");
  if (input.format !== SHARED_CONFIG_FORMAT) bad("unknown shared config format");
  if (input.version !== SHARED_CONFIG_VERSION) bad("unsupported shared config version");
  const exportedAt = typeof input.exportedAt === "string" ? input.exportedAt : "";
  if (!/^\d{4}-\d{2}-\d{2}T/.test(exportedAt)) bad("exportedAt must be an ISO timestamp");
  if (!Array.isArray(input.categories)) bad("categories must be an array");
  if (!Array.isArray(input.rules)) bad("rules must be an array");
  if (input.categories.length > SHARED_CONFIG_LIMITS.categories) bad("too many categories");
  if (input.rules.length > SHARED_CONFIG_LIMITS.rules) bad("too many rules");
  const categories = input.categories.map(parseCategory);
  const byName = new Map<string, SharedConfigCategory>();
  for (const category of categories) {
    const key = category.name.toLowerCase();
    if (byName.has(key)) bad(`duplicate category name ${category.name}`);
    byName.set(key, category);
  }
  for (const category of categories) {
    if (!category.parentName) continue;
    const parent = byName.get(category.parentName.toLowerCase());
    if (!parent) bad(`category ${category.name} has an unknown parent ${category.parentName}`);
    if (parent.parentName) bad(`category ${category.name} cannot be nested deeper than two levels`);
    if (parent.kind !== category.kind)
      bad(`category ${category.name} and its parent must have the same kind`);
  }
  const rules = input.rules.map((rule, index) => parseRule(rule, index, new Set(byName.keys())));
  const snapshot: SharedConfigSnapshot = {
    format: SHARED_CONFIG_FORMAT,
    version: SHARED_CONFIG_VERSION,
    exportedAt,
    categories,
    rules,
    checksum: typeof input.checksum === "string" ? input.checksum : "",
  };
  if (snapshot.checksum !== sharedConfigChecksum(snapshot))
    bad("shared config checksum does not match its payload");
  return snapshot;
}

interface LocalCategory extends SharedConfigCategory {
  id: number;
}

interface LocalRule extends SharedConfigRule {
  id: number;
}

interface LocalConfig {
  categories: LocalCategory[];
  rules: LocalRule[];
}

interface CategoryRow {
  id: string;
  parent_id: string | null;
  name: string;
  color: string;
  icon: string | null;
  kind: Kind;
  budget_mode: BudgetMode;
  description: string | null;
  need_type: NeedType;
  cost_type: CostType;
  vat_deductible: boolean;
  monthly_amount: string | null;
}

async function readLocalConfig(tx: SqlClient, workspaceId: string): Promise<LocalConfig> {
  const rows = await tx.all<CategoryRow>(
    `SELECT c.id::text AS id, c.parent_id::text AS parent_id, c.name, c.color, c.icon, c.kind,
            c.budget_mode, c.description, c.need_type, c.cost_type, c.vat_deductible,
            b.monthly_amount::text AS monthly_amount
       FROM categories c
       LEFT JOIN budgets b ON b.workspace_id = c.workspace_id AND b.category_id = c.id
      WHERE c.workspace_id = $1
      ORDER BY c.name`,
    [workspaceId],
  );
  const nameById = new Map(rows.map((row) => [Number(row.id), row.name]));
  const categories: LocalCategory[] = rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    parentName: row.parent_id ? (nameById.get(Number(row.parent_id)) ?? null) : null,
    kind: row.kind,
    color: row.color.toLowerCase(),
    icon: row.icon ?? "circle-dot",
    description: row.description,
    budgetMode: row.budget_mode,
    needType: row.need_type,
    costType: row.cost_type,
    vatDeductible: row.vat_deductible === true,
    monthlyBudget: row.monthly_amount === null ? null : +row.monthly_amount,
  }));
  const ruleRows = await tx.all<{
    id: string;
    field: RuleField;
    op: RuleOp;
    value: string;
    category_id: string | null;
    kind: RuleKind | null;
  }>(
    `SELECT id::text AS id, field, op, value, category_id::text AS category_id, kind
       FROM rules WHERE workspace_id = $1 ORDER BY id`,
    [workspaceId],
  );
  const rules: LocalRule[] = ruleRows
    .map((row) => ({
      id: Number(row.id),
      field: row.field,
      op: row.op,
      value: row.value,
      categoryName: row.category_id ? (nameById.get(Number(row.category_id)) ?? null) : null,
      kind: row.kind,
    }))
    .filter((rule) => {
      if (
        (rule.field === "merchant" || rule.field === "account") &&
        (rule.op === "contains" || rule.op === "equals")
      )
        return normalizeMerchant(rule.value) !== "";
      return true;
    });
  return { categories, rules };
}

/** Exports the workspace categories, budgets and rules as a checksummed portable snapshot. */
export async function exportSharedConfig(
  client: SqlClient,
  workspaceId: string | number | bigint,
): Promise<SharedConfigSnapshot> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const local = await readLocalConfig(tx, String(workspaceId));
    const categories = local.categories.map(({ id: _id, ...category }) => category);
    const rules = local.rules.map(({ id: _id, ...rule }) => rule);
    const exportedAt = new Date().toISOString();
    return {
      format: SHARED_CONFIG_FORMAT,
      version: SHARED_CONFIG_VERSION,
      exportedAt,
      categories,
      rules,
      checksum: sharedConfigChecksum({ categories, rules }),
    };
  });
}

const ruleKey = (rule: SharedConfigRule): string =>
  [rule.field, rule.op, rule.value, (rule.categoryName ?? "").toLowerCase(), rule.kind ?? ""].join(
    "|",
  );

function changedFields(incoming: SharedConfigCategory, local: LocalCategory): string[] {
  const changed: string[] = [];
  for (const field of CATEGORY_FIELDS) if (incoming[field] !== local[field]) changed.push(field);
  if (
    incoming.parentName?.toLowerCase() !== local.parentName?.toLowerCase() ||
    incoming.kind !== local.kind
  )
    changed.push("identity");
  return changed;
}

interface Plan {
  changes: SharedConfigChanges;
  addCategories: SharedConfigCategory[];
  updateCategories: Array<{ id: number; category: SharedConfigCategory; fields: string[] }>;
  addBudgets: Array<{ categoryName: string; amount: number }>;
  updateBudgets: Array<{ categoryId: number; amount: number }>;
  addRules: SharedConfigRule[];
}

function planImport(
  local: LocalConfig,
  snapshot: SharedConfigSnapshot,
  mode: SharedConfigMode,
): Plan {
  const localByName = new Map(
    local.categories.map((category) => [category.name.toLowerCase(), category]),
  );
  const existingRules = new Set(local.rules.map(ruleKey));
  const incomingNames = new Set(snapshot.categories.map((category) => category.name.toLowerCase()));
  const changes: SharedConfigChanges = {
    mode,
    checksum: snapshot.checksum,
    categories: { add: [], update: [], skip: [], conflicts: [] },
    rules: { add: 0, skip: 0 },
    budgets: { add: [], update: [], skip: 0 },
    totals: { add: 0, update: 0, skip: 0, conflicts: 0 },
  };
  const plan: Plan = {
    changes,
    addCategories: [],
    updateCategories: [],
    addBudgets: [],
    updateBudgets: [],
    addRules: [],
  };

  for (const incoming of snapshot.categories) {
    const localCategory = localByName.get(incoming.name.toLowerCase());
    if (!localCategory) {
      changes.categories.add.push(incoming.name);
      plan.addCategories.push(incoming);
      if (incoming.monthlyBudget !== null && incoming.monthlyBudget > 0) {
        changes.budgets.add.push({ category: incoming.name, amount: incoming.monthlyBudget });
        plan.addBudgets.push({ categoryName: incoming.name, amount: incoming.monthlyBudget });
      }
      continue;
    }
    const changed = changedFields(incoming, localCategory);
    const metadata = changed.filter((field) => field !== "identity");
    if (changed.length === 0) {
      changes.categories.skip.push(incoming.name);
    } else if (mode === "add-only" || changed.includes("identity")) {
      changes.categories.conflicts.push({
        name: incoming.name,
        fields: changed.includes("identity") ? changed : metadata,
      });
      changes.categories.skip.push(incoming.name);
    } else {
      const fields = metadata.filter((field) => UPDATABLE_FIELDS.has(field));
      changes.categories.update.push({ name: incoming.name, fields });
      plan.updateCategories.push({ id: localCategory.id, category: incoming, fields });
    }
    const localBudget = localCategory.monthlyBudget;
    const incomingBudget = incoming.monthlyBudget;
    if (incomingBudget === null || incomingBudget <= 0) {
      // Never remove a local budget during an import.
    } else if (localBudget === null) {
      if (changed.includes("identity")) {
        changes.budgets.skip += 1;
      } else {
        changes.budgets.add.push({ category: incoming.name, amount: incomingBudget });
        plan.addBudgets.push({ categoryName: incoming.name, amount: incomingBudget });
      }
    } else if (Math.abs(localBudget - incomingBudget) < 0.005) {
      changes.budgets.skip += 1;
    } else if (mode === "prefer-import" && !changed.includes("identity")) {
      changes.budgets.update.push({
        category: incoming.name,
        from: localBudget,
        to: incomingBudget,
      });
      plan.updateBudgets.push({ categoryId: localCategory.id, amount: incomingBudget });
    } else {
      changes.budgets.skip += 1;
      if (!changes.categories.conflicts.some((conflict) => conflict.name === incoming.name))
        changes.categories.conflicts.push({ name: incoming.name, fields: ["monthlyBudget"] });
    }
  }

  for (const rule of snapshot.rules) {
    if (
      rule.categoryName &&
      !incomingNames.has(rule.categoryName.toLowerCase()) &&
      !localByName.has(rule.categoryName.toLowerCase())
    ) {
      changes.rules.skip += 1;
      continue;
    }
    if (existingRules.has(ruleKey(rule))) {
      changes.rules.skip += 1;
      continue;
    }
    existingRules.add(ruleKey(rule));
    changes.rules.add += 1;
    plan.addRules.push(rule);
  }

  changes.totals = {
    add: changes.categories.add.length + changes.rules.add + changes.budgets.add.length,
    update: changes.categories.update.length + changes.budgets.update.length,
    skip: changes.categories.skip.length + changes.rules.skip + changes.budgets.skip,
    conflicts: changes.categories.conflicts.length,
  };
  return plan;
}

/** Dry-run of an import: returns exactly what would be added, updated, skipped or conflicting. */
export async function previewSharedConfigImport(
  client: SqlClient,
  workspaceId: string | number | bigint,
  input: unknown,
  mode: SharedConfigMode = "add-only",
): Promise<SharedConfigChanges> {
  const snapshot = parseSharedConfig(input);
  return withWorkspace(client, workspaceId, async (tx) => {
    const local = await readLocalConfig(tx, String(workspaceId));
    return planImport(local, snapshot, mode).changes;
  });
}

export interface SharedConfigImportResult {
  changes: SharedConfigChanges;
  applied: {
    categoriesAdded: number;
    categoriesUpdated: number;
    rulesAdded: number;
    budgetsAdded: number;
    budgetsUpdated: number;
  };
}

/**
 * Applies a snapshot inside one workspace transaction. New categories are resolved by name
 * (parents first), budgets upsert by category, rules resolve their category by name, and one
 * audit row records the checksum and counts. Nothing is ever deleted.
 */
export async function applySharedConfigImport(
  client: SqlClient,
  workspaceId: string | number | bigint,
  input: unknown,
  mode: SharedConfigMode = "add-only",
  actor = "user",
): Promise<SharedConfigImportResult> {
  const snapshot = parseSharedConfig(input);
  const id = String(workspaceId);
  return withWorkspace(client, workspaceId, async (tx) => {
    const local = await readLocalConfig(tx, id);
    const plan = planImport(local, snapshot, mode);
    const nameToId = new Map(
      local.categories.map((category) => [category.name.toLowerCase(), category.id]),
    );

    const ordered = [...plan.addCategories].sort((a, b) =>
      a.parentName === null && b.parentName !== null
        ? -1
        : a.parentName !== null && b.parentName === null
          ? 1
          : 0,
    );
    for (const category of ordered) {
      const parentId = category.parentName
        ? (nameToId.get(category.parentName.toLowerCase()) ?? null)
        : null;
      const row = await tx.get<{ id: string }>(
        `INSERT INTO categories
           (workspace_id, parent_id, name, color, icon, kind, budget_mode, description,
            need_type, cost_type, vat_deductible)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id::text AS id`,
        [
          id,
          parentId,
          category.name,
          category.color,
          category.icon,
          category.kind,
          category.budgetMode,
          category.description,
          category.needType,
          category.costType,
          category.vatDeductible,
        ],
      );
      if (row) nameToId.set(category.name.toLowerCase(), Number(row.id));
    }

    for (const { id: categoryId, category, fields } of plan.updateCategories) {
      const sets: string[] = [];
      const params: Array<string | number | boolean | null> = [id, categoryId];
      for (const field of fields) {
        const column =
          field === "budgetMode"
            ? "budget_mode"
            : field === "needType"
              ? "need_type"
              : field === "costType"
                ? "cost_type"
                : field === "vatDeductible"
                  ? "vat_deductible"
                  : field;
        params.push(category[field as keyof SharedConfigCategory] as string | boolean | null);
        sets.push(`${column} = $${params.length}`);
      }
      if (sets.length > 0)
        await tx.query(
          `UPDATE categories SET ${sets.join(", ")} WHERE workspace_id = $1 AND id = $2`,
          params,
        );
    }

    for (const budget of plan.addBudgets) {
      const categoryId = nameToId.get(budget.categoryName.toLowerCase());
      if (!categoryId) continue;
      await tx.query(
        `INSERT INTO budgets (workspace_id, category_id, monthly_amount)
         VALUES ($1, $2, $3)
         ON CONFLICT (workspace_id, category_id) DO UPDATE
           SET monthly_amount = EXCLUDED.monthly_amount, updated_at = now()`,
        [id, categoryId, budget.amount],
      );
    }
    for (const budget of plan.updateBudgets) {
      await tx.query(
        `UPDATE budgets SET monthly_amount = $3, updated_at = now()
          WHERE workspace_id = $1 AND category_id = $2`,
        [id, budget.categoryId, budget.amount],
      );
    }

    for (const rule of plan.addRules) {
      const categoryId = rule.categoryName
        ? (nameToId.get(rule.categoryName.toLowerCase()) ?? null)
        : null;
      await tx.query(
        `INSERT INTO rules (workspace_id, field, op, value, category_id, kind)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [id, rule.field, rule.op, rule.value, categoryId, rule.kind],
      );
    }

    const applied = {
      categoriesAdded: plan.addCategories.length,
      categoriesUpdated: plan.updateCategories.length,
      rulesAdded: plan.addRules.length,
      budgetsAdded: plan.addBudgets.length,
      budgetsUpdated: plan.updateBudgets.length,
    };
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, $2, 'shared_config.import', 'workspace_config', $3, NULL, $4::jsonb)`,
      [
        id,
        actor,
        snapshot.checksum.slice(0, 16),
        JSON.stringify({ mode, checksum: snapshot.checksum, applied }),
      ],
    );
    return { changes: plan.changes, applied };
  });
}
