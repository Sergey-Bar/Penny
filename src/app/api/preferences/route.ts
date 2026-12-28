import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import {
  currentUser,
  membership,
  resolveRequestUser,
  type AppUser,
} from "@/server/lib/user-access";
import { requestAccessEnabled } from "@/server/lib/auth-headers";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";
import {
  getPreference,
  isPreferenceKey,
  PreferenceError,
  setPreference,
  withWorkspace,
} from "@penny/db";
// Preferences belong to the active profile (X-Profile-ID); without one, the signed-in user or "local".
// Household keys are shared by every profile. A non-admin may only use their own identity: the
// header must not let a viewer read or write another profile's preferences.

async function resolveActor(request: Request): Promise<{
  actor: AppUser | null;
  access: boolean;
}> {
  const access = requestAccessEnabled(request);
  if (!access) return { actor: currentUser(request), access };
  return { actor: await resolveRequestUser(request), access };
}

async function profileForRequest(request: Request, ws: number): Promise<number | null> {
  const id = Number(request.headers.get("x-profile-id"));
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const row = await withWorkspace(requireV3Database(), String(ws), (tx) =>
    tx.get<{ id: string }>(
      "SELECT id::text AS id FROM profiles WHERE id = $1 AND workspace_id = $2",
      [String(id), String(ws)],
    ),
  );
  return row ? Number(row.id) : null;
}

const who = async (
  request: Request,
  ws: number,
  key: unknown,
  actor: AppUser | null,
  access: boolean,
) => {
  if (key === "activation") return "household";
  if (!access || actor?.isAdmin) {
    const profile = await profileForRequest(request, ws);
    if (profile) return `p${profile}`;
  }
  return String(actor?.id ?? "local");
};

export const GET = handle("preferences", async (request: Request) => {
  const { actor, access } = await resolveActor(request);
  if (access && !actor) return NextResponse.json({ error: "sign-in-required" }, { status: 401 });
  const ws = getWorkspaceIdFromRequest(request),
    key = new URL(request.url).searchParams.get("key");
  if (!isPreferenceKey(key))
    return NextResponse.json({ error: "Invalid preference" }, { status: 400 });
  const profile = await who(request, ws, key, actor, access);
  return NextResponse.json(await getPreference(requireV3Database(), String(ws), profile, key));
});

export const PUT = handle("preferences", async (request: Request) => {
  const { actor, access } = await resolveActor(request);
  const ws = getWorkspaceIdFromRequest(request);
  if (access && !actor) return NextResponse.json({ error: "sign-in-required" }, { status: 401 });
  if (access && actor && !actor.isAdmin && membership(actor, ws) !== "editor")
    return NextResponse.json({ error: "editor-required" }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (
    !body ||
    !isPreferenceKey(body.key) ||
    !Number.isSafeInteger(body.revision) ||
    (body.revision as number) < 0 ||
    JSON.stringify(body.value ?? null).length > 64000
  )
    return NextResponse.json({ error: "Invalid preference" }, { status: 400 });
  const profile = await who(request, ws, body.key, actor, access);
  try {
    const revision = await setPreference(
      requireV3Database(),
      String(ws),
      profile,
      body.key,
      body.revision,
      body.value,
    );
    return NextResponse.json({ revision });
  } catch (error) {
    if (error instanceof PreferenceError)
      return NextResponse.json(
        { error: error.message },
        { status: error.code === "conflict" ? 409 : 400 },
      );
    throw error;
  }
});
