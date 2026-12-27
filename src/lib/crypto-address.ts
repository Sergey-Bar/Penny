/** Public-address-only watch wallets. No private keys are ever accepted or stored. */
export const WATCH_NETWORKS = ["bitcoin", "ethereum", "solana"] as const;
export type WatchNetwork = (typeof WATCH_NETWORKS)[number];

const PRIVATE_KEY_WORDS = /private|secret|seed|mnemonic|passphrase|xprv|wif/i;

/** Validates a public address and rejects any payload that looks like a secret. */
export function validateWatchAddress(
  network: WatchNetwork,
  address: string,
): { ok: true; address: string } | { ok: false; error: string } {
  const clean = address.trim();
  if (!clean || clean.length > 128) return { ok: false, error: "Invalid address" };
  if (PRIVATE_KEY_WORDS.test(clean))
    return { ok: false, error: "Only a public address is allowed" };
  if (network === "bitcoin") {
    return /^(bc1[a-z0-9]{25,87}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(clean)
      ? { ok: true, address: clean }
      : { ok: false, error: "Invalid Bitcoin address" };
  }
  if (network === "ethereum") {
    return /^0x[a-fA-F0-9]{40}$/.test(clean)
      ? { ok: true, address: clean }
      : { ok: false, error: "Invalid Ethereum address" };
  }
  if (network === "solana") {
    return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(clean)
      ? { ok: true, address: clean }
      : { ok: false, error: "Invalid Solana address" };
  }
  return { ok: false, error: "Unsupported network" };
}

export function watchAddressUrl(network: WatchNetwork, address: string): string {
  if (network === "bitcoin") return `https://blockstream.info/api/address/${address}`;
  if (network === "ethereum")
    return `https://api.blockchair.com/ethereum/dashboards/address/${address}`;
  return `https://public-api.solscan.io/account/${address}`;
}

export interface WatchBalance {
  native: number | null;
  /** USD price is optional; missing price must stay null, not zero. */
  priceUsd: number | null;
  valueUsd: number | null;
}

/** Parses a read-only provider response; unknown shapes return native=null rather than a guess. */
export function parseWatchBalance(
  network: WatchNetwork,
  payload: unknown,
): { native: number | null; symbol: string } {
  if (network === "bitcoin") {
    const p = payload as { chain_stats?: { funded_txo_sum?: number; spent_txo_sum?: number } };
    const funded = p?.chain_stats?.funded_txo_sum;
    const spent = p?.chain_stats?.spent_txo_sum;
    if (typeof funded !== "number" || typeof spent !== "number")
      return { native: null, symbol: "BTC" };
    return { native: (funded - spent) / 1e8, symbol: "BTC" };
  }
  if (network === "ethereum") {
    const p = payload as { data?: Record<string, { address?: { balance?: number } }> };
    const first = p?.data ? Object.values(p.data)[0] : undefined;
    const wei = first?.address?.balance;
    if (typeof wei !== "number") return { native: null, symbol: "ETH" };
    return { native: wei / 1e18, symbol: "ETH" };
  }
  const p = payload as { data?: { lamports?: number } };
  if (typeof p?.data?.lamports !== "number") return { native: null, symbol: "SOL" };
  return { native: p.data.lamports / 1e9, symbol: "SOL" };
}

export function watchValue(native: number | null, priceUsd: number | null): WatchBalance {
  return {
    native,
    priceUsd,
    valueUsd: native != null && priceUsd != null ? native * priceUsd : null,
  };
}
