import { childColor } from "@penny/core/category-colors";
import { withWorkspace, type SqlClient, type SqlValue } from "../client";

export type CategoryKind = "expense" | "income";
export type BudgetMode = "budgeted" | "tracking";
export type NeedType = "need" | "want" | "saving";
export type CostType = "fixed" | "variable" | "unplanned";

export interface CategoryRecord {
  id: number;
  parentId: number | null;
  name: string;
  key: string | null;
  color: string;
  icon: string;
  kind: CategoryKind;
  budgetMode: BudgetMode;
  description: string | null;
  needType: NeedType | null;
  costType: CostType | null;
  vatDeductible: boolean;
}

export interface CategoryChildRef {
  id: number;
  name: string;
}

export type CategoryFailure =
  | "invalid"
  | "duplicate-name"
  | "not-found"
  | "invalid-parent"
  | "has-children"
  | "child-has-children"
  | "not-leaf-target"
  | "kind-mismatch"
  | "self-parent";

export class CategoryError extends Error {
  constructor(
    readonly code: CategoryFailure,
    message: string,
    readonly children?: CategoryChildRef[],
  ) {
    super(message);
    this.name = "CategoryError";
  }
}

interface Row extends Record<string, unknown> {
  id: string;
  parent_id: string | null;
  name: string;
  key: string | null;
  color: string;
  icon: string;
  kind: CategoryKind;
  budget_mode: BudgetMode;
  description: string | null;
  need_type: NeedType | null;
  cost_type: CostType | null;
  vat_deductible: boolean;
}

const COLUMNS = `id::text AS id, parent_id::text AS parent_id, name, key, color, icon, kind,
  budget_mode, description, need_type, cost_type, vat_deductible`;

const recordOf = (row: Row): CategoryRecord => ({
  id: Number(row.id),
  parentId: row.parent_id == null ? null : Number(row.parent_id),
  name: row.name,
  key: row.key,
  color: row.color,
  icon: row.icon,
  kind: row.kind,
  budgetMode: row.budget_mode,
  description: row.description,
  needType: row.need_type,
  costType: row.cost_type,
  vatDeductible: row.vat_deductible === true,
});

const NEW_CATEGORY_PALETTE = [
  "#A4C386",
  "#E7A875",
  "#65C1D1",
  "#D692BF",
  "#9186D1",
  "#73C4A8",
  "#7D90CA",
  "#A2ABBB",
  "#BF9ED9",
  "#92D5B7",
  "#D6C480",
  "#BFB89B",
] as const;

function pickColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return NEW_CATEGORY_PALETTE[Math.abs(hash) % NEW_CATEGORY_PALETTE.length];
}

async function defaultColor(
  tx: SqlClient,
  workspaceId: string,
  name: string,
  parentId: number | null,
): Promise<string> {
  if (parentId == null) return pickColor(name.toLowerCase());
  const parent = await tx.get<{ color: string }>(
    "SELECT color FROM categories WHERE workspace_id = $1 AND id = $2",
    [workspaceId, parentId],
  );
  if (!parent) throw new CategoryError("invalid-parent", "Invalid parent");
  const siblings = await tx.get<{ n: number }>(
    "SELECT COUNT(*)::int AS n FROM categories WHERE workspace_id = $1 AND parent_id = $2",
    [workspaceId, parentId],
  );
  return childColor(parent.color, siblings?.n ?? 0);
}

export async function listCategoriesV3(
  client: SqlClient,
  workspaceId: string,
  opts: { kind?: CategoryKind; leavesOnly?: boolean } = {},
): Promise<CategoryRecord[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const where = ["workspace_id = $1"];
    const params: SqlValue[] = [workspaceId];
    if (opts.kind) {
      params.push(opts.kind);
      where.push(`kind = $${params.length}`);
    }
    if (opts.leavesOnly)
      where.push("id NOT IN (SELECT parent_id FROM categories WHERE parent_id IS NOT NULL)");
    const rows = await tx.all<Row>(
      `SELECT ${COLUMNS} FROM categories WHERE ${where.join(" AND ")} ORDER BY name`,
      params,
    );
    return rows.map(recordOf);
  });
}

async function audit(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, 'user', $2, 'categories', $3, $4, $5)`,
    [
      workspaceId,
      action,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

export interface CreateCategoryInput {
  name: string;
  kind: CategoryKind;
  parentId?: number | null;
  icon?: string;
  color?: string;
  description?: string | null;
}

export async function createCategory(
  client: SqlClient,
  workspaceId: string,
  input: CreateCategoryInput,
): Promise<CategoryRecord> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const name = input.name.trim();
    if (!name || name.length > 40)
      throw new CategoryError("invalid", "name must be 1-40 characters");
    const duplicate = await tx.get<{ id: string }>(
      "SELECT id FROM categories WHERE workspace_id = $1 AND LOWER(name) = LOWER($2)",
      [workspaceId, name],
    );
    if (duplicate)
      throw new CategoryError("duplicate-name", "A category with this name already exists");
    const parentId = input.parentId ?? null;
    if (parentId != null) {
      const parent = await tx.get<{ parent_id: string | null; kind: CategoryKind }>(
        "SELECT parent_id::text AS parent_id, kind FROM categories WHERE workspace_id = $1 AND id = $2",
        [workspaceId, parentId],
      );
      if (!parent || parent.parent_id !== null || parent.kind !== input.kind)
        throw new CategoryError("invalid-parent", "Invalid parent");
    }
    const color = input.color ?? (await defaultColor(tx, workspaceId, name, parentId));
    const icon = input.icon ?? "circle-dot";
    const description = input.description?.trim() || null;
    const row = await tx.get<Row>(
      `INSERT INTO categories (workspace_id, parent_id, name, color, icon, kind, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNS}`,
      [workspaceId, parentId, name, color, icon, input.kind, description],
    );
    if (!row) throw new CategoryError("invalid", "Category was not created");
    const category = recordOf(row);
    await audit(tx, workspaceId, "category.create", category.id, null, category);
    return category;
  });
}

async function setParent(
  tx: SqlClient,
  workspaceId: string,
  childId: number,
  parentId: number | null,
  childKind: CategoryKind,
): Promise<void> {
  if (parentId == null) return;
  if (parentId === childId) throw new CategoryError("self-parent", "A category cannot parent itself");
  const target = await tx.get<{ parent_id: string | null; kind: CategoryKind }>(
    "SELECT parent_id::text AS parent_id, kind FROM categories WHERE workspace_id = $1 AND id = $2",
    [workspaceId, parentId],
  );
  if (!target) throw new CategoryError("invalid-parent", "Target category not found");
  if (target.parent_id !== null)
    throw new CategoryError("not-leaf-target", "Target is already a subcategory");
  if (target.kind !== childKind)
    throw new CategoryError("kind-mismatch", "Categories must share the same kind");
  const hasChildren = await tx.get<{ id: string }>(
    "SELECT id FROM categories WHERE workspace_id = $1 AND parent_id = $2 LIMIT 1",
    [workspaceId, childId],
  );
  if (hasChildren)
    throw new CategoryError("child-has-children", "A group with subcategories cannot move");
}

export interface UpdateCategoryInput {
  name?: string;
  color?: string;
  needType?: NeedType;
  costType?: CostType;
  budgetMode?: BudgetMode;
  vatDeductible?: boolean;
  description?: string | null;
  parentId?: number | null;
}

export async function updateCategory(
  client: SqlClient,
  workspaceId: string,
  id: number,
  input: UpdateCategoryInput,
): Promise<CategoryRecord> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<Row>(
      `SELECT ${COLUMNS} FROM categories WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!before) throw new CategoryError("not-found", "Category not found");
    const fields: Record<string, SqlValue> = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name || name.length > 60)
        throw new CategoryError("invalid", "name must be 1-60 characters");
      const duplicate = await tx.get<{ id: string }>(
        "SELECT id FROM categories WHERE workspace_id = $1 AND LOWER(name) = LOWER($2) AND id != $3",
        [workspaceId, name, id],
      );
      if (duplicate) throw new CategoryError("duplicate-name", "A category with this name exists");
      fields.name = name;
    }
    if (input.color !== undefined) {
      if (!/^#[0-9a-f]{6}$/i.test(input.color))
        throw new CategoryError("invalid", "color must be #rrggbb");
      fields.color = input.color;
    }
    if (input.needType !== undefined) fields.need_type = input.needType;
    if (input.costType !== undefined) fields.cost_type = input.costType;
    if (input.budgetMode !== undefined) fields.budget_mode = input.budgetMode;
    if (input.vatDeductible !== undefined) {
      if (before.kind !== "expense")
        throw new CategoryError("not-found", "Not an expense category");
      fields.vat_deductible = input.vatDeductible;
    }
    if (input.description !== undefined) {
      if (input.description !== null && input.description.length > 500)
        throw new CategoryError("invalid", "description must be 500 chars or fewer");
      fields.description = input.description?.trim() || null;
    }
    if (input.parentId !== undefined) {
      await setParent(tx, workspaceId, id, input.parentId, before.kind);
      fields.parent_id = input.parentId;
    }
    const keys = Object.keys(fields);
    if (keys.length === 0) throw new CategoryError("invalid", "No recognized fields in body");
    const params: SqlValue[] = [workspaceId, id];
    const sets = keys.map((column) => {
      params.push(fields[column]);
      return `${column} = $${params.length}`;
    });
    await tx.query(
      `UPDATE categories SET ${sets.join(", ")} WHERE workspace_id = $1 AND id = $2`,
      params,
    );
    const after = await tx.get<Row>(
      `SELECT ${COLUMNS} FROM categories WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!after) throw new CategoryError("not-found", "Category not found");
    await audit(tx, workspaceId, "category.update", id, recordOf(before), recordOf(after));
    return recordOf(after);
  });
}

export type DeleteCategoryResult =
  | { ok: true; deletedCategoryId: number; unassignedTransactionCount: number }
  | { ok: false; reason: "not-found" | "has-children"; children?: CategoryChildRef[] };

export async function deleteCategory(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<DeleteCategoryResult> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<Row>(
      `SELECT ${COLUMNS} FROM categories WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!before) return { ok: false, reason: "not-found" };
    const children = await tx.all<{ id: string; name: string }>(
      "SELECT id::text AS id, name FROM categories WHERE workspace_id = $1 AND parent_id = $2 ORDER BY name",
      [workspaceId, id],
    );
    if (children.length > 0)
      return {
        ok: false,
        reason: "has-children",
        children: children.map((child) => ({ id: Number(child.id), name: child.name })),
      };
    const count = await tx.get<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM transactions WHERE workspace_id = $1 AND category_id = $2",
      [workspaceId, id],
    );
    const unassigned = Number(count?.count ?? 0);
    await tx.query(
      `UPDATE transactions SET category_id = NULL, category_source = NULL, updated_at = now()
        WHERE workspace_id = $1 AND category_id = $2`,
      [workspaceId, id],
    );
    await tx.query("DELETE FROM budgets WHERE workspace_id = $1 AND category_id = $2", [
      workspaceId,
      id,
    ]);
    await tx.query("DELETE FROM merchant_categories WHERE workspace_id = $1 AND category_id = $2", [
      workspaceId,
      id,
    ]);
    await tx.query("DELETE FROM categories WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      id,
    ]);
    await audit(tx, workspaceId, "category.delete", id, recordOf(before), {
      deletedCategoryId: id,
      unassignedTransactionCount: unassigned,
    });
    return { ok: true, deletedCategoryId: id, unassignedTransactionCount: unassigned };
  });
}

/** The quick toggle: every expense category is tracking unless it is in the budgeted list. */
export async function setBudgetModesBulk(
  client: SqlClient,
  workspaceId: string,
  budgetedIds: number[],
): Promise<void> {
  if (!budgetedIds.every((id) => Number.isInteger(id) && id > 0))
    throw new CategoryError("invalid", "budgetedIds must be positive integers");
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      "UPDATE categories SET budget_mode = 'tracking' WHERE workspace_id = $1 AND kind = 'expense'",
      [workspaceId],
    );
    if (budgetedIds.length > 0)
      await tx.query(
        "UPDATE categories SET budget_mode = 'budgeted' WHERE workspace_id = $1 AND id = ANY($2::bigint[])",
        [workspaceId, budgetedIds],
      );
    await audit(tx, workspaceId, "category.budget-modes", "bulk", null, { budgetedIds });
  });
}
