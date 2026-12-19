import { NextResponse } from "next/server";
import {
  CategoryError,
  createCategory,
  listCategoriesV3,
  type CategoryFailure,
  type CategoryKind,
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
    { status: statusOf(error.code) },
  );

const statusOf = (code: CategoryFailure) => {
  if (code === "not-found") return 404;
  if (code === "duplicate-name" || code === "has-children") return 409;
  return 400;
};

export const GET = defineLegacyRoute("v3/categories", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const params = new URL(request.url).searchParams;
  const raw = params.get("kind");
  const kind: CategoryKind | undefined = raw === "expense" || raw === "income" ? raw : undefined;
  return NextResponse.json(
    await listCategoriesV3(db, v3WorkspaceId(request), {
      kind,
      leavesOnly: params.get("leavesOnly") === "1",
    }),
  );
});

/** Body: name, kind, optional parentId/icon/color/description. */
export const POST = defineLegacyRoute("v3/categories", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.name !== "string" || (body.kind !== "expense" && body.kind !== "income"))
    return NextResponse.json(
      { error: "name and kind are required", code: "bad_request" },
      { status: 400 },
    );
  if (body.name.trim().length === 0 || body.name.trim().length > 40)
    return NextResponse.json(
      { error: "name must be 1-40 characters", code: "bad_request" },
      { status: 400 },
    );
  if (body.icon != null && (typeof body.icon !== "string" || !/^[a-z0-9-]{1,40}$/.test(body.icon)))
    return NextResponse.json({ error: "invalid icon", code: "bad_request" }, { status: 400 });
  if (
    body.color != null &&
    (typeof body.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(body.color))
  )
    return NextResponse.json({ error: "invalid color", code: "bad_request" }, { status: 400 });
  if (body.description != null && typeof body.description !== "string")
    return NextResponse.json(
      { error: "invalid description", code: "bad_request" },
      { status: 400 },
    );
  if (
    body.parentId != null &&
    (typeof body.parentId !== "number" || !Number.isInteger(body.parentId))
  )
    return NextResponse.json({ error: "invalid parent", code: "bad_request" }, { status: 400 });
  try {
    const category = await createCategory(db, v3WorkspaceId(request), {
      name: body.name,
      kind: body.kind,
      parentId: (body.parentId as number | undefined) ?? null,
      icon: body.icon as string | undefined,
      color: body.color as string | undefined,
      description: (body.description as string | null | undefined) ?? null,
    });
    return NextResponse.json(category, { status: 201 });
  } catch (error) {
    if (error instanceof CategoryError) return failure(error);
    throw error;
  }
});
