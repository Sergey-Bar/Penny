import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import type { SqlClient } from "../runtime/types";

export const BACKUP_MAGIC = Buffer.from("PNB1", "ascii");
const BACKUP_IV_LENGTH = 12;
const BACKUP_TAG_LENGTH = 16;
export const BACKUP_KEY_ENV = "PENNY_BACKUP_KEY";

export interface BackupKey {
  key: Buffer;
}

/** Decodes the 32-byte backup key from base64/hex in PENNY_BACKUP_KEY or an explicit value. */
export function parseBackupKey(value: string | Buffer | undefined): BackupKey {
  if (!value) {
    throw new Error(`${BACKUP_KEY_ENV} is not configured; refusing to write an unencrypted backup`);
  }
  const buffer = Buffer.isBuffer(value)
    ? value
    : /^[0-9a-f]{64}$/i.test(value.trim())
      ? Buffer.from(value.trim(), "hex")
      : Buffer.from(value.trim(), "base64");
  if (buffer.length !== 32) {
    throw new Error(`${BACKUP_KEY_ENV} must be a 32-byte key (base64 or 64 hex characters)`);
  }
  return { key: buffer };
}

export function loadBackupKey(): BackupKey {
  return parseBackupKey(process.env[BACKUP_KEY_ENV]);
}

export function generateBackupKey(): string {
  return crypto.randomBytes(32).toString("base64");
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

/**
 * Encrypts a dump with AES-256-GCM. File layout: magic "PNB1" (4) | IV (12) | ciphertext | tag
 * (16). A wrong key, a truncated file or any modified byte fails authentication on decrypt.
 */
export function encryptBackupFile(
  sourcePath: string,
  targetPath: string,
  backupKey: BackupKey,
): Promise<{ sizeBytes: number; sha256: string }> {
  return new Promise((resolve, reject) => {
    const iv = crypto.randomBytes(BACKUP_IV_LENGTH);
    const cipher = crypto.createCipheriv("aes-256-gcm", backupKey.key, iv);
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
    output.write(Buffer.concat([BACKUP_MAGIC, iv]));
    const input = fs.createReadStream(sourcePath);
    input.on("error", fail);
    input.on("data", (chunk) => {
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

/** Decrypts a PNB1 backup to `targetPath`, authenticating every byte before success. */
export function decryptBackupFile(
  sourcePath: string,
  targetPath: string,
  backupKey: BackupKey,
): Promise<{ sizeBytes: number }> {
  return new Promise((resolve, reject) => {
    const stat = fs.statSync(sourcePath);
    const headerLength = BACKUP_MAGIC.length + BACKUP_IV_LENGTH;
    if (stat.size < headerLength + BACKUP_TAG_LENGTH) {
      reject(new Error("Backup file is truncated"));
      return;
    }
    const header = Buffer.alloc(headerLength);
    const fd = fs.openSync(sourcePath, "r");
    try {
      fs.readSync(fd, header, 0, headerLength, 0);
    } finally {
      fs.closeSync(fd);
    }
    if (!header.subarray(0, BACKUP_MAGIC.length).equals(BACKUP_MAGIC)) {
      reject(new Error("Backup file is not a Penny encrypted backup"));
      return;
    }
    const iv = header.subarray(BACKUP_MAGIC.length);
    const tag = Buffer.alloc(BACKUP_TAG_LENGTH);
    const tagFd = fs.openSync(sourcePath, "r");
    try {
      fs.readSync(tagFd, tag, 0, BACKUP_TAG_LENGTH, stat.size - BACKUP_TAG_LENGTH);
    } finally {
      fs.closeSync(tagFd);
    }
    const decipher = crypto.createDecipheriv("aes-256-gcm", backupKey.key, iv);
    decipher.setAuthTag(tag);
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
      end: stat.size - BACKUP_TAG_LENGTH - 1,
    });
    input.on("error", fail);
    input.on("data", (chunk) => {
      const plain = decipher.update(chunk);
      if (plain.length) output.write(plain);
    });
    input.on("end", () => {
      try {
        const final = decipher.final();
        if (final.length) output.write(final);
        output.end();
      } catch (error) {
        fail(error);
      }
    });
    output.on("finish", () => {
      if (failed) return;
      resolve({ sizeBytes: fs.statSync(targetPath).size });
    });
  });
}

export interface BackupManifest {
  format: "penny-backup-v1";
  fileName: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
  encrypted: true;
  cipher: "aes-256-gcm";
  pgDumpCustomFormat: true;
}

export interface CreateBackupOptions {
  connectionString: string;
  backupDir: string;
  key: BackupKey;
  binDir?: string;
  reason?: string;
  now?: Date;
  /** Optional DB client to record the run in backup_runs. */
  client?: SqlClient;
  timeoutMs?: number;
}

export interface BackupResult {
  filePath: string;
  manifestPath: string;
  manifest: BackupManifest;
  runId?: string;
}

function pgBinary(binDir: string | undefined, name: "pg_dump" | "pg_restore"): string {
  const executable = process.platform === "win32" ? `${name}.exe` : name;
  return binDir ? path.join(binDir, executable) : executable;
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

function safeBaseName(value: string): string {
  return value.replace(/[^A-Za-z0-9_.-]/g, "-").slice(0, 60);
}

/**
 * Dumps PostgreSQL in custom format, encrypts the dump with AES-256-GCM, writes a manifest with
 * the file checksum and records a backup_runs row. The temporary plaintext dump is deleted in a
 * finally block even when encryption fails.
 */
export async function createEncryptedBackup(options: CreateBackupOptions): Promise<BackupResult> {
  fs.mkdirSync(options.backupDir, { recursive: true, mode: 0o700 });
  const now = options.now ?? new Date();
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  const reason = safeBaseName(options.reason ?? "scheduled");
  const fileName = `penny-pg-${stamp}-${reason}.dump.enc`;
  const filePath = path.join(options.backupDir, fileName);
  const manifestPath = `${filePath}.json`;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "penny-backup-"));
  const plainDump = path.join(work, "dump.pgcustom");
  const { url, env } = connectionEnv(options.connectionString);
  const run = options.client
    ? await options.client
        .get<{ id: string }>(
          "INSERT INTO backup_runs (status, file_name) VALUES ('running', $1) RETURNING id::text AS id",
          [fileName],
        )
        .catch(() => undefined)
    : undefined;
  try {
    const dump = spawnSync(
      pgBinary(options.binDir, "pg_dump"),
      ["--dbname", url, "-Fc", "-f", plainDump],
      { encoding: "utf8", env, timeout: options.timeoutMs ?? 300_000, windowsHide: true },
    );
    if (dump.error) throw new Error(`pg_dump could not run: ${dump.error.message}`);
    if (dump.status !== 0) throw new Error(`pg_dump failed with status ${dump.status}`);
    const { sha256, sizeBytes } = await encryptBackupFile(plainDump, filePath, options.key);
    const manifest: BackupManifest = {
      format: "penny-backup-v1",
      fileName,
      createdAt: now.toISOString(),
      sizeBytes,
      sha256,
      encrypted: true,
      cipher: "aes-256-gcm",
      pgDumpCustomFormat: true,
    };
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
    if (options.client) {
      await options.client
        .query(
          `UPDATE backup_runs SET status = 'ok', completed_at = now(), size_bytes = $2,
                  sha256 = $3, encrypted = true, error = NULL WHERE id = $1`,
          [run?.id ?? null, sizeBytes, sha256],
        )
        .catch(() => undefined);
      if (!run) {
        await options.client
          .query(
            `INSERT INTO backup_runs (status, completed_at, file_name, size_bytes, sha256, encrypted)
             VALUES ('ok', now(), $1, $2, $3, true)`,
            [fileName, sizeBytes, sha256],
          )
          .catch(() => undefined);
      }
    }
    return { filePath, manifestPath, manifest, runId: run?.id };
  } catch (error) {
    if (options.client) {
      await options.client
        .query(
          `UPDATE backup_runs SET status = 'failed', completed_at = now(), error = $2 WHERE id = $1`,
          [run?.id ?? null, (error as Error).message.slice(0, 500)],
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

export interface VerifyBackupResult {
  ok: boolean;
  sha256: string;
  sizeBytes: number;
  manifest: BackupManifest | null;
  archiveEntries: number;
  error?: string;
}

/**
 * Verifies an encrypted backup: manifest checksum and size, authenticated decryption, and
 * `pg_restore --list` parsing the decrypted archive. A corrupt or truncated file fails here before
 * a restore drill depends on it.
 */
export async function verifyEncryptedBackup(
  filePath: string,
  backupKey: BackupKey,
  options: { binDir?: string; timeoutMs?: number } = {},
): Promise<VerifyBackupResult> {
  let manifest: BackupManifest | null = null;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "penny-verify-"));
  try {
    const manifestPath = `${filePath}.json`;
    if (fs.existsSync(manifestPath)) {
      manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as BackupManifest;
      const stat = fs.statSync(filePath);
      if (manifest.sizeBytes !== stat.size) {
        return {
          ok: false,
          sha256: "",
          sizeBytes: stat.size,
          manifest,
          archiveEntries: 0,
          error: "size mismatch",
        };
      }
    }
    const sha256 = await sha256File(filePath);
    if (manifest && manifest.sha256 !== sha256) {
      return {
        ok: false,
        sha256,
        sizeBytes: fs.statSync(filePath).size,
        manifest,
        archiveEntries: 0,
        error: "checksum mismatch",
      };
    }
    const plain = path.join(work, "restore.pgcustom");
    await decryptBackupFile(filePath, plain, backupKey);
    const list = spawnSync(pgBinary(options.binDir, "pg_restore"), ["--list", plain], {
      encoding: "utf8",
      timeout: options.timeoutMs ?? 120_000,
      windowsHide: true,
    });
    if (list.error) {
      return {
        ok: false,
        sha256,
        sizeBytes: fs.statSync(filePath).size,
        manifest,
        archiveEntries: 0,
        error: `pg_restore could not run: ${list.error.message}`,
      };
    }
    if (list.status !== 0) {
      return {
        ok: false,
        sha256,
        sizeBytes: fs.statSync(filePath).size,
        manifest,
        archiveEntries: 0,
        error: "pg_restore --list failed",
      };
    }
    const entries = list.stdout
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith(";")).length;
    if (entries === 0) {
      return {
        ok: false,
        sha256,
        sizeBytes: fs.statSync(filePath).size,
        manifest,
        archiveEntries: 0,
        error: "empty archive",
      };
    }
    return {
      ok: true,
      sha256,
      sizeBytes: fs.statSync(filePath).size,
      manifest,
      archiveEntries: entries,
    };
  } catch (error) {
    return {
      ok: false,
      sha256: "",
      sizeBytes: fs.existsSync(filePath) ? fs.statSync(filePath).size : 0,
      manifest,
      archiveEntries: 0,
      error: (error as Error).message,
    };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

export interface RestoreDrillResult {
  ok: boolean;
  restoredDatabase: string;
  tables: number;
  error?: string;
}

/**
 * Restores an encrypted backup into a throwaway database and checks that the schema came back.
 * Meant for a scheduled worker job; it never touches the source database.
 */
export async function runEncryptedRestoreDrill(
  adminUrl: string,
  filePath: string,
  backupKey: BackupKey,
  options: { binDir?: string; tablePrefix?: string; timeoutMs?: number } = {},
): Promise<RestoreDrillResult> {
  const verify = await verifyEncryptedBackup(filePath, backupKey, options);
  if (!verify.ok) {
    return {
      ok: false,
      restoredDatabase: "",
      tables: 0,
      error: verify.error ?? "verification failed",
    };
  }
  const targetName = `${(options.tablePrefix ?? "penny_restore_drill").replace(/[^a-z0-9_]/gi, "_").toLowerCase()}_${Date.now()}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "penny-restore-"));
  let created = false;
  try {
    await admin.connect();
    await admin.query(`CREATE DATABASE "${targetName}"`);
    created = true;
    const plain = path.join(work, "restore.pgcustom");
    await decryptBackupFile(filePath, plain, backupKey);
    const target = new URL(adminUrl);
    target.pathname = `/${targetName}`;
    const { url, env } = connectionEnv(target.toString());
    const restore = spawnSync(
      pgBinary(options.binDir, "pg_restore"),
      ["--no-owner", "--dbname", url, plain],
      { encoding: "utf8", env, timeout: options.timeoutMs ?? 300_000, windowsHide: true },
    );
    if (restore.error) throw new Error(`pg_restore could not run: ${restore.error.message}`);
    if (restore.status !== 0) throw new Error(`pg_restore failed with status ${restore.status}`);
    const targetUrl = new URL(adminUrl);
    targetUrl.pathname = `/${targetName}`;
    const client = new pg.Client({ connectionString: targetUrl.toString() });
    await client.connect();
    try {
      const result = await client.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM information_schema.tables
          WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
      );
      const tables = Number(result.rows[0]?.n ?? 0);
      return { ok: tables > 0, restoredDatabase: targetName, tables };
    } finally {
      await client.end();
    }
  } catch (error) {
    return { ok: false, restoredDatabase: targetName, tables: 0, error: (error as Error).message };
  } finally {
    if (created)
      await admin.query(`DROP DATABASE IF EXISTS "${targetName}" WITH (FORCE)`).catch(() => {});
    await admin.end().catch(() => {});
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Newest verified backup age for readiness; null when no verified backup is recorded. */
export async function latestBackupAgeSeconds(client: SqlClient): Promise<number | null> {
  const row = await client.get<{ age: string | null }>(
    `SELECT EXTRACT(EPOCH FROM (now() - max(COALESCE(restored_at, verified_at, completed_at))))::text AS age
       FROM backup_runs WHERE status = 'ok' AND (verified_at IS NOT NULL OR restored_at IS NOT NULL)`,
  );
  if (!row || row.age === null || row.age === undefined) return null;
  return Math.round(Number(row.age));
}

export async function markBackupRestored(
  client: SqlClient,
  input: { sha256: string; restoredAt?: Date },
): Promise<void> {
  await client.query(
    `UPDATE backup_runs
        SET verified_at = COALESCE(verified_at, now()), restored_at = COALESCE(restored_at, $2)
      WHERE sha256 = $1`,
    [input.sha256, input.restoredAt ?? new Date()],
  );
}

/** Removes backups older than retention, keeping at least `keepLatest` newest encrypted files. */
export function pruneBackups(
  backupDir: string,
  options: { keepLatest?: number; maxAgeDays?: number; now?: Date } = {},
): string[] {
  if (!fs.existsSync(backupDir)) return [];
  const keepLatest = Math.max(1, options.keepLatest ?? 7);
  const maxAgeMs = (options.maxAgeDays ?? 30) * 86_400_000;
  const now = (options.now ?? new Date()).getTime();
  const files = fs
    .readdirSync(backupDir)
    .filter((name) => name.endsWith(".dump.enc"))
    .map((name) => {
      const full = path.join(backupDir, name);
      const stat = fs.statSync(full);
      return { name, full, mtimeMs: stat.mtimeMs };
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
