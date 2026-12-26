import "server-only";

import {
  deleteWatchOnlyWalletRow,
  getWatchOnlyWalletRow,
  getWorkspaceSetting,
  listWatchOnlyWalletRows,
  setWorkspaceSetting,
  updateWatchOnlyWalletSnapshot,
  upsertWatchOnlyWallet,
  type WatchOnlyWalletRow,
} from "@penny/db";
import { writeAudit } from "@/server/audit/audit";
import { requireV3Database } from "@/server/v3/db";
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

function rowOf(row: WatchOnlyWalletRow): WatchOnlyWallet {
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

export async function listWatchOnlyWallets(workspaceId: number): Promise<WatchOnlyWallet[]> {
  const rows = await listWatchOnlyWalletRows(requireV3Database(), workspaceId);
  return rows.map(rowOf);
}

/** Wallet tracking is opt-in: the first added public address turns on read-only public lookups. */
export async function addWatchOnlyWallet(
  workspaceId: number,
  input: { label: string; network: string; address: string },
): Promise<WatchOnlyWallet> {
  const label = input.label?.trim().slice(0, 80);
  if (!label) throw new Error("Wallet label is required");
  const network = input.network as WatchNetwork;
  if (!["bitcoin", "ethereum", "solana"].includes(network)) throw new Error("Unsupported network");
  if (input.address == null) throw new Error("Address is required");
  const checked = validateWatchAddress(network, input.address);
  if (!checked.ok) throw new Error(checked.error);
  const db = requireV3Database();
  const wallet = await upsertWatchOnlyWallet(db, workspaceId, {
    label,
    network,
    address: checked.address,
  });
  await setWorkspaceSetting(db, String(workspaceId), OPT_IN_KEY, "true");
  await writeAudit({
    workspaceId,
    actor: "user",
    action: "crypto_watch.add",
    entityType: "watch_only_wallets",
    entityId: String(wallet.id),
    after: { label, network, address: checked.address },
  });
  return rowOf(wallet);
}

export async function deleteWatchOnlyWallet(workspaceId: number, id: number): Promise<boolean> {
  const db = requireV3Database();
  const changed = await deleteWatchOnlyWalletRow(db, workspaceId, id);
  if (changed)
    await writeAudit({
      workspaceId,
      actor: "user",
      action: "crypto_watch.delete",
      entityType: "watch_only_wallets",
      entityId: String(id),
    });
  return changed;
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
  const db = requireV3Database();
  const row = await getWatchOnlyWalletRow(db, workspaceId, id);
  if (!row) throw new Error("Unknown wallet");
  const wallet = rowOf(row);
  if ((await getWorkspaceSetting(db, String(workspaceId), OPT_IN_KEY)) !== "true")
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
    const updated = await updateWatchOnlyWalletSnapshot(db, workspaceId, id, {
      balance: value.native,
      priceUsd: value.priceUsd,
      valueUsd: value.valueUsd,
    });
    if (!updated) throw new Error("Unknown wallet");
    return rowOf(updated);
  } finally {
    clearTimeout(timer);
  }
}
