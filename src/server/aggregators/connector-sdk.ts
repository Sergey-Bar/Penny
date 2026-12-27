import { BYOP_PROVIDERS, connectByop, type ByopProvider } from "./byop";
import type { ScrapedAccount, ScrapedTransaction } from "@/server/scrapers/types";

/**
 * Common contract for optional connectors: connect, test, list external accounts, fetch
 * transactions, fetch balances, fetch metadata, revoke and report status. The BYOP adapters keep
 * the user's own credentials; nothing here stores or transmits a shared Penny credential.
 */

export interface ConnectorAccount {
  externalId: string;
  accountNumber: string;
  name: string | null;
  balance: number | null;
  currency: string | null;
}

export interface ConnectorMetadata {
  provider: ByopProvider;
  region: string | null;
  authKind: "api_key" | "token" | "oauth" | "jwt" | "browser";
  historyLimit: string;
  lastVerified: string;
  termsUrl: string;
}

export interface ConnectorStatusInput {
  credentialExpiresAt?: string | null;
  consentExpiresAt?: string | null;
  lastSuccessAt?: string | null;
  lastErrorCode?: string | null;
  now?: string;
}

export type ConnectorStatus =
  | "active"
  | "expiring_soon"
  | "expired"
  | "reconnecting"
  | "needs_credential_update"
  | "consent_revoked"
  | "unavailable"
  | "unsupported";

const WEEK_MS = 7 * 86_400_000;

/** Pure state mapping used by the connection UI and sync status. */
export function connectorStatus(input: ConnectorStatusInput): ConnectorStatus {
  const now = Date.parse(input.now ?? new Date().toISOString());
  const expiry = input.consentExpiresAt ?? input.credentialExpiresAt ?? null;
  if (expiry) {
    const at = Date.parse(expiry);
    if (Number.isFinite(at)) {
      if (at <= now) return "expired";
      if (at - now <= WEEK_MS) return "expiring_soon";
    }
  }
  if (input.lastErrorCode === "unauthorized" || input.lastErrorCode === "expired") return "expired";
  if (input.lastErrorCode === "forbidden" || input.lastErrorCode === "needs_credential_update") {
    return "needs_credential_update";
  }
  if (input.lastErrorCode === "consent_revoked") return "consent_revoked";
  if (input.lastErrorCode === "rate_limit" || input.lastErrorCode === "unavailable")
    return "reconnecting";
  return "active";
}

export interface ConnectOptions {
  startDate?: Date;
  fetchImpl?: typeof fetch;
  tokenExpiresAt?: string | null;
}

export interface ConnectResult {
  ok: boolean;
  accounts: ScrapedAccount[];
  transactions: ScrapedTransaction[];
  error?: string;
  retryable?: boolean;
}

function defaultStartDate(options: ConnectOptions): Date {
  if (options.startDate) return options.startDate;
  return new Date(Date.now() - 30 * 86_400_000);
}

export function externalAccounts(
  provider: ByopProvider,
  accounts: ScrapedAccount[],
): ConnectorAccount[] {
  return accounts.map((account) => ({
    externalId: account.accountNumber,
    accountNumber: account.accountNumber,
    name: account.accountNumber,
    balance: typeof account.balance === "number" ? account.balance : null,
    currency: null,
  }));
}

export function connectorMetadata(provider: ByopProvider): ConnectorMetadata {
  const base = {
    provider,
    region: "Global",
    historyLimit: "Provider dependent",
    lastVerified: "2026-12-23",
    termsUrl: "https://github.com/Sergey-Bar/Penny/blob/main/docs/connections.md",
  } as const;
  const perProvider: Partial<Record<ByopProvider, Partial<ConnectorMetadata>>> = {
    lunchflow: {
      region: "US, EU, UK, Canada, Australia, New Zealand",
      authKind: "api_key",
      historyLimit: "Provider history window",
    },
    simplefin: {
      region: "US and Canada",
      authKind: "token",
      historyLimit: "SimpleFIN Bridge history",
    },
    monobank: { region: "Ukraine", authKind: "token", historyLimit: "Last 31 days per request" },
    enablebanking: {
      region: "EU and UK",
      authKind: "jwt",
      historyLimit: "Consent-dependent; show expiry and reconnect",
    },
    akahu: { region: "New Zealand", authKind: "token", historyLimit: "Provider history window" },
    walutomat: {
      region: "Poland, 23 currencies",
      authKind: "api_key",
      historyLimit: "Account history",
    },
    plaid: {
      region: "US and Canada",
      authKind: "api_key",
      historyLimit: "Plaid transaction window",
    },
    synci: { region: "EU and UK", authKind: "token", historyLimit: "Provider history window" },
    moneymatter: {
      region: "Global",
      authKind: "oauth",
      historyLimit: "MoneyMatter instance history (read-only)",
    },
    payoneer: {
      region: "Global",
      authKind: "browser",
      historyLimit: "Completed activity only; pending waits for the next run",
    },
  };
  return {
    ...base,
    ...(perProvider[provider] ?? {}),
    authKind: perProvider[provider]?.authKind ?? "api_key",
  };
}

/** Lists external accounts for any BYOP provider using the user's own credentials. */
export async function listExternalAccounts(
  provider: ByopProvider,
  credentials: Record<string, string>,
  options: ConnectOptions = {},
): Promise<ConnectorAccount[]> {
  const result = await connectByop(
    provider,
    credentials,
    defaultStartDate(options),
    options.fetchImpl,
  );
  if (!result.success) throw new Error(result.errorMessage ?? `${provider} connection failed`);
  return externalAccounts(provider, result.accounts);
}

export async function fetchTransactions(
  provider: ByopProvider,
  credentials: Record<string, string>,
  options: ConnectOptions = {},
): Promise<ScrapedTransaction[]> {
  const result = await connectByop(
    provider,
    credentials,
    defaultStartDate(options),
    options.fetchImpl,
  );
  if (!result.success) throw new Error(result.errorMessage ?? `${provider} connection failed`);
  return result.accounts.flatMap((account) => account.transactions);
}

export async function fetchBalances(
  provider: ByopProvider,
  credentials: Record<string, string>,
  options: ConnectOptions = {},
): Promise<{ accountNumber: string; balance: number | null }[]> {
  const result = await connectByop(
    provider,
    credentials,
    defaultStartDate(options),
    options.fetchImpl,
  );
  if (!result.success) throw new Error(result.errorMessage ?? `${provider} connection failed`);
  return result.accounts.map((account) => ({
    accountNumber: account.accountNumber,
    balance: typeof account.balance === "number" ? account.balance : null,
  }));
}

export async function fetchAccountMetadata(
  provider: ByopProvider,
  credentials: Record<string, string>,
  options: ConnectOptions = {},
): Promise<{ accounts: ConnectorAccount[]; metadata: ConnectorMetadata }> {
  const accounts = await listExternalAccounts(provider, credentials, options);
  return { accounts, metadata: connectorMetadata(provider) };
}

export async function testConnection(
  provider: ByopProvider,
  credentials: Record<string, string>,
  options: ConnectOptions = {},
): Promise<{ ok: boolean; message: string; accounts: number }> {
  try {
    const accounts = await listExternalAccounts(provider, credentials, options);
    return {
      ok: true,
      message: `${provider}: connected, ${accounts.length} account(s) found.`,
      accounts: accounts.length,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : `${provider}: connection failed`,
      accounts: 0,
    };
  }
}

export async function connect(
  provider: ByopProvider,
  credentials: Record<string, string>,
  options: ConnectOptions = {},
): Promise<ConnectResult> {
  const result = await connectByop(
    provider,
    credentials,
    defaultStartDate(options),
    options.fetchImpl,
  );
  return {
    ok: result.success,
    accounts: result.accounts,
    transactions: result.accounts.flatMap((account) => account.transactions),
    error: result.success ? undefined : result.errorMessage,
    retryable: result.retryable,
  };
}

/**
 * Revokes the local link. Token-based BYOP providers are revoked at the provider by the user (or
 * by rotating the token); Penny keeps no shared token to revoke and prunes no ledger history.
 */
export async function revoke(
  provider: ByopProvider,
  options: { reason?: "user" | "consent_revoked" | "token_expired" | "error" } = {},
): Promise<{ revoked: true; provider: ByopProvider; provenanceKept: true; reason: string }> {
  return { revoked: true, provider, provenanceKept: true, reason: options.reason ?? "user" };
}

export const CONNECTOR_PROVIDERS: readonly ByopProvider[] = BYOP_PROVIDERS;
