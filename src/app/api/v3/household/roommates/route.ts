import { getRoommates } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/household/roommates",
  method: "GET",
  handler: async ({ client, workspace }) => getRoommates(client, workspace.workspaceId),
});
