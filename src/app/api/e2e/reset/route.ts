import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { isAllowedHost } from "@/lib/host-guard";
import { requireV3Database } from "@/server/v3/db";

/**
 * Test-only reset for Playwright. It exists only when PENNY_E2E=1 and the request addresses
 * loopback, so a production build answers 404 and a hostile Host header answers 403 before any
 * database work. Auth tables, workspaces and settings survive, so the E2E owner stays signed in;
 * every household data table is emptied.
 */
const KEEP = new Set([
  "app_users",
  "user_sessions",
  "access_attempts",
  "access_ip_attempts",
  "two_factor_challenges",
  "rate_limit_buckets",
  "workspaces",
  "workspace_members",
  "workspace_member_links",
  "workspace_settings",
  "settings",
  "profiles",
  "profile_photos",
  "_migrations",
  "schema_migrations",
]);

export const POST = handle("e2e/reset", async (request: Request) => {
  if (process.env.PENNY_E2E !== "1" || process.env.VERCEL) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!isAllowedHost(request.headers.get("host"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = requireV3Database();
  const tables = await db.all<{ name: string }>(
    "SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'",
  );
  const cleared = tables.map((row) => row.name).filter((name) => !KEEP.has(name));
  if (cleared.length > 0) {
    const quoted = cleared.map((name) => `"${name.replace(/"/g, '""')}"`).join(", ");
    await db.query(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`);
  }

  return NextResponse.json({ ok: true, cleared: cleared.length });
});
