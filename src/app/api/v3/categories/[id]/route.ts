import { NextResponse } from "next/server";
import {
  deleteCategory,
  updateCategory,
  type BudgetMode,
  type CostType,
  type NeedType,
  type UpdateCategoryInput,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";
import { isNamedDomainError, type NamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

function failure(error: NamedDomainError): never {
  throw new ApiError(
    error.message,
    error.code === "not-found" ? 404 : error.code === "duplicate-name" ? 409 : 400,
    error.code,
    error.children ? { children: error.children } : undefined,
  );
}

const bad = (error: string): never => {
  throw new ApiError(error, 400, "bad_request");
};

export const PATCH = defineRoute({
  route: "v3/categories/[id]",
  method: "PATCH",
  handler: async ({ client, workspace, params, body }) => {
    const id = positiveIdString(params.id);
    if (id == null) return bad("invalid id");
    const raw = body as Record<string, unknown> | null;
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
        (typeof raw.parentId !== "number" ||
          !Number.isSafeInteger(raw.parentId) ||
          raw.parentId <= 0)
      )
        return bad("parentId must be a positive number or null");
      input.parentId = raw.parentId as number | null;
    }
    try {
      return await updateCategory(client, workspace.workspaceId, id, input);
    } catch (error) {
      if (isNamedDomainError(error, "CategoryError")) failure(error);
      throw error;
    }
  },
});

export const DELETE = defineRoute({
  route: "v3/categories/[id]",
  method: "DELETE",
  handler: async ({ client, workspace, params }) => {
    const id = positiveIdString(params.id);
    if (id == null) return bad("invalid id");
    try {
      const result = await deleteCategory(client, workspace.workspaceId, id);
      if (result.ok)
        return {
          success: true,
          deletedCategoryId: result.deletedCategoryId,
          unassignedTransactionCount: result.unassignedTransactionCount,
        };
      if (result.reason === "has-children")
        return NextResponse.json(
          {
            error: "has-children",
            message: "This category has subcategories. Delete each one before deleting this group.",
            children: result.children ?? [],
          },
          { status: 409 },
        );
      throw new ApiError("not found", 404, "not-found");
    } catch (error) {
      if (isNamedDomainError(error, "CategoryError")) failure(error);
      throw error;
    }
  },
});
