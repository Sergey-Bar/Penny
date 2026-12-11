import "server-only";

import crypto from "crypto";
import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { dataDir } from "@/server/lib/data-dir";
import { writeOwnerOnly } from "@/server/lib/owner-only-file";
import { isValidKeyHex, selectKeyStore, type KeyStore } from "@/server/lib/key-store";

const SQLITE_HEADER = Buffer.from("SQLite format 3\0", "latin1");

/**
 * The key that encrypts the whole database. It is deliberately separate from `.encryption-key`:
 * that one wraps credentials and may be wrapped again by the app lock, while SQLCipher must be
 * able to open the file before a person unlocks the UI. Windows/macOS keep it in the OS keychain;
 * Docker and Linux use the owner-only file in the data volume.
 */
export function dbKeyPath(): string {
  return path.join(dataDir(), ".db-key");
}

export function databaseKeyStore(): KeyStore {
  return selectKeyStore("database", { file: dbKeyPath() });
}

function assertDatabaseKey(hex: string): string {
  if (!isValidKeyHex(hex)) {
    throw new Error(
      `[db] The database key is not a 32-byte hex key. ` +
        "Restore .db-key or the OS keychain entry from the matching backup.",
    );
  }
  return hex.trim().toLowerCase();
}

/** Reads the database key, creating one only when there is no encrypted database yet. */
export function databaseKey(): string {
  resolvePendingRotation();
  const store = databaseKeyStore();
  const stored = store.read();
  if (stored) {
    const hex = assertDatabaseKey(stored.hex);
    if (stored.source === "file" && store.id !== "file") {
      store.write(hex);
      if ((store.id as string) !== "file" && fs.existsSync(dbKeyPath()))
        fs.rmSync(dbKeyPath(), { force: true });
    }
    return hex;
  }
  const dbFile = path.join(path.dirname(dbKeyPath()), "penny.db");
  if (fs.existsSync(dbFile) && !isPlaintextDatabase(dbFile)) {
    throw new Error(
      `[db] The database is encrypted but its key is missing. ` +
        "Restore .db-key or the OS keychain entry from the pre-upgrade backup or the data folder; " +
        "never start with a new key.",
    );
  }
  const hex = crypto.randomBytes(32).toString("hex");
  store.write(hex);
  return hex;
}

export function isPlaintextDatabase(file: string): boolean {
  try {
    const fd = fs.openSync(file, "r");
    try {
      const header = Buffer.alloc(SQLITE_HEADER.length);
      const bytes = fs.readSync(fd, header, 0, header.length, 0);
      return bytes === header.length && header.equals(SQLITE_HEADER);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
}

function applyKey(db: Database.Database, keyHex: string): void {
  db.pragma(`key = "x'${keyHex}'"`);
}

function verifyKey(db: Database.Database): void {
  db.prepare("SELECT count(*) AS n FROM sqlite_master").get();
}

function openWithKey(file: string, keyHex: string, readonly = false): Database.Database {
  const db = new Database(file, { readonly, fileMustExist: true });
  try {
    applyKey(db, keyHex);
    verifyKey(db);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

/**
 * Encrypts an existing plaintext database in place using SQLite3MultipleCiphers' rekey. The
 * plaintext copy exists only until the encrypted file passes quick_check; a failed rekey is rolled
 * back. Documented rollback: restore the pre-upgrade backup, never the plaintext copy.
 */
function encryptPlaintextDatabase(file: string, keyHex: string): void {
  const plainCopy = `${file}.pre-cipher`;
  const plain = new Database(file);
  try {
    plain.pragma("wal_checkpoint(TRUNCATE)");
  } finally {
    plain.close();
  }
  fs.copyFileSync(file, plainCopy);
  try {
    fs.chmodSync(plainCopy, 0o600);
  } catch {
    // Best effort on filesystems without POSIX modes.
  }
  try {
    const db = new Database(file);
    try {
      db.pragma(`rekey = "x'${keyHex}'"`);
    } finally {
      db.close();
    }
    for (const suffix of ["-wal", "-shm"]) fs.rmSync(`${file}${suffix}`, { force: true });
    const check = openWithKey(file, keyHex);
    try {
      if (check.pragma("quick_check", { simple: true }) !== "ok") {
        throw new Error("[db] quick_check failed after encrypting the database");
      }
    } finally {
      check.close();
    }
    fs.rmSync(plainCopy, { force: true });
    console.log("[db] encrypted the existing database with SQLCipher");
  } catch (error) {
    fs.rmSync(file, { force: true });
    fs.copyFileSync(plainCopy, file);
    throw new Error(
      `[db] Could not encrypt the database; the plaintext copy was restored. ` +
        `Keep ${plainCopy} as a fallback. ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * Opens the live database, encrypting a legacy plaintext file on first run. Missing or wrong keys
 * refuse to start instead of silently creating an empty database or falling back to plaintext.
 */
export function openDatabase(
  file: string,
  options: { readonly?: boolean } = {},
): Database.Database {
  if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
    const key = databaseKey();
    const db = new Database(file);
    try {
      applyKey(db, key);
      verifyKey(db);
      return db;
    } catch (error) {
      db.close();
      throw error;
    }
  }
  if (isPlaintextDatabase(file)) {
    if (options.readonly) return new Database(file, { readonly: true, fileMustExist: true });
    const key = databaseKey();
    encryptPlaintextDatabase(file, key);
    return openWithKey(file, key, Boolean(options.readonly));
  }
  const key = databaseKey();
  try {
    return openWithKey(file, key, Boolean(options.readonly));
  } catch (error) {
    throw new Error(
      `[db] Cannot open ${file} with the stored database key. ` +
        `The key does not match the file or the database is damaged. ` +
        `Restore .db-key from the matching backup. (${error instanceof Error ? error.message : String(error)})`,
    );
  }
}

/** For read-only probes (health, ready): never rekeys or creates a plaintext database. */
export function probeDatabase(file: string): Database.Database {
  return openDatabase(file, { readonly: true });
}

/** Opens one file with an explicit key, for checking a backup before it replaces the live database. */
export function probeDatabaseWithKey(file: string, keyHex: string): Database.Database {
  return openWithKey(file, keyHex, true);
}

/** Base64 of the raw 32-byte key, as stored in portable backups. */
export function databaseKeyBase64(): string {
  return Buffer.from(databaseKey(), "hex").toString("base64");
}

/** Validates a key from a backup and returns its hex form, or null when absent/invalid. */
export function databaseKeyFromBase64(value: string | null | undefined): string | null {
  if (!value) return null;
  const raw = Buffer.from(value, "base64");
  if (raw.length !== 32) return null;
  return raw.toString("hex");
}

// ---- Rotation and backup re-wrap (DB-03) ----

/** Owner-only journal written before a rekey, so a crash can be completed on the next start. */
export function rotationJournalPath(): string {
  return path.join(dataDir(), ".db-key-rotation");
}

interface RotationJournal {
  oldKey: string;
  newKey: string;
}

function readRotationJournal(): RotationJournal | null {
  const file = rotationJournalPath();
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<RotationJournal>;
    if (isValidKeyHex(parsed.oldKey ?? "") && isValidKeyHex(parsed.newKey ?? ""))
      return { oldKey: parsed.oldKey!, newKey: parsed.newKey! };
  } catch {
    // Fall through to the explicit refusal below.
  }
  throw new Error(
    "[db] The key-rotation journal is unreadable. Restore the pre-rotation backup; do not start with a new key.",
  );
}

function canOpenWith(file: string, keyHex: string): boolean {
  try {
    const db = openWithKey(file, keyHex, true);
    db.close();
    return true;
  } catch {
    return false;
  }
}

function rekeyFile(file: string, fromKey: string, toKey: string): void {
  const db = openWithKey(file, fromKey);
  try {
    db.pragma(`rekey = "x'${toKey}'"`);
  } finally {
    db.close();
  }
}

function backupFiles(): string[] {
  const dirs = [path.join(dataDir(), "backups"), path.join(dataDir(), "backups", "hourly")];
  const files: string[] = [];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (name.startsWith("penny-") && name.endsWith(".db")) files.push(path.join(dir, name));
    }
  }
  return files;
}

/**
 * Re-wraps the local snapshots (pre-migration and hourly copies) under the new key. A backup that
 * cannot be rekeyed keeps the old key beside it as `.dbkey`, so it stays restorable.
 */
export function rekeyBackupFiles(
  oldKey: string,
  newKey: string,
): { rekeyed: number; keptOldKey: number } {
  let rekeyed = 0;
  let keptOldKey = 0;
  for (const file of backupFiles()) {
    if (canOpenWith(file, newKey)) continue;
    try {
      rekeyFile(file, oldKey, newKey);
      rekeyed++;
    } catch {
      writeOwnerOnly(`${file}.dbkey`, oldKey);
      keptOldKey++;
    }
  }
  return { rekeyed, keptOldKey };
}

/**
 * Completes a rotation that was interrupted between the journal write and its removal. It picks
 * whichever key opens the live database, rekeys the file if needed, persists the new key and
 * re-wraps the backups. Called from `databaseKey()` before the live connection opens.
 */
export function resolvePendingRotation(): void {
  const journal = readRotationJournal();
  if (!journal) return;
  const file = path.join(dataDir(), "penny.db");
  if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
    fs.rmSync(rotationJournalPath(), { force: true });
    return;
  }
  const opensWithNew = canOpenWith(file, journal.newKey);
  if (!opensWithNew && !canOpenWith(file, journal.oldKey)) {
    throw new Error(
      "[db] A key rotation is pending but the database opens with neither key. Restore the pre-rotation backup.",
    );
  }
  if (!opensWithNew) rekeyFile(file, journal.oldKey, journal.newKey);
  databaseKeyStore().write(journal.newKey);
  rekeyBackupFiles(journal.oldKey, journal.newKey);
  fs.rmSync(rotationJournalPath(), { force: true });
}
