import crypto from "node:crypto";
import {
  COMPANION_SCOPE,
  companionPairSignaturePayload,
  companionRefreshSignaturePayload,
} from "@penny/contracts";
import { DomainError } from "../runtime/errors";
import { withWorkspaceTransaction } from "../runtime/transaction";
import type { SqlClient } from "../runtime/types";

export const ACCESS_TOKEN_PREFIX = "pna_";
export const REFRESH_TOKEN_PREFIX = "pnr_";
export const ACCESS_TOKEN_PATTERN = /^pna_[A-Za-z0-9_-]{43}$/;
export const REFRESH_TOKEN_PATTERN = /^pnr_[A-Za-z0-9_-]{43}$/;
export const DEFAULT_ACCESS_TTL_SECONDS = 15 * 60;
export const DEFAULT_REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60;
export const DEFAULT_CHALLENGE_TTL_SECONDS = 5 * 60;
export const DEFAULT_CLOCK_SKEW_SECONDS = 5 * 60;
export const NONCE_TTL_SECONDS = 10 * 60;

/** Canonical method/path+query used by the signature: sorted query parameters, no fragment. */
export function canonicalRequestPath(input: string): string {
  const raw = String(input ?? "").trim();
  if (!raw.startsWith("/") || raw.startsWith("//") || /^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    throw new DomainError("Request path must be a relative path", "bad_request", 400);
  }
  const hashIndex = raw.indexOf("#");
  const withoutFragment = hashIndex >= 0 ? raw.slice(0, hashIndex) : raw;
  const queryIndex = withoutFragment.indexOf("?");
  const pathname = queryIndex >= 0 ? withoutFragment.slice(0, queryIndex) : withoutFragment;
  const query = queryIndex >= 0 ? withoutFragment.slice(queryIndex + 1) : "";
  if (pathname.includes("..") || pathname.includes("\\")) {
    throw new DomainError("Request path is not canonical", "bad_request", 400);
  }
  if (!query) return pathname;
  const params = new URLSearchParams(query);
  const pairs = [...params.entries()].sort(([ak, av], [bk, bv]) =>
    ak === bk ? av.localeCompare(bv) : ak.localeCompare(bk),
  );
  const sorted = new URLSearchParams();
  for (const [key, value] of pairs) sorted.append(key, value);
  const serialized = sorted.toString();
  return serialized ? `${pathname}?${serialized}` : pathname;
}

export function newDeviceToken(prefix: string): string {
  return `${prefix}${crypto.randomBytes(32).toString("base64url")}`;
}

export function hashDeviceSecret(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

/** Wraps a raw 32-byte Ed25519 public key in its SPKI DER envelope for node:crypto. */
function ed25519PublicKey(raw: Buffer): crypto.KeyObject {
  return crypto.createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, raw]),
    format: "der",
    type: "spki",
  });
}

export function deviceSignaturePayload(
  method: string,
  path: string,
  bodyHash: string,
  timestamp: string,
  nonce?: string,
): string {
  const base = `${method.toUpperCase()}\n${path}\n${bodyHash}\n${timestamp}`;
  return nonce === undefined ? base : `${base}\n${nonce}`;
}

export interface PairingChallenge {
  challengeId: string;
  challenge: string;
  expiresAt: string;
  code?: string;
  kind?: "sync" | "companion";
}

function normalizePairingCode(code: string): string {
  const digits = String(code ?? "").replace(/\D/g, "");
  if (!/^\d{6}$/.test(digits)) {
    throw new DomainError("Pairing code must be six digits", "bad_request", 400);
  }
  return digits;
}

/** Hashes the short verification code bound to its challenge so the code is never stored raw. */
export function pairingCodeHash(challenge: string, code: string): string {
  return crypto
    .createHash("sha256")
    .update(`penny-pair:${challenge}:${normalizePairingCode(code)}`)
    .digest("hex");
}

/** Hash of the one-time pairing challenge; the lookup table stores this, never the challenge. */
export function pairingChallengeHash(challenge: string): string {
  return crypto.createHash("sha256").update(challenge).digest("hex");
}

/** Resolves the workspace for a pairing challenge before a workspace transaction exists. */
export async function resolvePairingChallenge(
  client: SqlClient,
  challenge: string,
): Promise<{
  workspaceId: string;
  kind: "sync" | "companion";
  codeHash: string | null;
  expiresAt: Date | string;
  usedAt: Date | string | null;
} | null> {
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(challenge)) return null;
  const row = await client.get<{
    workspace_id: string;
    kind: "sync" | "companion";
    code_hash: string | null;
    expires_at: Date | string;
    used_at: Date | string | null;
  }>(
    `SELECT workspace_id::text AS workspace_id, kind, code_hash, expires_at, used_at
       FROM device_pairing_lookup WHERE challenge_hash = $1`,
    [pairingChallengeHash(challenge)],
  );
  if (!row) return null;
  return {
    workspaceId: row.workspace_id,
    kind: row.kind,
    codeHash: row.code_hash,
    expiresAt: row.expires_at,
    usedAt: row.used_at,
  };
}

/** Creates a one-time pairing challenge inside the caller's workspace transaction. */
export async function createPairingChallenge(
  tx: SqlClient,
  workspaceId: string | number | bigint,
  ttlSeconds = DEFAULT_CHALLENGE_TTL_SECONDS,
  options: { kind?: "sync" | "companion"; code?: string } = {},
): Promise<PairingChallenge> {
  const challenge = crypto.randomBytes(32).toString("base64url");
  const kind = options.kind ?? "sync";
  const code =
    kind === "companion"
      ? normalizePairingCode(
          options.code ?? String(crypto.randomInt(0, 1_000_000)).padStart(6, "0"),
        )
      : null;
  const row = await tx.get<{ id: string; expires_at: Date | string }>(
    `INSERT INTO device_pairing_challenges (workspace_id, challenge, expires_at, code_hash, kind)
     VALUES ($1, $2, now() + ($3 * interval '1 second'), $4, $5)
     RETURNING id::text AS id, expires_at`,
    [
      String(workspaceId),
      challenge,
      ttlSeconds,
      code ? pairingCodeHash(challenge, code) : null,
      kind,
    ],
  );
  if (!row) throw new DomainError("Unable to start device pairing", "internal", 500);
  await tx.query(
    `INSERT INTO device_pairing_lookup
       (challenge_hash, workspace_id, kind, code_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5::timestamptz)
     ON CONFLICT (challenge_hash) DO UPDATE SET used_at = NULL`,
    [
      pairingChallengeHash(challenge),
      String(workspaceId),
      kind,
      code ? pairingCodeHash(challenge, code) : null,
      row.expires_at instanceof Date ? row.expires_at.toISOString() : String(row.expires_at),
    ],
  );
  return {
    challengeId: row.id,
    challenge,
    expiresAt:
      row.expires_at instanceof Date ? row.expires_at.toISOString() : String(row.expires_at),
    ...(code ? { code } : {}),
    kind,
  };
}

export interface CompletePairingInput {
  workspaceId: string | number | bigint;
  challenge: string;
  code?: string;
  name: string;
  platform: "ios" | "android" | "desktop" | "web";
  publicKey: string | Buffer;
  keyId: string;
  signature: string | Buffer;
  scopes?: string[];
  accessTtlSeconds?: number;
  refreshTtlSeconds?: number;
}

export interface DeviceTokenPair {
  deviceId: string;
  familyId: string;
  accessToken: string;
  accessExpiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
}

/**
 * Completes pairing: consumes the one-time challenge, verifies the Ed25519 signature over the
 * challenge with the device key, registers the device and issues a short-lived access token plus a
 * rotating refresh token. Only token hashes are stored.
 */
export async function completeDevicePairing(
  tx: SqlClient,
  input: CompletePairingInput,
): Promise<DeviceTokenPair> {
  const publicKey = Buffer.isBuffer(input.publicKey)
    ? input.publicKey
    : Buffer.from(input.publicKey, "base64");
  const signature = Buffer.isBuffer(input.signature)
    ? input.signature
    : Buffer.from(input.signature, "base64");
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(input.challenge)) {
    throw new DomainError("Invalid pairing challenge", "bad_request", 400);
  }
  if (!/^[A-Za-z0-9_.:-]{1,100}$/.test(input.keyId)) {
    throw new DomainError("Invalid device key id", "bad_request", 400);
  }
  if (publicKey.length !== 32) {
    throw new DomainError("Device public key must be 32-byte Ed25519", "bad_request", 400);
  }

  const pending = await tx.get<{
    id: string;
    kind: string;
    code_hash: string | null;
  }>(
    `SELECT id::text AS id, kind, code_hash
       FROM device_pairing_challenges
      WHERE workspace_id = $1 AND challenge = $2 AND used_at IS NULL AND expires_at > now()`,
    [String(input.workspaceId), input.challenge],
  );
  if (!pending) {
    throw new DomainError(
      "The pairing challenge is invalid, expired or already used",
      "unauthorized",
      401,
    );
  }
  const companion = pending.kind === "companion";
  let signedPayload = input.challenge;
  if (companion) {
    if (!pending.code_hash || !input.code) {
      throw new DomainError("A pairing code is required", "bad_request", 400);
    }
    const normalized = normalizePairingCode(input.code);
    const expected = Buffer.from(pairingCodeHash(input.challenge, normalized), "hex");
    const actual = Buffer.from(pending.code_hash, "hex");
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      throw new DomainError("The pairing code is incorrect", "unauthorized", 401);
    }
    signedPayload = companionPairSignaturePayload(input.challenge, normalized);
  }
  let verified = false;
  try {
    verified = crypto.verify(
      null,
      Buffer.from(signedPayload, "utf8"),
      ed25519PublicKey(publicKey),
      signature,
    );
  } catch {
    verified = false;
  }
  if (!verified) throw new DomainError("Invalid device signature", "unauthorized", 401);

  const consumed = await tx.get<{ id: string }>(
    `UPDATE device_pairing_challenges
        SET used_at = now()
      WHERE workspace_id = $1 AND id = $2 AND used_at IS NULL
     RETURNING id::text AS id`,
    [String(input.workspaceId), pending.id],
  );
  if (!consumed) {
    throw new DomainError(
      "The pairing challenge is invalid, expired or already used",
      "unauthorized",
      401,
    );
  }
  await tx.query(
    `UPDATE device_pairing_lookup SET used_at = now()
      WHERE challenge_hash = $1 AND used_at IS NULL`,
    [pairingChallengeHash(input.challenge)],
  );

  if (companion) {
    if (input.platform !== "ios" && input.platform !== "android") {
      throw new DomainError("Companion devices must be iOS or Android", "bad_request", 400);
    }
    if (input.scopes && input.scopes.some((scope) => scope !== COMPANION_SCOPE)) {
      throw new DomainError("Companion devices only receive companion:read", "forbidden", 403);
    }
  }

  const deviceId = crypto.randomUUID();
  const familyId = crypto.randomUUID();
  const scopes = companion ? [COMPANION_SCOPE] : (input.scopes ?? ["sync:read", "sync:write"]);
  await tx.query(
    `INSERT INTO devices (id, workspace_id, name, platform, public_key, key_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      deviceId,
      String(input.workspaceId),
      input.name.slice(0, 100),
      input.platform,
      publicKey,
      input.keyId,
    ],
  );
  const pair = await issueTokenPair(tx, {
    workspaceId: String(input.workspaceId),
    deviceId,
    familyId,
    scopes,
    publicKey,
    keyId: input.keyId,
    accessTtlSeconds: input.accessTtlSeconds ?? DEFAULT_ACCESS_TTL_SECONDS,
    refreshTtlSeconds: input.refreshTtlSeconds ?? DEFAULT_REFRESH_TTL_SECONDS,
  });
  await tx.query(
    `INSERT INTO access_audit (user_id, action, workspace_id)
     VALUES (NULL, 'device-paired', $1)`,
    [String(input.workspaceId)],
  );
  return { deviceId, familyId, ...pair };
}

async function issueTokenPair(
  tx: SqlClient,
  input: {
    workspaceId: string;
    deviceId: string;
    familyId: string;
    scopes: string[];
    publicKey: Buffer;
    keyId: string;
    accessTtlSeconds: number;
    refreshTtlSeconds: number;
  },
): Promise<{
  accessToken: string;
  accessExpiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
}> {
  const accessToken = newDeviceToken(ACCESS_TOKEN_PREFIX);
  const refreshToken = newDeviceToken(REFRESH_TOKEN_PREFIX);
  const accessHash = hashDeviceSecret(accessToken);
  const refreshHash = hashDeviceSecret(refreshToken);
  const access = await tx.get<{ expires_at: Date | string }>(
    `INSERT INTO device_access_tokens
       (workspace_id, device_id, family_id, token_hash, scopes, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + ($6 * interval '1 second'))
     RETURNING expires_at`,
    [
      input.workspaceId,
      input.deviceId,
      input.familyId,
      accessHash,
      input.scopes,
      input.accessTtlSeconds,
    ],
  );
  const refresh = await tx.get<{ expires_at: Date | string }>(
    `INSERT INTO device_refresh_tokens
       (workspace_id, device_id, family_id, token_hash, scopes, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + ($6 * interval '1 second'))
     RETURNING expires_at`,
    [
      input.workspaceId,
      input.deviceId,
      input.familyId,
      refreshHash,
      input.scopes,
      input.refreshTtlSeconds,
    ],
  );
  await tx.query(
    `INSERT INTO device_access_lookup
       (token_hash, workspace_id, device_id, family_id, scopes, public_key, key_id, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now() + ($8 * interval '1 second'))`,
    [
      accessHash,
      input.workspaceId,
      input.deviceId,
      input.familyId,
      input.scopes,
      input.publicKey,
      input.keyId,
      input.accessTtlSeconds,
    ],
  );
  await tx.query(
    `INSERT INTO device_refresh_lookup
       (token_hash, workspace_id, device_id, family_id, scopes, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + ($6 * interval '1 second'))`,
    [
      refreshHash,
      input.workspaceId,
      input.deviceId,
      input.familyId,
      input.scopes,
      input.refreshTtlSeconds,
    ],
  );
  return {
    accessToken,
    accessExpiresAt:
      access?.expires_at instanceof Date
        ? access.expires_at.toISOString()
        : String(access?.expires_at),
    refreshToken,
    refreshExpiresAt:
      refresh?.expires_at instanceof Date
        ? refresh.expires_at.toISOString()
        : String(refresh?.expires_at),
  };
}

export interface VerifiedDeviceRequest {
  workspaceId: string;
  deviceId: string;
  familyId: string;
  scopes: string[];
  keyId: string;
}

export interface VerifyDeviceRequestInput {
  accessToken: string;
  method: string;
  path: string;
  bodyHash: string;
  timestamp: string;
  signature: string;
  nonce?: string;
  now?: Date;
  clockSkewSeconds?: number;
}

const NONCE_PATTERN = /^[A-Za-z0-9_-]{16,100}$/;

/** Atomically records a one-time request nonce; a replay or expired reuse fails closed. */
export async function consumeDeviceNonce(
  client: SqlClient,
  input: { workspaceId: string; deviceId: string; nonce: string; now?: Date },
): Promise<void> {
  if (!NONCE_PATTERN.test(input.nonce)) {
    throw new DomainError("Invalid request nonce", "unauthorized", 401);
  }
  await withWorkspaceTransaction(
    client,
    {
      workspaceId: input.workspaceId,
      actor: `device:${input.deviceId}`,
      principalType: "device",
    },
    async (tx) => {
      await tx.query(
        "DELETE FROM device_request_nonces WHERE device_id = $1 AND expires_at <= now()",
        [input.deviceId],
      );
      const inserted = await tx.get<{ nonce: string }>(
        `INSERT INTO device_request_nonces (workspace_id, device_id, nonce, expires_at)
         VALUES ($1, $2, $3, now() + ($4 * interval '1 second'))
         ON CONFLICT (device_id, nonce) DO NOTHING
         RETURNING nonce`,
        [input.workspaceId, input.deviceId, input.nonce, NONCE_TTL_SECONDS],
      );
      if (!inserted) {
        throw new DomainError("Request nonce was already used", "unauthorized", 401);
      }
    },
  );
}

/**
 * Verifies a signed access-token request. The signature covers method, canonical path+query (and
 * query order), body hash, timestamp and, when supplied, a one-time nonce.
 */
export async function verifyDeviceRequest(
  client: SqlClient,
  input: VerifyDeviceRequestInput,
): Promise<VerifiedDeviceRequest> {
  if (!ACCESS_TOKEN_PATTERN.test(input.accessToken)) {
    throw new DomainError("Invalid device token", "unauthorized", 401);
  }
  const now = input.now ?? new Date();
  const skew = input.clockSkewSeconds ?? DEFAULT_CLOCK_SKEW_SECONDS;
  const timestampMs = Date.parse(input.timestamp);
  if (!Number.isFinite(timestampMs) || Math.abs(now.getTime() - timestampMs) > skew * 1000) {
    throw new DomainError("Request timestamp is outside the allowed window", "unauthorized", 401);
  }
  const row = await client.get<{
    workspace_id: string;
    device_id: string;
    family_id: string;
    scopes: string[];
    public_key: Buffer;
    key_id: string;
    expires_at: Date | string;
    revoked_at: Date | string | null;
  }>(
    `UPDATE device_access_lookup
        SET last_used_at = now()
      WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
     RETURNING workspace_id::text AS workspace_id, device_id::text AS device_id,
               family_id::text AS family_id, scopes, public_key, key_id, expires_at, revoked_at`,
    [hashDeviceSecret(input.accessToken)],
  );
  if (!row) throw new DomainError("Device token is expired or revoked", "unauthorized", 401);
  const canonicalPath = canonicalRequestPath(input.path);
  if (input.nonce !== undefined && !NONCE_PATTERN.test(input.nonce)) {
    throw new DomainError("Invalid request nonce", "unauthorized", 401);
  }
  const payload = deviceSignaturePayload(
    input.method,
    canonicalPath,
    input.bodyHash,
    input.timestamp,
    input.nonce,
  );
  const signature = Buffer.from(input.signature, "base64url");
  let valid = false;
  try {
    valid = crypto.verify(
      null,
      Buffer.from(payload, "utf8"),
      ed25519PublicKey(row.public_key),
      signature,
    );
  } catch {
    valid = false;
  }
  if (!valid) throw new DomainError("Invalid request signature", "unauthorized", 401);
  if (input.nonce !== undefined) {
    await consumeDeviceNonce(client, {
      workspaceId: row.workspace_id,
      deviceId: row.device_id,
      nonce: input.nonce,
      now,
    });
  }
  return {
    workspaceId: row.workspace_id,
    deviceId: row.device_id,
    familyId: row.family_id,
    scopes: row.scopes ?? [],
    keyId: row.key_id,
  };
}

/** Verifies a companion request: companion:read scope and a mandatory one-time nonce. */
export async function verifyCompanionRequest(
  client: SqlClient,
  input: VerifyDeviceRequestInput & { nonce: string },
): Promise<VerifiedDeviceRequest> {
  if (!input.nonce || !NONCE_PATTERN.test(input.nonce)) {
    throw new DomainError("A request nonce is required", "unauthorized", 401);
  }
  const verified = await verifyDeviceRequest(client, input);
  if (!verified.scopes.includes(COMPANION_SCOPE)) {
    throw new DomainError("The device token lacks companion:read", "forbidden", 403);
  }
  return verified;
}

export interface RotateResult {
  deviceId: string;
  familyId: string;
  accessToken: string;
  accessExpiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
}

/**
 * Rotates a refresh token. Presenting an already-used/revoked token is treated as theft: the whole
 * token family is revoked and the call fails closed. Valid rotation revokes the old row, links
 * replaced_by and issues a new access + refresh pair.
 */
export async function rotateDeviceRefreshToken(
  client: SqlClient,
  input: {
    refreshToken: string;
    accessTtlSeconds?: number;
    refreshTtlSeconds?: number;
    now?: Date;
  },
): Promise<RotateResult> {
  if (!REFRESH_TOKEN_PATTERN.test(input.refreshToken)) {
    throw new DomainError("Invalid refresh token", "unauthorized", 401);
  }
  const hash = hashDeviceSecret(input.refreshToken);
  const lookup = await client.get<{
    workspace_id: string;
    device_id: string;
    family_id: string;
    scopes: string[];
    expires_at: Date | string;
    revoked_at: Date | string | null;
  }>(
    `SELECT workspace_id::text AS workspace_id, device_id::text AS device_id,
            family_id::text AS family_id, scopes, expires_at, revoked_at
       FROM device_refresh_lookup WHERE token_hash = $1`,
    [hash],
  );
  if (!lookup) throw new DomainError("Invalid refresh token", "unauthorized", 401);
  const workspaceId = lookup.workspace_id;
  const device = await withWorkspaceTransaction(
    client,
    { workspaceId, actor: `device:${lookup.device_id}`, principalType: "device" },
    async (tx) => {
      const row = await tx.get<{
        id: string;
        revoked_at: Date | string | null;
        replaced_by: string | null;
        expires_at: Date | string;
        scopes: string[];
      }>(
        `SELECT id::text AS id, revoked_at, replaced_by::text AS replaced_by, expires_at, scopes
           FROM device_refresh_tokens WHERE token_hash = $1 FOR UPDATE`,
        [hash],
      );
      if (!row) return { reused: true as const };
      const expired =
        (row.expires_at instanceof Date
          ? row.expires_at.getTime()
          : Date.parse(String(row.expires_at))) <= Date.now();
      if (row.revoked_at || row.replaced_by || expired) {
        await revokeFamily(tx, workspaceId, lookup.family_id);
        return { reused: true as const };
      }
      const publicRow = await tx.get<{ public_key: Buffer; key_id: string }>(
        "SELECT public_key, key_id FROM devices WHERE id = $1 AND workspace_id = $2",
        [lookup.device_id, workspaceId],
      );
      if (!publicRow) return { reused: true as const };
      await revokeFamilyAccess(tx, workspaceId, lookup.family_id);
      const next = await issueTokenPair(tx, {
        workspaceId,
        deviceId: lookup.device_id,
        familyId: lookup.family_id,
        scopes: row.scopes ?? lookup.scopes ?? [],
        publicKey: publicRow.public_key,
        keyId: publicRow.key_id,
        accessTtlSeconds: input.accessTtlSeconds ?? DEFAULT_ACCESS_TTL_SECONDS,
        refreshTtlSeconds: input.refreshTtlSeconds ?? DEFAULT_REFRESH_TTL_SECONDS,
      });
      const inserted = await tx.get<{ id: string }>(
        "SELECT id::text AS id FROM device_refresh_tokens WHERE token_hash = $1",
        [hashDeviceSecret(next.refreshToken)],
      );
      await tx.query(
        `UPDATE device_refresh_tokens
            SET revoked_at = now(), last_used_at = now(), replaced_by = $2
          WHERE id = $1`,
        [row.id, inserted?.id ?? null],
      );
      await tx.query("UPDATE device_refresh_lookup SET revoked_at = now() WHERE token_hash = $1", [
        hash,
      ]);
      return {
        reused: false as const,
        deviceId: lookup.device_id,
        familyId: lookup.family_id,
        ...next,
      };
    },
  );
  if (device.reused) {
    throw new DomainError("Refresh token reuse detected; device revoked", "unauthorized", 401);
  }
  return device;
}

export interface RotateCompanionInput {
  refreshToken: string;
  keyId: string;
  timestamp: string;
  nonce: string;
  signature: string;
  now?: Date;
  clockSkewSeconds?: number;
}

/**
 * Companion refresh: requires the refresh token, a fresh timestamp, a one-time nonce and an
 * Ed25519 signature by the device key over keyId/timestamp/nonce before rotating. Reuse detection,
 * family revocation and rotation stay in rotateDeviceRefreshToken.
 */
export async function rotateCompanionRefreshToken(
  client: SqlClient,
  input: RotateCompanionInput,
): Promise<RotateResult> {
  if (!REFRESH_TOKEN_PATTERN.test(input.refreshToken)) {
    throw new DomainError("Invalid refresh token", "unauthorized", 401);
  }
  if (!NONCE_PATTERN.test(input.nonce)) {
    throw new DomainError("Invalid request nonce", "unauthorized", 401);
  }
  const now = input.now ?? new Date();
  const skew = input.clockSkewSeconds ?? DEFAULT_CLOCK_SKEW_SECONDS;
  const timestampMs = Date.parse(input.timestamp);
  if (!Number.isFinite(timestampMs) || Math.abs(now.getTime() - timestampMs) > skew * 1000) {
    throw new DomainError("Request timestamp is outside the allowed window", "unauthorized", 401);
  }
  const hash = hashDeviceSecret(input.refreshToken);
  const lookup = await client.get<{
    workspace_id: string;
    device_id: string;
    family_id: string;
    scopes: string[];
  }>(
    `SELECT workspace_id::text AS workspace_id, device_id::text AS device_id,
            family_id::text AS family_id, scopes
       FROM device_refresh_lookup WHERE token_hash = $1`,
    [hash],
  );
  if (!lookup) throw new DomainError("Invalid refresh token", "unauthorized", 401);

  await withWorkspaceTransaction(
    client,
    {
      workspaceId: lookup.workspace_id,
      actor: `device:${lookup.device_id}`,
      principalType: "device",
    },
    async (tx) => {
      const device = await tx.get<{
        public_key: Buffer;
        key_id: string;
        revoked_at: Date | string | null;
      }>(
        `SELECT public_key, key_id, revoked_at FROM devices
          WHERE id = $1 AND workspace_id = $2`,
        [lookup.device_id, lookup.workspace_id],
      );
      if (!device || device.revoked_at) {
        throw new DomainError("Device token is expired or revoked", "unauthorized", 401);
      }
      if (device.key_id !== input.keyId) {
        throw new DomainError("Invalid device key id", "unauthorized", 401);
      }
      const payload = companionRefreshSignaturePayload({
        keyId: input.keyId,
        timestamp: input.timestamp,
        nonce: input.nonce,
      });
      let valid = false;
      try {
        valid = crypto.verify(
          null,
          Buffer.from(payload, "utf8"),
          ed25519PublicKey(device.public_key),
          Buffer.from(input.signature, "base64url"),
        );
      } catch {
        valid = false;
      }
      if (!valid) throw new DomainError("Invalid request signature", "unauthorized", 401);
      if (!lookup.scopes.includes(COMPANION_SCOPE)) {
        throw new DomainError("The device token lacks companion:read", "forbidden", 403);
      }
      await tx.query(
        "DELETE FROM device_request_nonces WHERE device_id = $1 AND expires_at <= now()",
        [lookup.device_id],
      );
      const inserted = await tx.get<{ nonce: string }>(
        `INSERT INTO device_request_nonces (workspace_id, device_id, nonce, expires_at)
         VALUES ($1, $2, $3, now() + ($4 * interval '1 second'))
         ON CONFLICT (device_id, nonce) DO NOTHING
         RETURNING nonce`,
        [lookup.workspace_id, lookup.device_id, input.nonce, NONCE_TTL_SECONDS],
      );
      if (!inserted) {
        throw new DomainError("Request nonce was already used", "unauthorized", 401);
      }
    },
  );

  return rotateDeviceRefreshToken(client, {
    refreshToken: input.refreshToken,
    now: input.now,
  });
}

async function revokeFamilyAccess(
  tx: SqlClient,
  workspaceId: string,
  familyId: string,
): Promise<void> {
  await tx.query(
    `UPDATE device_access_tokens SET revoked_at = now()
      WHERE workspace_id = $1 AND family_id = $2 AND revoked_at IS NULL`,
    [workspaceId, familyId],
  );
  await tx.query(
    `UPDATE device_access_lookup SET revoked_at = now()
      WHERE workspace_id = $1 AND family_id = $2 AND revoked_at IS NULL`,
    [workspaceId, familyId],
  );
}

async function revokeFamily(tx: SqlClient, workspaceId: string, familyId: string): Promise<void> {
  await tx.query(
    `UPDATE device_refresh_tokens SET revoked_at = now()
      WHERE workspace_id = $1 AND family_id = $2 AND revoked_at IS NULL`,
    [workspaceId, familyId],
  );
  await tx.query(
    `UPDATE device_refresh_lookup SET revoked_at = now()
      WHERE workspace_id = $1 AND family_id = $2 AND revoked_at IS NULL`,
    [workspaceId, familyId],
  );
  await revokeFamilyAccess(tx, workspaceId, familyId);
}
