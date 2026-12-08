import "server-only";

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { getDb } from "@/server/db";
import { dataDir } from "@/server/lib/data-dir";
import { getKey } from "@/server/lib/encryption";

export const VAULT_CATEGORIES = [
  "identity",
  "tax",
  "property",
  "insurance",
  "pension",
  "contract",
  "receipt",
  "other",
] as const;
export type VaultCategory = (typeof VAULT_CATEGORIES)[number];

export const MAX_VAULT_FILE = 40 * 1024 * 1024;
export const VAULT_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

export interface VaultDocument {
  id: number;
  name: string;
  category: VaultCategory;
  mime: string;
  size: number;
  sha256: string;
  createdAt: string;
}

interface Row {
  id: number;
  name: string;
  category: VaultCategory;
  mime: string;
  size: number;
  sha256: string;
  created_at: string;
}

const rowOf = (row: Row): VaultDocument => ({
  id: row.id,
  name: row.name,
  category: row.category,
  mime: row.mime,
  size: row.size,
  sha256: row.sha256,
  createdAt: row.created_at,
});

function vaultFolder(workspaceId: number): string {
  return path.join(dataDir(), "vault", String(workspaceId));
}

function fileFor(workspaceId: number, id: number): string {
  return path.join(vaultFolder(workspaceId), `${id}.enc`);
}

interface Envelope {
  v: 1;
  iv: string;
  tag: string;
  data: string;
}

/** AES-256-GCM with the credential key: the database is encrypted too, but files sit on disk. */
function seal(data: Buffer): Envelope {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  return {
    v: 1,
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: encrypted.toString("base64"),
  };
}

function unseal(envelope: Envelope): Buffer {
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getKey(),
    Buffer.from(envelope.iv, "base64"),
    { authTagLength: 16 },
  );
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(envelope.data, "base64")), decipher.final()]);
}

export function listVaultDocuments(workspaceId: number, category?: VaultCategory): VaultDocument[] {
  const rows = getDb()
    .prepare(
      `SELECT id, name, category, mime, size, sha256, created_at
       FROM vault_documents
       WHERE workspace_id = ? AND deleted_at IS NULL ${category ? "AND category = ?" : ""}
       ORDER BY created_at DESC, id DESC`,
    )
    .all(...(category ? [workspaceId, category] : [workspaceId])) as Row[];
  return rows.map(rowOf);
}

export function getVaultDocument(workspaceId: number, id: number): VaultDocument | null {
  const row = getDb()
    .prepare(
      `SELECT id, name, category, mime, size, sha256, created_at
       FROM vault_documents WHERE workspace_id = ? AND id = ? AND deleted_at IS NULL`,
    )
    .get(workspaceId, id) as Row | undefined;
  return row ? rowOf(row) : null;
}

/** Adds one file. A second upload of the same bytes with the same name returns the existing row. */
export function addVaultDocument(
  workspaceId: number,
  file: { name: string; mime: string; data: Buffer },
  category: VaultCategory = "other",
): VaultDocument | null {
  const mime = file.mime.toLowerCase();
  if (!VAULT_MIME[mime]) return null;
  if (file.data.length === 0 || file.data.length > MAX_VAULT_FILE) return null;
  if (!VAULT_CATEGORIES.includes(category)) return null;
  const name = (file.name || "document")
    .replace(/[\u0000-\u001f]/g, "")
    .trim()
    .slice(0, 200);
  if (!name) return null;
  const sha256 = crypto.createHash("sha256").update(file.data).digest("hex");
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT id, name, category, mime, size, sha256, created_at FROM vault_documents
       WHERE workspace_id = ? AND sha256 = ? AND name = ? AND deleted_at IS NULL`,
    )
    .get(workspaceId, sha256, name) as Row | undefined;
  if (existing) return rowOf(existing);

  const inserted = db
    .prepare(
      `INSERT INTO vault_documents (workspace_id, name, category, mime, size, sha256)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(workspaceId, name, category, mime, file.data.length, sha256);
  const id = Number(inserted.lastInsertRowid);
  try {
    const folder = vaultFolder(workspaceId);
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    fs.writeFileSync(fileFor(workspaceId, id), JSON.stringify(seal(file.data)), { mode: 0o600 });
  } catch (error) {
    db.prepare("DELETE FROM vault_documents WHERE id = ?").run(id);
    throw error;
  }
  return getVaultDocument(workspaceId, id);
}

/** Decrypted bytes for a download. The path is derived from the row id, never from the file name. */
export function readVaultFile(workspaceId: number, id: number): Buffer | null {
  if (!getVaultDocument(workspaceId, id)) return null;
  const file = fileFor(workspaceId, id);
  try {
    return unseal(JSON.parse(fs.readFileSync(file, "utf8")) as Envelope);
  } catch {
    return null;
  }
}

export function deleteVaultDocument(workspaceId: number, id: number): boolean {
  const changed = getDb()
    .prepare(
      "UPDATE vault_documents SET deleted_at = datetime('now') WHERE workspace_id = ? AND id = ? AND deleted_at IS NULL",
    )
    .run(workspaceId, id).changes;
  if (!changed) return false;
  fs.rmSync(fileFor(workspaceId, id), { force: true });
  return true;
}
