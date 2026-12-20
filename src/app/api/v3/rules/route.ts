import { applyRuleToPastWithUndo, createRule, listRules } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { isNamedDomainError, type NamedDomainError } from "@/server/v3/http/errors";
import { parseRuleBody } from "@/server/rules/parse";

export const dynamic = "force-dynamic";

function failure(error: NamedDomainError): never {
  throw new ApiError(error.message, error.code === "undo-expired" ? 409 : 400, error.code);
}

export const GET = defineRoute({
  route: "v3/rules",
  method: "GET",
  handler: async ({ client, workspace }) => listRules(client, workspace.workspaceId),
});

/** Body: the rule shape plus applyToPast. Returns the rule id and, when applied, the undo token. */
export const POST = defineRoute({
  route: "v3/rules",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const input = body as Record<string, unknown> | null;
    const rule = parseRuleBody(input);
    if (!rule || (input?.applyToPast != null && typeof input.applyToPast !== "boolean")) {
      throw new ApiError("Invalid rule", 400, "bad_request");
    }
    try {
      const id = await createRule(client, workspace.workspaceId, rule);
      const applied =
        input?.applyToPast === true
          ? await applyRuleToPastWithUndo(client, workspace.workspaceId, rule)
          : { applied: 0, undoToken: null };
      return {
        id,
        applied: applied.applied,
        undoToken: applied.undoToken,
        undoExpiresInHours: applied.undoToken ? 24 : 0,
      };
    } catch (error) {
      if (isNamedDomainError(error, "RuleError")) failure(error);
      throw error;
    }
  },
  status: 201,
});
