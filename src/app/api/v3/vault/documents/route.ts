import { listVaultDocuments } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/vault/documents",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    documents: await listVaultDocuments(client, workspace.workspaceId),
  }),
});
