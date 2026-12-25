import {
  addPayeeAlias,
  assignPayee,
  backfillPayees,
  createPayee,
  listPayees,
  mergePayees,
  payeeReport,
  previewPayeeMerge,
  type Payee,
} from "@penny/db";
import { isISODate } from "@penny/core/dates";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { safePositiveInt } from "@/server/lib/api-input";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

const bad = (error: string): never => {
  throw new ApiError(error, 400, "bad_request");
};

export const GET = defineRoute({
  route: "v3/payees",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const url = new URL(request.url);
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    if ((from !== null && !isISODate(from)) || (to !== null && !isISODate(to)))
      throw new ApiError("from and to must be YYYY-MM-DD", 400, "bad_request");
    return {
      payees: await listPayees(client, workspace.workspaceId),
      ...(from && to ? { report: await payeeReport(client, workspace.workspaceId, from, to) } : {}),
    };
  },
});

/** Body: { action: backfill|create|alias|assign|merge-preview|merge, ... }. */
export const POST = defineRoute({
  route: "v3/payees",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const input = body as Record<string, unknown> | null;
    if (!input) return bad("bad request");
    const workspaceId = workspace.workspaceId;
    const action = input.action;
    const id = safePositiveInt(input.id);
    try {
      if (action === "backfill") return backfillPayees(client, workspaceId);
      if (action === "create" && typeof input.name === "string") {
        const defaultCategoryId =
          Number.isSafeInteger(input.defaultCategoryId) && Number(input.defaultCategoryId) > 0
            ? Number(input.defaultCategoryId)
            : null;
        const payee: Payee = await createPayee(client, workspaceId, input.name, {
          defaultCategoryId,
        });
        return { payee };
      }
      if (action === "alias" && id != null && typeof input.pattern === "string") {
        return {
          added: await addPayeeAlias(
            client,
            workspaceId,
            id,
            input.pattern,
            typeof input.sourceKey === "string" ? input.sourceKey : null,
          ),
        };
      }
      if (action === "assign" && safePositiveInt(input.transactionId) != null) {
        const payeeId = input.payeeId == null ? null : safePositiveInt(input.payeeId);
        if (input.payeeId != null && payeeId == null) return bad("bad payeeId");
        return {
          assigned: await assignPayee(
            client,
            workspaceId,
            safePositiveInt(input.transactionId)!,
            payeeId,
          ),
        };
      }
      if (action === "merge-preview" && id != null) {
        const targetId = safePositiveInt(input.targetId);
        if (targetId == null) return bad("bad targetId");
        const preview = await previewPayeeMerge(client, workspaceId, id, targetId);
        if (!preview) throw new ApiError("payee not found", 404, "not-found");
        return { preview };
      }
      if (action === "merge" && id != null) {
        const targetId = safePositiveInt(input.targetId);
        if (targetId == null) return bad("bad targetId");
        const merged = await mergePayees(client, workspaceId, id, targetId);
        if (!merged) throw new ApiError("payee not found", 404, "not-found");
        return merged;
      }
      return bad("unknown action");
    } catch (error) {
      if (isNamedDomainError(error, "PayeeError"))
        throw new ApiError(error.message, error.code === "not-found" ? 404 : 400, error.code);
      throw error;
    }
  },
});
