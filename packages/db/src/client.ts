import pg from "pg";

// Keep a business date as the calendar date PostgreSQL stores. The default parser turns it into a
// JS Date at local midnight, which shifts the day in a non-UTC timezone.
pg.types.setTypeParser(pg.types.builtins.DATE, (value: string) => value);

export type SqlRow = pg.QueryResultRow;
export type SqlValue = string | number | boolean | null | Buffer | Date | object;

export interface QueryResult<T extends SqlRow = SqlRow> {
  rows: T[];
  rowCount: number | null;
}

/**
 * The one database port for v3.0. Repositories call query/get/all/transaction; the Postgres
 * adapter is the only production implementation. The SQLite adapter used by ETL is deliberately
 * separate and never imported by an application route.
 */
export interface SqlClient {
  query<T extends SqlRow = SqlRow>(text: string, params?: SqlValue[]): Promise<QueryResult<T>>;
  get<T extends SqlRow = SqlRow>(text: string, params?: SqlValue[]): Promise<T | undefined>;
  all<T extends SqlRow = SqlRow>(text: string, params?: SqlValue[]): Promise<T[]>;
  transaction<T>(fn: (client: SqlClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

class PgSqlClient implements SqlClient {
  constructor(private readonly pool: pg.Pool) {}

  async query<T extends SqlRow = SqlRow>(
    text: string,
    params: SqlValue[] = [],
  ): Promise<QueryResult<T>> {
    const result = await this.pool.query<T>(text, params);
    return { rows: result.rows, rowCount: result.rowCount };
  }

  async get<T extends SqlRow = SqlRow>(
    text: string,
    params: SqlValue[] = [],
  ): Promise<T | undefined> {
    const result = await this.all<T>(text, params);
    return result[0];
  }

  async all<T extends SqlRow = SqlRow>(text: string, params: SqlValue[] = []): Promise<T[]> {
    const result = await this.pool.query<T>(text, params);
    return result.rows;
  }

  async transaction<T>(fn: (client: SqlClient) => Promise<T>): Promise<T> {
    const connection = await this.pool.connect();
    const tx = new PgTransactionClient(connection);
    try {
      await connection.query("BEGIN");
      const result = await fn(tx);
      await connection.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await connection.query("ROLLBACK");
      } catch {
        // The original error is the one the caller needs.
      }
      throw error;
    } finally {
      connection.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

class PgTransactionClient implements SqlClient {
  constructor(private readonly connection: pg.PoolClient) {}

  async query<T extends SqlRow = SqlRow>(
    text: string,
    params: SqlValue[] = [],
  ): Promise<QueryResult<T>> {
    const result = await this.connection.query<T>(text, params);
    return { rows: result.rows, rowCount: result.rowCount };
  }

  async get<T extends SqlRow = SqlRow>(
    text: string,
    params: SqlValue[] = [],
  ): Promise<T | undefined> {
    const rows = await this.all<T>(text, params);
    return rows[0];
  }

  async all<T extends SqlRow = SqlRow>(text: string, params: SqlValue[] = []): Promise<T[]> {
    const result = await this.connection.query<T>(text, params);
    return result.rows;
  }

  async transaction<T>(fn: (client: SqlClient) => Promise<T>): Promise<T> {
    const savepoint = `sp_${Math.random().toString(36).slice(2)}`;
    await this.connection.query(`SAVEPOINT ${savepoint}`);
    try {
      const result = await fn(this);
      await this.connection.query(`RELEASE SAVEPOINT ${savepoint}`);
      return result;
    } catch (error) {
      await this.connection.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
      throw error;
    }
  }

  async close(): Promise<void> {
    throw new Error("A transaction client cannot close the shared pool");
  }
}

export interface PgClientOptions {
  connectionString?: string;
  max?: number;
  applicationName?: string;
  ssl?: boolean;
}

export function createPgClient(options: PgClientOptions = {}): SqlClient {
  const connectionString =
    options.connectionString ??
    process.env.PENNY_DATABASE_URL ??
    "postgres://penny_app@127.0.0.1:5432/penny";
  const pool = new pg.Pool({
    connectionString,
    max: options.max ?? 10,
    application_name: options.applicationName ?? "penny-v3",
    ssl: options.ssl ? { rejectUnauthorized: true } : undefined,
    // A full pool or a database that is down fails the request instead of hanging it.
    connectionTimeoutMillis: 10_000,
  });
  // An idle client dropped by a database restart emits 'error'; unhandled, it ends the process.
  // The pool discards that client and the next query opens a fresh connection.
  pool.on("error", (error) => console.error("[penny-db] idle connection lost:", error.message));
  return new PgSqlClient(pool);
}

/**
 * Runs a unit of work with `app.current_workspace` set for the transaction. The policy on every
 * workspace table reads this setting; an unset value matches no row.
 */
export async function withWorkspace<T>(
  client: SqlClient,
  workspaceId: number | bigint | string,
  fn: (client: SqlClient) => Promise<T>,
): Promise<T> {
  return client.transaction(async (tx) => {
    await tx.query("SELECT set_config('app.current_workspace', $1, true)", [String(workspaceId)]);
    return fn(tx);
  });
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
