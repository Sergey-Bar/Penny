import "server-only";

import { getDb } from "@/server/db";
import { writeAudit } from "@/server/audit/audit";
import { isLanEnabled } from "@/server/lib/lan-access";
import { getRemoteAccess } from "@/server/remote-access/config";
import {
  checkRateLimit,
  generateApiToken,
  hashApiToken,
  isLoopbackAddress,
  isValidTokenFormat,
  normalizeTokenScopes,
  tokenHasScope,
  tokenPrefix,
  type ApiTokenScope,
} from "@/lib/api-tokens";

export interface ApiTokenView {
  id: number;
  name: string;
  prefix: string;
  scopes: ApiTokenScope[];
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

interface TokenRow {
  id: number;
  workspaceId: number;
  name: string;
  tokenHash: string;
  tokenPrefix: string;
  scopesJson: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

const rateBuckets = new Map<string, number[]>();

function view(row: TokenRow): ApiTokenView {
  let scopes: ApiTokenScope[] = [];
  try {
    scopes = JSON.parse(row.scopesJson) as ApiTokenScope[];
  } catch {
    scopes = [];
  }
  return {
    id: row.id,
    name: row.name,
    prefix: row.tokenPrefix,
    scopes,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
    revokedAt: row.revokedAt,
  };
}

export function listApiTokens(workspaceId: number): ApiTokenView[] {
  return (
    getDb()
      .prepare(
        `SELECT id, workspace_id AS workspaceId, name, token_hash AS tokenHash,
                token_prefix AS tokenPrefix, scopes_json AS scopesJson,
                created_at AS createdAt, last_used_at AS lastUsedAt, revoked_at AS revokedAt
           FROM api_tokens WHERE workspace_id = ? ORDER BY created_at DESC, id DESC`,
      )
      .all(workspaceId) as TokenRow[]
  ).map(view);
}

export function createApiToken(
  workspaceId: number,
  input: { name: string; scopes?: unknown },
): { id: number; token: string; scopes: ApiTokenScope[]; prefix: string } {
  const name = input.name?.trim().slice(0, 80);
  if (!name) throw new Error("Token name is required");
  const scopes = normalizeTokenScopes(input.scopes);
  if (!scopes) throw new Error("Invalid token scopes");
  const token = generateApiToken();
  const id = getDb()
    .prepare(
      `INSERT INTO api_tokens (workspace_id, name, token_hash, token_prefix, scopes_json)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(workspaceId, name, hashApiToken(token), tokenPrefix(token), JSON.stringify(scopes))
    .lastInsertRowid as number;
  writeAudit({
    workspaceId,
    actor: "user",
    action: "api_token.create",
    entityType: "api_tokens",
    entityId: String(id),
    after: { name, scopes, prefix: tokenPrefix(token) },
  });
  return { id, token, scopes, prefix: tokenPrefix(token) };
}

export function revokeApiToken(workspaceId: number, id: number): boolean {
  const changed = getDb()
    .prepare(
      `UPDATE api_tokens SET revoked_at = datetime('now')
        WHERE id = ? AND workspace_id = ? AND revoked_at IS NULL`,
    )
    .run(id, workspaceId).changes;
  if (changed > 0)
    writeAudit({
      workspaceId,
      actor: "user",
      action: "api_token.revoke",
      entityType: "api_tokens",
      entityId: String(id),
    });
  return changed > 0;
}

export interface VerifiedToken {
  workspaceId: number;
  tokenId: number;
  scopes: ApiTokenScope[];
}

/**
 * Verifies a Bearer token: format, hash, revocation, scope, loopback-only by default and a per-token
 * sliding-window rate limit. There is no write scope, so a token can never mutate data.
 */
export function verifyApiToken(
  token: string,
  requiredScope: ApiTokenScope,
  options: {
    remoteAddress?: string | null;
    allowRemote?: boolean;
    now?: number;
    limit?: number;
  } = {},
): VerifiedToken | null {
  if (!isValidTokenFormat(token)) return null;
  const now = options.now ?? Date.now();
  const remote = options.remoteAddress;
  if (!options.allowRemote) {
    if (remote != null && !isLoopbackAddress(remote)) return null;
    // x-forwarded-for can be forged, so it cannot prove a caller is local while the server is
    // reachable from other devices. Tokens stay off until phone and remote access are off.
    if (isLanEnabled() || getRemoteAccess().mode !== "off") return null;
  }
  const hash = hashApiToken(token);
  const row = getDb()
    .prepare(
      `SELECT id, workspace_id AS workspaceId, scopes_json AS scopesJson, revoked_at AS revokedAt
         FROM api_tokens WHERE token_hash = ?`,
    )
    .get(hash) as
    { id: number; workspaceId: number; scopesJson: string; revokedAt: string | null } | undefined;
  if (!row || row.revokedAt != null) return null;
  let scopes: ApiTokenScope[] = [];
  try {
    scopes = JSON.parse(row.scopesJson) as ApiTokenScope[];
  } catch {
    return null;
  }
  if (!tokenHasScope(scopes, requiredScope)) return null;
  const bucket = rateBuckets.get(hash) ?? [];
  const check = checkRateLimit(bucket, now, options.limit ?? 60, 60_000);
  rateBuckets.set(hash, check.kept);
  if (!check.allowed) return null;
  getDb().prepare("UPDATE api_tokens SET last_used_at = datetime('now') WHERE id = ?").run(row.id);
  return { workspaceId: row.workspaceId, tokenId: row.id, scopes };
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}
