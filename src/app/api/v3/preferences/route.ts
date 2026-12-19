import { NextResponse } from "next/server";
import {
  getPreference,
  isPreferenceKey,
  preferenceProfile,
  PreferenceError,
  setPreference,
} from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const noDatabase = () =>
  NextResponse.json(
    { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
    { status: 503 },
  );

const bad = (error: string) => NextResponse.json({ error, code: "bad_request" }, { status: 400 });

const profileId = (request: Request): number | null => {
  const id = Number(request.headers.get("x-profile-id"));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

export const GET = defineLegacyRoute("v3/preferences", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const key = new URL(request.url).searchParams.get("key");
  if (!isPreferenceKey(key)) return bad("Invalid preference");
  const workspaceId = v3WorkspaceId(request);
  const profile = await preferenceProfile(db, workspaceId, key, profileId(request));
  return NextResponse.json(await getPreference(db, workspaceId, profile, key));
});

/** Body: { key, revision, value } — the revision is the optimistic lock. */
export const PUT = defineLegacyRoute("v3/preferences", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const body = (await request.json().catch(() => null)) as {
    key?: unknown;
    revision?: unknown;
    value?: unknown;
  } | null;
  if (
    !body ||
    !isPreferenceKey(body.key) ||
    !Number.isSafeInteger(body.revision) ||
    (body.revision as number) < 0 ||
    JSON.stringify(body.value ?? null).length > 64000
  )
    return bad("Invalid preference");
  const workspaceId = v3WorkspaceId(request);
  const profile = await preferenceProfile(db, workspaceId, body.key, profileId(request));
  try {
    const revision = await setPreference(
      db,
      workspaceId,
      profile,
      body.key,
      body.revision as number,
      body.value,
    );
    return NextResponse.json({ revision });
  } catch (error) {
    if (error instanceof PreferenceError)
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.code === "conflict" ? 409 : 400 },
      );
    throw error;
  }
});
