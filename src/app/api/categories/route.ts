import { NextResponse } from "next/server";
import { CategoryError, createCategory, listCategoriesV3 } from "@penny/db";
import {
  createParentCategory,
  ensureCategory,
  getAllCategories,
  getCategoryById,
  getCategoryByName,
} from "@/server/db/queries/categories";
import { CATEGORY_PARENT_OF } from "@/server/db/category-hierarchy";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import type { CategoryKind } from "@/lib/types";
import { v3Database } from "@/server/v3/db";

import { errorResponse, handle, readJson } from "@/server/lib/api-error";

export const GET = handle("categories", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const { searchParams } = new URL(request.url);
  const raw = searchParams.get("kind");
  const kind: CategoryKind | undefined = raw === "expense" || raw === "income" ? raw : undefined;
  const leavesOnly = searchParams.get("leavesOnly") === "1";
  const pg = v3Database();
  if (pg) {
    return NextResponse.json(await listCategoriesV3(pg, String(workspaceId), { kind, leavesOnly }));
  }
  return NextResponse.json(getAllCategories(workspaceId, kind, { leavesOnly }));
});

interface CreateBody {
  name?: unknown;
  kind?: unknown;
  isParent?: unknown;
  icon?: unknown;
  description?: unknown;
  color?: unknown;
  parentId?: unknown;
}

export const POST = handle("categories", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);

  let body: CreateBody;
  try {
    body = ((await readJson(request)) ?? {}) as CreateBody;
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  if (typeof body.name !== "string" || body.name.trim().length === 0) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }
  if (body.kind !== "expense" && body.kind !== "income") {
    return NextResponse.json({ error: "kind must be 'expense' or 'income'" }, { status: 400 });
  }
  const name = body.name.trim();
  if (name.length > 40) {
    return NextResponse.json({ error: "name is too long" }, { status: 400 });
  }

  const icon =
    typeof body.icon === "string" && /^[a-z0-9-]{1,40}$/.test(body.icon) ? body.icon : undefined;
  const color =
    typeof body.color === "string" && /^#[0-9a-fA-F]{6}$/.test(body.color) ? body.color : undefined;
  const description = typeof body.description === "string" ? body.description : null;

  const pg = v3Database();
  if (pg) {
    let parentId: number | null = null;
    if (body.parentId != null) {
      if (
        typeof body.parentId !== "number" ||
        !Number.isSafeInteger(body.parentId) ||
        body.parentId <= 0
      ) {
        return NextResponse.json({ error: "invalid parent" }, { status: 400 });
      }
      parentId = body.parentId;
    }
    const createParent = body.isParent === true || color !== undefined || parentId !== null;
    try {
      if (createParent) {
        const cat = await createCategory(pg, String(workspaceId), {
          name,
          kind: body.kind,
          icon,
          color,
          description,
          parentId,
        });
        return NextResponse.json(cat, { status: 201 });
      }
      // Legacy ensureCategory: a known seeded leaf joins its group when that group exists.
      const all = await listCategoriesV3(pg, String(workspaceId));
      const parentName = CATEGORY_PARENT_OF[name];
      let autoParentId: number | null = null;
      if (parentName) {
        const parent = all.find(
          (row) => row.name.toLowerCase() === parentName.toLowerCase() && row.parentId === null,
        );
        if (parent && parent.kind === body.kind) autoParentId = parent.id;
      }
      const cat = await createCategory(pg, String(workspaceId), {
        name,
        kind: body.kind,
        icon,
        parentId: autoParentId,
      });
      return NextResponse.json(cat, { status: 201 });
    } catch (err) {
      if (err instanceof CategoryError) {
        if (err.code === "duplicate-name") {
          return NextResponse.json(
            { error: "a category with this name already exists", code: "duplicate-name" },
            { status: 409 },
          );
        }
        if (err.code === "invalid-parent") {
          return NextResponse.json({ error: "invalid parent" }, { status: 400 });
        }
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
      const msg = err instanceof Error ? err.message : "unknown error";
      if (msg.includes("UNIQUE") || (err as { code?: string } | null)?.code === "23505") {
        return NextResponse.json(
          { error: "a category with this name already exists", code: "duplicate-name" },
          { status: 409 },
        );
      }
      return errorResponse("categories", err);
    }
  }

  if (getCategoryByName(workspaceId, name)) {
    return NextResponse.json(
      { error: "a category with this name already exists", code: "duplicate-name" },
      { status: 409 },
    );
  }
  let parentId: number | null = null;
  if (body.parentId != null) {
    const parent =
      typeof body.parentId === "number" ? getCategoryById(workspaceId, body.parentId) : null;
    if (!parent || parent.parentId !== null || parent.kind !== body.kind) {
      return NextResponse.json({ error: "invalid parent" }, { status: 400 });
    }
    parentId = parent.id;
  }

  try {
    if (body.isParent === true || color || parentId !== null) {
      const cat = createParentCategory(workspaceId, {
        name,
        kind: body.kind,
        icon,
        color,
        description,
        parentId,
      });
      return NextResponse.json(cat, { status: 201 });
    }
    const cat = ensureCategory(workspaceId, name, icon, body.kind);
    return NextResponse.json(cat, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown error";
    if (msg.includes("UNIQUE")) {
      return NextResponse.json(
        { error: "a category with this name already exists", code: "duplicate-name" },
        { status: 409 },
      );
    }
    return errorResponse("categories", err);
  }
});
