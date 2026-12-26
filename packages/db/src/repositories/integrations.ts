// Integration registry: connections, account source bindings, per-account engine preferences and
// restatement review. Every query is workspace-scoped through withWorkspace (RLS) and mutations
// write an audit row. Secrets never live in these tables.

import { withWorkspace, type SqlClient } from "../client";
import type { SqlValue } from "../runtime/types";

export type IntegrationsErrorCode = "invalid" | "not-found" | "forbidden";

export class IntegrationsError extends Error {
  constructor(
    readonly code: IntegrationsErrorCode,
    message?: string,
  ) {
    super(
      message ??
        (code === "not-found"
          ? "Not found"
          : code === "forbidden"
            ? "Forbidden"
            : "Invalid integration request"),
    );
    this.name = "IntegrationsError";
  }
}

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);
const ISO = (column: string) =>
  `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

async function audit(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  entityType: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, 'user', $2, $3, $4, $5, $6)`,
    [
      workspaceId,
      action,
      entityType,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

const AUTH_KINDS = [
  "oauth",
  "jwt",
  "api_key",
  "token",
  "mcp",
  "user_pat",
  "scraper",
  "none",
] as const;
const CONNECTION_STATUSES = [
  "active",
  "expiring_soon",
  "expired",
  "reconnecting",
  "needs_credential_update",
  "consent_revoked",
  "unavailable",
  "unsupported",
] as const;
const SOURCE_TIERS = ["core_israeli", "core_api", "byop", "interop"] as const;
const CONFLICT_STATES = ["none", "different", "restated", "resolved"] as const;
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];
export type ConnectionAuthKind = (typeof AUTH_KINDS)[number];
export type ConnectionSourceTier = (typeof SOURCE_TIERS)[number];

export interface IntegrationConnection {
  id: number;
  workspaceId: number;
  provider: string;
  engine: string | null;
  label: string;
  authKind: ConnectionAuthKind;
  status: ConnectionStatus;
  scopes: string[];
  tokenExpiresAt: string | null;
  consentExpiresAt: string | null;
  lastSyncAt: string | null;
  lastSuccessAt: string | null;
  sourceTier: ConnectionSourceTier;
  licenceLabel: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

interface ConnectionDbRow {
  id: string;
  workspaceId: string;
  provider: string;
  engine: string | null;
  label: string;
  authKind: ConnectionAuthKind;
  status: ConnectionStatus;
  scopes: unknown;
  tokenExpiresAt: string | null;
  consentExpiresAt: string | null;
  lastSyncAt: string | null;
  lastSuccessAt: string | null;
  sourceTier: ConnectionSourceTier;
  licenceLabel: string | null;
  metadata: unknown;
  createdAt: string;
  updatedAt: string;
}

const CONNECTION_SELECT = `SELECT id::text AS id, workspace_id::text AS "workspaceId", provider, engine, label,
  auth_kind AS "authKind", status, scopes_json AS scopes,
  ${ISO("token_expires_at")} AS "tokenExpiresAt",
  ${ISO("consent_expires_at")} AS "consentExpiresAt",
  ${ISO("last_sync_at")} AS "lastSyncAt",
  ${ISO("last_success_at")} AS "lastSuccessAt",
  source_tier AS "sourceTier", licence_label AS "licenceLabel", metadata_json AS metadata,
  ${ISO("created_at")} AS "createdAt", ${ISO("updated_at")} AS "updatedAt"
  FROM integration_connections`;

function connectionOf(row: ConnectionDbRow): IntegrationConnection {
  return {
    id: toNumber(row.id),
    workspaceId: toNumber(row.workspaceId),
    provider: row.provider,
    engine: row.engine,
    label: row.label,
    authKind: row.authKind,
    status: row.status,
    scopes: Array.isArray(row.scopes)
      ? (row.scopes as string[]).filter((s) => typeof s === "string")
      : [],
    tokenExpiresAt: row.tokenExpiresAt,
    consentExpiresAt: row.consentExpiresAt,
    lastSyncAt: row.lastSyncAt,
    lastSuccessAt: row.lastSuccessAt,
    sourceTier: row.sourceTier,
    licenceLabel: row.licenceLabel,
    metadata:
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {},
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function cleanNullable(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export interface CreateConnectionInput {
  provider: string;
  engine?: string | null;
  label?: string;
  authKind: ConnectionAuthKind;
  status?: ConnectionStatus;
  scopes?: string[];
  tokenExpiresAt?: string | null;
  consentExpiresAt?: string | null;
  sourceTier?: ConnectionSourceTier;
  licenceLabel?: string | null;
  metadata?: Record<string, unknown>;
}

export async function listConnections(
  client: SqlClient,
  workspaceId: string,
): Promise<IntegrationConnection[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<ConnectionDbRow>(
      `${CONNECTION_SELECT} WHERE workspace_id = $1 ORDER BY provider, label, id`,
      [workspaceId],
    );
    return rows.map(connectionOf);
  });
}

export async function getConnection(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<IntegrationConnection | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<ConnectionDbRow>(
      `${CONNECTION_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    return row ? connectionOf(row) : null;
  });
}

export async function createConnection(
  client: SqlClient,
  workspaceId: string,
  input: CreateConnectionInput,
): Promise<IntegrationConnection> {
  const provider = input.provider.trim();
  if (!provider || provider.length > 60 || !/^[a-zA-Z0-9_-]+$/.test(provider)) {
    throw new IntegrationsError("invalid", "provider is required");
  }
  if (!AUTH_KINDS.includes(input.authKind))
    throw new IntegrationsError("invalid", "authKind is invalid");
  const status = input.status ?? "active";
  if (!CONNECTION_STATUSES.includes(status))
    throw new IntegrationsError("invalid", "status is invalid");
  const sourceTier = input.sourceTier ?? "byop";
  if (!SOURCE_TIERS.includes(sourceTier))
    throw new IntegrationsError("invalid", "sourceTier is invalid");
  const label = (input.label ?? "").trim().slice(0, 80);
  const scopes = [
    ...new Set(
      (input.scopes ?? []).filter((s) => typeof s === "string" && s.trim()).map((s) => s.trim()),
    ),
  ];
  return withWorkspace(client, workspaceId, async (tx) => {
    const existing = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM integration_connections WHERE workspace_id = $1 AND provider = $2 AND label = $3`,
      [workspaceId, provider, label],
    );
    if (existing)
      throw new IntegrationsError(
        "invalid",
        "A connection with this provider and label already exists",
      );
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO integration_connections
         (workspace_id, provider, engine, label, auth_kind, status, scopes_json, token_expires_at,
          consent_expires_at, source_tier, licence_label, metadata_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12::jsonb)
       RETURNING id::text AS id`,
      [
        workspaceId,
        provider,
        cleanNullable(input.engine),
        label,
        input.authKind,
        status,
        JSON.stringify(scopes),
        cleanNullable(input.tokenExpiresAt),
        cleanNullable(input.consentExpiresAt),
        sourceTier,
        cleanNullable(input.licenceLabel),
        JSON.stringify(input.metadata ?? {}),
      ],
    );
    const row = await tx.get<ConnectionDbRow>(
      `${CONNECTION_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, inserted!.id],
    );
    const connection = connectionOf(row!);
    await audit(
      tx,
      workspaceId,
      "connection.create",
      "integration_connections",
      connection.id,
      null,
      connection,
    );
    return connection;
  });
}

export interface UpdateConnectionInput {
  engine?: string | null;
  label?: string;
  status?: ConnectionStatus;
  scopes?: string[];
  tokenExpiresAt?: string | null;
  consentExpiresAt?: string | null;
  lastSyncAt?: string | null;
  lastSuccessAt?: string | null;
  licenceLabel?: string | null;
  metadata?: Record<string, unknown>;
}

export async function updateConnection(
  client: SqlClient,
  workspaceId: string,
  id: number,
  patch: UpdateConnectionInput,
): Promise<IntegrationConnection | null> {
  if (patch.status && !CONNECTION_STATUSES.includes(patch.status)) {
    throw new IntegrationsError("invalid", "status is invalid");
  }
  return withWorkspace(client, workspaceId, async (tx) => {
    const beforeRow = await tx.get<ConnectionDbRow>(
      `${CONNECTION_SELECT} WHERE workspace_id = $1 AND id = $2 FOR UPDATE`,
      [workspaceId, id],
    );
    if (!beforeRow) return null;
    const before = connectionOf(beforeRow);
    const sets: string[] = [];
    const values: SqlValue[] = [];
    const push = (column: string, value: SqlValue) => {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    };
    if (patch.engine !== undefined) push("engine", cleanNullable(patch.engine));
    if (patch.label !== undefined) push("label", patch.label.trim().slice(0, 80));
    if (patch.status !== undefined) push("status", patch.status);
    if (patch.scopes !== undefined) {
      const scopes = [
        ...new Set(
          patch.scopes.filter((s) => typeof s === "string" && s.trim()).map((s) => s.trim()),
        ),
      ];
      push("scopes_json", JSON.stringify(scopes));
    }
    if (patch.tokenExpiresAt !== undefined)
      push("token_expires_at", cleanNullable(patch.tokenExpiresAt));
    if (patch.consentExpiresAt !== undefined)
      push("consent_expires_at", cleanNullable(patch.consentExpiresAt));
    if (patch.lastSyncAt !== undefined) push("last_sync_at", cleanNullable(patch.lastSyncAt));
    if (patch.lastSuccessAt !== undefined)
      push("last_success_at", cleanNullable(patch.lastSuccessAt));
    if (patch.licenceLabel !== undefined) push("licence_label", cleanNullable(patch.licenceLabel));
    if (patch.metadata !== undefined) push("metadata_json", JSON.stringify(patch.metadata));
    if (sets.length === 0) return before;
    sets.push("updated_at = now()");
    values.push(workspaceId, id);
    await tx.query(
      `UPDATE integration_connections SET ${sets.join(", ")} WHERE workspace_id = $${values.length - 1} AND id = $${values.length}`,
      values,
    );
    const row = await tx.get<ConnectionDbRow>(
      `${CONNECTION_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const after = connectionOf(row!);
    await audit(tx, workspaceId, "connection.update", "integration_connections", id, before, after);
    return after;
  });
}

/** Revoking removes the connection row; account source links are detached, history is never deleted. */
export async function deleteConnection(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<ConnectionDbRow>(
      `${CONNECTION_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!row) return false;
    await tx.query(`DELETE FROM integration_connections WHERE workspace_id = $1 AND id = $2`, [
      workspaceId,
      id,
    ]);
    await audit(
      tx,
      workspaceId,
      "connection.revoke",
      "integration_connections",
      id,
      connectionOf(row),
      null,
    );
    return true;
  });
}

// ---- Account source bindings -------------------------------------------------------------

export interface AccountSource {
  id: number;
  workspaceId: number;
  accountId: number;
  connectionId: number | null;
  externalAccountId: string;
  engine: string | null;
  source: string;
  primaryTransactionSource: boolean;
  primaryBalanceSource: boolean;
  priority: number;
  lastAsOf: string | null;
  conflictState: (typeof CONFLICT_STATES)[number];
  createdAt: string;
  updatedAt: string;
}

interface AccountSourceDbRow {
  id: string;
  workspaceId: string;
  accountId: string;
  connectionId: string | null;
  externalAccountId: string;
  engine: string | null;
  source: string;
  primaryTransactionSource: boolean;
  primaryBalanceSource: boolean;
  priority: number;
  lastAsOf: string | null;
  conflictState: AccountSource["conflictState"];
  createdAt: string;
  updatedAt: string;
}

const ACCOUNT_SOURCE_SELECT = `SELECT id::text AS id, workspace_id::text AS "workspaceId", account_id::text AS "accountId",
  connection_id::text AS "connectionId", external_account_id AS "externalAccountId", engine, source,
  primary_transaction_source AS "primaryTransactionSource", primary_balance_source AS "primaryBalanceSource",
  priority, ${ISO("last_as_of")} AS "lastAsOf", conflict_state AS "conflictState",
  ${ISO("created_at")} AS "createdAt", ${ISO("updated_at")} AS "updatedAt"
  FROM account_sources`;

function accountSourceOf(row: AccountSourceDbRow): AccountSource {
  return {
    ...row,
    id: toNumber(row.id),
    workspaceId: toNumber(row.workspaceId),
    accountId: toNumber(row.accountId),
    connectionId: row.connectionId === null ? null : toNumber(row.connectionId),
    priority: toNumber(row.priority),
  };
}

export async function listAccountSources(
  client: SqlClient,
  workspaceId: string,
  accountId?: number,
): Promise<AccountSource[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<AccountSourceDbRow>(
      accountId === undefined
        ? `${ACCOUNT_SOURCE_SELECT} WHERE workspace_id = $1 ORDER BY account_id, priority DESC, id`
        : `${ACCOUNT_SOURCE_SELECT} WHERE workspace_id = $1 AND account_id = $2 ORDER BY priority DESC, id`,
      accountId === undefined ? [workspaceId] : [workspaceId, accountId],
    );
    return rows.map(accountSourceOf);
  });
}

export interface BindAccountSourceInput {
  accountId: number;
  connectionId?: number | null;
  externalAccountId: string;
  engine?: string | null;
  source: string;
  primaryTransactionSource?: boolean;
  primaryBalanceSource?: boolean;
  priority?: number;
  lastAsOf?: string | null;
  conflictState?: AccountSource["conflictState"];
}

/**
 * Links an existing manual account to an external source without losing history. A binding can
 * become the account's primary transaction or balance source; choosing primary clears the flag on
 * the other bindings for that account so precedence is never ambiguous.
 */
export async function bindAccountSource(
  client: SqlClient,
  workspaceId: string,
  input: BindAccountSourceInput,
): Promise<AccountSource> {
  const external = input.externalAccountId.trim();
  const source = input.source.trim();
  if (!external || external.length > 200)
    throw new IntegrationsError("invalid", "externalAccountId is required");
  if (!source || source.length > 60) throw new IntegrationsError("invalid", "source is required");
  const conflictState = input.conflictState ?? "none";
  if (!CONFLICT_STATES.includes(conflictState))
    throw new IntegrationsError("invalid", "conflictState is invalid");
  return withWorkspace(client, workspaceId, async (tx) => {
    const account = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM accounts WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, input.accountId],
    );
    if (!account) throw new IntegrationsError("not-found", "Account not found");
    if (input.connectionId != null) {
      const connection = await tx.get<{ id: string }>(
        `SELECT id::text AS id FROM integration_connections WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, input.connectionId],
      );
      if (!connection) throw new IntegrationsError("not-found", "Connection not found");
    }
    if (input.primaryTransactionSource) {
      await tx.query(
        `UPDATE account_sources SET primary_transaction_source = false, updated_at = now()
         WHERE workspace_id = $1 AND account_id = $2`,
        [workspaceId, input.accountId],
      );
    }
    if (input.primaryBalanceSource) {
      await tx.query(
        `UPDATE account_sources SET primary_balance_source = false, updated_at = now()
         WHERE workspace_id = $1 AND account_id = $2 AND NOT (source = $3 AND external_account_id = $4)`,
        [workspaceId, input.accountId, source, external],
      );
    }
    const existing = await tx.get<{ id: string; before: unknown }>(
      `SELECT id::text AS id, row_to_json(a) AS before FROM account_sources a
       WHERE workspace_id = $1 AND account_id = $2 AND source = $3 AND external_account_id = $4`,
      [workspaceId, input.accountId, source, external],
    );
    let id: string;
    if (existing) {
      id = existing.id;
      await tx.query(
        `UPDATE account_sources SET connection_id = $1, engine = $2,
           primary_transaction_source = COALESCE($3, primary_transaction_source),
           primary_balance_source = COALESCE($4, primary_balance_source),
           priority = COALESCE($5, priority), last_as_of = COALESCE($6, last_as_of),
           conflict_state = $7, updated_at = now()
         WHERE workspace_id = $8 AND id = $9`,
        [
          input.connectionId ?? null,
          cleanNullable(input.engine),
          input.primaryTransactionSource ?? null,
          input.primaryBalanceSource ?? null,
          input.priority ?? null,
          input.lastAsOf ?? null,
          conflictState,
          workspaceId,
          id,
        ],
      );
    } else {
      const inserted = await tx.get<{ id: string }>(
        `INSERT INTO account_sources
           (workspace_id, account_id, connection_id, external_account_id, engine, source,
            primary_transaction_source, primary_balance_source, priority, last_as_of, conflict_state)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id::text AS id`,
        [
          workspaceId,
          input.accountId,
          input.connectionId ?? null,
          external,
          cleanNullable(input.engine),
          source,
          input.primaryTransactionSource === true,
          input.primaryBalanceSource === true,
          input.priority ?? 0,
          input.lastAsOf ?? null,
          conflictState,
        ],
      );
      id = inserted!.id;
    }
    const row = await tx.get<AccountSourceDbRow>(
      `${ACCOUNT_SOURCE_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const after = accountSourceOf(row!);
    await audit(
      tx,
      workspaceId,
      existing ? "account_source.update" : "account_source.bind",
      "account_sources",
      after.id,
      existing?.before ?? null,
      after,
    );
    return after;
  });
}

export async function setPrimarySource(
  client: SqlClient,
  workspaceId: string,
  accountId: number,
  sourceId: number,
  kind: "transactions" | "balances",
): Promise<AccountSource> {
  const column = kind === "transactions" ? "primary_transaction_source" : "primary_balance_source";
  return withWorkspace(client, workspaceId, async (tx) => {
    const target = await tx.get<AccountSourceDbRow>(
      `${ACCOUNT_SOURCE_SELECT} WHERE workspace_id = $1 AND id = $2 AND account_id = $3 FOR UPDATE`,
      [workspaceId, sourceId, accountId],
    );
    if (!target) throw new IntegrationsError("not-found", "Source binding not found");
    await tx.query(
      `UPDATE account_sources SET ${column} = false, updated_at = now()
       WHERE workspace_id = $1 AND account_id = $2 AND id <> $3`,
      [workspaceId, accountId, sourceId],
    );
    await tx.query(
      `UPDATE account_sources SET ${column} = true, updated_at = now() WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, sourceId],
    );
    const row = await tx.get<AccountSourceDbRow>(
      `${ACCOUNT_SOURCE_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, sourceId],
    );
    const after = accountSourceOf(row!);
    await audit(
      tx,
      workspaceId,
      "account_source.primary",
      "account_sources",
      sourceId,
      accountSourceOf(target),
      after,
    );
    return after;
  });
}

export async function deleteAccountSource(
  client: SqlClient,
  workspaceId: string,
  sourceId: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<AccountSourceDbRow>(
      `${ACCOUNT_SOURCE_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, sourceId],
    );
    if (!row) return false;
    await tx.query(`DELETE FROM account_sources WHERE workspace_id = $1 AND id = $2`, [
      workspaceId,
      sourceId,
    ]);
    await audit(
      tx,
      workspaceId,
      "account_source.unlink",
      "account_sources",
      sourceId,
      accountSourceOf(row),
      null,
    );
    return true;
  });
}

// ---- Engine preferences ------------------------------------------------------------------

export interface EnginePreferenceRow {
  id: number;
  workspaceId: number;
  profileId: number | null;
  provider: string;
  chosenEngine: string;
  fallbackOrder: string[];
  dryRunReference: string | null;
  updatedAt: string;
}

interface EnginePreferenceDbRow {
  id: string;
  workspaceId: string;
  profileId: string | null;
  provider: string;
  chosenEngine: string;
  fallbackOrder: unknown;
  dryRunReference: string | null;
  updatedAt: string;
}

const PREF_SELECT = `SELECT id::text AS id, workspace_id::text AS "workspaceId", profile_id::text AS "profileId",
  provider, chosen_engine AS "chosenEngine", fallback_order_json AS "fallbackOrder",
  dry_run_reference AS "dryRunReference", ${ISO("updated_at")} AS "updatedAt"
  FROM engine_preferences`;

function preferenceOf(row: EnginePreferenceDbRow): EnginePreferenceRow {
  return {
    id: toNumber(row.id),
    workspaceId: toNumber(row.workspaceId),
    profileId: row.profileId === null ? null : toNumber(row.profileId),
    provider: row.provider,
    chosenEngine: row.chosenEngine,
    fallbackOrder: Array.isArray(row.fallbackOrder) ? (row.fallbackOrder as string[]) : [],
    dryRunReference: row.dryRunReference,
    updatedAt: row.updatedAt,
  };
}

export async function listEnginePreferences(
  client: SqlClient,
  workspaceId: string,
): Promise<EnginePreferenceRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<EnginePreferenceDbRow>(
      `${PREF_SELECT} WHERE workspace_id = $1 ORDER BY provider, profile_id NULLS FIRST`,
      [workspaceId],
    );
    return rows.map(preferenceOf);
  });
}

export async function getEnginePreference(
  client: SqlClient,
  workspaceId: string,
  provider: string,
  profileId: number | null = null,
): Promise<EnginePreferenceRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<EnginePreferenceDbRow>(
      profileId === null
        ? `${PREF_SELECT} WHERE workspace_id = $1 AND provider = $2 AND profile_id IS NULL`
        : `${PREF_SELECT} WHERE workspace_id = $1 AND provider = $2 AND profile_id = $3`,
      profileId === null ? [workspaceId, provider] : [workspaceId, provider, profileId],
    );
    return row ? preferenceOf(row) : null;
  });
}

export async function setEnginePreference(
  client: SqlClient,
  workspaceId: string,
  input: {
    provider: string;
    profileId?: number | null;
    chosenEngine: string;
    fallbackOrder?: string[];
    dryRunReference?: string | null;
  },
): Promise<EnginePreferenceRow> {
  const provider = input.provider.trim();
  const chosenEngine = input.chosenEngine.trim();
  if (!provider || !chosenEngine)
    throw new IntegrationsError("invalid", "provider and chosenEngine are required");
  const fallbackOrder = [
    ...new Set(
      (input.fallbackOrder ?? []).filter(
        (v) => typeof v === "string" && v.trim() && v !== chosenEngine,
      ),
    ),
  ];
  return withWorkspace(client, workspaceId, async (tx) => {
    const profileId = input.profileId ?? null;
    if (profileId !== null) {
      const profile = await tx.get<{ id: string }>(
        `SELECT id::text AS id FROM profiles WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, profileId],
      );
      if (!profile) throw new IntegrationsError("not-found", "Profile not found");
    }
    const existing = await tx.get<EnginePreferenceDbRow>(
      profileId === null
        ? `${PREF_SELECT} WHERE workspace_id = $1 AND provider = $2 AND profile_id IS NULL FOR UPDATE`
        : `${PREF_SELECT} WHERE workspace_id = $1 AND provider = $2 AND profile_id = $3 FOR UPDATE`,
      profileId === null ? [workspaceId, provider] : [workspaceId, provider, profileId],
    );
    let id: string;
    if (existing) {
      id = existing.id;
      await tx.query(
        `UPDATE engine_preferences SET chosen_engine = $1, fallback_order_json = $2::jsonb,
           dry_run_reference = $3, updated_at = now() WHERE workspace_id = $4 AND id = $5`,
        [
          chosenEngine,
          JSON.stringify(fallbackOrder),
          cleanNullable(input.dryRunReference),
          workspaceId,
          id,
        ],
      );
    } else {
      const inserted = await tx.get<{ id: string }>(
        `INSERT INTO engine_preferences (workspace_id, profile_id, provider, chosen_engine, fallback_order_json, dry_run_reference)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6) RETURNING id::text AS id`,
        [
          workspaceId,
          profileId,
          provider,
          chosenEngine,
          JSON.stringify(fallbackOrder),
          cleanNullable(input.dryRunReference),
        ],
      );
      id = inserted!.id;
    }
    const row = await tx.get<EnginePreferenceDbRow>(
      `${PREF_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const after = preferenceOf(row!);
    await audit(
      tx,
      workspaceId,
      "engine_preference.set",
      "engine_preferences",
      after.id,
      existing ? preferenceOf(existing) : null,
      after,
    );
    return after;
  });
}

export async function deleteEnginePreference(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<EnginePreferenceDbRow>(
      `${PREF_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!row) return false;
    await tx.query(`DELETE FROM engine_preferences WHERE workspace_id = $1 AND id = $2`, [
      workspaceId,
      id,
    ]);
    await audit(
      tx,
      workspaceId,
      "engine_preference.delete",
      "engine_preferences",
      id,
      preferenceOf(row),
      null,
    );
    return true;
  });
}

// ---- Restatement review (sync_conflicts with kind) ---------------------------------------

export interface ReviewConflict {
  id: string;
  workspaceId: number;
  kind: "sync" | "restatement" | "source_difference";
  entityType: string;
  entityId: string;
  sourceA: string | null;
  sourceB: string | null;
  payload: unknown;
  status: "open" | "resolved" | "rejected";
  reason: string | null;
  resolution: string | null;
  undo: unknown;
  expiresAt: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

interface ReviewConflictDbRow {
  id: string;
  workspaceId: string;
  kind: ReviewConflict["kind"];
  entityType: string;
  entityId: string;
  sourceA: string | null;
  sourceB: string | null;
  payload: unknown;
  status: ReviewConflict["status"];
  reason: string | null;
  resolution: string | null;
  undo: unknown;
  expiresAt: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

const REVIEW_SELECT = `SELECT id::text AS id, workspace_id::text AS "workspaceId", kind,
  entity_type AS "entityType", entity_id AS "entityId", source_a AS "sourceA", source_b AS "sourceB",
  payload, status, reason, resolution, undo_json AS undo,
  ${ISO("expires_at")} AS "expiresAt", ${ISO("created_at")} AS "createdAt",
  ${ISO("resolved_at")} AS "resolvedAt"
  FROM sync_conflicts`;

function reviewOf(row: ReviewConflictDbRow): ReviewConflict {
  return { ...row, workspaceId: toNumber(row.workspaceId) };
}

export async function listReviewConflicts(
  client: SqlClient,
  workspaceId: string,
  options: { status?: "open" | "resolved" | "rejected"; kind?: ReviewConflict["kind"] } = {},
): Promise<ReviewConflict[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const clauses = ["workspace_id = $1", "kind <> 'sync'"];
    const params: SqlValue[] = [workspaceId];
    if (options.status) {
      params.push(options.status);
      clauses.push(`status = $${params.length}`);
    }
    if (options.kind) {
      params.push(options.kind);
      clauses.push(`kind = $${params.length}`);
    }
    const rows = await tx.all<ReviewConflictDbRow>(
      `${REVIEW_SELECT} WHERE ${clauses.join(" AND ")} ORDER BY created_at DESC LIMIT 200`,
      params,
    );
    return rows.map(reviewOf);
  });
}

export async function createReviewConflict(
  client: SqlClient,
  workspaceId: string,
  input: {
    kind?: "restatement" | "source_difference";
    entityType: string;
    entityId: string;
    sourceA?: string | null;
    sourceB?: string | null;
    payload?: unknown;
    reason?: string | null;
    expiresAt?: string | null;
  },
): Promise<ReviewConflict> {
  const entityType = input.entityType.trim();
  const entityId = input.entityId.trim();
  if (!entityType || !entityId)
    throw new IntegrationsError("invalid", "entityType and entityId are required");
  const kind = input.kind ?? "restatement";
  return withWorkspace(client, workspaceId, async (tx) => {
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO sync_conflicts
         (workspace_id, kind, entity_type, entity_id, base_version, server_version, payload,
          reason, source_a, source_b, expires_at)
       VALUES ($1, $2, $3, $4, 0, 0, $5::jsonb, $6, $7, $8, $9)
       RETURNING id::text AS id`,
      [
        workspaceId,
        kind,
        entityType,
        entityId,
        JSON.stringify(input.payload ?? {}),
        cleanNullable(input.reason),
        cleanNullable(input.sourceA),
        cleanNullable(input.sourceB),
        cleanNullable(input.expiresAt),
      ],
    );
    const row = await tx.get<ReviewConflictDbRow>(
      `${REVIEW_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, inserted!.id],
    );
    const conflict = reviewOf(row!);
    await audit(
      tx,
      workspaceId,
      "review_conflict.create",
      "sync_conflicts",
      conflict.id,
      null,
      conflict,
    );
    return conflict;
  });
}

/**
 * Resolves a restatement/source-difference row. `update` accepts the new value and records an undo
 * payload; `skip` keeps the existing row. A resolved row can be undone before its expiry.
 */
export async function resolveReviewConflict(
  client: SqlClient,
  workspaceId: string,
  id: string,
  resolution: "update" | "skip" | "source_a" | "source_b",
  undo?: unknown,
): Promise<ReviewConflict> {
  if (!/^[0-9a-f-]{36}$/i.test(id))
    throw new IntegrationsError("invalid", "conflict id is invalid");
  if (!["update", "skip", "source_a", "source_b"].includes(resolution)) {
    throw new IntegrationsError("invalid", "resolution is invalid");
  }
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<ReviewConflictDbRow>(
      `${REVIEW_SELECT} WHERE workspace_id = $1 AND id = $2 AND kind <> 'sync' FOR UPDATE`,
      [workspaceId, id],
    );
    if (!before) throw new IntegrationsError("not-found", "Conflict not found");
    await tx.query(
      `UPDATE sync_conflicts SET status = $1, resolution = $2, resolved_at = now(),
         undo_json = $3::jsonb
       WHERE workspace_id = $4 AND id = $5`,
      [
        resolution === "skip" ? "rejected" : "resolved",
        resolution,
        undo === undefined ? null : JSON.stringify(undo),
        workspaceId,
        id,
      ],
    );
    const row = await tx.get<ReviewConflictDbRow>(
      `${REVIEW_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const after = reviewOf(row!);
    await audit(
      tx,
      workspaceId,
      "review_conflict.resolve",
      "sync_conflicts",
      id,
      reviewOf(before),
      after,
    );
    return after;
  });
}

export async function undoReviewConflict(
  client: SqlClient,
  workspaceId: string,
  id: string,
): Promise<ReviewConflict> {
  if (!/^[0-9a-f-]{36}$/i.test(id))
    throw new IntegrationsError("invalid", "conflict id is invalid");
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<ReviewConflictDbRow>(
      `${REVIEW_SELECT} WHERE workspace_id = $1 AND id = $2 AND kind <> 'sync' FOR UPDATE`,
      [workspaceId, id],
    );
    if (!before) throw new IntegrationsError("not-found", "Conflict not found");
    await tx.query(
      `UPDATE sync_conflicts SET status = 'open', resolution = NULL, resolved_at = NULL,
         undo_json = NULL
       WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const row = await tx.get<ReviewConflictDbRow>(
      `${REVIEW_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const after = reviewOf(row!);
    await audit(
      tx,
      workspaceId,
      "review_conflict.undo",
      "sync_conflicts",
      id,
      reviewOf(before),
      after,
    );
    return after;
  });
}
