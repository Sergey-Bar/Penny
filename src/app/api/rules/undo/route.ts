import { undoRuleApplication } from "@penny/db";
import { ApiError, handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

/** Restores the rows a retroactive rule application changed, within the one-day snapshot window. */
export const POST = handle("rules/undo", async (request: Request) => {
  const client = requireV3Database();
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  if (!/^[0-9a-f-]{36}$/i.test(token)) {
    return NextResponse.json({ error: "Invalid undo token" }, { status: 400 });
  }
  try {
    await undoRuleApplication(client, workspaceId, token);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isNamedDomainError(error, "RuleError")) throw new ApiError(error.message, 409, error.code);
    throw error;
  }
});
