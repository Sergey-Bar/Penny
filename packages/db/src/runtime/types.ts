import type pg from "pg";

export type SqlRow = pg.QueryResultRow;
export type SqlValue = string | number | boolean | null | Buffer | Date | object;

export interface QueryResult<T extends SqlRow = SqlRow> {
  rows: T[];
  rowCount: number | null;
}

export interface QueryOptions {
  /** Cancels the running query when the request is aborted. */
  signal?: AbortSignal;
}

export interface TransactionOptions {
  isolation?: "read committed" | "repeatable read" | "serializable";
  readOnly?: boolean;
  statementTimeoutMs?: number;
  lockTimeoutMs?: number;
  idleInTransactionTimeoutMs?: number;
  signal?: AbortSignal;
}

/** The one database port for v3. Repositories receive a transaction client and never open one. */
export interface SqlClient {
  query<T extends SqlRow = SqlRow>(
    text: string,
    params?: SqlValue[],
    options?: QueryOptions,
  ): Promise<QueryResult<T>>;
  get<T extends SqlRow = SqlRow>(
    text: string,
    params?: SqlValue[],
    options?: QueryOptions,
  ): Promise<T | undefined>;
  all<T extends SqlRow = SqlRow>(
    text: string,
    params?: SqlValue[],
    options?: QueryOptions,
  ): Promise<T[]>;
  transaction<T>(fn: (client: SqlClient) => Promise<T>, options?: TransactionOptions): Promise<T>;
  /** Pins one connection for session-level lock management or non-transactional DDL. */
  session?<T>(fn: (client: SqlClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export interface WorkspaceTransactionContext {
  workspaceId: number | bigint | string;
  actor?: string;
  requestId?: string;
  principalType?: string;
}
