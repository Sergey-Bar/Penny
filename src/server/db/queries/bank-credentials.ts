import "server-only";

import { randomUUID } from "node:crypto";
import { getDb } from "../index";
import { encrypt, decrypt } from "../../lib/encryption";
import { getWorkspaceSetting } from "./settings";
import { parseHousehold } from "@/lib/household";
import { BANK_PROVIDERS } from "@/lib/types";

/** Display name only. Must not store secrets (passwords, tokens, keys). */
const BANK_CREDENTIAL_LABEL_MAX_LENGTH = 128;

export type CredentialVisibility = "private" | "shared";

interface SaveOptions {
  requiresManualTwoFactor?: boolean;
  /** The household member who owns this credential; null keeps it workspace-owned. */
  ownerProfileId?: string | null;
  /** Explicit share: 'shared' (all members) or 'private' (owner and admins only). */
  visibility?: CredentialVisibility;
}

function normalizeVisibility(value: unknown): CredentialVisibility {
  return value === "private" ? "private" : "shared";
}

function householdMemberIds(workspaceId: number): string[] {
  const raw = getWorkspaceSetting(workspaceId, "household");
  if (!raw) return [];
  try {
    return parseHousehold(JSON.parse(raw)).members.map((member) => member.id);
  } catch {
    return [];
  }
}

/** An owner must be a current household member; anything else is stored as workspace-owned. */
function normalizeOwner(workspaceId: number, owner: string | null | undefined): string | null {
  if (!owner || !owner.trim()) return null;
  return householdMemberIds(workspaceId).includes(owner) ? owner : null;
}

export interface BankCredentialMeta {
  id: number;
  provider: string;
  label: string;
  createdAt: string;
  updatedAt: string;
  requiresManualTwoFactor: boolean;
  hasTwoFactorToken: boolean;
  consentedAt: string | null;
  consentedBy: string | null;
  ownerProfileId: string | null;
  visibility: CredentialVisibility;
}

interface ListRow {
  id: number;
  provider: string;
  label: string;
  createdAt: string;
  updatedAt: string;
  requires_manual_two_factor: number;
  consented_at: string | null;
  consented_by: string | null;
  credential_owner_profile_id: string | null;
  credential_visibility: string;
}

function providerDisplayName(provider: string): string {
  return BANK_PROVIDERS.find((b) => b.id === provider)?.name ?? provider;
}

function normalizeLabel(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) {
    throw new Error("Label is required");
  }
  if (trimmed.length > BANK_CREDENTIAL_LABEL_MAX_LENGTH) {
    throw new Error(`Label must be ${BANK_CREDENTIAL_LABEL_MAX_LENGTH} characters or fewer`);
  }
  return trimmed;
}

export function defaultLabelForProvider(workspaceId: number, provider: string): string {
  const base = providerDisplayName(provider);
  const rows = getDb()
    .prepare(
      `SELECT label FROM bank_credentials
       WHERE workspace_id = ? AND provider = ?`,
    )
    .all(workspaceId, provider) as { label: string }[];

  if (rows.length === 0) return base;

  const used = new Set(rows.map((r) => r.label));
  if (!used.has(base)) return base;

  let n = 2;
  while (used.has(`${base} (${n})`)) n++;
  return `${base} (${n})`;
}

export function getBankCredentialMeta(
  workspaceId: number,
  credentialId: number,
): BankCredentialMeta | null {
  const row = getDb()
    .prepare(
      `SELECT id, provider, label, created_at as createdAt, updated_at as updatedAt,
              requires_manual_two_factor, consented_at, consented_by,
              credential_owner_profile_id, credential_visibility
       FROM bank_credentials
       WHERE workspace_id = ? AND id = ?`,
    )
    .get(workspaceId, credentialId) as ListRow | undefined;

  if (!row) return null;

  let hasToken = false;
  try {
    const creds = getBankCredentials(workspaceId, credentialId);
    hasToken = Boolean(creds?.otpLongTermToken);
  } catch {
    hasToken = false;
  }

  return {
    id: row.id,
    provider: row.provider,
    label: row.label,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    requiresManualTwoFactor: Boolean(row.requires_manual_two_factor),
    hasTwoFactorToken: hasToken,
    consentedAt: row.consented_at,
    consentedBy: row.consented_by,
    ownerProfileId: row.credential_owner_profile_id,
    visibility: normalizeVisibility(row.credential_visibility),
  };
}

export function saveBankCredentials(
  workspaceId: number,
  provider: string,
  credentials: Record<string, string>,
  options: SaveOptions & { credentialId?: number; label?: string } = {},
): number {
  const { encrypted, iv, authTag } = encrypt(JSON.stringify(credentials));
  const requiresFlag =
    options.requiresManualTwoFactor === undefined ? null : options.requiresManualTwoFactor ? 1 : 0;

  const db = getDb();

  if (options.credentialId != null) {
    const rawLabel =
      options.label?.trim() ||
      getBankCredentialMeta(workspaceId, options.credentialId)?.label ||
      "";
    const label = normalizeLabel(rawLabel);
    if (requiresFlag === null) {
      db.prepare(
        `UPDATE bank_credentials SET
           credentials_encrypted = ?, iv = ?, auth_tag = ?, label = ?,
           updated_at = datetime('now')
         WHERE workspace_id = ? AND id = ?`,
      ).run(encrypted, iv, authTag, label, workspaceId, options.credentialId);
    } else {
      db.prepare(
        `UPDATE bank_credentials SET
           credentials_encrypted = ?, iv = ?, auth_tag = ?, label = ?,
           requires_manual_two_factor = ?, updated_at = datetime('now')
         WHERE workspace_id = ? AND id = ?`,
      ).run(encrypted, iv, authTag, label, requiresFlag, workspaceId, options.credentialId);
    }
    if (options.visibility !== undefined || options.ownerProfileId !== undefined) {
      setCredentialShare(workspaceId, options.credentialId, {
        visibility: options.visibility,
        ownerProfileId: options.ownerProfileId,
      });
    }
    return options.credentialId;
  }

  const label = normalizeLabel(
    options.label?.trim() || defaultLabelForProvider(workspaceId, provider),
  );
  const ownerProfileId = normalizeOwner(workspaceId, options.ownerProfileId);
  const visibility = normalizeVisibility(
    options.visibility ?? (ownerProfileId ? "private" : "shared"),
  );

  if (requiresFlag === null) {
    const result = db
      .prepare(
        `INSERT INTO bank_credentials (
           workspace_id, provider, label, credentials_encrypted, iv, auth_tag, updated_at,
           consented_at, consented_by, credential_owner_profile_id, credential_visibility
         ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), 'household', ?, ?)`,
      )
      .run(workspaceId, provider, label, encrypted, iv, authTag, ownerProfileId, visibility);
    return Number(result.lastInsertRowid);
  }

  const result = db
    .prepare(
      `INSERT INTO bank_credentials (
         workspace_id, provider, label, credentials_encrypted, iv, auth_tag,
         requires_manual_two_factor, updated_at, consented_at, consented_by,
         credential_owner_profile_id, credential_visibility
       ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), 'household', ?, ?)`,
    )
    .run(
      workspaceId,
      provider,
      label,
      encrypted,
      iv,
      authTag,
      requiresFlag,
      ownerProfileId,
      visibility,
    );
  return Number(result.lastInsertRowid);
}

export function setCredentialShare(
  workspaceId: number,
  credentialId: number,
  share: { visibility?: CredentialVisibility; ownerProfileId?: string | null },
): void {
  const current = getBankCredentialMeta(workspaceId, credentialId);
  if (!current) return;
  const visibility =
    share.visibility !== undefined ? normalizeVisibility(share.visibility) : current.visibility;
  const owner =
    share.ownerProfileId !== undefined
      ? normalizeOwner(workspaceId, share.ownerProfileId)
      : current.ownerProfileId;
  if (
    current.provider === "hapoalim" &&
    (owner !== current.ownerProfileId || visibility !== current.visibility)
  )
    setHapoalimDevice(workspaceId, credentialId, false);
  getDb()
    .prepare(
      `UPDATE bank_credentials SET credential_visibility = ?, credential_owner_profile_id = ?,
         updated_at = datetime('now')
       WHERE workspace_id = ? AND id = ?`,
    )
    .run(visibility, owner, workspaceId, credentialId);
}

export function getBankCredentials(
  workspaceId: number,
  credentialId: number,
): Record<string, string> | null {
  const row = getDb()
    .prepare(
      `SELECT credentials_encrypted, iv, auth_tag
       FROM bank_credentials WHERE workspace_id = ? AND id = ?`,
    )
    .get(workspaceId, credentialId) as
    { credentials_encrypted: Buffer; iv: Buffer; auth_tag: Buffer } | undefined;

  if (!row) return null;

  const json = decrypt({
    encrypted: row.credentials_encrypted,
    iv: row.iv,
    authTag: row.auth_tag,
  });

  return JSON.parse(json);
}

export function getRequiresManualTwoFactor(workspaceId: number, credentialId: number): boolean {
  const row = getDb()
    .prepare(
      `SELECT requires_manual_two_factor FROM bank_credentials
       WHERE workspace_id = ? AND id = ?`,
    )
    .get(workspaceId, credentialId) as { requires_manual_two_factor: number } | undefined;
  return Boolean(row?.requires_manual_two_factor);
}

export function setRequiresManualTwoFactor(
  workspaceId: number,
  credentialId: number,
  value: boolean,
): void {
  getDb()
    .prepare(
      `UPDATE bank_credentials SET requires_manual_two_factor = ?, updated_at = datetime('now')
       WHERE workspace_id = ? AND id = ?`,
    )
    .run(value ? 1 : 0, workspaceId, credentialId);
}

// Previous manual-only grants never authorize unattended sync.
export function setHapoalimSchedule(workspaceId: number, id: number, enabled: boolean) {
  return getDb().transaction(() => {
    const meta = getBankCredentialMeta(workspaceId, id);
    if (meta?.provider !== "hapoalim" || !meta.requiresManualTwoFactor) return false;
    const creds = getBankCredentials(workspaceId, id);
    if (!creds?.hapoalimDeviceTokenGrant) return false;
    creds.hapoalimDeviceTokenGrant = (enabled ? "scheduled:" : "") + randomUUID();
    saveBankCredentials(workspaceId, "hapoalim", creds, { credentialId: id });
    return true;
  })();
}

// Both the per-enrollment revision and the opaque state live inside Penny's
// encrypted credentials. Rotating the revision also invalidates in-flight writes.
export function setHapoalimDevice(
  workspaceId: number,
  credentialId: number,
  enabled: boolean,
  replacement?: { revision: string; token: string | null },
): boolean {
  return getDb().transaction(() => {
    const meta = getBankCredentialMeta(workspaceId, credentialId);
    if (meta?.provider !== "hapoalim" || (enabled && !meta.requiresManualTwoFactor)) return false;
    const creds = getBankCredentials(workspaceId, credentialId);
    if (!creds) return false;
    if (
      replacement &&
      (!enabled || !replacement.revision || creds.hapoalimDeviceTokenGrant !== replacement.revision)
    )
      return false;
    if (!replacement && enabled && creds.hapoalimDeviceTokenGrant) return true;
    delete creds.otpLongTermToken;
    delete creds.hapoalimDeviceTokenGrant;
    if (enabled)
      creds.hapoalimDeviceTokenGrant =
        (replacement?.revision.startsWith("scheduled:") ? "scheduled:" : "") + randomUUID();
    // A challenge clears only the stale token. Keep opt-in for the next manual login.
    if (replacement?.token) creds.otpLongTermToken = replacement.token;
    saveBankCredentials(workspaceId, "hapoalim", creds, { credentialId });
    return true;
  })();
}

export function updateCredentialField(
  workspaceId: number,
  credentialId: number,
  key: string,
  value: string | null,
): void {
  const meta = getBankCredentialMeta(workspaceId, credentialId);
  if (!meta) return;
  const existing = getBankCredentials(workspaceId, credentialId);
  if (!existing) return;
  const next = { ...existing };
  if (value === null) {
    delete next[key];
  } else {
    next[key] = value;
  }
  saveBankCredentials(workspaceId, meta.provider, next, { credentialId });
}

export function hasBankCredentials(workspaceId: number): boolean {
  const row = getDb()
    .prepare("SELECT COUNT(*) as count FROM bank_credentials WHERE workspace_id = ?")
    .get(workspaceId) as { count: number };
  return row.count > 0;
}

export function deleteBankCredentials(workspaceId: number, credentialId: number): void {
  getDb()
    .prepare("DELETE FROM bank_credentials WHERE workspace_id = ? AND id = ?")
    .run(workspaceId, credentialId);
}

export function listBankCredentials(workspaceId: number): BankCredentialMeta[] {
  const rows = getDb()
    .prepare(
      `SELECT id, provider, label, created_at as createdAt, updated_at as updatedAt,
              requires_manual_two_factor, consented_at, consented_by,
              credential_owner_profile_id, credential_visibility
       FROM bank_credentials WHERE workspace_id = ? ORDER BY provider, label`,
    )
    .all(workspaceId) as ListRow[];

  return rows.map((r) => {
    let hasToken = false;
    try {
      const creds = getBankCredentials(workspaceId, r.id);
      hasToken = Boolean(creds?.otpLongTermToken);
    } catch {
      hasToken = false;
    }
    return {
      id: r.id,
      provider: r.provider,
      label: r.label,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      consentedAt: r.consented_at,
      consentedBy: r.consented_by,
      ownerProfileId: r.credential_owner_profile_id,
      visibility: normalizeVisibility(r.credential_visibility),
      requiresManualTwoFactor: Boolean(r.requires_manual_two_factor),
      hasTwoFactorToken: hasToken,
    };
  });
}
