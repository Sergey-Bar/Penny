import { getPipSettings } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/pip/status",
  method: "GET",
  handler: async ({ client, workspace }) => {
    const settings = await getPipSettings(client, workspace.workspaceId);
    return {
      enabled:
        settings.workspaceMode !== "off" &&
        settings.globalMode !== "off" &&
        settings.killSwitch !== "true",
      mode: settings.workspaceMode ?? "auto",
      killSwitch: settings.killSwitch === "true",
      provider: settings.provider ?? "none",
      settings,
    };
  },
});
