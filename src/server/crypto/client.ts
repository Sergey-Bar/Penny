import "server-only";

import crypto from "node:crypto";
import { currencyInfo } from "@/lib/currencies";
import { redact } from "@/server/lib/redact";
import { finiteOrZero } from "@/lib/finite";

/**
 * Read-only balances from Coinbase, Binance and Kraken. A key with withdrawal permission is refused
 * before any request is used to sync, and this adapter never exposes trade, deposit or withdraw.
 */
export type CryptoExchange = "coinbase" | "binance" | "kraken";

export interface CryptoConfig {
  exchange: CryptoExchange | string;
  apiKey: string;
  apiSecret: string;
  passphrase?: string;
  baseUrl?: string;
}

export interface CryptoBalance {
  asset: string;
  amount: number;
  /** Value when the exchange reports it; otherwise the caller prices it later. */
  valueIls?: number | null;
}

export class CryptoError extends Error {
  constructor(
    readonly code:
      "unauthorized" | "withdrawal_enabled" | "unsupported" | "unavailable" | "bad_response",
    message: string,
    readonly retryable = false,
  ) {
    super(message);
  }
}

type FetchFn = typeof fetch;
const BASES: Record<CryptoExchange, string> = {
  coinbase: "https://api.coinbase.com",
  binance: "https://api.binance.com",
  kraken: "https://api.kraken.com",
};

const record = (value: unknown): Record<string, unknown> =>
  value != null && typeof value === "object" ? (value as Record<string, unknown>) : {};
const num = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value);
  return finiteOrZero(n);
};
const hmac = (algorithm: string, secret: string | Buffer, value: string): string =>
  crypto.createHmac(algorithm, secret).update(value).digest("hex");

export class CryptoClient {
  readonly exchange: CryptoExchange;
  private readonly base: string;

  constructor(
    private readonly config: CryptoConfig,
    private readonly fetchImpl: FetchFn = fetch,
  ) {
    const exchange = config.exchange.trim().toLowerCase();
    if (!["coinbase", "binance", "kraken"].includes(exchange))
      throw new CryptoError("unsupported", `Unknown crypto exchange: ${config.exchange}`);
    if (!config.apiKey.trim() || !config.apiSecret.trim())
      throw new CryptoError("unauthorized", "Crypto API key and secret are required");
    this.exchange = exchange as CryptoExchange;
    this.base = (config.baseUrl?.trim() || BASES[this.exchange]).replace(/\/+$/, "");
  }

  async balances(): Promise<CryptoBalance[]> {
    if (this.exchange === "binance") return this.binanceBalances();
    if (this.exchange === "coinbase") return this.coinbaseBalances();
    return this.krakenBalances();
  }

  private async get(url: string, init?: RequestInit): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        ...init,
        signal: AbortSignal.timeout(30_000),
        cache: "no-store",
      });
    } catch (error) {
      throw new CryptoError(
        "unavailable",
        redact(error instanceof Error ? error.message : String(error)),
        true,
      );
    }
    const raw = await response.text();
    if (response.status === 401 || response.status === 403)
      throw new CryptoError("unauthorized", `Exchange rejected the key (HTTP ${response.status})`);
    // Binance, Coinbase and Kraken answer 429 when a key or IP sends too many requests; it passes.
    if (response.status === 429)
      throw new CryptoError("unavailable", "Exchange rate limit reached (HTTP 429)", true);
    if (!response.ok)
      throw new CryptoError(
        "unavailable",
        `Exchange request failed (HTTP ${response.status})`,
        response.status >= 500,
      );
    try {
      return JSON.parse(raw);
    } catch {
      throw new CryptoError("bad_response", "Exchange response was not JSON");
    }
  }

  private async binanceBalances(): Promise<CryptoBalance[]> {
    const query = `timestamp=${Date.now()}&recvWindow=5000`;
    const signature = hmac("sha256", this.config.apiSecret, query);
    const payload = record(
      await this.get(`${this.base}/api/v3/account?${query}&signature=${signature}`, {
        headers: { "X-MBX-APIKEY": this.config.apiKey },
      }),
    );
    if (payload.canWithdraw === true)
      throw new CryptoError(
        "withdrawal_enabled",
        "This Binance key can withdraw. Create a read-only key (canWithdraw = false) and connect again.",
      );
    const balances = Array.isArray(payload.balances) ? payload.balances : [];
    // A coin in Simple Earn Flexible comes back as its own "LD" code; one row per coin.
    const totals = new Map<string, number>();
    for (const row of balances.map((item) => record(item))) {
      const asset = binanceAsset(String(row.asset ?? ""));
      if (!asset) continue;
      totals.set(asset, (totals.get(asset) ?? 0) + num(row.free) + num(row.locked));
    }
    return [...totals]
      .map(([asset, amount]) => ({ asset, amount }))
      .filter((row) => row.amount !== 0);
  }

  /**
   * Coinbase returns 49 accounts per page by default (at most 250) and says `has_next` with a
   * `cursor` for the rest; a wallet with more coins than one page must be read to the end.
   */
  private async coinbaseBalances(): Promise<CryptoBalance[]> {
    const path = "/api/v3/brokerage/accounts";
    const accounts: unknown[] = [];
    const seen = new Set<string>();
    let cursor = "";
    for (;;) {
      // The signature covers the path only; query parameters are not part of it.
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const signature = hmac("sha256", this.config.apiSecret, `${timestamp}GET${path}`);
      const query = new URLSearchParams({ limit: "250" });
      if (cursor) query.set("cursor", cursor);
      const payload = record(
        await this.get(`${this.base}${path}?${query}`, {
          headers: {
            "CB-ACCESS-KEY": this.config.apiKey,
            "CB-ACCESS-SIGN": signature,
            "CB-ACCESS-TIMESTAMP": timestamp,
            "CB-ACCESS-PASSPHRASE": this.config.passphrase ?? "",
          },
        }),
      );
      if (Array.isArray(payload.accounts)) accounts.push(...payload.accounts);
      const next = typeof payload.cursor === "string" ? payload.cursor : "";
      if (payload.has_next !== true) break;
      if (!next) throw new CryptoError("bad_response", "Coinbase gave no cursor for the next page");
      if (seen.has(next))
        throw new CryptoError("bad_response", "Coinbase repeated an accounts page cursor");
      seen.add(next);
      cursor = next;
    }
    return accounts
      .map((row) => record(row))
      .map((row) => {
        // Funds reserved by open orders sit in `hold`, outside `available_balance`; both are owned.
        const available = record(row.available_balance);
        return {
          asset: String(available.currency ?? row.currency ?? ""),
          amount: num(available.value) + num(record(row.hold).value),
        };
      })
      .filter((row) => row.asset && row.amount !== 0);
  }

  private async krakenBalances(): Promise<CryptoBalance[]> {
    const path = "/0/private/Balance";
    const nonce = Date.now().toString();
    const body = new URLSearchParams({ nonce }).toString();
    const secret = Buffer.from(this.config.apiSecret, "base64");
    const signature = crypto
      .createHmac("sha512", secret)
      .update(
        path +
          crypto
            .createHash("sha256")
            .update(nonce + body)
            .digest(),
      )
      .digest("base64");
    const payload = record(
      await this.get(`${this.base}${path}`, {
        method: "POST",
        headers: {
          "API-Key": this.config.apiKey,
          "API-Sign": signature,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
      }),
    );
    if (Array.isArray(payload.error) && payload.error.length > 0) {
      const errors = payload.error.map(String);
      const detail = redact(errors.join(", "));
      // An outage or a rate limit says nothing about the key, and a later sync can succeed.
      if (errors.every((error) => KRAKEN_TRANSIENT.test(error)))
        throw new CryptoError("unavailable", `Kraken is unavailable right now: ${detail}`, true);
      throw new CryptoError("unauthorized", `Kraken refused the key: ${detail}`);
    }
    // Spot, staked and earning balances of a coin come under separate codes; one row per coin.
    const totals = new Map<string, number>();
    for (const [code, value] of Object.entries(record(payload.result))) {
      const asset = krakenAsset(code);
      totals.set(asset, (totals.get(asset) ?? 0) + num(value));
    }
    return [...totals]
      .map(([asset, amount]) => ({ asset, amount }))
      .filter((row) => row.amount !== 0);
  }
}

/**
 * The Yahoo Finance symbol that prices one unit of a balance. A bare coin code is a stock ticker
 * there (BTC and ETH are Grayscale's mini trust ETFs), so a coin is quoted by its USD pair
 * (BTC-USD, XNO-USD). Fiat cash has no quote: it is worth its amount in its own currency.
 */
export function quoteSymbol(asset: string): string | null {
  const code = asset.trim().toUpperCase();
  return currencyInfo(code)?.kind === "fiat" ? null : `${code}-USD`;
}

/**
 * Kraken answers HTTP 200 with an error list. These errors come from Kraken's side or from
 * request pacing (EService:Unavailable, EService:Busy, EAPI:Rate limit exceeded,
 * EGeneral:Temporary lockout, EGeneral:Internal error); the rest (EAPI:Invalid key,
 * EGeneral:Permission denied ...) need the user to act.
 */
const KRAKEN_TRANSIENT =
  /^(EService:|EAPI:Rate limit exceeded|EGeneral:Temporary lockout|EGeneral:Internal error)/;

const KRAKEN_ALIASES: Record<string, string> = {
  XXBT: "BTC",
  XBT: "BTC",
  XETH: "ETH",
  ETH2: "ETH",
  XXDG: "DOGE",
  XXRP: "XRP",
  XXLM: "XLM",
  XXMR: "XMR",
  // Kraken still reports Nano under its pre-2021 ticker; Binance and the market use XNO.
  NANO: "XNO",
  ZUSD: "USD",
  ZEUR: "EUR",
  ZGBP: "GBP",
  ZJPY: "JPY",
};

/**
 * Kraken's oldest assets carry an X (crypto) or Z (fiat) prefix. Later listings do not, and some of
 * them start with X or Z themselves (ZEUS, ZETA), so only these codes lose their first letter.
 */
const KRAKEN_PREFIXED = new Set([
  "XETC",
  "XETH",
  "XLTC",
  "XMLN",
  "XREP",
  "XXBT",
  "XXDG",
  "XXLM",
  "XXMR",
  "XXRP",
  "XZEC",
  "ZAUD",
  "ZCAD",
  "ZEUR",
  "ZGBP",
  "ZJPY",
  "ZUSD",
]);

/**
 * Binance lists a coin held in Simple Earn Flexible as "LD" + its code ("LDBTC", "LDXNO", "LDUSDT")
 * in the spot account; it is the same coin as the spot balance. LDO (Lido DAO) is a coin of its own
 * that only starts with those letters (its Earn balance is "LDLDO").
 */
export function binanceAsset(asset: string): string {
  return asset.startsWith("LD") && asset !== "LDO" && asset.length > 2 ? asset.slice(2) : asset;
}

/**
 * Kraken marks staked, earning and held balances with a suffix ("DOT.S", "XBT.F", "USD.HOLD"), and
 * bonded staking adds the lock length ("DOT28.S"). They are the same asset as the spot balance.
 */
function krakenAsset(asset: string): string {
  const [base, suffix] = asset.split(".", 2);
  const code = suffix === "S" ? base.replace(/\d+$/, "") : base;
  return KRAKEN_ALIASES[code] ?? (KRAKEN_PREFIXED.has(code) ? code.slice(1) : code);
}
