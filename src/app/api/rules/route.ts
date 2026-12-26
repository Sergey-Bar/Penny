import { applyRuleToPastWithUndo, createRule, listRules } from "@penny/db";
import { ApiError, handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { parseRuleBody } from "@/server/rules/parse";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

export const GET = handle("rules", async (request: Request) => {
  const client = requireV3Database();
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  return NextResponse.json(await listRules(client, workspaceId));
});

export const POST = handle("rules", async (request: Request) => {
  const client = requireV3Database();
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const rule = parseRuleBody(body);
  if (!rule || (body?.applyToPast != null && typeof body.applyToPast !== "boolean")) {
    throw new ApiError("Invalid rule", 400, "bad_request");
  }
  try {
    const id = await createRule(client, workspaceId, rule);
    const applied =
      body?.applyToPast === true
        ? await applyRuleToPastWithUndo(client, workspaceId, rule)
        : { applied: 0, undoToken: null };
    return NextResponse.json(
      {
        id,
        applied: applied.applied,
        undoToken: applied.undoToken,
        undoExpiresInHours: applied.undoToken ? 24 : 0,
      },
      { status: 201 },
    );
  } catch (error) {
    if (isNamedDomainError(error, "RuleError"))
      throw new ApiError(error.message, error.code === "undo-expired" ? 409 : 400, error.code);
    throw error;
  }
});
