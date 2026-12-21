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
  id: string; symbol: string; direction: "above" | "below"; price: string; active: boolean;
  triggeredAt: string | null; deliveredAt: string | null; createdAt: string;
}): PriceAlertRow {
  return { ...row, id: toNumber(row.id), price: toNumber(row.price) };
}

export async function listPriceAlerts(client: SqlClient, workspaceId: string): Promise<PriceAlertRow[]> {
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

export async function deletePriceAlert(client: SqlClient, workspaceId: string, id: number): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<Parameters<typeof alertOf>[0]>(
      `${ALERT_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!before) return false;
    await tx.query("DELETE FROM price_alerts WHERE workspace_id = $1 AND id = $2", [workspaceId, id]);
    await audit(tx, workspaceId, "alert.delete", "price_alerts", id, alertOf(before), null);
    return true;
  });
}

export async function listWatchedSymbols(client: SqlClient, workspaceId: string): Promise<string[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ symbol: string }>(
      "SELECT symbol FROM market_watchlist WHERE workspace_id = $1 ORDER BY added_at, symbol",
      [workspaceId],
    );
    return rows.map((r) => r.symbol);
  });
}

export async function addWatchedSymbol(client: SqlClient, workspaceId: string, symbol: string): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      "INSERT INTO market_watchlist (workspace_id, symbol) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [workspaceId, symbol],
    );
    await audit(tx, workspaceId, "watchlist.add", "market_watchlist", symbol, null, { symbol });
  });
}

export async function removeWatchedSymbol(client: SqlClient, workspaceId: string, symbol: string): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query("DELETE FROM market_watchlist WHERE workspace_id = $1 AND symbol = $2", [workspaceId, symbol]);
    await audit(tx, workspaceId, "watchlist.remove", "market_watchlist", symbol, { symbol }, null);
  });
}
