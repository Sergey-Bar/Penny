import { listExpenseShares, settlePersonShares } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/shares",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    shares: await listExpenseShares(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/shares",
  method: "POST",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const person =
      typeof (body as { settlePerson?: unknown } | null)?.settlePerson === "string"
        ? (body as { settlePerson: string }).settlePerson.trim()
        : "";
    if (!person) throw new ApiError("settlePerson is required", 400, "bad_request");
    return { settled: await settlePersonShares(client, workspace.workspaceId, person) };
  },
});
