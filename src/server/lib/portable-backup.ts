import "server-only";

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { closeDb, getDb } from "@/server/db";
import { backupBeforeMigration, backupDir, snapshotTo } from "@/server/db/backup";
import {
  databaseKey,
  databaseKeyBase64,
  databaseKeyFromBase64,
  databaseKeyStore,
  probeDatabaseWithKey,
} from "@/server/db/encryption";
import { dataDir, dbPath } from "@/server/lib/data-dir";
import { dataKeyStore, getKey, setKeyInMemory, writeOwnerOnly } from "@/server/lib/encryption";
import { isLockEnabled } from "@/server/lib/app-lock";
import { requireRelink } from "@/server/bot/config";
import { resetFolderImportDir } from "@/server/lib/folder-import";
import {
  backupKey,
  collectDataFiles,
  encryptBackup,
  readBackup,
  restorePathFor,
  MIN_PASSPHRASE,
  type BackupPayload,
} from "@/lib/portable-backup-format";

export {
  backupKey,
  collectDataFiles,
  encryptBackup,
  readBackup,
  restorePathFor,
  MIN_PASSPHRASE,
  type BackupPayload,
};
export { decryptBackup, BACKUP_FILE_DIRS, isSqlite } from "@/lib/portable-backup-format";

/**
 * One portable, passphrase-encrypted file holding the database and the key that decrypts the
 * credentials in it. Losing the key would leave the credentials unreadable, so both travel together.
 */

export interface BackupCounts {
  transactions: number;
  from: string | null;
  to: string | null;
}

function countsOf(db: Database.Database): BackupCounts {
  try {
    const row = db
      .prepare(
        "SELECT COUNT(*) AS n, MIN(substr(date, 1, 10)) AS from, MAX(substr(date, 1, 10)) AS to FROM transactions",
      )
      .get() as {
      n: number;
      from: string | null;
      to: string | null;
    };
    return { transactions: row.n, from: row.from, to: row.to };
  } catch {
    return { transactions: 0, from: null, to: null };
  }
}

export function backupFileName(now = new Date()): string {
  const stamp = now.toISOString().slice(0, 16).replace(/[:T]/g, "-");
  return `penny-backup-${stamp}.pennybak`;
}

/**
 * A private temp folder under the data directory, never the shared OS temp folder: a database copy
 * is as sensitive as the database itself.
 */
function secureTempDir(prefix: string): string {
  const root = path.join(dataDir(), "tmp");
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  return fs.mkdtempSync(path.join(root, `${prefix}-`));
}

/** A consistent copy of the live database as bytes (VACUUM INTO a private temp file, read, delete). */
function snapshotDatabase(db: Database.Database): Buffer {
  const dir = secureTempDir("backup");
  const file = path.join(dir, "snapshot.db");
  try {
    snapshotTo(db, file);
    fs.chmodSync(file, 0o600);
    return fs.readFileSync(file);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Snapshots the database, then encrypts it and the key into one buffer. */
export function createBackup(passphrase: string): {
  bytes: Buffer;
  fileName: string;
  counts: BackupCounts;
} {
  if (passphrase.length < MIN_PASSPHRASE) throw new Error("weakPassphrase");
  const db = getDb();
  const payload: BackupPayload = {
    format: 1,
    createdAt: new Date().toISOString(),
    appVersion: process.env.npm_package_version ?? "1.0.0",
    database: snapshotDatabase(db).toString("base64"),
    // The raw 32-byte key, also when the app lock keeps it only in memory: without it saved logins are unreadable.
    encryptionKey: currentKey()?.toString("base64") ?? null,
    // The SQLCipher key, so a backup restores on another install and not only where .db-key exists.
    databaseKey: databaseKeyBase64(),
    databaseEncrypted: true,
    files: collectDataFiles(dataDir()),
  };
  return {
    bytes: encryptBackup(Buffer.from(JSON.stringify(payload), "utf8"), passphrase),
    fileName: backupFileName(),
    counts: countsOf(db),
  };
}

export interface BackupFileInfo {
  name: string;
  size: number;
  at: string;
}

/** The encrypted backups already on disk, newest first. */
export function listBackups(): BackupFileInfo[] {
  const dir = backupDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".pennybak"))
    .map((name) => {
      const st = fs.statSync(path.join(dir, name));
      return { name, size: st.size, at: st.mtime.toISOString() };
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** Opens the restored bytes in a temp file to be sure they are a Penny database before touching ours. */
function opensAsPennyDatabase(bytes: Buffer, keyHex: string | null, encrypted: boolean): boolean {
  const dir = secureTempDir("restore");
  const file = path.join(dir, "check.db");
  try {
    fs.writeFileSync(file, bytes, { mode: 0o600 });
    const probe = encrypted
      ? keyHex
        ? probeDatabaseWithKey(file, keyHex)
        : null
      : new Database(file, { readonly: true, fileMustExist: true });
    if (!probe) return false;
    try {
      const tables = probe.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
        name: string;
      }[];
      return (
        tables.some((t) => t.name === "transactions") &&
        tables.some((t) => t.name === "workspaces") &&
        probe.pragma("quick_check", { simple: true }) === "ok"
      );
    } finally {
      probe.close();
    }
  } catch {
    return false;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function currentKey(): Buffer | null {
  try {
    return getKey();
  } catch {
    return null;
  }
}

export interface RestoreResult {
  counts: BackupCounts;
  preRestoreBackup: string | null;
  createdAt: string;
}

/**
 * Replaces the live database with a backup, once the passphrase is checked. The current database is
 * copied to data/backups first. If the restored file does not open, migrate and pass an integrity
 * check, that copy is put back and "corruptRestore" is thrown: a bad backup never costs the data in use.
 */
export function applyBackup(file: Buffer, passphrase: string): RestoreResult {
  const payload = readBackup(file, passphrase);
  const database = Buffer.from(payload.database, "base64");
  const encrypted = payload.databaseEncrypted === true;
  const backupDbKey = databaseKeyFromBase64(payload.databaseKey);
  if (encrypted && !backupDbKey) throw new Error("badFile");
  if (!opensAsPennyDatabase(database, backupDbKey, encrypted)) throw new Error("badFile");

  const key = backupKey(payload.encryptionKey);
  // With the lock on, the key lives wrapped by the passphrase, which a restore doesn't have. A different key
  // can't be stored without breaking the lock, so ask for the lock to be turned off first (before anything changes).
  if (key && isLockEnabled() && !key.equals(currentKey() ?? Buffer.alloc(0)))
    throw new Error("lockOn");

  const db = getDb();
  const oldDbKey = databaseKey();
  const replaceDbKey = encrypted && backupDbKey != null && backupDbKey !== oldDbKey;
  const preRestoreBackup = backupBeforeMigration(db, "restore");
  const oldKey = currentKey();
  const replaceKey = key && !isLockEnabled() && !key.equals(oldKey ?? Buffer.alloc(0)) ? key : null;
  // The replaced key goes beside the copy of the replaced database: that copy is unreadable without it.
  if (replaceKey && oldKey && preRestoreBackup)
    writeOwnerOnly(`${preRestoreBackup}.key`, oldKey.toString("hex"));
  if (replaceDbKey && preRestoreBackup) writeOwnerOnly(`${preRestoreBackup}.dbkey`, oldDbKey);
  const target = dbPath();
  // Written beside the target first, so a full disk fails here, before the live file is touched.
  const staged = `${target}.restore-tmp`;
  let swapped = false;
  let fresh: Database.Database;
  try {
    fs.writeFileSync(staged, database);
    closeDb();
    for (const suffix of ["-wal", "-shm"]) fs.rmSync(`${target}${suffix}`, { force: true });
    if (replaceDbKey && backupDbKey) databaseKeyStore().write(backupDbKey);
    // One rename: the live file is either the old database or the restored one, never missing.
    fs.renameSync(staged, target);
    swapped = true;
    // Opening runs the migrations, so a backup from a newer version or one that fails to migrate is caught here.
    fresh = getDb();
    if (fresh.pragma("quick_check", { simple: true }) !== "ok") throw new Error("quick_check");
    // Credentials in the backup were encrypted with this key, so the restored database needs it, stored the way
    // getOrCreateKey reads it (hex text) and loaded into memory now.
    if (replaceKey) {
      dataKeyStore().write(replaceKey.toString("hex"));
      setKeyInMemory(replaceKey);
    }
  } catch (e) {
    if (!swapped) throw e;
    console.error("[restore] restored database rejected, putting the previous one back:", e);
    closeDb();
    for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(`${target}${suffix}`, { force: true });
    if (replaceDbKey) databaseKeyStore().write(oldDbKey);
    if (preRestoreBackup) fs.copyFileSync(preRestoreBackup, target);
    /* v8 ignore start -- only reachable if a key appeared between the swap and the rollback */
    if (replaceKey) {
      if (oldKey) dataKeyStore().write(oldKey.toString("hex"));
      else dataKeyStore().remove();
      setKeyInMemory(oldKey ?? undefined);
    }
    /* v8 ignore stop */
    throw new Error("corruptRestore");
  } finally {
    fs.rmSync(staged, { force: true });
  }
  // Documents and receipts come back beside the rows that point to them. Files already here stay.
  for (const [rel, data] of Object.entries(payload.files ?? {})) {
    const target = typeof data === "string" ? restorePathFor(dataDir(), rel) : null;
    if (!target) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, Buffer.from(data, "base64"));
  }
  requireRelink();
  void resetFolderImportDir().catch(() => {});
  return { counts: countsOf(fresh), preRestoreBackup, createdAt: payload.createdAt };
}

/** Where the app keeps its data, for the settings card. */
export const dataDirectory = dataDir;
