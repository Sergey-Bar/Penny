import { NextResponse } from "next/server";
import {
  CategoryError,
  deleteCategory,
  updateCategory,
  type BudgetMode,
  type CostType,
  type NeedType,
  type UpdateCategoryInput,
} from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const noDatabase = () =>
  NextResponse.json(
    { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
    { status: 503 },
  );

const failure = (error: CategoryError) =>
  NextResponse.json(
    {
      error: error.message,
      code: error.code,
      ...(error.children ? { children: error.children } : {}),
    },
    { status: error.code === "not-found" ? 404 : error.code === "duplicate-name" ? 409 : 400 },
  );

const bad = (error: string) => NextResponse.json({ error, code: "bad_request" }, { status: 400 });

export const PATCH = defineLegacyRoute(
  "v3/categories/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const db = v3Database();
    if (!db) return noDatabase();
    const id = Number((await params).id);
    if (!Number.isInteger(id)) return bad("invalid id");
    const raw = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return bad("invalid body");
    const input: UpdateCategoryInput = {};
    if (raw.name !== undefined) {
      if (typeof raw.name !== "string") return bad("name must be a string");
      input.name = raw.name;
    }
    if (raw.color !== undefined) {
      if (typeof raw.color !== "string") return bad("color must be a string");
      input.color = raw.color;
    }
    if (raw.needType !== undefined) {
      if (!["need", "want", "saving"].includes(String(raw.needType)))
        return bad("invalid needType");
      input.needType = raw.needType as NeedType;
    }
    if (raw.costType !== undefined) {
      if (!["fixed", "variable", "unplanned"].includes(String(raw.costType)))
        return bad("invalid costType");
      input.costType = raw.costType as CostType;
    }
    if (raw.budgetMode !== undefined) {
      if (raw.budgetMode !== "budgeted" && raw.budgetMode !== "tracking")
        return bad("budgetMode must be 'budgeted' or 'tracking'");
      input.budgetMode = raw.budgetMode as BudgetMode;
    }
    if (raw.vatDeductible !== undefined) {
      if (typeof raw.vatDeductible !== "boolean") return bad("vatDeductible must be boolean");
      input.vatDeductible = raw.vatDeductible;
    }
    if (raw.description !== undefined) {
      if (raw.description !== null && typeof raw.description !== "string")
        return bad("description must be a string or null");
      if (typeof raw.description === "string" && raw.description.length > 500)
        return bad("description must be 500 chars or fewer");
      input.description = raw.description as string | null;
    }
    if (raw.parentId !== undefined) {
      if (
        raw.parentId !== null &&
        (typeof raw.parentId !== "number" || !Number.isInteger(raw.parentId))
      )
        return bad("parentId must be a number or null");
      input.parentId = raw.parentId as number | null;
    }
    try {
      return NextResponse.json(await updateCategory(db, v3WorkspaceId(request), id, input));
    } catch (error) {
      if (error instanceof CategoryError) return failure(error);
      throw error;
    }
  },
);

export const DELETE = defineLegacyRoute(
  "v3/categories/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const db = v3Database();
    if (!db) return noDatabase();
    const id = Number((await params).id);
    if (!Number.isInteger(id)) return bad("invalid id");
    try {
      const result = await deleteCategory(db, v3WorkspaceId(request), id);
      if (result.ok)
        return NextResponse.json({
          success: true,
          deletedCategoryId: result.deletedCategoryId,
          unassignedTransactionCount: result.unassignedTransactionCount,
        });
      if (result.reason === "has-children")
        return NextResponse.json(
          {
            error: "has-children",
            message: "This category has subcategories. Delete each one before deleting this group.",
            children: result.children ?? [],
          },
          { status: 409 },
        );
      return NextResponse.json({ error: "not found" }, { status: 404 });
    } catch (error) {
      if (error instanceof CategoryError) return failure(error);
      throw error;
    }
  },
);
