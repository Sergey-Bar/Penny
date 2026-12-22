import { previewRule } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { isNamedDomainError } from "@/server/v3/http/errors";
import { parseRuleBody } from "@/server/rules/parse";

export const dynamic = "force-dynamic";

/** Body: { rule } — how many existing transactions the rule would change, plus up to five names. */
export const POST = defineRoute({
  route: "v3/rules/preview",
  method: "POST",
  idempotent: false,
  handler: async ({ client, workspace, body }) => {
    const rule = parseRuleBody((body as { rule?: Record<string, unknown> } | null)?.rule ?? null);
    if (!rule) throw new ApiError("Invalid rule", 400, "bad_request");
    try {
      return await previewRule(client, workspace.workspaceId, rule);
    } catch (error) {
      if (isNamedDomainError(error, "RuleError"))
        throw new ApiError(error.message, 400, error.code);
      throw error;
    }
  },
});
