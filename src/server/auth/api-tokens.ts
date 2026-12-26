import "server-only";

import { requireV3Database, v3OwnerDatabase } from "@/server/v3/db";
import { withWorkspace } from "@penny/db";
import { writeAudit } from "@/server/audit/audit";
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
  id: string;
  workspace_id: string;
  name: string;
  token_prefix: string;
  scopes_json: unknown;
  created_at: Date | string;
  last_used_at: Date | string | null;
  revoked_at: Date | string | null;
}

const rateBuckets = new Map<string, number[]>();
const iso = (value: Date | string | null): string | null =>
  value == null ? null : value instanceof Date ? value.toISOString() : String(value);

function parseScopes(raw: unknown): ApiTokenScope[] {
  if (Array.isArray(raw)) return raw as ApiTokenScope[];
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as ApiTokenScope[];
    } catch {
      return [];
    }
  }
  return [];
}

function view(row: TokenRow): ApiTokenView {
  return {
    id: Number(row.id),
    name: row.name,
    prefix: row.token_prefix,
    scopes: parseScopes(row.scopes_json),
    createdAt: iso(row.created_at)!,
    lastUsedAt: iso(row.last_used_at),
    revokedAt: iso(row.revoked_at),
  };
}

export async function listApiTokens(workspaceId: number): Promise<ApiTokenView[]> {
  const rows = await withWorkspace(requireV3Database(), String(workspaceId), (tx) =>
    tx.all<TokenRow>(
      `SELECT id::text AS id, workspace_id::text AS workspace_id, name, token_prefix,
              scopes_json, created_at, last_used_at, revoked_at
         FROM api_tokens WHERE workspace_id = $1 ORDER BY created_at DESC, id DESC`,
      [String(workspaceId)],
    ),
  );
  return rows.map(view);
}

export async function createApiToken(
  workspaceId: number,
  input: { name: string; scopes?: unknown },
): Promise<{ id: number; token: string; scopes: ApiTokenScope[]; prefix: string }> {
  const name = input.name?.trim().slice(0, 80);
  if (!name) throw new Error("Token name is required");
  const scopes = normalizeTokenScopes(input.scopes);
  if (!scopes) throw new Error("Invalid token scopes");
  const token = generateApiToken();
  const row = await withWorkspace(requireV3Database(), String(workspaceId), (tx) =>
    tx.get<{ id: string }>(
      `INSERT INTO api_tokens (workspace_id, name, token_hash, token_prefix, scopes_json)
       VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING id::text AS id`,
      [String(workspaceId), name, hashApiToken(token), tokenPrefix(token), JSON.stringify(scopes)],
    ),
  );
  const id = Number(row!.id);
  await writeAudit({
    workspaceId,
    actor: "user",
    action: "api_token.create",
    entityType: "api_tokens",
    entityId: String(id),
    after: { name, scopes, prefix: tokenPrefix(token) },
  });
  return { id, token, scopes, prefix: tokenPrefix(token) };
}

export async function revokeApiToken(workspaceId: number, id: number): Promise<boolean> {
  const changed = await withWorkspace(requireV3Database(), String(workspaceId), async (tx) => {
    const result = await tx.query(
      `UPDATE api_tokens SET revoked_at = now()
        WHERE id = $1 AND workspace_id = $2 AND revoked_at IS NULL`,
      [String(id), String(workspaceId)],
    );
    return result.rowCount ?? 0;
  });
  if (changed > 0)
    await writeAudit({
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
export async function verifyApiToken(
  token: string,
  requiredScope: ApiTokenScope,
  options: {
    remoteAddress?: string | null;
    allowRemote?: boolean;
    now?: number;
    limit?: number;
  } = {},
): Promise<VerifiedToken | null> {
  if (!isValidTokenFormat(token)) return null;
  const now = options.now ?? Date.now();
  const remote = options.remoteAddress;
  if (remote != null && !options.allowRemote && !isLoopbackAddress(remote)) return null;
  const hash = hashApiToken(token);
  // Verification happens before the workspace is known, so the unique hash lookup uses the owner
  // runtime client (same reason device tokens keep a lookup that is not workspace-scoped).
  const lookup = v3OwnerDatabase() ?? requireV3Database();
  const row = await lookup.get<{
    id: string;
    workspace_id: string;
    scopes_json: unknown;
    revoked_at: Date | string | null;
  }>(
    `SELECT id::text AS id, workspace_id::text AS workspace_id, scopes_json, revoked_at
       FROM api_tokens WHERE token_hash = $1`,
    [hash],
  );
  if (!row || row.revoked_at != null) return null;
  const scopes = parseScopes(row.scopes_json);
  if (!tokenHasScope(scopes, requiredScope)) return null;
  const bucket = rateBuckets.get(hash) ?? [];
  const check = checkRateLimit(bucket, now, options.limit ?? 60, 60_000);
  rateBuckets.set(hash, check.kept);
  if (!check.allowed) return null;
  await lookup.query("UPDATE api_tokens SET last_used_at = now() WHERE id = $1", [row.id]);
  return { workspaceId: Number(row.workspace_id), tokenId: Number(row.id), scopes };
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}
