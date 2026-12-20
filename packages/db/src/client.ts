/**
 * The database port for v3. The implementation lives in `runtime/*`; this module keeps the
 * historical import path used by repositories, tests and the CLI.
 */
export {
  assertDatabase,
  createPgClient,
  createRuntimePool,
  probeDatabase,
  type ReadinessProbe,
} from "./runtime/pool";
export {
  applyLocalTimeouts,
  inWorkspace,
  withWorkspace,
  withWorkspaceTransaction,
} from "./runtime/transaction";
export {
  resolveDbConfig,
  timeoutSettings,
  DEFAULT_DB_URL,
  type DbConfig,
  type PgClientOptions,
} from "./runtime/config";
export {
  DbError,
  DomainError,
  classifyPgCode,
  domainError,
  isDomainError,
  isRetryableDbError,
  isTimeoutDbError,
  isUnavailableDbError,
  safeDbError,
  toDbError,
  type DbErrorCategory,
  type DbErrorInit,
  type SafeDbError,
} from "./runtime/errors";
export { withRetry, type RetryOptions } from "./runtime/retry";
export type {
  QueryOptions,
  QueryResult,
  SqlClient,
  SqlRow,
  SqlValue,
  TransactionOptions,
  WorkspaceTransactionContext,
} from "./runtime/types";
