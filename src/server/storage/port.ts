import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { inWorkspace, type SqlClient } from "@penny/db";
import { dataDir } from "@/server/lib/data-dir";
import type { EnvLike } from "@/lib/runtime-profile";

/** Cloud uploads are chunked; each request carries at most 3 MB. */
export const MAX_STORAGE_CHUNK_BYTES = 3 * 1024 * 1024;
/** Existing document/import flows allow up to 41 MB, preserved through chunked uploads. */
export const MAX_STORAGE_FILE_BYTES = 41 * 1024 * 1024;

export type StorageErrorCode =
  | "storage_path_invalid"
  | "storage_file_too_large"
  | "storage_chunk_too_large"
  | "storage_upload_not_found"
  | "storage_upload_complete"
  | "storage_size_mismatch"
  | "storage_checksum_mismatch"
  | "storage_unsupported_in_cloud";

export class StorageError extends Error {
  constructor(
    message: string,
    readonly code: StorageErrorCode,
    readonly status: number,
  ) {
    super(message);
    this.name = "StorageError";
  }
}

export interface StoredFile {
  path: string;
  size: number;
  sha256: string;
  contentType: string;
  encrypted: boolean;
  updatedAt: string;
}

export interface PutOptions {
  contentType?: string;
  encrypted?: boolean;
}

export interface UploadSession {
  id: string;
  path: string;
  sizeBytes: number;
  receivedBytes: number;
  chunkBytes: number;
  status: "open" | "complete";
  contentType: string;
  encrypted: boolean;
}

export interface StoragePort {
  readonly kind: "filesystem" | "postgres";
  put(
    workspaceId: number,
    filePath: string,
    bytes: Buffer,
    options?: PutOptions,
  ): Promise<StoredFile>;
  get(workspaceId: number, filePath: string): Promise<Buffer | null>;
  head(workspaceId: number, filePath: string): Promise<StoredFile | null>;
  delete(workspaceId: number, filePath: string): Promise<boolean>;
  list(workspaceId: number, prefix?: string): Promise<StoredFile[]>;
  beginUpload(
    workspaceId: number,
    input: { path: string; sizeBytes: number; contentType?: string; encrypted?: boolean },
  ): Promise<UploadSession>;
  appendChunk(workspaceId: number, uploadId: string, chunk: Buffer): Promise<UploadSession>;
  completeUpload(workspaceId: number, uploadId: string): Promise<StoredFile>;
  abortUpload(workspaceId: number, uploadId: string): Promise<void>;
  uploadStatus(workspaceId: number, uploadId: string): Promise<UploadSession | null>;
}

export function normalizeStoragePath(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.length > 500 ||
    normalized
      .split("/")
      .some((part) => part === "" || part === "." || part === ".." || part.includes("\0"))
  ) {
    throw new StorageError("Invalid storage path", "storage_path_invalid", 400);
  }
  return normalized;
}

const sha256Hex = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");

function assertFileSize(size: number): void {
  if (!Number.isSafeInteger(size) || size < 0) {
    throw new StorageError("Invalid file size", "storage_size_mismatch", 400);
  }
  if (size > MAX_STORAGE_FILE_BYTES) {
    throw new StorageError("File is larger than the 41 MB limit", "storage_file_too_large", 413);
  }
}

function assertChunk(chunk: Buffer): void {
  if (chunk.byteLength > MAX_STORAGE_CHUNK_BYTES) {
    throw new StorageError("Chunk is larger than 3 MB", "storage_chunk_too_large", 413);
  }
}

interface FileRow {
  path: string;
  size_bytes: number | string;
  sha256: string;
  content_type: string;
  encrypted: boolean;
  updated_at: string | Date;
}

function fileFromRow(row: FileRow): StoredFile {
  return {
    path: row.path,
    size: Number(row.size_bytes),
    sha256: row.sha256,
    contentType: row.content_type,
    encrypted: row.encrypted === true,
    updatedAt:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

/** PostgreSQL file store used by the cloud profile (and optionally server). RLS scopes every query. */
export class PostgresFileStore implements StoragePort {
  readonly kind = "postgres" as const;

  constructor(private readonly client: SqlClient) {}

  async put(
    workspaceId: number,
    rawPath: string,
    bytes: Buffer,
    options: PutOptions = {},
  ): Promise<StoredFile> {
    const filePath = normalizeStoragePath(rawPath);
    assertFileSize(bytes.length);
    const sha = sha256Hex(bytes);
    return inWorkspace(this.client, workspaceId, async (tx) => {
      const row = await tx.get<FileRow>(
        `INSERT INTO workspace_files
           (workspace_id, path, content_type, encrypted, size_bytes, sha256, content)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (workspace_id, path) DO UPDATE SET
           content_type = EXCLUDED.content_type, encrypted = EXCLUDED.encrypted,
           size_bytes = EXCLUDED.size_bytes, sha256 = EXCLUDED.sha256,
           content = EXCLUDED.content, updated_at = now()
         RETURNING path, size_bytes, sha256, content_type, encrypted, updated_at`,
        [
          workspaceId,
          filePath,
          options.contentType ?? "application/octet-stream",
          options.encrypted === true,
          bytes.length,
          sha,
          bytes,
        ],
      );
      if (!row) throw new StorageError("Unable to store file", "storage_path_invalid", 500);
      return fileFromRow(row);
    });
  }

  async get(workspaceId: number, rawPath: string): Promise<Buffer | null> {
    const filePath = normalizeStoragePath(rawPath);
    return inWorkspace(this.client, workspaceId, async (tx) => {
      const row = await tx.get<{ content: Buffer | Uint8Array }>(
        "SELECT content FROM workspace_files WHERE workspace_id = $1 AND path = $2",
        [workspaceId, filePath],
      );
      return row ? Buffer.from(row.content) : null;
    });
  }

  async head(workspaceId: number, rawPath: string): Promise<StoredFile | null> {
    const filePath = normalizeStoragePath(rawPath);
    return inWorkspace(this.client, workspaceId, async (tx) => {
      const row = await tx.get<FileRow>(
        `SELECT path, size_bytes, sha256, content_type, encrypted, updated_at
           FROM workspace_files WHERE workspace_id = $1 AND path = $2`,
        [workspaceId, filePath],
      );
      return row ? fileFromRow(row) : null;
    });
  }

  async delete(workspaceId: number, rawPath: string): Promise<boolean> {
    const filePath = normalizeStoragePath(rawPath);
    return inWorkspace(this.client, workspaceId, async (tx) => {
      const { rowCount } = await tx.query(
        "DELETE FROM workspace_files WHERE workspace_id = $1 AND path = $2",
        [workspaceId, filePath],
      );
      return (rowCount ?? 0) > 0;
    });
  }

  async list(workspaceId: number, prefix = ""): Promise<StoredFile[]> {
    const safePrefix = prefix ? normalizeStoragePath(prefix) : "";
    return inWorkspace(this.client, workspaceId, async (tx) => {
      const rows = safePrefix
        ? await tx.all<FileRow>(
            `SELECT path, size_bytes, sha256, content_type, encrypted, updated_at
               FROM workspace_files WHERE workspace_id = $1 AND path LIKE $2
               ORDER BY path`,
            [workspaceId, `${safePrefix}%`],
          )
        : await tx.all<FileRow>(
            `SELECT path, size_bytes, sha256, content_type, encrypted, updated_at
               FROM workspace_files WHERE workspace_id = $1 ORDER BY path`,
            [workspaceId],
          );
      return rows.map(fileFromRow);
    });
  }

  async beginUpload(
    workspaceId: number,
    input: { path: string; sizeBytes: number; contentType?: string; encrypted?: boolean },
  ): Promise<UploadSession> {
    const filePath = normalizeStoragePath(input.path);
    assertFileSize(input.sizeBytes);
    return inWorkspace(this.client, workspaceId, async (tx) => {
      const row = await tx.get<UploadRow>(
        `INSERT INTO workspace_upload_sessions
           (id, workspace_id, path, size_bytes, received_bytes, chunk_bytes, content_type, encrypted)
         VALUES ($1, $2, $3, $4, 0, $5, $6, $7)
         RETURNING id, path, size_bytes, received_bytes, chunk_bytes, status, content_type, encrypted`,
        [
          randomUUID(),
          workspaceId,
          filePath,
          input.sizeBytes,
          MAX_STORAGE_CHUNK_BYTES,
          input.contentType ?? "application/octet-stream",
          input.encrypted === true,
        ],
      );
      return uploadFromRow(row!);
    });
  }

  async appendChunk(workspaceId: number, uploadId: string, chunk: Buffer): Promise<UploadSession> {
    assertChunk(chunk);
    return inWorkspace(this.client, workspaceId, async (tx) => {
      const current = await tx.get<UploadRow>(
        `SELECT id, path, size_bytes, received_bytes, chunk_bytes, status, content_type, encrypted
           FROM workspace_upload_sessions WHERE workspace_id = $1 AND id = $2 FOR UPDATE`,
        [workspaceId, uploadId],
      );
      if (!current) throw new StorageError("Upload not found", "storage_upload_not_found", 404);
      if (current.status === "complete")
        throw new StorageError("Upload is already complete", "storage_upload_complete", 409);
      const received = Number(current.received_bytes);
      if (received + chunk.byteLength > Number(current.size_bytes)) {
        throw new StorageError("Upload exceeds declared size", "storage_size_mismatch", 400);
      }
      const row = await tx.get<UploadRow>(
        `UPDATE workspace_upload_sessions
            SET received_bytes = received_bytes + $3,
                content = content || $4,
                updated_at = now()
          WHERE workspace_id = $1 AND id = $2
          RETURNING id, path, size_bytes, received_bytes, chunk_bytes, status, content_type, encrypted`,
        [workspaceId, uploadId, chunk.byteLength, chunk],
      );
      return uploadFromRow(row!);
    });
  }

  async completeUpload(workspaceId: number, uploadId: string): Promise<StoredFile> {
    return inWorkspace(this.client, workspaceId, async (tx) => {
      const current = await tx.get<UploadRow & { content: Buffer | Uint8Array }>(
        `SELECT id, path, size_bytes, received_bytes, chunk_bytes, status, content_type,
                encrypted, content
           FROM workspace_upload_sessions WHERE workspace_id = $1 AND id = $2 FOR UPDATE`,
        [workspaceId, uploadId],
      );
      if (!current) throw new StorageError("Upload not found", "storage_upload_not_found", 404);
      if (current.status === "complete")
        throw new StorageError("Upload is already complete", "storage_upload_complete", 409);
      const bytes = Buffer.from(current.content ?? Buffer.alloc(0));
      if (bytes.length !== Number(current.size_bytes)) {
        throw new StorageError(
          `Upload has ${bytes.length} of ${Number(current.size_bytes)} bytes`,
          "storage_size_mismatch",
          400,
        );
      }
      const sha = sha256Hex(bytes);
      const row = await tx.get<FileRow>(
        `INSERT INTO workspace_files
           (workspace_id, path, content_type, encrypted, size_bytes, sha256, content)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (workspace_id, path) DO UPDATE SET
           content_type = EXCLUDED.content_type, encrypted = EXCLUDED.encrypted,
           size_bytes = EXCLUDED.size_bytes, sha256 = EXCLUDED.sha256,
           content = EXCLUDED.content, updated_at = now()
         RETURNING path, size_bytes, sha256, content_type, encrypted, updated_at`,
        [
          workspaceId,
          current.path,
          current.content_type,
          current.encrypted === true,
          bytes.length,
          sha,
          bytes,
        ],
      );
      await tx.query(
        "UPDATE workspace_upload_sessions SET status = 'complete', content = ''::bytea, updated_at = now() WHERE workspace_id = $1 AND id = $2",
        [workspaceId, uploadId],
      );
      return fileFromRow(row!);
    });
  }

  async abortUpload(workspaceId: number, uploadId: string): Promise<void> {
    await inWorkspace(this.client, workspaceId, async (tx) => {
      await tx.query("DELETE FROM workspace_upload_sessions WHERE workspace_id = $1 AND id = $2", [
        workspaceId,
        uploadId,
      ]);
    });
  }

  async uploadStatus(workspaceId: number, uploadId: string): Promise<UploadSession | null> {
    return inWorkspace(this.client, workspaceId, async (tx) => {
      const row = await tx.get<UploadRow>(
        `SELECT id, path, size_bytes, received_bytes, chunk_bytes, status, content_type, encrypted
           FROM workspace_upload_sessions WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, uploadId],
      );
      return row ? uploadFromRow(row) : null;
    });
  }
}

interface UploadRow {
  id: string;
  path: string;
  size_bytes: number | string;
  received_bytes: number | string;
  chunk_bytes: number | string;
  status: "open" | "complete";
  content_type: string;
  encrypted: boolean;
}

function uploadFromRow(row: UploadRow): UploadSession {
  return {
    id: row.id,
    path: row.path,
    sizeBytes: Number(row.size_bytes),
    receivedBytes: Number(row.received_bytes),
    chunkBytes: Number(row.chunk_bytes),
    status: row.status,
    contentType: row.content_type,
    encrypted: row.encrypted === true,
  };
}

/** Owner-only local filesystem store for desktop/server. Never selected in the cloud profile. */
export class LocalFileStore implements StoragePort {
  readonly kind = "filesystem" as const;

  constructor(private readonly baseDir = path.join(dataDir(), "workspace-files")) {}

  private root(workspaceId: number): string {
    return path.join(this.baseDir, String(workspaceId));
  }

  private fileFor(workspaceId: number, filePath: string): string {
    const root = path.resolve(this.root(workspaceId));
    const target = path.resolve(root, filePath);
    if (!target.startsWith(root + path.sep)) {
      throw new StorageError("Invalid storage path", "storage_path_invalid", 400);
    }
    return target;
  }

  private sessionDir(workspaceId: number): string {
    return path.join(this.baseDir, ".uploads", String(workspaceId));
  }

  async put(
    workspaceId: number,
    rawPath: string,
    bytes: Buffer,
    options: PutOptions = {},
  ): Promise<StoredFile> {
    const filePath = normalizeStoragePath(rawPath);
    assertFileSize(bytes.length);
    const target = this.fileFor(workspaceId, filePath);
    await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await fs.writeFile(target, bytes, { mode: 0o600 });
    const now = new Date().toISOString();
    const meta = {
      path: filePath,
      size: bytes.length,
      sha256: sha256Hex(bytes),
      contentType: options.contentType ?? "application/octet-stream",
      encrypted: options.encrypted === true,
      updatedAt: now,
    };
    await fs.writeFile(`${target}.meta.json`, JSON.stringify(meta), { mode: 0o600 });
    return meta;
  }

  async get(workspaceId: number, rawPath: string): Promise<Buffer | null> {
    const target = this.fileFor(workspaceId, normalizeStoragePath(rawPath));
    try {
      return await fs.readFile(target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async head(workspaceId: number, rawPath: string): Promise<StoredFile | null> {
    const target = this.fileFor(workspaceId, normalizeStoragePath(rawPath));
    try {
      const raw = await fs.readFile(`${target}.meta.json`, "utf8");
      return JSON.parse(raw) as StoredFile;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async delete(workspaceId: number, rawPath: string): Promise<boolean> {
    const target = this.fileFor(workspaceId, normalizeStoragePath(rawPath));
    try {
      await fs.unlink(target);
      await fs.rm(`${target}.meta.json`, { force: true });
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
      throw error;
    }
  }

  async list(workspaceId: number, prefix = ""): Promise<StoredFile[]> {
    const root = this.root(workspaceId);
    const out: StoredFile[] = [];
    const walk = async (dir: string): Promise<void> => {
      let entries: import("node:fs").Dirent[];
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
        throw error;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) await walk(full);
        else if (entry.name.endsWith(".meta.json")) {
          const meta = JSON.parse(await fs.readFile(full, "utf8")) as StoredFile;
          if (!prefix || meta.path.startsWith(prefix)) out.push(meta);
        }
      }
    };
    await walk(root);
    return out.sort((a, b) => a.path.localeCompare(b.path));
  }

  private async writeSession(workspaceId: number, session: UploadSession): Promise<void> {
    const dir = this.sessionDir(workspaceId);
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    await fs.writeFile(path.join(dir, `${session.id}.json`), JSON.stringify(session), {
      mode: 0o600,
    });
  }

  private async readSession(workspaceId: number, uploadId: string): Promise<UploadSession | null> {
    if (!/^[0-9a-f-]{36}$/i.test(uploadId)) return null;
    try {
      return JSON.parse(
        await fs.readFile(path.join(this.sessionDir(workspaceId), `${uploadId}.json`), "utf8"),
      ) as UploadSession;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async beginUpload(
    workspaceId: number,
    input: { path: string; sizeBytes: number; contentType?: string; encrypted?: boolean },
  ): Promise<UploadSession> {
    const filePath = normalizeStoragePath(input.path);
    assertFileSize(input.sizeBytes);
    const session: UploadSession = {
      id: randomUUID(),
      path: filePath,
      sizeBytes: input.sizeBytes,
      receivedBytes: 0,
      chunkBytes: MAX_STORAGE_CHUNK_BYTES,
      status: "open",
      contentType: input.contentType ?? "application/octet-stream",
      encrypted: input.encrypted === true,
    };
    await this.writeSession(workspaceId, session);
    const dir = this.sessionDir(workspaceId);
    await fs.writeFile(path.join(dir, `${session.id}.part`), Buffer.alloc(0), { mode: 0o600 });
    return session;
  }

  async appendChunk(workspaceId: number, uploadId: string, chunk: Buffer): Promise<UploadSession> {
    assertChunk(chunk);
    const session = await this.readSession(workspaceId, uploadId);
    if (!session) throw new StorageError("Upload not found", "storage_upload_not_found", 404);
    if (session.status === "complete")
      throw new StorageError("Upload is already complete", "storage_upload_complete", 409);
    if (session.receivedBytes + chunk.byteLength > session.sizeBytes) {
      throw new StorageError("Upload exceeds declared size", "storage_size_mismatch", 400);
    }
    const part = path.join(this.sessionDir(workspaceId), `${uploadId}.part`);
    await fs.appendFile(part, chunk, { mode: 0o600 });
    session.receivedBytes += chunk.byteLength;
    await this.writeSession(workspaceId, session);
    return session;
  }

  async completeUpload(workspaceId: number, uploadId: string): Promise<StoredFile> {
    const session = await this.readSession(workspaceId, uploadId);
    if (!session) throw new StorageError("Upload not found", "storage_upload_not_found", 404);
    if (session.status === "complete")
      throw new StorageError("Upload is already complete", "storage_upload_complete", 409);
    const part = path.join(this.sessionDir(workspaceId), `${uploadId}.part`);
    const bytes = await fs.readFile(part);
    if (bytes.length !== session.sizeBytes) {
      throw new StorageError(
        `Upload has ${bytes.length} of ${session.sizeBytes} bytes`,
        "storage_size_mismatch",
        400,
      );
    }
    const stored = await this.put(workspaceId, session.path, bytes, {
      contentType: session.contentType,
      encrypted: session.encrypted,
    });
    session.status = "complete";
    await this.writeSession(workspaceId, session);
    await fs.rm(part, { force: true });
    return stored;
  }

  async abortUpload(workspaceId: number, uploadId: string): Promise<void> {
    const dir = this.sessionDir(workspaceId);
    await fs.rm(path.join(dir, `${uploadId}.part`), { force: true });
    await fs.rm(path.join(dir, `${uploadId}.json`), { force: true });
  }

  async uploadStatus(workspaceId: number, uploadId: string): Promise<UploadSession | null> {
    return this.readSession(workspaceId, uploadId);
  }
}

/**
 * Chooses the storage port from the runtime profile. Cloud always uses PostgreSQL; local
 * profiles default to the filesystem and may opt into PostgreSQL with PENNY_STORAGE=postgres.
 */
export function createStoragePort(
  options: {
    profile?: "desktop" | "server" | "cloud";
    client?: SqlClient | null;
    env?: EnvLike;
  } = {},
): StoragePort {
  const env = options.env ?? process.env;
  const rawProfile = options.profile ?? env.PENNY_PROFILE?.trim().toLowerCase();
  const profile =
    rawProfile === "desktop" || rawProfile === "server" || rawProfile === "cloud"
      ? rawProfile
      : "server";
  if (profile === "cloud") {
    if (env.PENNY_STORAGE?.trim().toLowerCase() === "local") {
      throw new StorageError(
        "Cloud uses PostgreSQL storage only",
        "storage_unsupported_in_cloud",
        400,
      );
    }
    if (!options.client) {
      throw new StorageError(
        "Cloud storage requires a PostgreSQL client",
        "storage_unsupported_in_cloud",
        503,
      );
    }
    return new PostgresFileStore(options.client);
  }
  const wantsPostgres = env.PENNY_STORAGE?.trim().toLowerCase() === "postgres";
  if (wantsPostgres && options.client) return new PostgresFileStore(options.client);
  return new LocalFileStore();
}
