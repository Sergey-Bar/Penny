import { listResourceSnapshots, takeResourceSnapshot } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/household/snapshots",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    snapshots: await listResourceSnapshots(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/household/snapshots",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    const label =
      body && typeof body === "object" && typeof (body as { label?: unknown }).label === "string"
        ? (body as { label: string }).label
        : null;
    return takeResourceSnapshot(client, workspace.workspaceId, label);
  },
});
