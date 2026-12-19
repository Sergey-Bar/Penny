import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import type Database from "better-sqlite3";
import fs from "node:fs";
import pkg from "../../../../package.json";
import path from "node:path";
import { dataDir } from "@/server/lib/data-dir";
import { probeDatabase } from "@/server/db/encryption";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

type DatabaseCheck =
  | { state: "empty" } // first run: no database yet is normal, not a failure
  | { state: "ok"; tables: number }
  | { state: "corrupt"; detail: string }
  | { state: "unreadable"; detail: string };

function databaseFile(): string | undefined {
  const dir = dataDir();
  const file = path.join(dir, "penny.db");
  return fs.existsSync(file) ? file : undefined;
}

/**
 * Liveness only: opens the database read-only and lists its tables. Never writes. The deep
 * `quick_check` lives in the readiness probe, so this stays cheap enough for the 30-second
 * container healthcheck.
 */
function inspect(file: string): DatabaseCheck {
  let probe: Database.Database | undefined;
  try {
    probe = probeDatabase(file);
    const { tables } = probe
      .prepare("SELECT count(*) AS tables FROM sqlite_master WHERE type = 'table'")
      .get() as { tables: number };
    return { state: "ok", tables };
  } catch (err) {
    return { state: "unreadable", detail: err instanceof Error ? err.message : String(err) };
  } finally {
    try {
      probe?.close();
    } catch {
      // A probe that cannot close has already been reported by the state above.
    }
  }
}

function checkDatabase(): DatabaseCheck {
  const file = databaseFile();
  if (!file) return { state: "empty" };
  return inspect(file);
}

const POSTGRES_TIMEOUT_MS = 2_000;

/** v3 only: PostgreSQL answers `SELECT 1` within the timeout. True when v3 is not configured. */
async function postgresUp(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const pg = v3Database();
    if (!pg) return true;
    await Promise.race([
      pg.query("SELECT 1"),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), POSTGRES_TIMEOUT_MS);
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export const GET = handle("health", async () => {
  const database = checkDatabase();
  const postgres = await postgresUp();
  // A broken SQLite file still answers 200: the desktop shell and setup script must load the
  // app so a restore can replace it. PostgreSQL down (v3) is 503, so Docker and the shell wait.
  // SECURITY.md promises exactly these three fields: no table counts, no provider names,
  // no filesystem paths (an error message from SQLite can contain the database path).
  return NextResponse.json(
    {
      ok: postgres && (database.state === "ok" || database.state === "empty"),
      version: pkg.version,
      hasDb: database.state !== "empty", // kept for older callers
    },
    { status: postgres ? 200 : 503 },
  );
});
