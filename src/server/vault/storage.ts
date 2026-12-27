import "server-only";

import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  deleteVaultDocumentRow,
  expiringVaultDocuments as expiringVaultDocumentsRepo,
  findVaultDocumentByHash,
  getVaultDocument as getVaultDocumentRepo,
  insertVaultDocument,
  listVaultDocuments as listVaultDocumentsRepo,
  softDeleteVaultDocument,
  updateVaultDocumentMetadata,
  type VaultDocumentRow,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import { dataDir } from "@/server/lib/data-dir";
import { getKey } from "@/server/lib/encryption";
import { isCalendarDate } from "@/lib/dates";

export const VAULT_CATEGORIES = [
  "identity",
  "tax",
  "property",
  "insurance",
  "pension",
  "contract",
  "receipt",
  "estate",
  "legacy",
  "care",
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
  expiresAt: string | null;
  tags: string[];
  owner: string | null;
  linkedType: VaultLinkType | null;
  linkedId: number | null;
}

export type VaultLinkType = "account" | "policy" | "property" | "person";

const documentOf = (row: VaultDocumentRow): VaultDocument => ({
  id: row.id,
  name: row.name,
  category: row.category as VaultCategory,
  mime: row.mime,
  size: row.size,
  sha256: row.sha256,
  createdAt: row.createdAt,
  expiresAt: row.expiresAt,
  tags: row.tags,
  owner: row.owner,
  linkedType: row.linkedType as VaultLinkType | null,
  linkedId: row.linkedId,
});

export interface VaultMetadata {
  expiresAt?: string | null;
  tags?: string[];
  owner?: string | null;
  linkedType?: VaultLinkType | null;
  linkedId?: number | null;
}

/** Only a plain date is accepted; tags are short labels, never a second free-text document. */
function cleanMetadata(meta: VaultMetadata): {
  expiresAt: string | null;
  tags: string[];
  owner: string | null;
  linkedType: VaultLinkType | null;
  linkedId: number | null;
} {
  const expiresAt =
    typeof meta.expiresAt === "string" && isCalendarDate(meta.expiresAt) ? meta.expiresAt : null;
  const tags = (meta.tags ?? [])
    .filter((tag): tag is string => typeof tag === "string")
    .map((tag) => tag.trim().slice(0, 24))
    .filter(Boolean)
    .slice(0, 10);
  const owner =
    typeof meta.owner === "string" && meta.owner.trim() ? meta.owner.trim().slice(0, 80) : null;
  const linkedType =
    meta.linkedType === "account" ||
    meta.linkedType === "policy" ||
    meta.linkedType === "property" ||
    meta.linkedType === "person"
      ? meta.linkedType
      : null;
  const linkedId =
    linkedType && Number.isSafeInteger(meta.linkedId) && (meta.linkedId ?? 0) > 0
      ? Number(meta.linkedId)
      : null;
  return { expiresAt, tags, owner, linkedType, linkedId };
}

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

export async function listVaultDocuments(
  workspaceId: number,
  category?: VaultCategory,
): Promise<VaultDocument[]> {
  const rows = await listVaultDocumentsRepo(requireV3Database(), String(workspaceId), category);
  return rows.map(documentOf);
}

export async function getVaultDocument(
  workspaceId: number,
  id: number,
): Promise<VaultDocument | null> {
  const row = await getVaultDocumentRepo(requireV3Database(), String(workspaceId), id);
  return row ? documentOf(row) : null;
}

/** Documents whose date is within the next `days` days; used for the vault reminder. */
export async function expiringVaultDocuments(
  workspaceId: number,
  days = 60,
): Promise<VaultDocument[]> {
  const rows = await expiringVaultDocumentsRepo(requireV3Database(), String(workspaceId), days);
  return rows.map(documentOf);
}

/** Adds one file. A second upload of the same bytes with the same name returns the existing row. */
export async function addVaultDocument(
  workspaceId: number,
  file: { name: string; mime: string; data: Buffer },
  category: VaultCategory = "other",
  meta: VaultMetadata = {},
): Promise<VaultDocument | null> {
  const mime = file.mime.toLowerCase();
  if (!VAULT_MIME[mime]) return null;
  if (file.data.length === 0 || file.data.length > MAX_VAULT_FILE) return null;
  if (!VAULT_CATEGORIES.includes(category)) return null;
  const name = (file.name || "document")
    .replace(/[\u0000-\u001f]/g, "")
    .trim()
    .slice(0, 200);
  if (!name) return null;
  const metadata = cleanMetadata(meta);
  const sha256 = crypto.createHash("sha256").update(file.data).digest("hex");
  const client = requireV3Database();
  const existing = await findVaultDocumentByHash(client, String(workspaceId), sha256, name);
  if (existing) {
    const updated = await updateVaultDocumentMetadata(
      client,
      String(workspaceId),
      existing.id,
      metadata,
    );
    return updated ? documentOf(updated) : null;
  }

  const inserted = await insertVaultDocument(client, String(workspaceId), {
    name,
    category,
    mime,
    size: file.data.length,
    sha256,
    ...metadata,
  });
  if (!inserted) return null;
  const id = inserted.id;
  try {
    const folder = vaultFolder(workspaceId);
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    fs.writeFileSync(fileFor(workspaceId, id), JSON.stringify(seal(file.data)), { mode: 0o600 });
  } catch (error) {
    await deleteVaultDocumentRow(client, String(workspaceId), id);
    throw error;
  }
  return documentOf(inserted);
}

/** Decrypted bytes for a download. The path is derived from the row id, never from the file name. */
export async function readVaultFile(workspaceId: number, id: number): Promise<Buffer | null> {
  if (!(await getVaultDocument(workspaceId, id))) return null;
  const file = fileFor(workspaceId, id);
  try {
    return unseal(JSON.parse(fs.readFileSync(file, "utf8")) as Envelope);
  } catch {
    return null;
  }
}

export async function deleteVaultDocument(workspaceId: number, id: number): Promise<boolean> {
  const changed = await softDeleteVaultDocument(requireV3Database(), String(workspaceId), id);
  if (!changed) return false;
  fs.rmSync(fileFor(workspaceId, id), { force: true });
  return true;
}
