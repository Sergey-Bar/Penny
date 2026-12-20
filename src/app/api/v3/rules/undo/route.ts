import { undoRuleApplication } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

/** Body: { token } — restores the rows a retroactive rule changed, within the one-day window. */
export const POST = defineRoute({
  route: "v3/rules/undo",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const token =
      typeof (body as { token?: unknown } | null)?.token === "string"
        ? (body as { token: string }).token
        : "";
    try {
      await undoRuleApplication(client, workspace.workspaceId, token);
      return { ok: true };
    } catch (error) {
      if (isNamedDomainError(error, "RuleError"))
        throw new ApiError(error.message, 409, error.code);
      throw error;
    }
  },
});
