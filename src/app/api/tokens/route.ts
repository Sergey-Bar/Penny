import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { createApiToken, listApiTokens, revokeApiToken } from "@/server/auth/api-tokens";

export const dynamic = "force-dynamic";

export const GET = handle("tokens", async (request: Request) => {
  return NextResponse.json({
    tokens: await listApiTokens(getWorkspaceIdFromRequest(request)),
  });
});

export const POST = handle("tokens", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    scopes?: unknown;
  } | null;
  try {
    const created = await createApiToken(getWorkspaceIdFromRequest(request), {
      name: body?.name ?? "",
      scopes: body?.scopes,
    });
    // The plaintext token is returned exactly once.
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid token" },
      { status: 400 },
    );
  }
});

export const DELETE = handle("tokens", async (request: Request) => {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1)
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const ok = await revokeApiToken(getWorkspaceIdFromRequest(request), id);
  return ok
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
});
