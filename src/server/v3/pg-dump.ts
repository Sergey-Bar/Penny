import "server-only";

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ApiError } from "@/server/lib/api-error";
import { dataDir } from "@/server/lib/data-dir";

/**
 * Dumps the v3 PostgreSQL database next to the desktop's launch snapshots. Only the desktop app
 * passes PENNY_PG_BIN_DIR (its bundled pg_dump); elsewhere this returns null and the caller goes on,
 * since a server install backs up its own database. Throws when a dump was possible but failed.
 */
export function dumpPostgres(reason: string): string | null {
  const bin = process.env.PENNY_PG_BIN_DIR;
  const url = process.env.PENNY_DATABASE_URL;
  if (!bin || !url) return null;
  const parsed = new URL(url);
  // The password goes in the environment, not the command line other processes can read.
  const password = decodeURIComponent(parsed.password);
  parsed.password = "";
  const dir = path.join(dataDir(), "backups", "postgres");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const target = path.join(dir, `penny-pg-${stamp}-${reason}.dump`);
  const executable = path.join(bin, process.platform === "win32" ? "pg_dump.exe" : "pg_dump");
  const result = spawnSync(executable, ["--dbname", parsed.toString(), "-Fc", "-f", target], {
    encoding: "utf8",
    env: { ...process.env, PGPASSWORD: password },
    timeout: 300_000,
    windowsHide: true,
  });
  if (result.status !== 0) {
    fs.rmSync(target, { force: true });
    console.error("[v3] pg_dump failed:", result.stderr || result.error?.message);
    throw new ApiError(
      "Could not back up the database first, so nothing was deleted.",
      500,
      "backup_failed",
    );
  }
  return target;
}
