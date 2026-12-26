import { previewRule } from "@penny/db";
import { ApiError, handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { parseRuleBody } from "@/server/rules/parse";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

/** POST {rule} → how many existing transactions the rule would change, plus up to 5 descriptions. */
export const POST = handle("rules/preview", async (request: Request) => {
  const client = requireV3Database();
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  const body = (await request.json().catch(() => null)) as {
    rule?: Record<string, unknown>;
  } | null;
  const rule = parseRuleBody(body?.rule ?? null);
  if (!rule) throw new ApiError("Invalid rule", 400, "bad_request");
  try {
    return NextResponse.json(await previewRule(client, workspaceId, rule));
  } catch (error) {
    if (isNamedDomainError(error, "RuleError")) throw new ApiError(error.message, 400, error.code);
    throw error;
  }
});
