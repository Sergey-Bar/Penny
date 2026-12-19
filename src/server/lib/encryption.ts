import "server-only";

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { dataDir, dbPath } from "./data-dir";
import { probeDatabase } from "@/server/db/encryption";
import { assertKeyFileMode } from "./owner-only-file";
import { isValidKeyHex, selectKeyStore, type KeyStore } from "./key-store";

export { assertKeyFileMode, writeOwnerOnly } from "./owner-only-file";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;

// The key lives next to the database, so a Docker volume or PENNY_DATA_DIR keeps both together.
export function keyPath(): string {
  return path.join(dataDir(), ".encryption-key");
}

// Before PENNY_DATA_DIR applied to the key, it was always written to ./data.
export function legacyKeyPath(): string {
  return path.join(process.cwd(), "data", ".encryption-key");
}

/** The key store for the secrets key: Windows/macOS keychain when available, owner-only file otherwise. */
export function dataKeyStore(): KeyStore {
  return selectKeyStore("encryption", { file: keyPath(), legacyFile: legacyKeyPath() });
}

/** Reads the stored secrets key without creating or adopting one; null when locked or absent. */
export function readStoredDataKeyHex(): string | null {
  try {
    return dataKeyStore().peek();
  } catch {
    return null;
  }
}

/** SECURITY.md: a key file readable by others stops the server at startup, not at first use. */
export function checkKeyFileAtStartup(): void {
  const file = keyPath();
  if (!fs.existsSync(file)) return;
  try {
    assertKeyFileMode(fs.statSync(file), file);
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

// The demo seed's placeholder ciphertext, "penny-demo", is not a real secret.
const DEMO_BLOB = "X'70656E6E792D64656D6F'";

/** Rows/settings that only this key opens: bank and pension logins, AI keys, bot token, backup passphrase, 2FA. */
const SECRET_PROBES: Record<string, string> = {
  bank_credentials: `SELECT 1 FROM bank_credentials WHERE credentials_encrypted != ${DEMO_BLOB} LIMIT 1`,
  pension_connections: `SELECT 1 FROM pension_connections WHERE credentials_encrypted != ${DEMO_BLOB} LIMIT 1`,
  settings: `SELECT 1 FROM settings WHERE key LIKE '%\\_encrypted' ESCAPE '\\' OR value LIKE '{"e":"%' LIMIT 1`,
  app_users: "SELECT 1 FROM app_users WHERE totp_secret IS NOT NULL LIMIT 1",
};

/** True when the database already holds values encrypted with the secrets key. */
export function hasEncryptedSecrets(): boolean {
  const file = dbPath();
  if (!fs.existsSync(file) || fs.statSync(file).size === 0) return false;
  const db = probeDatabase(file);
  try {
    const tables = new Set(
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").pluck().all() as string[],
    );
    return Object.entries(SECRET_PROBES).some(
      ([table, sql]) => tables.has(table) && db.prepare(sql).get() !== undefined,
    );
  } finally {
    db.close();
  }
}

function getOrCreateKey(): Buffer {
  const store = dataKeyStore();
  const stored = store.read();
  if (stored) {
    if (!isValidKeyHex(stored.hex)) {
      throw new Error(
        `Refusing to use the encryption key: expected 32 bytes of hex, got ${stored.hex.length} characters. ` +
          "Restore the matching .encryption-key or the OS keychain entry.",
      );
    }
    // Move an older file key into the OS keychain once the write succeeded.
    if (stored.source === "file" && store.id !== "file") {
      store.write(stored.hex);
      if ((store.id as string) !== "file") {
        for (const file of [keyPath(), legacyKeyPath()]) {
          if (fs.existsSync(file)) fs.rmSync(file, { force: true });
        }
      }
    }
    return Buffer.from(stored.hex, "hex");
  }

  // Like the database key (db/encryption.ts): a new key would make every saved secret unreadable.
  if (hasEncryptedSecrets()) {
    throw new Error(
      "The encryption key is missing, but the database holds secrets encrypted with it " +
        "(bank logins, AI key, Telegram token, backup passphrase). Restore .encryption-key in the data " +
        "folder or the OS keychain entry from a backup; refusing to start with a new key.",
    );
  }
  const key = crypto.randomBytes(32);
  store.write(key.toString("hex"));
  return key;
}

/** With the app lock on, only the passphrase-wrapped key is on disk (see app-lock.ts). */
export function lockFilePath(): string {
  return path.join(dataDir(), ".app-lock.json");
}

export const APP_LOCKED_MESSAGE = "האפליקציה נעולה — פתחו אותה כדי לסנכרן";

export class AppLockedError extends Error {
  constructor() {
    super(APP_LOCKED_MESSAGE);
    this.name = "AppLockedError";
  }
}

// On globalThis so the proxy, route handlers and background jobs share one unwrapped key.
declare global {
  var __pennyDataKey: Buffer | undefined;
}

/** True when the lock is on and the key has not been unwrapped since the last restart. */
export function isKeyLocked(): boolean {
  return !globalThis.__pennyDataKey && fs.existsSync(lockFilePath());
}

export function getKey(): Buffer {
  if (!globalThis.__pennyDataKey) {
    if (fs.existsSync(lockFilePath())) throw new AppLockedError();
    globalThis.__pennyDataKey = getOrCreateKey();
  }
  return globalThis.__pennyDataKey;
}

export function setKeyInMemory(key: Buffer | undefined): void {
  globalThis.__pennyDataKey = key;
}

export interface EncryptedData {
  encrypted: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export function encrypt(plaintext: string): EncryptedData {
  const key = getKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([cipher.update(plaintext, "utf-8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return { encrypted, iv, authTag };
}

export function decrypt(data: EncryptedData): string {
  const key = getKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, data.iv, { authTagLength: 16 });
  decipher.setAuthTag(data.authTag);

  return Buffer.concat([decipher.update(data.encrypted), decipher.final()]).toString("utf-8");
}
