import pg from "pg";
import { resolveDbConfig, type DbConfig, type PgClientOptions } from "./config";
import { PgSqlClient } from "./transaction";
import type { SqlClient } from "./types";

// Keep a business date as the calendar date PostgreSQL stores. The default parser turns it into a
// JS Date at local midnight, which shifts the day in a non-UTC timezone.
pg.types.setTypeParser(pg.types.builtins.DATE, (value: string) => value);

/**
 * Builds the only connection pool implementation in the runtime. Pool limits and timeouts come
 * from one resolved config; an idle client lost to a database restart emits 'error' and is
 * discarded so the next query opens a fresh connection.
 */
export function createRuntimePool(config: DbConfig): pg.Pool {
  const pool = new pg.Pool({
    connectionString: config.connectionString,
    max: config.max,
    application_name: config.applicationName,
    ssl: config.ssl ? { rejectUnauthorized: true } : undefined,
    keepAlive: config.keepAlive,
    connectionTimeoutMillis: config.connectionTimeoutMillis,
    idleTimeoutMillis: config.idleTimeoutMillis,
    statement_timeout: config.statementTimeoutMs,
    lock_timeout: config.lockTimeoutMs,
    idle_in_transaction_session_timeout: config.idleInTransactionTimeoutMs,
  });
  pool.on("error", (error) => {
    console.error("[penny-db] idle connection lost:", error.message);
  });
  return pool;
}

export function createPgClient(options: PgClientOptions = {}): SqlClient {
  const config = resolveDbConfig(options);
  return new PgSqlClient(createRuntimePool(config), config);
}

export interface ReadinessProbe {
  ok: boolean;
  latencyMs: number;
  error?: string;
}

/** Lightweight database readiness: connects and runs SELECT 1 within the configured timeout. */
export async function probeDatabase(client: SqlClient): Promise<ReadinessProbe> {
  const started = performance.now();
  try {
    await client.query("SELECT 1");
    return { ok: true, latencyMs: Math.round((performance.now() - started) * 10) / 10 };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Math.round((performance.now() - started) * 10) / 10,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function assertDatabase(
  client: SqlClient,
): Promise<{ version: string; database: string }> {
  const row = await client.get<{ version: string; database: string }>(
    "SELECT current_setting('server_version') AS version, current_database() AS database",
  );
  if (!row) throw new Error("[db] PostgreSQL did not return a version row");
  return row;
}
