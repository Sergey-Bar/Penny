import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type { SqlClient } from "../../packages/db/src/client";
import { createPgClient } from "../../packages/db/src/client";
import { etlAll } from "./etl";
import { verifyAll } from "./verify";
import { runPostgresMigrations } from "../../packages/db/src/migrate";
import {
  createInitialState,
  reduce,
  type UpgradeBackup,
  type UpgradeError,
  type UpgradeEvent,
  type UpgradeState,
} from "../../packages/db/src/upgrade/state";

export interface UpgradeHooks {
  stopWriters?: () => Promise<void>;
  startWriters?: () => Promise<void>;
  cutover?: () => Promise<void>;
  rollbackConfig?: () => Promise<void>;
  health?: () => Promise<boolean>;
  log?: (line: string) => void;
}

export interface UpgradeRunnerOptions {
  sourcePath: string;
  sourceKey?: string;
  targetUrl: string;
  backupDir: string;
  stateDir?: string;
  hooks?: UpgradeHooks;
  mode?: "dry-run" | "live";
  client?: SqlClient;
  onState?: (state: UpgradeState) => void;
}

function countSourceRows(sourcePath: string, key?: string): number {
  const db = new Database(sourcePath, { readonly: true, fileMustExist: true });
  try {
    if (key) db.pragma(`key = "x'${key}'"`);
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((row) => (row as { name: string }).name);
    let total = 0;
    for (const table of tables) {
      total += (db.prepare(`SELECT count(*) AS n FROM "${table}"`).get() as { n: number }).n;
    }
    return total;
  } finally {
    db.close();
  }
}

function snapshot(sourcePath: string, target: string, key?: string): void {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const db = new Database(sourcePath, { fileMustExist: true });
  try {
    if (key) db.pragma(`key = "x'${key}'"`);
    db.prepare("VACUUM INTO ?").run(target);
  } finally {
    db.close();
  }
  try {
    fs.chmodSync(target, 0o600);
  } catch {
    // Best effort on Windows.
  }
}

function sha256(file: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function writeJsonAtomic(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temporary, file);
}

/**
 * Executes the upgrade state machine against a real SQLite source and Postgres target. The app
 * switch is a hook: a dry run stops after verification, a live run additionally calls cutover and
 * health. The service around this class owns the token, the UI and the journal.
 */
export class UpgradeRunner {
  state: UpgradeState;
  private readonly client: SqlClient;
  private readonly ownsClient: boolean;
  private readonly options: UpgradeRunnerOptions;
  private journalPath: string | null;
  private copyStartedAt = 0;
  private tableRows = new Map<string, number>();
  private sourceDb: Database.Database | null = null;

  constructor(options: UpgradeRunnerOptions) {
    this.options = options;
    this.client = options.client ?? createPgClient({ connectionString: options.targetUrl, max: 4 });
    this.ownsClient = !options.client;
    this.journalPath = options.stateDir ? path.join(options.stateDir, "upgrade-state.json") : null;
    this.state = this.readJournal() ?? createInitialState();
  }

  private readJournal(): UpgradeState | null {
    if (!this.journalPath) return null;
    try {
      return JSON.parse(fs.readFileSync(this.journalPath, "utf8")) as UpgradeState;
    } catch {
      return null;
    }
  }

  private emit(event: UpgradeEvent): UpgradeState {
    this.state = reduce(this.state, event);
    if (this.journalPath) writeJsonAtomic(this.journalPath, this.state);
    this.options.hooks?.log?.(`${event.type} -> ${this.state.phase}/${this.state.status}`);
    this.options.onState?.(this.state);
    return this.state;
  }

  private fail(code: string, error: unknown, retryable: boolean, resumable: boolean): UpgradeState {
    const message = error instanceof Error ? error.message : String(error);
    const payload: Omit<UpgradeError, "rollbackAvailable"> = {
      code,
      message,
      retryable,
      resumable,
    };
    const at = new Date().toISOString();
    if (this.state.phase === "preflight")
      return this.emit({ type: "PREFLIGHT_FAILED", at, error: payload });
    if (this.state.phase === "backup")
      return this.emit({ type: "BACKUP_FAILED", at, error: payload });
    if (this.state.phase === "prepare")
      return this.emit({ type: "PREPARE_FAILED", at, error: payload });
    if (this.state.phase === "copy") return this.emit({ type: "COPY_FAILED", at, error: payload });
    if (this.state.phase === "verify")
      return this.emit({ type: "VERIFY_FAILED", at, error: payload });
    if (this.state.phase === "cutover")
      return this.emit({ type: "CUTOVER_FAILED", at, error: payload });
    return this.emit({ type: "WAKE_FAILED", at, error: payload });
  }

  async start(): Promise<UpgradeState> {
    if (this.state.status === "running") return this.state;
    this.emit({ type: "START", at: new Date().toISOString() });
    return this.runFromCurrentPhase();
  }

  async resume(): Promise<UpgradeState> {
    if (!this.state.resumeAvailable) return this.state;
    this.emit({ type: "RESUME", at: new Date().toISOString() });
    return this.runFromCurrentPhase();
  }

  async rollback(): Promise<UpgradeState> {
    if (!this.state.rollbackAvailable) return this.state;
    this.emit({ type: "ROLLBACK_STARTED", at: new Date().toISOString() });
    try {
      await this.options.hooks?.rollbackConfig?.();
      await this.options.hooks?.startWriters?.();
      return this.emit({ type: "ROLLBACK_OK", at: new Date().toISOString() });
    } catch (error) {
      return this.emit({
        type: "ROLLBACK_FAILED",
        at: new Date().toISOString(),
        error: {
          code: "ROLLBACK_FAILED",
          message: error instanceof Error ? error.message : String(error),
          retryable: false,
          resumable: false,
        },
      });
    }
  }

  private failed(): boolean {
    return this.state.status === "failed";
  }

  private async runFromCurrentPhase(): Promise<UpgradeState> {
    if (this.state.phase === "preflight") await this.preflight();
    if (this.failed()) return this.state;
    if (this.state.phase === "backup") await this.backup();
    if (this.failed()) return this.state;
    if (this.state.phase === "prepare") await this.prepare();
    if (this.failed()) return this.state;
    if (this.state.phase === "copy") await this.copy();
    if (this.failed()) return this.state;
    if (this.state.phase === "verify") await this.verify();
    if (this.failed()) return this.state;
    if (this.state.phase === "cutover") await this.cutover();
    if (this.failed()) return this.state;
    if (this.state.phase === "wake") await this.wake();
    return this.state;
  }

  async close(): Promise<void> {
    if (this.sourceDb) {
      this.sourceDb.close();
      this.sourceDb = null;
    }
    if (this.ownsClient) await this.client.close();
  }

  private async preflight(): Promise<void> {
    const at = () => new Date().toISOString();
    if (!fs.existsSync(this.options.sourcePath)) {
      this.fail(
        "SOURCE_MISSING",
        `SQLite source not found: ${this.options.sourcePath}`,
        false,
        false,
      );
      return;
    }
    try {
      const rowsTotal = countSourceRows(this.options.sourcePath, this.options.sourceKey);
      const probe = await this.client.get<{ version: string }>(
        "SELECT current_setting('server_version') AS version",
      );
      this.options.hooks?.log?.(
        `preflight: ${rowsTotal} rows, PostgreSQL ${probe?.version ?? "?"}`,
      );
      this.emit({ type: "PREFLIGHT_OK", at: at(), rowsTotal });
    } catch (error) {
      this.fail("PREFLIGHT_FAILED", error, true, false);
    }
  }

  private async backup(): Promise<void> {
    try {
      fs.mkdirSync(this.options.backupDir, { recursive: true, mode: 0o700 });
      const target = path.join(
        this.options.backupDir,
        `penny-${new Date().toISOString().replace(/[:.]/g, "-")}.db`,
      );
      snapshot(this.options.sourcePath, target, this.options.sourceKey);
      const stat = fs.statSync(target);
      const backup: UpgradeBackup = {
        path: target,
        sha256: sha256(target),
        size: stat.size,
        createdAt: new Date().toISOString(),
      };
      this.emit({ type: "BACKUP_OK", at: new Date().toISOString(), backup });
    } catch (error) {
      this.fail("BACKUP_FAILED", error, true, false);
    }
  }

  private async prepare(): Promise<void> {
    try {
      await this.options.hooks?.stopWriters?.();
      await runPostgresMigrations(this.client);
      this.emit({ type: "PREPARE_OK", at: new Date().toISOString() });
    } catch (error) {
      this.fail("PREPARE_FAILED", error, true, false);
    }
  }

  private async copy(): Promise<void> {
    try {
      const db = new Database(this.options.sourcePath, { readonly: true, fileMustExist: true });
      this.copyStartedAt = Date.now();
      this.tableRows = new Map();
      try {
        if (this.options.sourceKey) db.pragma(`key = "x'${this.options.sourceKey}'"`);
        await etlAll(this.client, db, {
          source: this.options.sourcePath,
          target: this.options.targetUrl,
          onProgress: ({ table, rows }) => {
            this.tableRows.set(table, rows);
            const rowsCopied = [...this.tableRows.values()].reduce(
              (total, value) => total + value,
              0,
            );
            const elapsed = Math.max(0.001, (Date.now() - this.copyStartedAt) / 1000);
            this.emit({
              type: "COPY_PROGRESS",
              at: new Date().toISOString(),
              table,
              rowsCopied,
              rowsTotal: this.state.progress.rowsTotal,
              rowsPerSecond: Math.round(rowsCopied / elapsed),
            });
          },
        });
        this.emit({ type: "COPY_OK", at: new Date().toISOString() });
        this.sourceDb = db;
      } catch (error) {
        db.close();
        throw error;
      }
    } catch (error) {
      this.fail("COPY_FAILED", error, false, true);
    }
  }

  private async verify(): Promise<void> {
    const db =
      this.sourceDb ??
      new Database(this.options.sourcePath, { readonly: true, fileMustExist: true });
    const owned = !this.sourceDb;
    try {
      if (owned && this.options.sourceKey) db.pragma(`key = "x'${this.options.sourceKey}"`);
      const report = await verifyAll(this.client, db);
      if (!report.ok) {
        this.emit({
          type: "VERIFY_FAILED",
          at: new Date().toISOString(),
          error: {
            code: "VERIFY_MISMATCH",
            message: `Verification found ${report.mismatches.length} mismatch(es): ${report.mismatches.join(", ")}`,
            retryable: false,
            resumable: true,
          },
        });
        return;
      }
      this.emit({
        type: "VERIFY_OK",
        at: new Date().toISOString(),
        report: { counts: report.counts.length, checksums: report.checksums.length },
      });
    } catch (error) {
      this.fail("VERIFY_FAILED", error, true, true);
    } finally {
      if (owned) db.close();
    }
  }

  private async cutover(): Promise<void> {
    try {
      if (this.options.mode === "live") {
        if (!this.options.hooks?.cutover) {
          throw new Error("live upgrade requires a cutover hook");
        }
        await this.options.hooks.cutover();
      }
      this.emit({ type: "CUTOVER_OK", at: new Date().toISOString() });
    } catch (error) {
      this.fail("CUTOVER_FAILED", error, true, false);
    }
  }

  private async wake(): Promise<void> {
    try {
      if (this.options.mode === "live" && this.options.hooks?.health) {
        let healthy = false;
        for (let attempt = 0; attempt < 60 && !healthy; attempt += 1) {
          healthy = await this.options.hooks.health();
          if (!healthy) await new Promise((resolve) => setTimeout(resolve, 1000));
        }
        if (!healthy) throw new Error("health check did not pass within 60 seconds");
      } else {
        const row = await this.client.get<{ ok: number }>("SELECT 1 AS ok");
        if (row?.ok !== 1) throw new Error("target database did not answer");
      }
      await this.options.hooks?.startWriters?.();
      this.emit({ type: "WAKE_OK", at: new Date().toISOString() });
    } catch (error) {
      this.fail("WAKE_FAILED", error, true, true);
    }
  }
}
