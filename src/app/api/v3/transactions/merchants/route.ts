import { getMerchantRows } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** Every merchant with how often and how much, for Settings > Payees. */
export const GET = defineRoute({
  route: "v3/transactions/merchants",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    merchants: await getMerchantRows(client, workspace.workspaceId),
  }),
});
