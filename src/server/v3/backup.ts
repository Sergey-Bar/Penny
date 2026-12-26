import "server-only";

import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SqlClient } from "@penny/db";
import { dataDir } from "@/server/lib/data-dir";
import {
  DEFAULT_BACKUP_KEEP,
  DEFAULT_BACKUP_MAX_AGE_DAYS,
  backupRetentionFromEnv,
} from "@/lib/backup-retention";

export const V3_BACKUP_FORMAT = "penny-v3-postgres-backup";
export const V3_BACKUP_VERSION = 3;
export const V3_BACKUP_MAGIC = Buffer.from("PNV3", "ascii");
const V3_BACKUP_EXTENSION = ".pennyv3";
const MIN_V3_PASSPHRASE = 8;

const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KDF_N = 2 ** 15;

export class V3BackupError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "V3BackupError";
  }
}

interface V3BackupManifest {
  format: typeof V3_BACKUP_FORMAT;
  version: typeof V3_BACKUP_VERSION;
  database: "postgresql";
  fileName: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
  encrypted: true;
  cipher: "aes-256-gcm";
  kdf: "scrypt";
  pgDumpCustomFormat: true;
}

export interface V3BackupSummary {
  fileName: string;
  sizeBytes: number;
  createdAt: string;
}

/**
 * A private work folder under the data directory (never the shared OS temp folder): a plaintext
 * PostgreSQL dump or decrypted upload is as sensitive as the database itself.
 */
export function secureV3TempDir(prefix: string): string {
  const root = path.join(dataDir(), "tmp");
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(root, 0o700);
  } catch {
    // Best effort on filesystems without POSIX modes.
  }
  return fs.mkdtempSync(path.join(root, `${prefix}-`));
}

function deriveKey(passphrase: string, salt: Buffer): Buffer {
  return crypto.scryptSync(passphrase, salt, 32, {
    N: KDF_N,
    r: 8,
    p: 1,
    // scrypt needs about 128 * N * r bytes.
    maxmem: 128 * KDF_N * 8 * 2,
  });
}

function sha256File(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(file);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

export function validatePassphrase(passphrase: unknown): string {
  if (typeof passphrase !== "string" || passphrase.length < MIN_V3_PASSPHRASE) {
    throw new V3BackupError(
      `Use a passphrase of at least ${MIN_V3_PASSPHRASE} characters`,
      "weak_passphrase",
      400,
    );
  }
  if (passphrase.length > 200) {
    throw new V3BackupError("The passphrase is too long", "weak_passphrase", 400);
  }
  return passphrase;
}

function pgBinary(binDir: string | undefined, name: "pg_dump" | "pg_restore"): string {
  const executable = process.platform === "win32" ? `${name}.exe` : name;
  const envDir = binDir ?? process.env.PENNY_PG_BIN_DIR;
  return envDir ? path.join(envDir, executable) : executable;
}

function connectionEnv(connectionString: string): { url: string; env: NodeJS.ProcessEnv } {
  const parsed = new URL(connectionString);
  const password = decodeURIComponent(parsed.password);
  parsed.password = "";
  return {
    url: parsed.toString(),
    env: { ...process.env, ...(password ? { PGPASSWORD: password } : {}) },
  };
}

function safeReason(value: string | undefined): string {
  return (value ?? "manual").replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 40) || "manual";
}

/**
 * Encrypts a plain pg_dump custom archive into the self-contained v3 backup container:
 * magic "PNV3" | salt (16) | IV (12) | AES-256-GCM ciphertext | tag (16). The salt travels with
 * the file, so a passphrase restores it on any machine without a server-side key.
 */
export function encryptV3Backup(
  sourcePath: string,
  targetPath: string,
  passphrase: string,
): Promise<{
  sizeBytes: number;
  sha256: string;
}> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(SALT_LENGTH);
    const iv = crypto.randomBytes(IV_LENGTH);
    const key = deriveKey(passphrase, salt);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const output = fs.createWriteStream(targetPath, { mode: 0o600 });
    let failed = false;
    const fail = (error: unknown) => {
      if (failed) return;
      failed = true;
      output.destroy();
      fs.rmSync(targetPath, { force: true });
      reject(error);
    };
    output.on("error", fail);
    cipher.on("error", fail);
    output.write(Buffer.concat([V3_BACKUP_MAGIC, salt, iv]));
    const input = fs.createReadStream(sourcePath);
    input.on("error", fail);
    input.on("data", (chunk: Buffer) => {
      const encrypted = cipher.update(chunk);
      if (encrypted.length) output.write(encrypted);
    });
    input.on("end", () => {
      try {
        const final = cipher.final();
        if (final.length) output.write(final);
        output.write(cipher.getAuthTag());
        output.end();
      } catch (error) {
        fail(error);
      }
    });
    output.on("finish", () => {
      if (failed) return;
      sha256File(targetPath).then(
        (sha256) => resolve({ sha256, sizeBytes: fs.statSync(targetPath).size }),
        fail,
      );
    });
  });
}

/** Decrypts and authenticates a PNV3 container; a wrong passphrase or modified byte fails. */
export function decryptV3Backup(
  sourcePath: string,
  targetPath: string,
  passphrase: string,
): Promise<{
  sizeBytes: number;
}> {
  return new Promise((resolve, reject) => {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(sourcePath);
    } catch {
      reject(new V3BackupError("The backup file is missing", "backup_missing", 400));
      return;
    }
    const headerLength = V3_BACKUP_MAGIC.length + SALT_LENGTH + IV_LENGTH;
    if (stat.size < headerLength + TAG_LENGTH) {
      reject(new V3BackupError("The backup file is truncated", "invalid_backup", 400));
      return;
    }
    const header = Buffer.alloc(headerLength);
    const tag = Buffer.alloc(TAG_LENGTH);
    try {
      const fd = fs.openSync(sourcePath, "r");
      try {
        fs.readSync(fd, header, 0, headerLength, 0);
        fs.readSync(fd, tag, 0, TAG_LENGTH, stat.size - TAG_LENGTH);
      } finally {
        fs.closeSync(fd);
      }
    } catch (error) {
      reject(error);
      return;
    }
    if (!header.subarray(0, V3_BACKUP_MAGIC.length).equals(V3_BACKUP_MAGIC)) {
      reject(
        new V3BackupError(
          "This is not a Penny v3 PostgreSQL backup. v2 .pennybak backups cannot be restored here.",
          "invalid_backup",
          400,
        ),
      );
      return;
    }
    const salt = header.subarray(V3_BACKUP_MAGIC.length, V3_BACKUP_MAGIC.length + SALT_LENGTH);
    const iv = header.subarray(V3_BACKUP_MAGIC.length + SALT_LENGTH);
    let decipher: crypto.DecipherGCM;
    try {
      decipher = crypto.createDecipheriv("aes-256-gcm", deriveKey(passphrase, salt), iv);
      decipher.setAuthTag(tag);
    } catch (error) {
      reject(error);
      return;
    }
    const output = fs.createWriteStream(targetPath, { mode: 0o600 });
    let failed = false;
    const fail = (error: unknown) => {
      if (failed) return;
      failed = true;
      output.destroy();
      fs.rmSync(targetPath, { force: true });
      reject(error);
    };
    output.on("error", fail);
    decipher.on("error", fail);
    const input = fs.createReadStream(sourcePath, {
      start: headerLength,
      end: stat.size - TAG_LENGTH - 1,
    });
    input.on("error", fail);
    input.on("data", (chunk: Buffer) => {
      const plain = decipher.update(chunk);
      if (plain.length) output.write(plain);
    });
    input.on("end", () => {
      try {
        const final = decipher.final();
        if (final.length) output.write(final);
        output.end();
      } catch {
        fail(new V3BackupError("Wrong passphrase or corrupted backup file", "bad_passphrase", 400));
      }
    });
    output.on("finish", () => {
      if (failed) return;
      resolve({ sizeBytes: fs.statSync(targetPath).size });
    });
  });
}

function archiveEntries(plainDump: string, binDir?: string): number {
  const list = spawnSync(pgBinary(binDir, "pg_restore"), ["--list", plainDump], {
    encoding: "utf8",
    timeout: 120_000,
    windowsHide: true,
  });
  if (list.error) {
    throw new V3BackupError(
      `pg_restore could not run: ${list.error.message}`,
      "restore_tool_missing",
      500,
    );
  }
  if (list.status !== 0) {
    throw new V3BackupError(
      "The backup archive is not a readable PostgreSQL dump",
      "invalid_backup",
      400,
    );
  }
  return list.stdout.split(/\r?\n/).filter((line) => line && !line.startsWith(";")).length;
}

export interface CreateV3BackupOptions {
  connectionString: string;
  passphrase: string;
  backupDir: string;
  binDir?: string;
  reason?: string;
  now?: Date;
  timeoutMs?: number;
  client?: SqlClient;
}

export interface CreateV3BackupResult {
  filePath: string;
  manifestPath: string;
  manifest: V3BackupManifest;
}

/**
 * Dumps PostgreSQL in custom format, encrypts the dump with the caller's passphrase and keeps the
 * file in the owner-only v3 backup folder with a manifest. The temporary plaintext dump is removed
 * even when encryption fails.
 */
export async function createV3Backup(
  options: CreateV3BackupOptions,
): Promise<CreateV3BackupResult> {
  const passphrase = validatePassphrase(options.passphrase);
  fs.mkdirSync(options.backupDir, { recursive: true, mode: 0o700 });
  const now = options.now ?? new Date();
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  const fileName = `penny-v3-${stamp}-${safeReason(options.reason)}${V3_BACKUP_EXTENSION}`;
  const filePath = path.join(options.backupDir, fileName);
  const manifestPath = `${filePath}.json`;
  const work = secureV3TempDir("backup");
  const plainDump = path.join(work, "dump.pgcustom");
  const { url, env } = connectionEnv(options.connectionString);
  let runId: string | undefined;
  if (options.client) {
    runId = await options.client
      .get<{ id: string }>(
        "INSERT INTO backup_runs (status, file_name) VALUES ('running', $1) RETURNING id::text AS id",
        [fileName],
      )
      .then((row) => row?.id)
      .catch(() => undefined);
  }
  try {
    const dump = spawnSync(
      pgBinary(options.binDir, "pg_dump"),
      ["--dbname", url, "-Fc", "-f", plainDump],
      { encoding: "utf8", env, timeout: options.timeoutMs ?? 300_000, windowsHide: true },
    );
    if (dump.error) {
      throw new V3BackupError(
        `pg_dump could not run: ${dump.error.message}`,
        "backup_tool_missing",
        500,
      );
    }
    if (dump.status !== 0) {
      throw new V3BackupError("pg_dump failed", "backup_failed", 500);
    }
    const { sha256, sizeBytes } = await encryptV3Backup(plainDump, filePath, passphrase);
    const manifest: V3BackupManifest = {
      format: V3_BACKUP_FORMAT,
      version: V3_BACKUP_VERSION,
      database: "postgresql",
      fileName,
      createdAt: now.toISOString(),
      sizeBytes,
      sha256,
      encrypted: true,
      cipher: "aes-256-gcm",
      kdf: "scrypt",
      pgDumpCustomFormat: true,
    };
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
    if (options.client) {
      await options.client
        .query(
          `UPDATE backup_runs SET status = 'ok', completed_at = now(), size_bytes = $2,
                  sha256 = $3, encrypted = true, verified_at = now(), error = NULL
            WHERE id = $1`,
          [runId ?? null, sizeBytes, sha256],
        )
        .catch(() => undefined);
      if (!runId) {
        await options.client
          .query(
            `INSERT INTO backup_runs (status, completed_at, file_name, size_bytes, sha256, encrypted, verified_at)
             VALUES ('ok', now(), $1, $2, $3, true, now())`,
            [fileName, sizeBytes, sha256],
          )
          .catch(() => undefined);
      }
    }
    try {
      pruneV3Backups(options.backupDir, { ...backupRetentionFromEnv(), now });
    } catch (error) {
      console.warn("[v3] could not prune old backups:", error);
    }
    return { filePath, manifestPath, manifest };
  } catch (error) {
    if (options.client) {
      await options.client
        .query(
          "UPDATE backup_runs SET status = 'failed', completed_at = now(), error = $2 WHERE id = $1",
          [runId ?? null, (error as Error).message.slice(0, 500)],
        )
        .catch(() => undefined);
    }
    fs.rmSync(filePath, { force: true });
    fs.rmSync(manifestPath, { force: true });
    throw error;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Verifies the container, passphrase and pg_restore archive listing before any restore runs. */
export async function verifyV3Backup(
  filePath: string,
  passphrase: string,
  options: { binDir?: string } = {},
): Promise<{ ok: true; archiveEntries: number } | { ok: false; code: string; error: string }> {
  const work = secureV3TempDir("verify");
  try {
    const plain = path.join(work, "restore.pgcustom");
    await decryptV3Backup(filePath, plain, passphrase);
    const entries = archiveEntries(plain, options.binDir);
    if (entries === 0) {
      return { ok: false, code: "invalid_backup", error: "The backup archive is empty" };
    }
    return { ok: true, archiveEntries: entries };
  } catch (error) {
    if (error instanceof V3BackupError) {
      return { ok: false, code: error.code, error: error.message };
    }
    return {
      ok: false,
      code: "bad_passphrase",
      error: "Wrong passphrase or corrupted backup file",
    };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

export interface RestoreV3BackupOptions {
  filePath: string;
  passphrase: string;
  connectionString: string;
  binDir?: string;
  timeoutMs?: number;
  /** Called after verification and before pg_restore; use it for the pre-restore safety dump. */
  beforeRestore?: () => void | Promise<void>;
}

/**
 * Verifies and restores a v3 backup into the configured PostgreSQL database. The caller must pass
 * a pre-restore hook (the route dumps the current database); if the dump fails, nothing is restored.
 */
export async function restoreV3Backup(
  options: RestoreV3BackupOptions,
): Promise<{ ok: true; archiveEntries: number; restoredAt: string }> {
  const passphrase = validatePassphrase(options.passphrase);
  const work = secureV3TempDir("restore");
  try {
    const plain = path.join(work, "restore.pgcustom");
    await decryptV3Backup(options.filePath, plain, passphrase);
    const entries = archiveEntries(plain, options.binDir);
    if (entries === 0) {
      throw new V3BackupError("The backup archive is empty", "invalid_backup", 400);
    }
    await options.beforeRestore?.();
    const { url, env } = connectionEnv(options.connectionString);
    const restore = spawnSync(
      pgBinary(options.binDir, "pg_restore"),
      [
        "--clean",
        "--if-exists",
        "--no-owner",
        "--single-transaction",
        "--exit-on-error",
        "--dbname",
        url,
        plain,
      ],
      { encoding: "utf8", env, timeout: options.timeoutMs ?? 300_000, windowsHide: true },
    );
    if (restore.error) {
      throw new V3BackupError(
        `pg_restore could not run: ${restore.error.message}`,
        "restore_tool_missing",
        500,
      );
    }
    if (restore.status !== 0) {
      throw new V3BackupError("pg_restore failed", "restore_failed", 500);
    }
    return { ok: true, archiveEntries: entries, restoredAt: new Date().toISOString() };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/**
 * Removes old `.pennyv3` backups and their manifests, keeping at least `keepLatest` newest files
 * (default 7) and only deleting files older than `maxAgeDays` (default 30), matching the
 * scheduled PostgreSQL backup job's retention.
 */
export function pruneV3Backups(
  backupDir: string,
  options: { keepLatest?: number; maxAgeDays?: number; now?: Date } = {},
): string[] {
  if (!fs.existsSync(backupDir)) return [];
  const keepLatest = Math.max(1, options.keepLatest ?? DEFAULT_BACKUP_KEEP);
  const maxAgeMs = (options.maxAgeDays ?? DEFAULT_BACKUP_MAX_AGE_DAYS) * 86_400_000;
  const now = (options.now ?? new Date()).getTime();
  const files = fs
    .readdirSync(backupDir)
    .filter((name) => name.endsWith(V3_BACKUP_EXTENSION))
    .map((name) => {
      const full = path.join(backupDir, name);
      return { full, mtimeMs: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  const removed: string[] = [];
  files.forEach((file, index) => {
    if (index < keepLatest) return;
    if (now - file.mtimeMs <= maxAgeMs) return;
    fs.rmSync(file.full, { force: true });
    fs.rmSync(`${file.full}.json`, { force: true });
    removed.push(file.full);
  });
  return removed;
}

/** Lists the local v3 backups newest first; no paths leave the server. */
export function listV3Backups(backupDir: string): V3BackupSummary[] {
  if (!fs.existsSync(backupDir)) return [];
  return fs
    .readdirSync(backupDir)
    .filter((name) => name.endsWith(V3_BACKUP_EXTENSION))
    .map((name) => {
      const full = path.join(backupDir, name);
      const stat = fs.statSync(full);
      let createdAt = stat.mtime.toISOString();
      try {
        const manifest = JSON.parse(fs.readFileSync(`${full}.json`, "utf8")) as {
          createdAt?: string;
        };
        if (manifest.createdAt) createdAt = manifest.createdAt;
      } catch {
        // A file without a manifest still lists with its modification time.
      }
      return { fileName: name, sizeBytes: stat.size, createdAt };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Resolves a listed backup name inside the folder, refusing traversal. */
export function resolveV3BackupPath(backupDir: string, fileName: string | null): string | null {
  if (!fileName || !/^penny-v3-[A-Za-z0-9_.-]+\.pennyv3$/.test(fileName)) return null;
  const full = path.resolve(backupDir, fileName);
  const root = path.resolve(backupDir);
  if (!full.startsWith(root + path.sep)) return null;
  return fs.existsSync(full) ? full : null;
}
