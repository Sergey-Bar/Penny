// Accounts, integrations, alerts, markets and sync repository.

// Price alerts, market watchlist and device notifications for the connections domain.
import { withWorkspace, type SqlClient } from "../client";

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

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

export interface PriceAlertRow {
  id: number;
  symbol: string;
  direction: "above" | "below";
  price: number;
  active: boolean;
  triggeredAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
}

const ALERT_SELECT = `SELECT id::text AS id, symbol, direction, price::text AS price, active,
  to_char(triggered_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "triggeredAt",
  to_char(delivered_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "deliveredAt",
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "createdAt"
  FROM price_alerts`;

function alertOf(row: {
  id: string;
  symbol: string;
  direction: "above" | "below";
  price: string;
  active: boolean;
  triggeredAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
}): PriceAlertRow {
  return { ...row, id: toNumber(row.id), price: toNumber(row.price) };
}

export async function listPriceAlerts(
  client: SqlClient,
  workspaceId: string,
): Promise<PriceAlertRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<Parameters<typeof alertOf>[0]>(
      `${ALERT_SELECT} WHERE workspace_id = $1 ORDER BY active DESC, symbol`,
      [workspaceId],
    );
    return rows.map(alertOf);
  });
}

export async function createPriceAlert(
  client: SqlClient,
  workspaceId: string,
  symbol: string,
  direction: "above" | "below",
  price: number,
): Promise<PriceAlertRow | null> {
  const clean = symbol.trim().toUpperCase();
  if (!/^[A-Z0-9.^=-]{1,20}$/.test(clean) || !Number.isFinite(price) || price <= 0) return null;
  if (direction !== "above" && direction !== "below") return null;
  return withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `INSERT INTO price_alerts (workspace_id, symbol, direction, price)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (workspace_id, symbol, direction, price) DO UPDATE SET active = true, triggered_at = NULL`,
      [workspaceId, clean, direction, price],
    );
    const row = await tx.get<Parameters<typeof alertOf>[0]>(
      `${ALERT_SELECT} WHERE workspace_id = $1 AND symbol = $2 AND direction = $3 AND price = $4`,
      [workspaceId, clean, direction, price],
    );
    if (!row) return null;
    const alert = alertOf(row);
    await audit(tx, workspaceId, "alert.create", "price_alerts", alert.id, null, alert);
    return alert;
  });
}

export async function deletePriceAlert(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<Parameters<typeof alertOf>[0]>(
      `${ALERT_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!before) return false;
    await tx.query("DELETE FROM price_alerts WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      id,
    ]);
    await audit(tx, workspaceId, "alert.delete", "price_alerts", id, alertOf(before), null);
    return true;
  });
}

/** Records the delivery of the alerts that were actually sent to the household. */
export async function markPriceAlertsDelivered(
  client: SqlClient,
  workspaceId: string,
  ids: number[],
): Promise<void> {
  if (ids.length === 0) return;
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `UPDATE price_alerts SET delivered_at = now()
        WHERE workspace_id = $1 AND id = ANY($2::bigint[])`,
      [workspaceId, ids],
    );
  });
}

/** Marks every active threshold the current quote has crossed; returns the newly triggered rows. */
export async function evaluatePriceAlerts(
  client: SqlClient,
  workspaceId: string,
  quotes: Map<string, { price: number } | null>,
): Promise<PriceAlertRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<Parameters<typeof alertOf>[0]>(
      `${ALERT_SELECT} WHERE workspace_id = $1 AND active ORDER BY active DESC, symbol`,
      [workspaceId],
    );
    const triggered: PriceAlertRow[] = [];
    for (const row of rows) {
      const alert = alertOf(row);
      const quote = quotes.get(alert.symbol.toUpperCase());
      if (!quote || !Number.isFinite(quote.price)) continue;
      if (
        (alert.direction === "above" && quote.price >= alert.price) ||
        (alert.direction === "below" && quote.price <= alert.price)
      ) {
        await tx.query(
          `UPDATE price_alerts
              SET active = false, triggered_at = now(), delivered_at = NULL
            WHERE workspace_id = $1 AND id = $2`,
          [workspaceId, alert.id],
        );
        triggered.push({
          ...alert,
          active: false,
          triggeredAt: new Date().toISOString(),
          deliveredAt: null,
        });
      }
    }
    return triggered;
  });
}

export async function listWatchedSymbols(
  client: SqlClient,
  workspaceId: string,
): Promise<string[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ symbol: string }>(
      "SELECT symbol FROM market_watchlist WHERE workspace_id = $1 ORDER BY added_at, symbol",
      [workspaceId],
    );
    return rows.map((r) => r.symbol);
  });
}

export async function addWatchedSymbol(
  client: SqlClient,
  workspaceId: string,
  symbol: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      "INSERT INTO market_watchlist (workspace_id, symbol) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [workspaceId, symbol],
    );
    await audit(tx, workspaceId, "watchlist.add", "market_watchlist", symbol, null, { symbol });
  });
}

export async function removeWatchedSymbol(
  client: SqlClient,
  workspaceId: string,
  symbol: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query("DELETE FROM market_watchlist WHERE workspace_id = $1 AND symbol = $2", [
      workspaceId,
      symbol,
    ]);
    await audit(tx, workspaceId, "watchlist.remove", "market_watchlist", symbol, { symbol }, null);
  });
}

export interface BankCredentialRecord {
  id: number;
  provider: string;
  label: string;
  requiresManualTwoFactor: boolean;
  encrypted: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export interface BankCredentialInput {
  provider: string;
  label: string;
  encrypted: Buffer;
  iv: Buffer;
  authTag: Buffer;
  requiresManualTwoFactor?: boolean;
}

function credentialOf(row: {
  id: string;
  provider: string;
  label: string;
  requires_manual_two_factor: boolean;
  credentials_encrypted: Buffer;
  iv: Buffer;
  auth_tag: Buffer;
}): BankCredentialRecord {
  return {
    id: toNumber(row.id),
    provider: row.provider,
    label: row.label,
    requiresManualTwoFactor: row.requires_manual_two_factor,
    encrypted: row.credentials_encrypted,
    iv: row.iv,
    authTag: row.auth_tag,
  };
}

export async function getBankCredential(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<BankCredentialRecord | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<Parameters<typeof credentialOf>[0]>(
      `SELECT id::text AS id, provider, label, requires_manual_two_factor,
              credentials_encrypted, iv, auth_tag
         FROM bank_credentials WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    return row ? credentialOf(row) : null;
  });
}

export async function listBankCredentialMeta(
  client: SqlClient,
  workspaceId: string,
): Promise<Pick<BankCredentialRecord, "id" | "provider" | "label" | "requiresManualTwoFactor">[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      provider: string;
      label: string;
      requires_manual_two_factor: boolean;
    }>(
      `SELECT id::text AS id, provider, label, requires_manual_two_factor
         FROM bank_credentials WHERE workspace_id = $1 ORDER BY created_at, id`,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: toNumber(row.id),
      provider: row.provider,
      label: row.label,
      requiresManualTwoFactor: row.requires_manual_two_factor,
    }));
  });
}

export async function saveBankCredential(
  client: SqlClient,
  workspaceId: string,
  input: BankCredentialInput,
  id?: number,
): Promise<BankCredentialRecord> {
  return withWorkspace(client, workspaceId, async (tx) => {
    if (id !== undefined) {
      const existing = await tx.get<Parameters<typeof credentialOf>[0]>(
        `SELECT id::text AS id, provider, label, requires_manual_two_factor,
                credentials_encrypted, iv, auth_tag
           FROM bank_credentials WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, id],
      );
      if (!existing) throw new Error("credential not found");
      await tx.query(
        `UPDATE bank_credentials
            SET label = $3, credentials_encrypted = $4, iv = $5, auth_tag = $6,
                requires_manual_two_factor = COALESCE($7, requires_manual_two_factor), updated_at = now()
          WHERE workspace_id = $1 AND id = $2`,
        [
          workspaceId,
          id,
          input.label,
          input.encrypted,
          input.iv,
          input.authTag,
          input.requiresManualTwoFactor ?? null,
        ],
      );
      await audit(
        tx,
        workspaceId,
        "credential.update",
        "bank_credentials",
        id,
        {
          provider: existing.provider,
          label: existing.label,
          requiresManualTwoFactor: existing.requires_manual_two_factor,
        },
        {
          provider: existing.provider,
          label: input.label,
          requiresManualTwoFactor:
            input.requiresManualTwoFactor ?? existing.requires_manual_two_factor,
        },
      );
    } else {
      const inserted = await tx.get<{ id: string }>(
        `INSERT INTO bank_credentials
           (workspace_id, provider, label, credentials_encrypted, iv, auth_tag, requires_manual_two_factor)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id::text AS id`,
        [
          workspaceId,
          input.provider,
          input.label,
          input.encrypted,
          input.iv,
          input.authTag,
          input.requiresManualTwoFactor === true,
        ],
      );
      id = toNumber(inserted?.id);
      await audit(tx, workspaceId, "credential.create", "bank_credentials", id, null, {
        provider: input.provider,
        label: input.label,
      });
    }
    const saved = await tx.get<Parameters<typeof credentialOf>[0]>(
      `SELECT id::text AS id, provider, label, requires_manual_two_factor,
              credentials_encrypted, iv, auth_tag
         FROM bank_credentials WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!saved) throw new Error("credential not found");
    return credentialOf(saved);
  });
}
