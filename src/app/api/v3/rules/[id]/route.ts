import { NextResponse } from "next/server";
import { deleteRule, updateRule } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";
import { isNamedDomainError } from "@/server/v3/http/errors";
import { parseRuleBody } from "@/server/rules/parse";

export const dynamic = "force-dynamic";

export const PATCH = defineRoute({
  route: "v3/rules/[id]",
  method: "PATCH",
  handler: async ({ client, workspace, params, body }) => {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id < 1) throw new ApiError("Invalid id", 400, "bad_request");
    const rule = parseRuleBody(body as Record<string, unknown> | null);
    if (!rule) throw new ApiError("Invalid rule", 400, "bad_request");
    try {
      const updated = await updateRule(client, workspace.workspaceId, id, rule);
      if (!updated) throw new ApiError("not found", 404, "not-found");
      return { ok: true };
    } catch (error) {
      if (isNamedDomainError(error, "RuleError"))
        throw new ApiError(error.message, 400, error.code);
      throw error;
    }
  },
});

export const DELETE = defineRoute({
  route: "v3/rules/[id]",
  method: "DELETE",
  handler: async ({ client, workspace, params }) => {
    const id = positiveIdString(params.id);
    if (id == null) throw new ApiError("Invalid id", 400, "bad_request");
    try {
      const removed = await deleteRule(client, workspace.workspaceId, id);
      if (!removed) throw new ApiError("not found", 404, "not-found");
      return new NextResponse(null, { status: 204 });
    } catch (error) {
      if (isNamedDomainError(error, "RuleError"))
        throw new ApiError(error.message, 400, error.code);
      throw error;
    }
  },
});
