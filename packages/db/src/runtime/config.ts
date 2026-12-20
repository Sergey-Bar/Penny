export interface DbConfig {
  connectionString: string;
  max: number;
  connectionTimeoutMillis: number;
  idleTimeoutMillis: number;
  keepAlive: boolean;
  statementTimeoutMs: number;
  lockTimeoutMs: number;
  idleInTransactionTimeoutMs: number;
  applicationName: string;
  ssl?: boolean;
}

export interface PgClientOptions {
  connectionString?: string;
  max?: number;
  applicationName?: string;
  ssl?: boolean;
  connectionTimeoutMillis?: number;
  idleTimeoutMillis?: number;
  keepAlive?: boolean;
  statementTimeoutMs?: number;
  lockTimeoutMs?: number;
  idleInTransactionTimeoutMs?: number;
}

export const DEFAULT_DB_URL = "postgres://penny_app@127.0.0.1:5432/penny";

function positiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/** Resolves one explicit configuration from options and PENNY_DB_* environment overrides. */
export function resolveDbConfig(options: PgClientOptions = {}): DbConfig {
  const connectionString =
    options.connectionString ?? process.env.PENNY_DATABASE_URL ?? DEFAULT_DB_URL;
  const max = options.max ?? positiveInt(process.env.PENNY_DB_POOL, 8);
  return {
    connectionString,
    max,
    connectionTimeoutMillis:
      options.connectionTimeoutMillis ??
      positiveInt(process.env.PENNY_DB_CONNECT_TIMEOUT_MS, 5_000),
    idleTimeoutMillis:
      options.idleTimeoutMillis ?? positiveInt(process.env.PENNY_DB_IDLE_TIMEOUT_MS, 30_000),
    keepAlive: options.keepAlive ?? true,
    statementTimeoutMs:
      options.statementTimeoutMs ?? positiveInt(process.env.PENNY_DB_STATEMENT_TIMEOUT_MS, 15_000),
    lockTimeoutMs:
      options.lockTimeoutMs ?? positiveInt(process.env.PENNY_DB_LOCK_TIMEOUT_MS, 5_000),
    idleInTransactionTimeoutMs:
      options.idleInTransactionTimeoutMs ??
      positiveInt(process.env.PENNY_DB_IDLE_TX_TIMEOUT_MS, 15_000),
    applicationName: options.applicationName ?? "penny-v3",
    ...(options.ssl ? { ssl: true } : {}),
  };
}

/** SQL fragment values for a transaction's local timeouts. */
export function timeoutSettings(
  config: Pick<DbConfig, "statementTimeoutMs" | "lockTimeoutMs" | "idleInTransactionTimeoutMs">,
) {
  return {
    statement_timeout: `${config.statementTimeoutMs}ms`,
    lock_timeout: `${config.lockTimeoutMs}ms`,
    idle_in_transaction_session_timeout: `${config.idleInTransactionTimeoutMs}ms`,
  };
}
