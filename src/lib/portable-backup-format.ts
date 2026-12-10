import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * The portable backup file format, shared by the server and the restore drill.
 *
 * File layout, v2: "PENNYBK2", one byte log2(scrypt N), salt, iv, tag, body. v1 ("PENNYBK1") has no
 * cost byte and always used N=2^15; it is still read, never written.
 *
 * This module must stay free of "@/..." aliases and "server-only": scripts/restore-drill.mjs imports
 * it directly with Node's type stripping, so the drill checks the exact same format the app writes.
 */
const MAGIC = Buffer.from("PENNYBK2");
const MAGIC_V1 = Buffer.from("PENNYBK1");
const LOG_N = 17;
const LOG_N_V1 = 15;
// A crafted cost byte must not make the server allocate gigabytes (scrypt needs about 128 * N * r bytes).
const LOG_N_MIN = 15;
const LOG_N_MAX = 20;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const SQLITE_HEADER = Buffer.from("SQLite format 3\u0000");

export const MIN_PASSPHRASE = 8;

export interface BackupPayload {
  format: 1;
  createdAt: string;
  appVersion: string;
  database: string;
  encryptionKey: string | null;
  /** Base64 of the raw 32-byte SQLCipher key. Missing on pre-SQLCipher backups. */
  databaseKey?: string | null;
  /** True when `database` is a SQLCipher file rather than plaintext SQLite. */
  databaseEncrypted?: boolean;
  /** Insurance documents and receipts, by path under the data folder (base64). Older backups have none. */
  files?: Record<string, string>;
}

/** The folders under the data folder whose files belong to rows in the database. */
export const BACKUP_FILE_DIRS = ["policies", "receipts", "inbox", "vault"] as const;

/** Every file in those folders, keyed by its path with forward slashes. */
export function collectDataFiles(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (rel: string) => {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) return;
    for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
      const child = `${rel}/${e.name}`;
      if (e.isDirectory()) walk(child);
      else if (e.isFile()) out[child] = fs.readFileSync(path.join(root, child)).toString("base64");
    }
  };
  for (const dir of BACKUP_FILE_DIRS) walk(dir);
  return out;
}

/** Where a backed-up file goes back, or null for any path outside those folders (a crafted backup must not write elsewhere). */
export function restorePathFor(root: string, rel: string): string | null {
  const parts = rel.split("/");
  if (
    !(BACKUP_FILE_DIRS as readonly string[]).includes(parts[0]) ||
    parts.some((p) => p === "" || p === "." || p === "..")
  )
    return null;
  const base = path.resolve(root, parts[0]);
  const target = path.resolve(root, ...parts);
  return target.startsWith(base + path.sep) ? target : null;
}

const derive = (passphrase: string, salt: Buffer, logN: number) =>
  crypto.scryptSync(passphrase, salt, 32, {
    N: 2 ** logN,
    r: 8,
    p: 1,
    // Twice what scrypt needs: 256 MiB for N=2^17.
    maxmem: 256 * 2 ** logN * 8,
  });

export function encryptBackup(plain: Buffer, passphrase: string): Buffer {
  const salt = crypto.randomBytes(SALT_BYTES);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", derive(passphrase, salt, LOG_N), iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, Buffer.from([LOG_N]), salt, iv, cipher.getAuthTag(), body]);
}

/** Throws "badFile" for anything that is not a Penny backup, "badPassphrase" when the tag fails. */
export function decryptBackup(file: Buffer, passphrase: string): Buffer {
  const magic = file.subarray(0, MAGIC.length);
  const v2 = magic.equals(MAGIC);
  if (!v2 && !magic.equals(MAGIC_V1)) throw new Error("badFile");
  const start = MAGIC.length + (v2 ? 1 : 0);
  const header = start + SALT_BYTES + IV_BYTES + TAG_BYTES;
  const logN = v2 ? file[MAGIC.length] : LOG_N_V1;
  if (file.length <= header || logN < LOG_N_MIN || logN > LOG_N_MAX) throw new Error("badFile");
  const salt = file.subarray(start, start + SALT_BYTES);
  const iv = file.subarray(start + SALT_BYTES, start + SALT_BYTES + IV_BYTES);
  const tag = file.subarray(start + SALT_BYTES + IV_BYTES, header);
  const body = file.subarray(header);
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", derive(passphrase, salt, logN), iv, {
      authTagLength: 16,
    });
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]);
  } catch {
    throw new Error("badPassphrase");
  }
}

/** Reads a backup file back into its payload, refusing anything that is not one. */
export function readBackup(file: Buffer, passphrase: string): BackupPayload {
  const plain = decryptBackup(file, passphrase);
  let payload: BackupPayload;
  try {
    payload = JSON.parse(plain.toString("utf8")) as BackupPayload;
  } catch {
    throw new Error("badFile");
  }
  if (
    payload?.format !== 1 ||
    typeof payload.database !== "string" ||
    (!isSqlite(Buffer.from(payload.database, "base64")) && payload.databaseEncrypted !== true)
  ) {
    throw new Error("badFile");
  }
  return payload;
}

export function isSqlite(bytes: Buffer): boolean {
  return (
    bytes.length > SQLITE_HEADER.length &&
    bytes.subarray(0, SQLITE_HEADER.length).equals(SQLITE_HEADER)
  );
}

/** The key from a backup: raw 32 bytes, or the hex text older backups copied straight from the key file. */
export function backupKey(b64: string | null | undefined): Buffer | null {
  if (!b64) return null;
  const raw = Buffer.from(b64, "base64");
  if (raw.length === 32) return raw;
  const text = raw.toString("utf8").trim();
  return /^[0-9a-f]{64}$/i.test(text) ? Buffer.from(text, "hex") : null;
}
