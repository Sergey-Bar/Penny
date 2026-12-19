import type pg from "pg";
import { type DbConfig } from "./config";
import { DbError, DomainError, toDbError } from "./errors";
import type {
  QueryOptions,
  QueryResult,
  SqlClient,
  SqlRow,
  SqlValue,
  TransactionOptions,
  WorkspaceTransactionContext,
} from "./types";

const PG_CODE = /^[0-9A-Z]{5}$/;

function isPgLike(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if (error instanceof DbError) return true;
  if (error instanceof DomainError) return false;
  const code = (error as { code?: unknown }).code;
  if (
    typeof code === "string" &&
    (PG_CODE.test(code) || /^(?:ECONN|ENOTFOUND|ETIMEDOUT|EPIPE)/.test(code))
  )
    return true;
  const candidate = error as { severity?: unknown; routine?: unknown };
  return typeof candidate.severity === "string" || typeof candidate.routine === "string";
}

function normalize(error: unknown): unknown {
  return isPgLike(error) ? toDbError(error) : error;
}

function canceledError(cause: unknown): DbError {
  return new DbError({
    code: "57014",
    message: "Query canceled",
    cause,
  });
}

async function runWithSignal<T>(
  promise: Promise<T>,
  signal: AbortSignal | undefined,
  cancel: () => void,
): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    cancel();
    throw canceledError(signal.reason);
  }
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const cleanup = () => signal.removeEventListener("abort", onAbort);
    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      cancel();
      reject(canceledError(signal.reason));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(normalize(error));
      },
    );
  });
}

class PgTransactionClient implements SqlClient {
  private savepointCounter = 0;
  private aborted = false;

  constructor(
    private readonly connection: pg.PoolClient,
    private readonly pool: pg.Pool | null,
    private readonly config: DbConfig,
    private readonly backendPid: number | null,
    private readonly signal?: AbortSignal,
  ) {}

  private async cancelBackend(): Promise<void> {
    this.aborted = true;
    if (!this.backendPid || !this.pool) return;
    try {
      await this.pool.query("SELECT pg_cancel_backend($1)", [this.backendPid]);
    } catch {
      // The connection will be discarded instead.
    }
  }

  private async rawQuery<R extends pg.QueryResultRow = SqlRow>(
    text: string,
    params: SqlValue[] = [],
    options?: QueryOptions,
  ): Promise<pg.QueryResult<R>> {
    const signal = options?.signal ?? this.signal;
    if (signal?.aborted) {
      await this.cancelBackend();
      throw canceledError(signal.reason);
    }
    try {
      return await runWithSignal(
        this.connection.query<R>(text, params as unknown[]),
        signal,
        () => {
          void this.cancelBackend();
        },
      );
    } catch (error) {
      if (signal?.aborted) this.aborted = true;
      throw normalize(error);
    }
  }

  async query<T extends SqlRow = SqlRow>(
    text: string,
    params: SqlValue[] = [],
    options?: QueryOptions,
  ): Promise<QueryResult<T>> {
    const result = await this.rawQuery<T>(text, params, options);
    return { rows: result.rows, rowCount: result.rowCount };
  }

  async get<T extends SqlRow = SqlRow>(
    text: string,
    params: SqlValue[] = [],
    options?: QueryOptions,
  ): Promise<T | undefined> {
    const rows = await this.all<T>(text, params, options);
    return rows[0];
  }

  async all<T extends SqlRow = SqlRow>(
    text: string,
    params: SqlValue[] = [],
    options?: QueryOptions,
  ): Promise<T[]> {
    const result = await this.rawQuery<T>(text, params, options);
    return result.rows;
  }

  async transaction<T>(
    fn: (client: SqlClient) => Promise<T>,
    options: TransactionOptions = {},
  ): Promise<T> {
    this.savepointCounter += 1;
    const savepoint = `sp_${this.savepointCounter}`;
    await this.connection.query(`SAVEPOINT ${savepoint}`);
    try {
      const result = await fn(this);
      await this.connection.query(`RELEASE SAVEPOINT ${savepoint}`);
      return result;
    } catch (error) {
      if (this.aborted) throw normalize(error);
      try {
        await this.connection.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
        await this.connection.query(`RELEASE SAVEPOINT ${savepoint}`);
      } catch {
        // The outer transaction will roll back and discard the connection when needed.
      }
      void options;
      throw normalize(error);
    }
  }

  async close(): Promise<void> {
    throw new Error("A transaction client cannot close the shared pool");
  }

  get isAborted(): boolean {
    return this.aborted;
  }
}

async function setLocal(client: SqlClient, name: string, value: string): Promise<void> {
  await client.query("SELECT set_config($1, $2, true)", [name, value]);
}

export async function applyLocalTimeouts(
  client: SqlClient,
  config: DbConfig,
  options: TransactionOptions = {},
): Promise<void> {
  const values: Array<[string, string]> = [
    ["statement_timeout", `${options.statementTimeoutMs ?? config.statementTimeoutMs}ms`],
    ["lock_timeout", `${options.lockTimeoutMs ?? config.lockTimeoutMs}ms`],
    [
      "idle_in_transaction_session_timeout",
      `${options.idleInTransactionTimeoutMs ?? config.idleInTransactionTimeoutMs}ms`,
    ],
  ];
  for (const [name, value] of values) await setLocal(client, name, value);
}

function beginSql(options: TransactionOptions): string {
  const parts = ["BEGIN"];
  if (options.isolation === "serializable") parts.push("ISOLATION LEVEL SERIALIZABLE");
  else if (options.isolation === "repeatable read") parts.push("ISOLATION LEVEL REPEATABLE READ");
  if (options.readOnly) parts.push("READ ONLY");
  return parts.join(" ");
}

export class PgSqlClient implements SqlClient {
  constructor(
    private readonly pool: pg.Pool,
    private readonly config: DbConfig,
  ) {}

  async query<T extends SqlRow = SqlRow>(
    text: string,
    params: SqlValue[] = [],
    options?: QueryOptions,
  ): Promise<QueryResult<T>> {
    if (!options?.signal) {
      try {
        const result = await this.pool.query<T>(text, params as unknown[]);
        return { rows: result.rows, rowCount: result.rowCount };
      } catch (error) {
        throw toDbError(error);
      }
    }
    const connection = await this.acquire();
    let discard = false;
    try {
      const pidRow = await connection.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
      const pid = pidRow.rows[0]?.pid ?? null;
      const result = await runWithSignal(
        connection.query<T>(text, params as unknown[]),
        options.signal,
        () => {
          discard = true;
          if (pid) void this.pool.query("SELECT pg_cancel_backend($1)", [pid]).catch(() => {});
        },
      );
      if (options.signal.aborted) discard = true;
      return { rows: result.rows, rowCount: result.rowCount };
    } catch (error) {
      if (options.signal.aborted) discard = true;
      throw normalize(error);
    } finally {
      connection.release(discard);
    }
  }

  private async acquire(): Promise<pg.PoolClient> {
    try {
      return await this.pool.connect();
    } catch (error) {
      throw toDbError(error);
    }
  }

  async get<T extends SqlRow = SqlRow>(
    text: string,
    params: SqlValue[] = [],
    options?: QueryOptions,
  ): Promise<T | undefined> {
    const rows = await this.all<T>(text, params, options);
    return rows[0];
  }

  async all<T extends SqlRow = SqlRow>(
    text: string,
    params: SqlValue[] = [],
    options?: QueryOptions,
  ): Promise<T[]> {
    const result = await this.query<T>(text, params, options);
    return result.rows;
  }

  async transaction<T>(
    fn: (client: SqlClient) => Promise<T>,
    options: TransactionOptions = {},
  ): Promise<T> {
    const connection = await this.acquire();
    let discard = false;
    let tx: PgTransactionClient | null = null;
    try {
      const pidRow = await connection.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
      const backendPid = pidRow.rows[0]?.pid ?? null;
      tx = new PgTransactionClient(connection, this.pool, this.config, backendPid, options.signal);
      await connection.query(beginSql(options));
      await applyLocalTimeouts(tx, this.config, options);
      const result = await fn(tx);
      await connection.query("COMMIT");
      return result;
    } catch (error) {
      const aborted = options.signal?.aborted === true || tx?.isAborted === true;
      if (aborted) {
        discard = true;
      } else {
        try {
          await connection.query("ROLLBACK");
        } catch {
          discard = true;
        }
      }
      // A connection dropped by a restart (08006) must not go back into the pool.
      if (isPgLike(error)) {
        const mapped = toDbError(error);
        if (mapped.category === "unavailable" || mapped.category === "timeout") discard = true;
        throw mapped;
      }
      throw normalize(error);
    } finally {
      connection.release(discard);
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  /** Runs `fn` on one pinned connection without opening a transaction (session advisory locks). */
  async session<T>(fn: (client: SqlClient) => Promise<T>): Promise<T> {
    const connection = await this.acquire();
    let discard = false;
    try {
      const pidRow = await connection.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
      const backendPid = pidRow.rows[0]?.pid ?? null;
      const session = new PgTransactionClient(connection, this.pool, this.config, backendPid);
      try {
        return await fn(session);
      } catch (error) {
        if (isPgLike(error)) {
          const mapped = toDbError(error);
          if (mapped.category === "unavailable") discard = true;
          throw mapped;
        }
        throw normalize(error);
      }
    } finally {
      connection.release(discard);
    }
  }

  get dbConfig(): DbConfig {
    return this.config;
  }
}

/** Runs a unit of work with the transaction-local workspace, actor and request context set. */
export async function withWorkspaceTransaction<T>(
  client: SqlClient,
  context: WorkspaceTransactionContext,
  fn: (tx: SqlClient) => Promise<T>,
  options: TransactionOptions = {},
): Promise<T> {
  return client.transaction(async (tx) => {
    await setLocal(tx, "app.current_workspace", String(context.workspaceId));
    await setLocal(tx, "app.actor", context.actor ?? "user");
    await setLocal(tx, "app.actor_type", context.principalType ?? "local");
    if (context.requestId) await setLocal(tx, "app.request_id", context.requestId);
    return fn(tx);
  }, options);
}

/**
 * Legacy helper kept for repositories and tests: runs `fn` in one transaction with
 * `app.current_workspace` set for RLS. New services use `withWorkspaceTransaction` with the actor
 * and request id.
 */
export async function withWorkspace<T>(
  client: SqlClient,
  workspaceId: number | bigint | string,
  fn: (client: SqlClient) => Promise<T>,
  options: TransactionOptions = {},
): Promise<T> {
  return withWorkspaceTransaction(client, { workspaceId }, fn, options);
}

/**
 * Repository entry point: a repository called from a service receives the service's transaction
 * and must not open another one. A direct caller (test or CLI) opens the workspace transaction.
 */
export async function inWorkspace<T>(
  client: SqlClient,
  workspaceId: number | bigint | string,
  fn: (client: SqlClient) => Promise<T>,
): Promise<T> {
  if (client instanceof PgTransactionClient) return fn(client);
  return withWorkspaceTransaction(client, { workspaceId }, fn);
}
