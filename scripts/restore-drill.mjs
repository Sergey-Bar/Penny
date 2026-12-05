#!/usr/bin/env node
/**
 * Restore drill: builds a snapshot, restores it locally, then exercises the real portable-backup
 * format (PENNYBK2: encrypt with the app's format module -> decrypt -> restore) and verifies
 * quick_check, foreign keys, row counts, the encryption key and backed-up files.
 * The reported time is the effective recovery time objective measured on this machine.
 *
 *   node scripts/restore-drill.mjs [--source path/to/penny.db]
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { encryptBackup, readBackup, restorePathFor } from "../src/lib/portable-backup-format.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const MIGRATIONS = path.join(ROOT, "src/server/db/migrations");
const MINUTES_10 = 10 * 60_000;
export const DRILL_PASSPHRASE = "restore-drill-passphrase";

const arg = process.argv.indexOf("--source");
const sourceArg = arg >= 0 ? process.argv[arg + 1] : undefined;

function applyMigrations(db) {
  db.pragma("foreign_keys = ON");
  const files = fs
    .readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));
  for (const file of files) db.exec(fs.readFileSync(path.join(MIGRATIONS, file), "utf8"));
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE,
    applied_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  const record = db.prepare("INSERT OR IGNORE INTO _migrations (name) VALUES (?)");
  for (const file of files) record.run(file);
}

/**
 * Creates a data directory with a migrated database, one thousand transactions, an encryption key
 * and a policy file, as a real install would have.
 */
export function buildFixture(dir) {
  const data = path.join(dir, "data");
  fs.mkdirSync(path.join(data, "policies"), { recursive: true });
  const file = path.join(data, "penny.db");
  const db = new Database(file);
  applyMigrations(db);
  const workspace = db.prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get();
  const run = db
    .prepare(
      "INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date) VALUES (?, 'leumi', datetime('now'), 'completed', '2026-01-01')",
    )
    .run(workspace.id).lastInsertRowid;
  const insert = db.prepare(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id, dedup_hash)
     VALUES (?, '123', ?, ?, ?, 'ILS', ?, 'ILS', 'Drill', 'normal', 'completed', 'leumi', ?, ?)`,
  );
  db.transaction(() => {
    for (let index = 0; index < 1000; index++)
      insert.run(
        workspace.id,
        `2026-03-${String((index % 28) + 1).padStart(2, "0")}`,
        `2026-03-${String((index % 28) + 1).padStart(2, "0")}`,
        index + 1,
        index + 1,
        run,
        `drill-${index}`,
      );
  })();
  db.close();
  const key = crypto.randomBytes(32);
  fs.writeFileSync(path.join(data, ".encryption-key"), key.toString("hex"), { mode: 0o600 });
  const policy = Buffer.from("restore drill policy document", "utf8");
  fs.writeFileSync(path.join(data, "policies", "drill.txt"), policy, { mode: 0o600 });
  return { dataDir: data, key, policy };
}

/** Writes a real PENNYBK2 file exactly as the app does, then returns the file and payload. */
export function createDrillBackup(dataDir, backupFile) {
  const snapshot = path.join(dataDir, "snapshot.db");
  const live = new Database(path.join(dataDir, "penny.db"), { readonly: true });
  try {
    live.prepare("VACUUM INTO ?").run(snapshot);
  } finally {
    live.close();
  }
  const keyFile = path.join(dataDir, ".encryption-key");
  const key = fs.existsSync(keyFile) ? fs.readFileSync(keyFile) : null;
  const files = {};
  const policy = path.join(dataDir, "policies", "drill.txt");
  if (fs.existsSync(policy))
    files["policies/drill.txt"] = fs.readFileSync(policy).toString("base64");
  const payload = {
    format: 1,
    createdAt: new Date().toISOString(),
    appVersion: "restore-drill",
    database: fs.readFileSync(snapshot).toString("base64"),
    encryptionKey: key ? Buffer.from(key.toString("utf8").trim(), "hex").toString("base64") : null,
    files,
  };
  fs.writeFileSync(
    backupFile,
    encryptBackup(Buffer.from(JSON.stringify(payload), "utf8"), DRILL_PASSPHRASE),
  );
  fs.rmSync(snapshot, { force: true });
  return { payload, key };
}

/** Restores a PENNYBK2 file into a fresh data folder and verifies it, like a real restore does. */
export function restoreDrillBackup(backupFile, restoreDir) {
  const payload = readBackup(fs.readFileSync(backupFile), DRILL_PASSPHRASE);
  const data = path.join(restoreDir, "data");
  fs.mkdirSync(data, { recursive: true });
  const dbFile = path.join(data, "penny.db");
  fs.writeFileSync(dbFile, Buffer.from(payload.database, "base64"), { mode: 0o600 });
  if (payload.encryptionKey) {
    const key = Buffer.from(payload.encryptionKey, "base64");
    fs.writeFileSync(path.join(data, ".encryption-key"), key.toString("hex"), { mode: 0o600 });
  }
  for (const [rel, data64] of Object.entries(payload.files ?? {})) {
    const target = restorePathFor(data, rel);
    if (!target) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, Buffer.from(data64, "base64"), { mode: 0o600 });
  }
  return { dataDir: data, ...verify(dbFile), createdAt: payload.createdAt };
}

function countTransactions(dataDir) {
  const db = new Database(path.join(dataDir, "penny.db"), { readonly: true, fileMustExist: true });
  try {
    return db.prepare("SELECT COUNT(*) AS n FROM transactions").get().n;
  } finally {
    db.close();
  }
}

function verify(dbFile) {
  const db = new Database(dbFile, { readonly: true, fileMustExist: true });
  try {
    const check = db.pragma("quick_check", { simple: true });
    if (check !== "ok") throw new Error(`quick_check: ${check}`);
    const foreign = db.pragma("foreign_key_check");
    if (foreign.length > 0) throw new Error(`foreign_key_check: ${foreign.length}`);
    const { n } = db.prepare("SELECT COUNT(*) AS n FROM transactions").get();
    const migrations = db.prepare("SELECT COUNT(*) AS n FROM _migrations").get().n;
    if (migrations === 0) throw new Error("no migrations");
    return { transactions: n, migrations };
  } finally {
    db.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "penny-restore-drill-"));
  const started = Date.now();
  try {
    const fixture = sourceArg
      ? { dataDir: path.dirname(path.resolve(sourceArg)) }
      : buildFixture(work);
    const stages = { fixtureMs: Date.now() - started };

    let step = Date.now();
    const backupFile = path.join(work, "drill.pennybak");
    const created = createDrillBackup(fixture.dataDir, backupFile);
    stages.backupMs = Date.now() - step;

    step = Date.now();
    const restored = restoreDrillBackup(backupFile, path.join(work, "restored"));
    stages.restoreMs = Date.now() - step;

    const keyFile = path.join(restored.dataDir, ".encryption-key");
    const expectedKey = created.payload.encryptionKey
      ? Buffer.from(created.payload.encryptionKey, "base64").toString("hex")
      : null;
    const keyMatches =
      !expectedKey ||
      (fs.existsSync(keyFile) && fs.readFileSync(keyFile, "utf8").trim() === expectedKey);
    const policyRestored = fs.existsSync(path.join(restored.dataDir, "policies", "drill.txt"));
    const expectedTransactions = sourceArg ? countTransactions(fixture.dataDir) : 1000;
    const totalMs = Date.now() - started;
    const report = {
      ok:
        restored.transactions === expectedTransactions &&
        keyMatches &&
        policyRestored &&
        !!created.payload.database,
      source: fixture.dataDir,
      transactions: restored.transactions,
      migrations: restored.migrations,
      keyRestored: keyMatches,
      filesRestored: policyRestored,
      totalMs,
      rtoSeconds: Math.round(totalMs / 1000),
      under10Minutes: totalMs < MINUTES_10,
      stages,
    };
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok || !report.under10Minutes) process.exitCode = 1;
  } catch (error) {
    console.error(
      JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }),
    );
    process.exitCode = 1;
  } finally {
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}
