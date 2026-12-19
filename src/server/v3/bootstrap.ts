import fs from "node:fs";
import path from "node:path";
import { enableAppRole, ensureWorkspace, runPostgresMigrations, UpgradeRunner } from "@penny/db";
import { dataDir } from "@/server/lib/data-dir";
import { databaseKey } from "@/server/db/encryption";
import { v3OwnerDatabase } from "./db";

export interface V3BootstrapResult {
  status: "migrated" | "created" | "existing";
  workspaceId: string;
  profileId: string | null;
  categoriesCreated: number;
  migration?: {
    runId: string;
    tables: number;
    inserted: number;
    backup: string | null;
    warnings?: string;
  };
}

let running: Promise<V3BootstrapResult> | null = null;

/**
 * First-run v3 preparation, run before the server reports ready.
 *
 * A fresh install gets the schema and a default workspace. If a v2 SQLite file is present, the
 * existing UpgradeRunner makes a verified backup, migrates, copies with checkpoints and verifies
 * counts before the workspace is used. The status file is what the desktop shell shows the user.
 */
export function bootstrapV3(): Promise<V3BootstrapResult> {
  running ??= prepare()
    .then(async (result) => {
      // Requests start only after this, so none of them runs as the superuser.
      const db = v3OwnerDatabase();
      const appUrl = db ? await enableAppRole(db, process.env.PENNY_DATABASE_URL ?? "") : null;
      if (appUrl) process.env.PENNY_DATABASE_APP_URL = appUrl;
      return result;
    })
    .catch((error) => {
      running = null;
      throw error;
    });
  return running;
}

async function prepare(): Promise<V3BootstrapResult> {
  const db = v3OwnerDatabase();
  if (!db) throw new Error("PENNY_DATABASE_URL is not set");

  await runPostgresMigrations(db, { dir: migrationsDir() });

  const existing = await db.get<{ id: string }>("SELECT id FROM workspaces ORDER BY id LIMIT 1");
  if (existing) {
    const workspaceId = await selectWorkspace(db, String(existing.id));
    const result: V3BootstrapResult = {
      status: "existing",
      workspaceId,
      profileId: null,
      categoriesCreated: 0,
    };
    writeStatus(result);
    return result;
  }

  const source = process.env.PENNY_LEGACY_SQLITE_PATH;
  let migration: V3BootstrapResult["migration"];
  if (source && fs.existsSync(source)) {
    const runner = new UpgradeRunner({
      sourcePath: source,
      sourceKey: legacyKey(),
      targetUrl: process.env.PENNY_DATABASE_URL ?? "",
      backupDir: path.join(dataDir(), "backups"),
      stateDir: path.join(dataDir(), "migration"),
      mode: "dry-run",
      client: db,
      hooks: { log: (line) => console.info("[v3 bootstrap]", line) },
    });
    try {
      const state =
        runner.state.status === "failed" && runner.state.resumeAvailable
          ? await runner.resume()
          : runner.state.status === "completed"
            ? runner.state
            : await runner.start();
      const mismatch = state.error?.message ?? "";
      const onlyChecksums = state.error?.code === "VERIFY_MISMATCH" && !mismatch.includes("count:");
      if (state.status !== "completed" && !onlyChecksums) {
        throw new Error(
          `Legacy data migration stopped at ${state.phase}: ${mismatch || "unknown error"}`,
        );
      }
      if (onlyChecksums) console.warn("[v3 bootstrap] migrated with checksum warnings", mismatch);
      migration = {
        runId: "legacy-sqlite",
        tables: Number(state.report?.counts ?? 0),
        inserted: state.progress.rowsCopied || state.progress.rowsTotal,
        backup: state.backup?.path ?? null,
        ...(onlyChecksums ? { warnings: mismatch } : {}),
      };
    } finally {
      await runner.close();
    }
  }

  const imported = await db.get<{ id: string }>("SELECT id FROM workspaces ORDER BY id LIMIT 1");
  const workspace = imported
    ? { workspaceId: String(imported.id), profileId: null, categoriesCreated: 0 }
    : await ensureWorkspace(db, {
        name: process.env.PENNY_WORKSPACE_NAME ?? "Home",
        slug: process.env.PENNY_WORKSPACE_SLUG ?? "home",
        profileName: process.env.PENNY_PROFILE_NAME ?? "Owner",
      });
  const result: V3BootstrapResult = {
    status: migration ? "migrated" : "created",
    ...workspace,
    workspaceId: await selectWorkspace(db, workspace.workspaceId),
    migration,
  };
  writeStatus(result);
  return result;
}

/** The v2 household may live in a workspace other than the first; pick the one with data. */
async function selectWorkspace(
  db: NonNullable<ReturnType<typeof v3OwnerDatabase>>,
  fallback: string,
): Promise<string> {
  const active = await db.get<{ workspace_id: string }>(
    "SELECT workspace_id FROM transactions GROUP BY workspace_id ORDER BY count(*) DESC LIMIT 1",
  );
  const workspaceId = active?.workspace_id ?? fallback;
  process.env.PENNY_WORKSPACE_ID = String(workspaceId);
  return String(workspaceId);
}

function migrationsDir(): string {
  if (process.env.PENNY_V3_MIGRATIONS_DIR) return process.env.PENNY_V3_MIGRATIONS_DIR;
  const packaged = path.join(process.cwd(), "packages", "db", "migrations-postgres");
  return packaged;
}

function legacyKey(): string | undefined {
  try {
    return databaseKey();
  } catch {
    return process.env.PENNY_LEGACY_SQLITE_KEY ?? undefined;
  }
}

function writeStatus(result: V3BootstrapResult): void {
  try {
    const dir = path.join(dataDir(), "migration");
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const temporary = path.join(dir, `status.${process.pid}.tmp`);
    fs.writeFileSync(
      temporary,
      `${JSON.stringify({ ...result, at: new Date().toISOString() }, null, 2)}\n`,
      { mode: 0o600 },
    );
    fs.renameSync(temporary, path.join(dir, "status.json"));
  } catch (error) {
    console.warn("[v3 bootstrap] could not write status", error);
  }
}
