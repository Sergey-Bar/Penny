import { NextResponse } from "next/server";
import { createCategory, listCategoriesV3, type CategoryKind } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

function statusOf(code: string): number {
  if (code === "not-found") return 404;
  if (code === "duplicate-name" || code === "has-children") return 409;
  return 400;
}

export const GET = defineRoute({
  route: "v3/categories",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const params = new URL(request.url).searchParams;
    const raw = params.get("kind");
    const kind: CategoryKind | undefined = raw === "expense" || raw === "income" ? raw : undefined;
    return listCategoriesV3(client, workspace.workspaceId, {
      kind,
      leavesOnly: params.get("leavesOnly") === "1",
    });
  },
});

/** Body: name, kind, optional parentId/icon/color/description. */
export const POST = defineRoute({
  route: "v3/categories",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const input = body as Record<string, unknown> | null;
    if (
      !input ||
      typeof input.name !== "string" ||
      (input.kind !== "expense" && input.kind !== "income")
    )
      throw new ApiError("name and kind are required", 400, "bad_request");
    if (input.name.trim().length === 0 || input.name.trim().length > 40)
      throw new ApiError("name must be 1-40 characters", 400, "bad_request");
    if (
      input.icon != null &&
      (typeof input.icon !== "string" || !/^[a-z0-9-]{1,40}$/.test(input.icon))
    )
      throw new ApiError("invalid icon", 400, "bad_request");
    if (
      input.color != null &&
      (typeof input.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(input.color))
    )
      throw new ApiError("invalid color", 400, "bad_request");
    if (
      input.description != null &&
      (typeof input.description !== "string" || input.description.length > 500)
    )
      throw new ApiError("invalid description", 400, "bad_request");
    if (
      input.parentId != null &&
      (typeof input.parentId !== "number" ||
        !Number.isSafeInteger(input.parentId) ||
        input.parentId <= 0)
    )
      throw new ApiError("invalid parent", 400, "bad_request");
    try {
      return await createCategory(client, workspace.workspaceId, {
        name: input.name,
        kind: input.kind,
        parentId: (input.parentId as number | undefined) ?? null,
        icon: input.icon as string | undefined,
        color: input.color as string | undefined,
        description: (input.description as string | null | undefined) ?? null,
      });
    } catch (error) {
      if (isNamedDomainError(error, "CategoryError"))
        throw new ApiError(error.message, statusOf(error.code), error.code, {
          children: error.children,
        });
      throw error;
    }
  },
  status: 201,
  idempotent: true,
});

void NextResponse;
