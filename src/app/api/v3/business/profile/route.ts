import {
  getBusinessProfile,
  isBusinessModeOn,
  parseBusinessProfile,
  setBusinessMode,
  setBusinessProfile,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** GET /api/v3/business/profile — the business profile and whether business mode is on. */
export const GET = defineRoute({
  route: "v3/business/profile",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    profile: await getBusinessProfile(client, workspace.workspaceId),
    enabled: await isBusinessModeOn(client, workspace.workspaceId),
  }),
});

/** POST /api/v3/business/profile — validate and save the profile; enabling is a separate switch. */
export const POST = defineRoute({
  route: "v3/business/profile",
  method: "POST",
  handler: async ({ client, workspace, body }) => {
    const raw = body as Record<string, unknown> | null | undefined;
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new ApiError("invalid body", 400, "bad_request");
    let enabled = await isBusinessModeOn(client, workspace.workspaceId);
    if (typeof raw.enabled === "boolean") {
      enabled = raw.enabled;
      await setBusinessMode(client, workspace.workspaceId, raw.enabled);
    }
    const profileInput =
      raw.profile && typeof raw.profile === "object" && !Array.isArray(raw.profile)
        ? (raw.profile as Record<string, unknown>)
        : raw;
    const profile = await setBusinessProfile(
      client,
      workspace.workspaceId,
      parseBusinessProfile(profileInput),
    );
    return { profile, enabled };
  },
  idempotent: true,
});
