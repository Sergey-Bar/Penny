// Pension connections, sync logs and scraped pension assets repository.

import { withWorkspace, type SqlClient } from "../client";

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

const wall = (column: string) =>
  `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;

const pensionKey = (fundOrConnectionId: string | number, accountNumber: string) =>
  `pension:${fundOrConnectionId}:${accountNumber}`;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface PensionConnectionSummaryRow {
  id: number;
  fundId: string;
  label: string;
  lastSyncAt: string | null;
  lastError: string | null;
  logStatus: string | null;
  logMessage: string | null;
  logAccountsCount: number | null;
}

export async function listPensionConnectionSummaries(
  client: SqlClient,
  workspaceId: string,
): Promise<PensionConnectionSummaryRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      fundId: string;
      label: string;
      lastSyncAt: string | null;
      lastError: string | null;
      logStatus: string | null;
      logMessage: string | null;
      logAccountsCount: number | null;
    }>(
      `SELECT c.id::text AS id, c.fund_id AS "fundId", c.label,
              ${wall("c.last_sync_at")} AS "lastSyncAt", c.last_error AS "lastError",
              l.status AS "logStatus", l.message AS "logMessage",
              l.accounts_count AS "logAccountsCount"
         FROM pension_connections c
         LEFT JOIN LATERAL (
           SELECT status, message, accounts_count
             FROM pension_sync_logs
            WHERE workspace_id = c.workspace_id AND connection_id = c.id
            ORDER BY id DESC LIMIT 1
         ) l ON true
        WHERE c.workspace_id = $1
        ORDER BY c.id`,
      [workspaceId],
    );
    return rows.map((row) => ({
      ...row,
      id: toNumber(row.id),
      logAccountsCount: row.logAccountsCount == null ? null : toNumber(row.logAccountsCount),
    }));
  });
}

export interface SavePensionConnectionInput {
  id?: number;
  fundId: string;
  label: string;
  encrypted: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export async function savePensionConnectionData(
  client: SqlClient,
  workspaceId: string,
  input: SavePensionConnectionInput,
): Promise<{ id: number }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    if (input.id != null) {
      const result = await tx.query(
        `UPDATE pension_connections
            SET label = $2, credentials_encrypted = $3, iv = $4, auth_tag = $5,
                last_error = NULL, session_encrypted = NULL, session_iv = NULL,
                session_auth_tag = NULL
          WHERE id = $6 AND workspace_id = $1`,
        [
          workspaceId,
          input.label,
          input.encrypted,
          input.iv,
          input.authTag,
          input.id,
        ],
      );
      if ((result.rowCount ?? 0) > 0) return { id: input.id };
    }
    const row = await tx.get<{ id: string }>(
      `INSERT INTO pension_connections
         (workspace_id, fund_id, label, credentials_encrypted, iv, auth_tag)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id::text AS id`,
      [
        workspaceId,
        input.fundId,
        input.label,
        input.encrypted,
        input.iv,
        input.authTag,
      ],
    );
    if (!row) throw new Error("Unable to save pension connection");
    return { id: toNumber(row.id) };
  });
}

export interface PensionCredentialsRecord {
  id: number;
  fundId: string;
  label: string;
  encrypted: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export async function getPensionCredentialsData(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<PensionCredentialsRecord | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{
      id: string;
      fundId: string;
      label: string;
      encrypted: Buffer;
      iv: Buffer;
      authTag: Buffer;
    }>(
      `SELECT id::text AS id, fund_id AS "fundId", label,
              credentials_encrypted AS encrypted, iv, auth_tag AS "authTag"
         FROM pension_connections
        WHERE id = $2 AND workspace_id = $1`,
      [workspaceId, id],
    );
    if (!row) return null;
    return {
      id: toNumber(row.id),
      fundId: row.fundId,
      label: row.label,
      encrypted: Buffer.from(row.encrypted),
      iv: Buffer.from(row.iv),
      authTag: Buffer.from(row.authTag),
    };
  });
}

export async function deletePensionConnectionData(
  client: SqlClient,
  workspaceId: string,
  id: number,
  options: { deleteAssets?: boolean } = {},
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const existing = await tx.get<{ fund_id: string }>(
      "SELECT fund_id FROM pension_connections WHERE id = $2 AND workspace_id = $1",
      [workspaceId, id],
    );
    await tx.query("DELETE FROM pension_connections WHERE id = $2 AND workspace_id = $1", [
      workspaceId,
      id,
    ]);
    if (!options.deleteAssets || !existing) return;
    const remainingRow = await tx.get<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM pension_connections
        WHERE workspace_id = $1 AND fund_id = $2`,
      [workspaceId, existing.fund_id],
    );
    const remaining = toNumber(remainingRow?.n);
    await tx.query(
      `DELETE FROM assets
        WHERE workspace_id = $1 AND (note LIKE $2 OR note LIKE $3)`,
      [workspaceId, `pension:${existing.fund_id}:${id}:%`, `pension:${id}:%`],
    );
    if (remaining === 0) {
      const fundPattern = `^pension:${escapeRegex(existing.fund_id)}:[0-9].*:.*$`;
      await tx.query(
        `DELETE FROM assets
          WHERE workspace_id = $1 AND note LIKE $2 AND note !~ $3`,
        [workspaceId, `pension:${existing.fund_id}:%`, fundPattern],
      );
    }
  });
}

export interface PensionConnectionSyncRecord {
  id: number;
  fundId: string;
  encrypted: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export async function getPensionConnectionForSync(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<PensionConnectionSyncRecord | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{
      id: string;
      fundId: string;
      encrypted: Buffer;
      iv: Buffer;
      authTag: Buffer;
    }>(
      `SELECT id::text AS id, fund_id AS "fundId",
              credentials_encrypted AS encrypted, iv, auth_tag AS "authTag"
         FROM pension_connections
        WHERE id = $2 AND workspace_id = $1`,
      [workspaceId, id],
    );
    if (!row) return null;
    return {
      id: toNumber(row.id),
      fundId: row.fundId,
      encrypted: Buffer.from(row.encrypted),
      iv: Buffer.from(row.iv),
      authTag: Buffer.from(row.authTag),
    };
  });
}

export async function listPensionConnectionsForSync(
  client: SqlClient,
  workspaceId: string,
): Promise<PensionConnectionSyncRecord[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      fundId: string;
      encrypted: Buffer;
      iv: Buffer;
      authTag: Buffer;
    }>(
      `SELECT id::text AS id, fund_id AS "fundId",
              credentials_encrypted AS encrypted, iv, auth_tag AS "authTag"
         FROM pension_connections
        WHERE workspace_id = $1
        ORDER BY id`,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: toNumber(row.id),
      fundId: row.fundId,
      encrypted: Buffer.from(row.encrypted),
      iv: Buffer.from(row.iv),
      authTag: Buffer.from(row.authTag),
    }));
  });
}

export async function createPensionSyncLog(
  client: SqlClient,
  workspaceId: string,
  connectionId: number,
  fundId: string,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO pension_sync_logs (workspace_id, connection_id, fund_id, status)
       VALUES ($1, $2, $3, 'running')
       RETURNING id::text AS id`,
      [workspaceId, connectionId, fundId],
    );
    if (!row) throw new Error("Unable to create pension sync log");
    return toNumber(row.id);
  });
}

export async function markPensionSyncLogProgress(
  client: SqlClient,
  workspaceId: string,
  logId: number,
  message: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `UPDATE pension_sync_logs SET status = 'running', message = $3
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, logId, message],
    );
  });
}

export async function markPensionSyncLogOtp(
  client: SqlClient,
  workspaceId: string,
  logId: number,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `UPDATE pension_sync_logs SET status = 'otp', message = 'otp'
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, logId],
    );
  });
}

export async function completePensionSyncLog(
  client: SqlClient,
  workspaceId: string,
  logId: number,
  accountsCount: number,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `UPDATE pension_sync_logs
          SET status = 'done', message = NULL, accounts_count = $3, completed_at = now()
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, logId, accountsCount],
    );
  });
}

export async function recordPensionSyncFailure(
  client: SqlClient,
  workspaceId: string,
  connectionId: number,
  logId: number | null,
  message: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      "UPDATE pension_connections SET last_error = $3 WHERE workspace_id = $1 AND id = $2",
      [workspaceId, connectionId, message],
    );
    if (logId != null) {
      await tx.query(
        `UPDATE pension_sync_logs
            SET status = 'error', message = $3, completed_at = now()
          WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, logId, message],
      );
    }
  });
}

export interface PensionSessionRecord {
  encrypted: Buffer | null;
  iv: Buffer | null;
  authTag: Buffer | null;
}

export async function getPensionSessionData(
  client: SqlClient,
  workspaceId: string,
  connectionId: number,
): Promise<PensionSessionRecord | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{
      encrypted: Buffer | null;
      iv: Buffer | null;
      authTag: Buffer | null;
    }>(
      `SELECT session_encrypted AS encrypted, session_iv AS iv,
              session_auth_tag AS "authTag"
         FROM pension_connections
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, connectionId],
    );
    if (!row) return null;
    return {
      encrypted: row.encrypted ? Buffer.from(row.encrypted) : null,
      iv: row.iv ? Buffer.from(row.iv) : null,
      authTag: row.authTag ? Buffer.from(row.authTag) : null,
    };
  });
}

export async function savePensionSessionData(
  client: SqlClient,
  workspaceId: string,
  connectionId: number,
  encrypted: Buffer,
  iv: Buffer,
  authTag: Buffer,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `UPDATE pension_connections
          SET session_encrypted = $3, session_iv = $4, session_auth_tag = $5
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, connectionId, encrypted, iv, authTag],
    );
  });
}

export interface PensionAssetAccountInput {
  accountNumber: string;
  label?: string | null;
  balance?: number | null;
  currency?: string | null;
  assetType?: string | null;
  quantity?: number | null;
  costBasis?: number | null;
  liquid?: boolean;
  feeDeposit?: number | null;
  feeBalance?: number | null;
  monthlyDeposit?: number | null;
  details?: Record<string, unknown> | null;
}

export async function replacePensionAssetsData(
  client: SqlClient,
  workspaceId: string,
  connectionId: number,
  accounts: PensionAssetAccountInput[],
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const conn = await tx.get<{ fund_id: string }>(
      "SELECT fund_id FROM pension_connections WHERE workspace_id = $1 AND id = $2",
      [workspaceId, connectionId],
    );
    const siblingRow = await tx.get<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM pension_connections
        WHERE workspace_id = $1 AND fund_id = $2`,
      [workspaceId, conn?.fund_id ?? null],
    );
    const siblingCount = conn ? toNumber(siblingRow?.n) : 1;
    const keyScope: string | number =
      conn && siblingCount > 1
        ? `${conn.fund_id}:${connectionId}`
        : (conn?.fund_id ?? connectionId);
    const prefix = `pension:${keyScope}:`;
    const fundPrefix = conn?.fund_id ? pensionKey(conn.fund_id, "") : null;
    const legacyPrefixes = conn?.fund_id
      ? [...new Set([pensionKey(connectionId, ""), pensionKey(conn.fund_id, "")])].filter(
          (candidate) => candidate !== prefix,
        )
      : [];
    const siblingRows = conn?.fund_id
      ? await tx.all<{ id: string }>(
          `SELECT id::text AS id FROM pension_connections
            WHERE workspace_id = $1 AND fund_id = $2 AND id <> $3`,
          [workspaceId, conn.fund_id, connectionId],
        )
      : [];
    const siblingIds = siblingRows.map((row) => toNumber(row.id));
    const findAssetId = async (note: string): Promise<string | undefined> => {
      const row = await tx.get<{ id: string }>(
        "SELECT id::text AS id FROM assets WHERE workspace_id = $1 AND note = $2 LIMIT 1",
        [workspaceId, note],
      );
      return row?.id;
    };
    const siblingOwns = async (account: string): Promise<boolean> => {
      if (!conn?.fund_id) return false;
      for (const siblingId of siblingIds) {
        if (
          await findAssetId(
            pensionKey(`${conn.fund_id}:${siblingId}`, account),
          )
        )
          return true;
      }
      return false;
    };
    const stale = async (stalePrefix: string) =>
      tx.all<{ id: string; note: string; hasHistory: boolean }>(
        `SELECT id::text AS id, note,
                EXISTS (SELECT 1 FROM asset_snapshots s WHERE s.asset_id = assets.id) AS "hasHistory"
           FROM assets
          WHERE workspace_id = $1 AND substr(note, 1, $2) = $3`,
        [workspaceId, stalePrefix.length, stalePrefix],
      );

    const keep = new Set<string>();
    for (const a of accounts) {
      const key = `pension:${keyScope}:${a.accountNumber}`;
      keep.add(key);
      if (a.balance == null) continue;
      const name = a.label ?? a.accountNumber;
      const currency = a.currency || "ILS";
      const details = a.details ? JSON.stringify(a.details) : null;
      let existingId = await findAssetId(key);
      if (!existingId && conn?.fund_id) {
        existingId = await findAssetId(pensionKey(connectionId, a.accountNumber));
        if (!existingId && !(await siblingOwns(a.accountNumber))) {
          existingId = await findAssetId(pensionKey(conn.fund_id, a.accountNumber));
        }
      }
      if (existingId) {
        await tx.query(
          `UPDATE assets
              SET manual_value = $2, name = $3, currency = $4, note = $5,
                  quantity = COALESCE($6::numeric, quantity),
                  cost_basis = COALESCE($7::numeric, cost_basis),
                  fee_deposit = COALESCE($8::numeric, fee_deposit),
                  fee_balance = COALESCE($9::numeric, fee_balance),
                  monthly_deposit = COALESCE($10::numeric, monthly_deposit),
                  details = COALESCE($11::jsonb, details)
            WHERE workspace_id = $1 AND id = $12`,
          [
            workspaceId,
            a.balance,
            name,
            currency,
            key,
            a.quantity ?? null,
            a.costBasis ?? null,
            a.feeDeposit ?? null,
            a.feeBalance ?? null,
            a.monthlyDeposit ?? null,
            details,
            existingId,
          ],
        );
      } else {
        await tx.query(
          `INSERT INTO assets
             (workspace_id, name, type, currency, manual_value, quantity, cost_basis,
              liquid, is_liability, note, fee_deposit, fee_balance, monthly_deposit, details)
           VALUES ($1, $2, $3, $4, $5, $6::numeric, $7::numeric, $8, false, $9,
                   $10::numeric, $11::numeric, $12::numeric, $13::jsonb)`,
          [
            workspaceId,
            name,
            a.assetType ?? "pension",
            currency,
            a.balance,
            a.quantity ?? null,
            a.costBasis ?? null,
            Boolean(a.liquid),
            key,
            a.feeDeposit ?? null,
            a.feeBalance ?? null,
            a.monthlyDeposit ?? null,
            details,
          ],
        );
      }
    }

    const old = [...(await stale(prefix))];
    for (const legacyPrefix of legacyPrefixes) {
      for (const o of await stale(legacyPrefix)) {
        if (!fundPrefix || !o.note.startsWith(fundPrefix)) {
          old.push(o);
          continue;
        }
        if (o.note.startsWith(prefix)) continue;
        const rest = o.note.slice(fundPrefix.length);
        if (rest.includes(":")) continue;
        if (await siblingOwns(rest)) continue;
        old.push(o);
      }
    }
    for (const o of old) {
      if (keep.has(o.note)) continue;
      if (o.hasHistory) {
        await tx.query(
          "UPDATE assets SET manual_value = 0 WHERE workspace_id = $1 AND id = $2",
          [workspaceId, o.id],
        );
      } else {
        await tx.query("DELETE FROM assets WHERE workspace_id = $1 AND id = $2", [
          workspaceId,
          o.id,
        ]);
      }
    }
    await tx.query(
      `UPDATE pension_connections SET last_sync_at = now(), last_error = NULL
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, connectionId],
    );
  });
}

export interface PensionSyncLogEntry {
  id: string;
  kind: "bank" | "investment";
  provider: string;
  status: string;
  message: string | null;
  count: number | null;
  startedAt: string;
  completedAt: string | null;
}

export async function listAllSyncLogsData(
  client: SqlClient,
  workspaceId: string,
  limit = 60,
): Promise<PensionSyncLogEntry[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const cleared = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = 'logs_cleared_at'",
      [workspaceId],
    );
    const clearedAt = cleared?.value ?? null;
    const bankRows = await tx.all<{
      provider: string;
      status: string;
      message: string | null;
      count: number | null;
      startedAt: string;
      completedAt: string | null;
    }>(
      `SELECT provider, status, error_message AS message, transactions_added AS count,
              ${wall("started_at")} AS "startedAt", ${wall("completed_at")} AS "completedAt"
         FROM sync_runs
        WHERE workspace_id = $1
          AND ($2::timestamptz IS NULL OR started_at > $2::timestamptz)
        ORDER BY id DESC LIMIT $3`,
      [workspaceId, clearedAt, limit],
    );
    const pensionRows = await tx.all<{
      id: string;
      provider: string;
      status: string;
      message: string | null;
      count: number | null;
      startedAt: string;
      completedAt: string | null;
    }>(
      `SELECT id::text AS id, fund_id AS provider, status, message,
              accounts_count AS count,
              ${wall("started_at")} AS "startedAt", ${wall("completed_at")} AS "completedAt"
         FROM pension_sync_logs
        WHERE workspace_id = $1
          AND ($2::timestamptz IS NULL OR started_at > $2::timestamptz)
        ORDER BY id DESC LIMIT $3`,
      [workspaceId, clearedAt, limit],
    );
    const combined: PensionSyncLogEntry[] = [
      ...bankRows.map((row, idx) => ({
        ...row,
        id: `bank-${idx}-${row.startedAt}`,
        kind: "bank" as const,
      })),
      ...pensionRows.map((row) => ({
        id: `inv-${row.id}`,
        kind: "investment" as const,
        provider: row.provider,
        status: row.status,
        message: row.message,
        count: row.count,
        startedAt: row.startedAt,
        completedAt: row.completedAt,
      })),
    ];
    return combined.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, limit);
  });
}

export async function clearAllSyncLogsData(
  client: SqlClient,
  workspaceId: string,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const pension = await tx.query(
      "DELETE FROM pension_sync_logs WHERE workspace_id = $1",
      [workspaceId],
    );
    const bank = await tx.query(
      `DELETE FROM sync_runs
        WHERE workspace_id = $1
          AND NOT EXISTS (
            SELECT 1 FROM transactions t
             WHERE t.workspace_id = $1 AND t.sync_run_id = sync_runs.id
          )`,
      [workspaceId],
    );
    const removed = (pension.rowCount ?? 0) + (bank.rowCount ?? 0);
    const nowSql = new Date().toISOString().replace("T", " ").slice(0, 19);
    await tx.query(
      `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
       VALUES ($1, 'logs_cleared_at', $2, now())
       ON CONFLICT (workspace_id, key) DO UPDATE
         SET value = excluded.value, updated_at = now()`,
      [workspaceId, nowSql],
    );
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, after_json)
       VALUES ($1, 'local', 'sync.logs.clear', 'sync_logs', $2::jsonb)`,
      [workspaceId, JSON.stringify({ removed })],
    );
    return removed;
  });
}
