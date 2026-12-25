import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppSettings, getProfileName, SettingsError, updateAppSettings } from "@penny/db";
import { LOCALE_COOKIE } from "@/i18n/routing";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const settingsBody = z.record(z.string(), z.unknown());

async function profileOf(
  client: Parameters<typeof getProfileName>[0],
  workspaceId: string,
  request: Request,
) {
  const id = positiveIdString(request.headers.get("x-profile-id"));
  if (id == null) return null;
  return getProfileName(client, workspaceId, id);
}

export const GET = defineRoute({
  route: "v3/settings",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const profile = await profileOf(client, workspace.workspaceId, request);
    return getAppSettings(client, workspace.workspaceId, profile?.name);
  },
});

/** Body: any subset of AppSettings. MCP write and language are handled here; the cookie is set too. */
export const PUT = defineRoute({
  route: "v3/settings",
  method: "PUT",
  roles: ["admin"],
  body: settingsBody,
  handler: async ({ client, workspace, body, request }) => {
    const profile = await profileOf(client, workspace.workspaceId, request);
    try {
      const updated = await updateAppSettings(
        client,
        workspace.workspaceId,
        body,
        profile ? { id: Number(profile.id), name: profile.name } : null,
      );
      const res = NextResponse.json(updated);
      if (
        body.language === "en" ||
        body.language === "he" ||
        body.language === "ru" ||
        body.language === "fr"
      ) {
        res.cookies.set(LOCALE_COOKIE, body.language, {
          path: "/",
          maxAge: 60 * 60 * 24 * 365,
          sameSite: "lax",
        });
      }
      return res;
    } catch (error) {
      if (error instanceof SettingsError) throw new ApiError(error.message, 400, "bad_request");
      throw error;
    }
  },
});
