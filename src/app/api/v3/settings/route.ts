import { NextResponse } from "next/server";
import { getAppSettings, getProfileName, SettingsError, updateAppSettings } from "@penny/db";
import { LOCALE_COOKIE } from "@/i18n/routing";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const noDatabase = () =>
  NextResponse.json(
    { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
    { status: 503 },
  );

async function profileOf(
  db: NonNullable<ReturnType<typeof v3Database>>,
  workspaceId: string,
  request: Request,
) {
  const id = Number(request.headers.get("x-profile-id"));
  if (!Number.isSafeInteger(id) || id < 1) return null;
  return getProfileName(db, workspaceId, id);
}

export const GET = handle("v3/settings", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const workspaceId = v3WorkspaceId(request);
  const profile = await profileOf(db, workspaceId, request);
  return NextResponse.json(await getAppSettings(db, workspaceId, profile?.name));
});

/** Body: any subset of AppSettings. MCP write and language are handled here; the cookie is set too. */
export const PUT = handle("v3/settings", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body))
    return NextResponse.json({ error: "invalid body", code: "bad_request" }, { status: 400 });
  const workspaceId = v3WorkspaceId(request);
  const profile = await profileOf(db, workspaceId, request);
  try {
    const updated = await updateAppSettings(
      db,
      workspaceId,
      body,
      profile ? { id: Number(profile.id), name: profile.name } : null,
    );
    const res = NextResponse.json(updated);
    if (body.language === "en" || body.language === "he" || body.language === "ru") {
      res.cookies.set(LOCALE_COOKIE, body.language, {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
        sameSite: "lax",
      });
    }
    return res;
  } catch (error) {
    if (error instanceof SettingsError)
      return NextResponse.json({ error: error.message, code: "bad_request" }, { status: 400 });
    throw error;
  }
});
