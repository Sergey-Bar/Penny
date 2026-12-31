import { handle, readJson } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import {
  CategoryError,
  deleteCategory as deleteCategoryPg,
  updateCategory as updateCategoryPg,
  type CostType as PgCostType,
  type NeedType as PgNeedType,
  type UpdateCategoryInput,
} from "@penny/db";
import {
  deleteCategory,
  setCategoryParent,
  updateCategoryBudgetMode,
  updateCategoryDescription,
  updateCategoryLook,
  updateCategorySpendingType,
  updateCategoryVatDeductible,
} from "@/server/db/queries/categories";
import type { CostType, NeedType } from "@/lib/types";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { v3Database } from "@/server/v3/db";

const MAX_DESCRIPTION_LENGTH = 500;

export const PATCH = handle(
  "categories/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const { id } = await params;
    const categoryId = positiveIdString(id);
    if (categoryId == null) {
      return NextResponse.json({ error: "invalid id" }, { status: 400 });
    }

    let body: unknown;
    try {
      body = (await readJson(request)) ?? {};
    } catch {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }

    const typed = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as {
      budgetMode?: unknown;
      description?: unknown;
      parentId?: unknown;
      needType?: unknown;
      costType?: unknown;
      vatDeductible?: unknown;
      name?: unknown;
      color?: unknown;
    };

    const input: UpdateCategoryInput = {};
    let applied = false;

    if (typed.name !== undefined || typed.color !== undefined) {
      const name = typeof typed.name === "string" ? typed.name.trim() : undefined;
      if (typed.name !== undefined && (!name || name.length > 60)) {
        return NextResponse.json({ error: "name must be 1-60 characters" }, { status: 400 });
      }
      if (
        typed.color !== undefined &&
        (typeof typed.color !== "string" || !/^#[0-9a-f]{6}$/i.test(typed.color))
      ) {
        return NextResponse.json({ error: "color must be #rrggbb" }, { status: 400 });
      }
      if (name !== undefined) input.name = name;
      if (typed.color !== undefined) input.color = typed.color as string;
      applied = true;
    }

    if (typed.needType !== undefined || typed.costType !== undefined) {
      const needOk =
        typed.needType === undefined ||
        ["need", "want", "saving"].includes(typed.needType as string);
      const costOk =
        typed.costType === undefined ||
        ["fixed", "variable", "unplanned"].includes(typed.costType as string);
      if (!needOk || !costOk) {
        return NextResponse.json({ error: "invalid needType or costType" }, { status: 400 });
      }
      if (typed.needType !== undefined) input.needType = typed.needType as PgNeedType;
      if (typed.costType !== undefined) input.costType = typed.costType as PgCostType;
      applied = true;
    }

    if (typed.budgetMode !== undefined) {
      if (typed.budgetMode !== "budgeted" && typed.budgetMode !== "tracking") {
        return NextResponse.json(
          { error: "budgetMode must be 'budgeted' or 'tracking'" },
          { status: 400 },
        );
      }
      input.budgetMode = typed.budgetMode;
      applied = true;
    }

    if (typed.vatDeductible !== undefined) {
      if (typeof typed.vatDeductible !== "boolean") {
        return NextResponse.json({ error: "vatDeductible must be a boolean" }, { status: 400 });
      }
      input.vatDeductible = typed.vatDeductible;
      applied = true;
    }

    if (typed.description !== undefined) {
      if (typed.description !== null && typeof typed.description !== "string") {
        return NextResponse.json(
          { error: "description must be a string or null" },
          { status: 400 },
        );
      }
      if (
        typeof typed.description === "string" &&
        typed.description.length > MAX_DESCRIPTION_LENGTH
      ) {
        return NextResponse.json(
          { error: `description must be ${MAX_DESCRIPTION_LENGTH} chars or fewer` },
          { status: 400 },
        );
      }
      input.description = typed.description as string | null;
      applied = true;
    }

    if (typed.parentId !== undefined) {
      if (
        typed.parentId !== null &&
        (typeof typed.parentId !== "number" ||
          !Number.isSafeInteger(typed.parentId) ||
          typed.parentId <= 0)
      ) {
        return NextResponse.json(
          { error: "parentId must be a positive number or null" },
          { status: 400 },
        );
      }
      input.parentId = typed.parentId as number | null;
      applied = true;
    }

    if (!applied) {
      return NextResponse.json({ error: "no recognized fields in body" }, { status: 400 });
    }

    const pg = v3Database();
    if (pg) {
      try {
        await updateCategoryPg(pg, String(workspaceId), categoryId, input);
        return NextResponse.json({ success: true });
      } catch (err) {
        if (err instanceof CategoryError) {
          if (err.code === "not-found") {
            const message =
              err.message === "Not an expense category"
                ? "not found or not an expense category"
                : "not found";
            return NextResponse.json({ error: message }, { status: 404 });
          }
          if (err.code === "duplicate-name") {
            return NextResponse.json({ error: "duplicate" }, { status: 409 });
          }
          if (err.code === "invalid-parent") {
            return NextResponse.json({ error: "target-not-found" }, { status: 404 });
          }
          return NextResponse.json({ error: err.code }, { status: 400 });
        }
        throw err;
      }
    }

    if (input.name !== undefined || input.color !== undefined) {
      const result = updateCategoryLook(workspaceId, categoryId, {
        name: input.name,
        color: input.color,
      });
      if (result === "not-found") return NextResponse.json({ error: "not found" }, { status: 404 });
      if (result === "duplicate") return NextResponse.json({ error: "duplicate" }, { status: 409 });
    }

    if (input.needType !== undefined || input.costType !== undefined) {
      const ok = updateCategorySpendingType(workspaceId, categoryId, {
        needType: input.needType as NeedType | undefined,
        costType: input.costType as CostType | undefined,
      });
      if (!ok) {
        return NextResponse.json({ error: "not found" }, { status: 404 });
      }
    }

    if (input.budgetMode !== undefined) {
      const ok = updateCategoryBudgetMode(workspaceId, categoryId, input.budgetMode);
      if (!ok) {
        return NextResponse.json({ error: "not found" }, { status: 404 });
      }
    }

    if (input.vatDeductible !== undefined) {
      const ok = updateCategoryVatDeductible(workspaceId, categoryId, input.vatDeductible);
      if (!ok) {
        return NextResponse.json(
          { error: "not found or not an expense category" },
          { status: 404 },
        );
      }
    }

    if (input.description !== undefined) {
      const ok = updateCategoryDescription(workspaceId, categoryId, input.description);
      if (!ok) {
        return NextResponse.json({ error: "not found" }, { status: 404 });
      }
    }

    if (input.parentId !== undefined) {
      const result = setCategoryParent(workspaceId, categoryId, input.parentId);
      if (!result.ok) {
        const status =
          result.reason === "not-found" || result.reason === "target-not-found" ? 404 : 400;
        return NextResponse.json({ error: result.reason }, { status });
      }
    }

    return NextResponse.json({ success: true });
  },
);

export const DELETE = handle(
  "categories/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const { id } = await params;
    const categoryId = positiveIdString(id);
    if (categoryId == null) {
      return NextResponse.json({ error: "invalid id" }, { status: 400 });
    }

    const pg = v3Database();
    const result = pg
      ? await deleteCategoryPg(pg, String(workspaceId), categoryId)
      : deleteCategory(workspaceId, categoryId);
    if (!result.ok) {
      if (result.reason === "not-found") {
        return NextResponse.json({ error: "not found" }, { status: 404 });
      }
      return NextResponse.json(
        {
          error: "has-children",
          message: "This category has subcategories. Delete each one before deleting this group.",
          children: result.children ?? [],
        },
        { status: 409 },
      );
    }

    return NextResponse.json({
      success: true,
      deletedCategoryId: result.deletedCategoryId,
      unassignedTransactionCount: result.unassignedTransactionCount,
    });
  },
);
