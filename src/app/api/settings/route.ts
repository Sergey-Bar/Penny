import { handle, domainMessage } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import * as legacySettings from "@/server/db/queries/settings";
import { getAppSettings, updateAppSettings } from "@penny/db";
import { v3Database } from "@/server/v3/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { profileFromRequest } from "@/server/db/queries/profiles";
import { LOCALE_COOKIE } from "@/i18n/routing";
import { isDemoWorkspace } from "@/server/demo/workspace";
import { DEMO_BLOCKED_MESSAGE } from "@/server/demo/mode";
import { mcpWriteEnabled, setMcpWriteEnabled } from "@/server/lib/mcp-write";

export const GET = handle("settings", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const profileName = profileFromRequest(request, workspaceId)?.name;
  const pg = v3Database();
  const settings = pg
    ? await getAppSettings(pg, String(workspaceId), profileName)
    : legacySettings.getAppSettings(workspaceId, profileName);
  return NextResponse.json({
    ...settings,
    // The MCP write switch is a global opt-in; the flag itself never leaves this boolean.
    mcpWrite: mcpWriteEnabled(),
  });
});

export const PUT = handle("settings", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  if (isDemoWorkspace(workspaceId)) {
    const globalFields = [
      "aiProvider",
      "ollamaUrl",
      "ollamaModel",
      "autoSyncEnabled",
      "autoSyncTime",
      "language",
    ];
    if (globalFields.some((key) => (body as Record<string, unknown>)[key] !== undefined)) {
      return NextResponse.json(
        { error: DEMO_BLOCKED_MESSAGE, code: "demo_read_only" },
        { status: 403 },
      );
    }
  }
  try {
    if (typeof body.mcpWrite === "boolean") {
      // A separate global switch; every other field keeps its existing validation below.
      setMcpWriteEnabled(body.mcpWrite);
      delete body.mcpWrite;
    }
    const profile = profileFromRequest(request, workspaceId);
    const pg = v3Database();
    const updated = pg
      ? await updateAppSettings(pg, String(workspaceId), body, profile)
      : legacySettings.updateAppSettings(workspaceId, body, profile);
    if (body.autoSyncEnabled !== undefined || body.autoSyncTime !== undefined) {
      const { reschedule } = await import("@/server/sync/scheduler");
      reschedule();
    }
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
  } catch (err) {
    const message =
      domainMessage(err) ??
      (err instanceof Error && err.name === "SettingsError" ? err.message : null);
    if (message == null) throw err;
    return NextResponse.json({ error: message }, { status: 400 });
  }
});
