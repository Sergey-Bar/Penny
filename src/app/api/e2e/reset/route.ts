import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { isAllowedHost } from "@/lib/host-guard";
import { requireV3Database } from "@/server/v3/db";
import { getDb } from "@/server/db";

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
const LEGACY_KEEP = new Set([
  "app_users",
  "user_sessions",
  "access_attempts",
  "workspaces",
  "workspace_members",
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
  let cleared: string[] = [];
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      cleared = await db.transaction(async (tx) => {
        // Parallel Playwright workers call this endpoint concurrently; serialise the truncation so two
        // resets cannot deadlock while taking ACCESS EXCLUSIVE locks on the same tables.
        await tx.query("SELECT pg_advisory_xact_lock($1)", [724_031_002]);
        // Previous tests can still have read queries in flight; terminating them frees locks in a
        // consistent order so TRUNCATE cannot deadlock with an old page request.
        await tx.query(
          "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid() AND state <> 'idle'",
        );
        const tables = await tx.all<{ name: string }>(
          "SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'",
        );
        const names = tables.map((row) => row.name).filter((name) => !KEEP.has(name));
        if (names.length > 0) {
          const quoted = names.map((name) => `"${name.replace(/"/g, '""')}"`).join(", ");
          await tx.query(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`);
        }
        return names;
      });
      break;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (attempt === 4 || !/deadlock/i.test(message)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
    }
  }

  // The legacy SQLite tables still served by older pages and routes need the same clean slate as
  // the PostgreSQL tables, or a category created in one store leaks into the next test.
  const legacy = getDb();
  const legacyTables = (
    legacy
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all() as { name: string }[]
  ).map((row) => row.name);
  const legacyCleared = legacyTables.filter((name) => !LEGACY_KEEP.has(name));
  legacy.pragma("foreign_keys = OFF");
  try {
    legacy.transaction(() => {
      for (const name of legacyCleared) {
        legacy.prepare(`DELETE FROM "${name.replace(/"/g, '""')}"`).run();
      }
      const hasSequence = legacy
        .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sqlite_sequence'")
        .get();
      if (hasSequence) legacy.prepare("DELETE FROM sqlite_sequence").run();
    })();
  } finally {
    legacy.pragma("foreign_keys = ON");
  }

  return NextResponse.json({ ok: true, cleared: cleared.length + legacyCleared.length });
});
