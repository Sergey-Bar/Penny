import "server-only";

import { getDb } from "@/server/db";
import { writeAudit } from "@/server/audit/audit";
import { getWorkspaceSetting, setWorkspaceSetting } from "@/server/db/queries/settings";
import {
  parseWatchBalance,
  validateWatchAddress,
  watchAddressUrl,
  watchValue,
  type WatchNetwork,
} from "@/lib/crypto-address";

export interface WatchOnlyWallet {
  id: number;
  label: string;
  network: WatchNetwork;
  address: string;
  balance: number | null;
  priceUsd: number | null;
  valueUsd: number | null;
  cachedAt: string | null;
  createdAt: string;
}

const OPT_IN_KEY = "crypto_watch_enabled";

function rowOf(row: Record<string, unknown>): WatchOnlyWallet {
  return {
    id: Number(row.id),
    label: String(row.label),
    network: row.network as WatchNetwork,
    address: String(row.address),
    balance: row.balance == null ? null : Number(row.balance),
    priceUsd: row.price_usd == null ? null : Number(row.price_usd),
    valueUsd: row.value_usd == null ? null : Number(row.value_usd),
    cachedAt: row.cached_at == null ? null : String(row.cached_at),
    createdAt: String(row.created_at),
  };
}

export function listWatchOnlyWallets(workspaceId: number): WatchOnlyWallet[] {
  return (
    getDb()
      .prepare(
        `SELECT id, label, network, address, balance, price_usd, value_usd,
                cached_at, created_at
           FROM watch_only_wallets WHERE workspace_id = ? ORDER BY label COLLATE NOCASE, id`,
      )
      .all(workspaceId) as Record<string, unknown>[]
  ).map(rowOf);
}

/** Wallet tracking is opt-in: the first added public address turns on read-only public lookups. */
export function addWatchOnlyWallet(
  workspaceId: number,
  input: { label: string; network: string; address: string },
): WatchOnlyWallet {
  const label = input.label?.trim().slice(0, 80);
  if (!label) throw new Error("Wallet label is required");
  const network = input.network as WatchNetwork;
  if (!["bitcoin", "ethereum", "solana"].includes(network)) throw new Error("Unsupported network");
  if (input.address == null) throw new Error("Address is required");
  const checked = validateWatchAddress(network, input.address);
  if (!checked.ok) throw new Error(checked.error);
  const db = getDb();
  db.prepare(
    `INSERT INTO watch_only_wallets (workspace_id, label, network, address)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(workspace_id, network, address) DO UPDATE SET label = excluded.label`,
  ).run(workspaceId, label, network, checked.address);
  setWorkspaceSetting(workspaceId, OPT_IN_KEY, "true");
  const wallet = listWatchOnlyWallets(workspaceId).find(
    (row) => row.network === network && row.address === checked.address,
  )!;
  writeAudit({
    workspaceId,
    actor: "user",
    action: "crypto_watch.add",
    entityType: "watch_only_wallets",
    entityId: String(wallet.id),
    after: { label, network, address: checked.address },
  });
  return wallet;
}

export function deleteWatchOnlyWallet(workspaceId: number, id: number): boolean {
  const changed = getDb()
    .prepare("DELETE FROM watch_only_wallets WHERE id = ? AND workspace_id = ?")
    .run(id, workspaceId).changes;
  if (changed > 0)
    writeAudit({
      workspaceId,
      actor: "user",
      action: "crypto_watch.delete",
      entityType: "watch_only_wallets",
      entityId: String(id),
    });
  return changed > 0;
}

/**
 * Reads a public address from its read-only explorer. Missing price stays null (no invented value);
 * a provider error keeps the previous cached balance. No API keys or private keys are involved.
 */
export async function syncWatchOnlyWallet(
  workspaceId: number,
  id: number,
  deps: {
    fetcher?: typeof fetch;
    priceUsd?: Partial<Record<WatchNetwork, number | null>>;
  } = {},
): Promise<WatchOnlyWallet> {
  const wallet = listWatchOnlyWallets(workspaceId).find((row) => row.id === id);
  if (!wallet) throw new Error("Unknown wallet");
  if (getWorkspaceSetting(workspaceId, OPT_IN_KEY) !== "true")
    throw new Error("Watch-only tracking is not enabled");
  const fetcher = deps.fetcher ?? fetch;
  const url = watchAddressUrl(wallet.network, wallet.address);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetcher(url, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!response.ok) throw new Error(`Provider returned ${response.status}`);
    const payload = (await response.json()) as unknown;
    const parsed = parseWatchBalance(wallet.network, payload);
    const price = deps.priceUsd?.[wallet.network] ?? null;
    const value = watchValue(parsed.native, price);
    getDb()
      .prepare(
        `UPDATE watch_only_wallets
            SET balance = ?, price_usd = ?, value_usd = ?, cached_at = datetime('now')
          WHERE id = ? AND workspace_id = ?`,
      )
      .run(value.native, value.priceUsd, value.valueUsd, id, workspaceId);
    return listWatchOnlyWallets(workspaceId).find((row) => row.id === id)!;
  } finally {
    clearTimeout(timer);
  }
}
