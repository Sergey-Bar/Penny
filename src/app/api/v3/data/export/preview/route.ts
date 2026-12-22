import { previewExitBundle } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** Dry-run preview of the Exit bundle: row counts per table, documents and exclusions. */
export const GET = defineRoute({
  route: "v3/data/export/preview",
  method: "GET",
  roles: ["admin"],
  handler: async ({ client, workspace }) => previewExitBundle(client, workspace.workspaceId),
});
