import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

/**
 * Opens the app database for a script. A SQLCipher file needs the owner-only .db-key that sits
 * beside it; an older plaintext file opens without one and is left as it is.
 */
export function openAppDatabase(dbFile, options = {}) {
  const keyFile = path.join(path.dirname(dbFile), ".db-key");
  if (!fs.existsSync(keyFile)) {
    return { db: new Database(dbFile, options), keyHex: null };
  }
  const keyHex = fs.readFileSync(keyFile, "utf8").trim();
  if (!/^[0-9a-f]{64}$/i.test(keyHex)) {
    throw new Error(`Invalid database key at ${keyFile}; restore it from a backup.`);
  }
  const db = new Database(dbFile, options);
  try {
    db.pragma(`key = "x'${keyHex.toLowerCase()}'"`);
    db.prepare("SELECT count(*) AS n FROM sqlite_master").get();
    return { db, keyHex: keyHex.toLowerCase() };
  } catch (error) {
    db.close();
    throw new Error(`Cannot open ${dbFile} with ${keyFile}: ${error.message}`);
  }
}

/** Adds the SQLCipher metadata a portable backup needs to reopen on another install. */
export function backupDatabaseMetadata(dataDir) {
  const keyFile = path.join(dataDir, ".db-key");
  if (!fs.existsSync(keyFile)) return { databaseKey: null, databaseEncrypted: false };
  const hex = fs.readFileSync(keyFile, "utf8").trim();
  return { databaseKey: Buffer.from(hex, "hex").toString("base64"), databaseEncrypted: true };
}
