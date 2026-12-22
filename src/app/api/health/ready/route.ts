import "server-only";

import { NextResponse } from "next/server";
import type Database from "better-sqlite3";
import fs from "node:fs";
import { handle } from "@/server/lib/api-error";
import { dbPath } from "@/server/lib/data-dir";
import { probeDatabase } from "@/server/db/encryption";
import { isBackendActive } from "@/server/lib/backend-mode";
import { getLock, sqlTime } from "@/server/jobs/locks";
import { isKeyLocked } from "@/server/lib/encryption";
import { checkV3Readiness } from "@/server/v3/ops/readiness";

export const dynamic = "force-dynamic";

/**
 * Cheap and secret-free readiness: the database opens, migrations are present, and (only when the
 * durable backend is on) a worker holds a fresh lease. A locked app is a valid running state.
 */
export const GET = handle("health/ready", async () => {
  const locked = isKeyLocked();
  // v3 runtime: readiness is the PostgreSQL probe (database, migrations, schema version, role,
  // indexes, worker heartbeat, backup age). A missing URL is not ready either — never fall back
  // to the SQLite file in a v3 process.
  if (process.env.PENNY_V3 === "1") {
    if (!(process.env.PENNY_DATABASE_APP_URL || process.env.PENNY_DATABASE_URL)) {
      return NextResponse.json(
        { ok: false, code: "postgres_not_configured", locked },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    const result = await checkV3Readiness();
    return NextResponse.json(
      { ...result, locked },
      { status: result.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  const file = dbPath();
  if (!fs.existsSync(file)) {
    return NextResponse.json(
      { ok: false, code: "db_missing", locked },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  let probe: Database.Database | undefined;
  try {
    // Readiness is the deep probe: quick_check catches on-disk corruption that a table read
    // can miss. The liveness route stays light because the container healthcheck polls it.
    probe = probeDatabase(file);
    if (probe.pragma("quick_check", { simple: true }) !== "ok")
      return NextResponse.json(
        { ok: false, code: "db_corrupt", locked },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    const migrations = probe.prepare("SELECT COUNT(*) AS n FROM _migrations").get() as {
      n: number;
    };
    if (migrations.n === 0)
      return NextResponse.json(
        { ok: false, code: "migrations_pending", locked },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
  } catch (error) {
    const corrupt = /malformed|not a database|corrupt/i.test(String(error));
    return NextResponse.json(
      { ok: false, code: corrupt ? "db_corrupt" : "db_unavailable", locked },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  } finally {
    try {
      probe?.close();
    } catch {
      // Already reported above.
    }
  }

  if (isBackendActive()) {
    const worker = getLock("worker");
    if (!worker || worker.expires_at < sqlTime())
      return NextResponse.json(
        { ok: false, code: "worker_stale", locked },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
  }

  return NextResponse.json(
    { ok: true, code: "ok", locked },
    { headers: { "Cache-Control": "no-store" } },
  );
});
