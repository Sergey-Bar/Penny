import crypto from "node:crypto";
import path from "node:path";
import { ensureWorkspace, runPostgresMigrations } from "@penny/db";
import { v3Database } from "@/server/v3/db";

export const runtime = "nodejs";

let ready: Promise<{
  workspaceId: string;
  profileId: string | null;
  categoriesCreated: number;
}> | null = null;

function authorised(request: Request): boolean {
  const expected = process.env.PENNY_BOOTSTRAP_TOKEN;
  const provided = request.headers.get("x-penny-bootstrap");
  if (!expected || !provided) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** First-run desktop bootstrap: apply the Postgres schema and create the default workspace. */
export async function POST(request: Request) {
  if (!authorised(request)) return new Response("not found", { status: 404 });
  const db = v3Database();
  if (!db) return Response.json({ error: "PENNY_DATABASE_URL is not set" }, { status: 503 });
  ready ??= (async () => {
    const migrationsDir =
      process.env.PENNY_V3_MIGRATIONS_DIR ??
      path.join(process.cwd(), "packages", "db", "migrations-postgres");
    await runPostgresMigrations(db, { dir: migrationsDir });
    const workspace = await ensureWorkspace(db, {
      name: process.env.PENNY_WORKSPACE_NAME ?? "Home",
      slug: process.env.PENNY_WORKSPACE_SLUG ?? "home",
      profileName: process.env.PENNY_PROFILE_NAME ?? "Owner",
    });
    return {
      workspaceId: workspace.workspaceId,
      profileId: workspace.profileId,
      categoriesCreated: workspace.categoriesCreated,
    };
  })().catch((error) => {
    ready = null;
    throw error;
  });
  try {
    return Response.json(await ready);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
