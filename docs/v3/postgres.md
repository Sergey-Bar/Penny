# Penny v3 PostgreSQL layer

**Status:** v5.0.0 adds the optional personal cloud profile (managed PostgreSQL 15+, pooled
`penny_app` URL with TLS verify-full, bundled migration manifest, PostgreSQL `StoragePort` with
`workspace_files`/`workspace_upload_sessions` in `0045_workspace_files.sql`, and protected
`/api/v3/cron`). Migrations `0001..0045` have unique prefixes and a bundled checksum manifest
(`npm run v3:migrations:manifest`, verified by `check:migrations` and `check:cloud`). The v2.2
SQLite layer remains temporary legacy debt (154 registered files, 19 still SQLite) until Phase 2.
PITR is not claimed: continuous WAL archiving belongs to the operator; cloud backup is Neon
branch/history restore plus JSON export (`docs/cloud.md`).

## What exists

| Piece                                                                    | Location                                      | Evidence                                                         |
| ------------------------------------------------------------------------ | --------------------------------------------- | ---------------------------------------------------------------- |
| Baseline, views, RLS, triggers, ETL bookkeeping, sync, push, conflict op | `packages/db/migrations-postgres/0001`-`0011` | applied to PostgreSQL 17 in `npm run test:v3`                    |
| Generator for the baseline                                               | `scripts/v3/generate-baseline.mjs`            | `npm run check:v3:baseline`                                      |
| SQL client, transaction and workspace context                            | `packages/db/src/client.ts`                   | 1,000-row fixture and RLS tests                                  |
| Migration runner with checksums                                          | `packages/db/src/migrate.ts`                  | second run skips, edited history fails                           |
| SQLite to Postgres ETL and verification                                  | `packages/db/src/etl/*`                       | v2.0/v2.1 fixtures, 100k/1M rows, counts and checksums equal     |
| Application role bootstrap                                               | `packages/db/src/bootstrap.ts`                | non-superuser, `NOBYPASSRLS`, DML only                           |
| pg-boss queue wrapper                                                    | `packages/db/src/queue.ts`                    | typechecked, wired to ADR 0006                                   |
| Core Server database tier                                                | `deploy/v3/docker-compose.yml`                | migrations + bootstrap run as one-shots                          |
| v3 restore drill                                                         | `tests/v3/restore-drill.test.ts`              | `npm run restore:v3`: pg_dump -Fc, pg_restore, RLS and checksums |

## Schema

The baseline is generated from the frozen v2.2 migration set: **130 migrations -> 119 tables**, 4
views, 8 triggers and 139 indexes. The v3 additions add `_migrations`, `migration_runs`,
`migration_checkpoints`, `devices`, `device_token_lookup`, `sync_changes`, `sync_cursors`,
`sync_conflicts` and `push_subscriptions` (the existing `device_tokens` table is extended rather than
recreated). The test database has 129 base tables and 102 RLS policies.

Type policy:

- money is `numeric(18,2)`; quantities `numeric(28,8)`; percentages/rates `numeric(7,4)` or
  `numeric(9,6)`; generic measures `numeric(20,6)`;
- `0/1` booleans are real booleans for the curated flag list;
- business dates are `date` and the client keeps them as calendar strings (`pg` date parser is
  configured so a non-UTC host does not shift the day);
- timestamps are `timestamptz`; JSON fields are `jsonb`; encrypted blobs are `bytea`;
- identifiers are quoted in DDL and FKs are `DEFERRABLE INITIALLY DEFERRED` so the ETL can insert in
  any order and still enforce integrity at commit.

`transactions.personal_amount` is a stored generated column with the same expression as v2.2; the
sign, FX, refund, split, joint and balance rules are in [money-contract.md](money-contract.md).
The four views are created with `security_invoker = true`.

## RLS

Every table with `workspace_id` has `ENABLE` and `FORCE ROW LEVEL SECURITY` and a policy:

```sql
workspace_id = NULLIF(current_setting('app.current_workspace', true), '')::bigint
```

The application connects as `penny_app` (non-superuser, `NOBYPASSRLS`). `withWorkspace` sets the
setting for a transaction. `bootstrapAppRole` grants only DML and sequence usage.

`push_subscriptions` uses the same policy and a unique `(workspace_id, endpoint)` index, so a browser
endpoint can be registered by its own workspace but cannot be moved or rewritten by another one.

Exception: `device_token_lookup` has no RLS because a device token is presented before a workspace
context exists. It stores a SHA-256 hash, ids, scopes and times, never a token or household value.
This is recorded in the threat model.

## ETL

`npm run v3:db:etl -- <sqlite> <postgres-url>` copies every source table in FK order, writes a
`migration_runs` row and per-table checkpoints, resets identity sequences and reports row counts.
`npm run v3:db:verify -- <sqlite> <postgres-url>` compares counts and a canonical SHA-256 checksum
of every row. Money is rounded once to the target scale; JSON is canonicalized; booleans are mapped;
generated columns are excluded from the copy and recomputed by Postgres.

The suite replays a v2.0 migration set (through `127`) and the v2.1/v2.2 set (through `132`), kills
the ETL at every non-empty table checkpoint and resumes it, and runs 100,000 and 1,000,000 transaction
rows with counts and checksums. The release gate records duration, RSS and database size in
`qa/reports/v3-etl-*.json`; a slow run is not silently skipped.

Run it on a fresh target, never on a live household database:

```bash
npm run v3:db:migrate -- "$PENNY_DATABASE_URL"
npm run v3:db:etl -- "$PENNY_SQLITE_PATH" "$PENNY_DATABASE_URL"
npm run v3:db:verify -- "$PENNY_SQLITE_PATH" "$PENNY_DATABASE_URL"
```

## Tests

`npm run test:v3` starts `postgres:17-alpine` (or uses `PENNY_TEST_PG_URL`), creates fresh
databases, and covers:

- migrations applied once, checksum history rejected on edit;
- 129 tables, 4 views, 8 triggers, 102 policies;
- numeric money, boolean flags, generated `personal_amount`, deferrable FK;
- RLS visibility and cross-workspace insert rejection as `penny_app`, including push rows;
- SQLite fixture ETL: 119 tables, 12.345 -> 12.35, false flags, JSONB, checksums equal, idempotent
  rerun, sequence reset;
- v2.0 and v2.1 fixture replay with counts and checksums;
- crash/resume at every non-empty table checkpoint;
- 100k/1M rows when `PENNY_V3_ETL_ROWS` is set (CI runs 100k, the release gate runs both);
- push subscription cross-workspace isolation, duplicate endpoint handling and the 10-browser cap;
- device token create/authorize/revoke and the money-review conflict policy;
- upgrade state machine, live upgrade service, backup, progress and rollback;
- real `pg_dump`/`pg_restore` restore into a fresh database, verified counts, checksums and RLS.

`test:v3` is not part of `qa:all` because it needs Docker or a PostgreSQL service. It is a blocking
job in CI (`v3-db`) and in the release workflow, where `publish` depends on it.

## Restore and PITR

Run both drills before a tag:

```bash
npm run restore:drill   # v2.2 SQLite portable backup, the rollback path
npm run restore:v3      # PostgreSQL pg_dump/pg_restore into a fresh database
```

PITR is not implemented by Penny. An operator who needs point-in-time recovery must configure WAL
archiving and `archive_command` on the PostgreSQL cluster and test their own restore procedure. The
release notes and this file claim a dump/restore drill only.

## Remaining before Phase 1 is green

1. Port each repository/query module to the async `SqlClient` and remove the SQLite path from the
   route runtime. This is the repository port tracked in `docs/v3/legacy-port.md` (245 files after
   the Planned port), domain by domain.
2. Wire the upgrade service's live hooks (stop app, switch config, start app, health) for the
   desktop and Core profiles.
3. Bundle verified PostgreSQL binaries for the macOS installers and sign/notarize them; keep the
   Windows installer as the verified desktop path until then.
4. Complete the external security/legal evidence before a market GA. The engineering-level v3.0.0
   release does not claim it.

## Hardened backend runtime contract

The v3 runtime lives in `packages/db/src/runtime`; `src/server/v3/db.ts` owns only the process-level
pools. The request pool uses `PENNY_DATABASE_APP_URL` (the limited `penny_app` role after bootstrap)
or `PENNY_DATABASE_URL`, and the owner pool is used only for migrations, bootstrap and the one-time
legacy upgrade. Both are lazy and closed by `shutdownV3Databases`.

| Setting | Environment variable | Default |
| --- | --- | --- |
| App pool size | `PENNY_DB_POOL` | 8 |
| Owner pool size | `PENNY_DB_OWNER_POOL` | 2 |
| Connect timeout | `PENNY_DB_CONNECT_TIMEOUT_MS` | 5000 ms |
| Idle client timeout | `PENNY_DB_IDLE_TIMEOUT_MS` | 30000 ms |
| Statement timeout | `PENNY_DB_STATEMENT_TIMEOUT_MS` | 15000 ms |
| Lock timeout | `PENNY_DB_LOCK_TIMEOUT_MS` | 5000 ms |
| Idle in transaction | `PENNY_DB_IDLE_TX_TIMEOUT_MS` | 15000 ms |

Every use case runs in one transaction opened by the route kit or a service through
`withWorkspaceTransaction(ctx, fn)`. The transaction sets `app.current_workspace`, `app.actor`,
`app.actor_type` and `app.request_id` with `set_config(..., true)`, plus statement, lock and
idle-in-transaction timeouts with `SET LOCAL`. Repositories call `inWorkspace(client, workspaceId,
fn)`: inside a service transaction they reuse it and never open a connection or a nested workspace
transaction; outside one (tests, CLI) they open a workspace transaction. Nested savepoints have
deterministic names (`sp_1`, `sp_2`, ...).

Requests may pass an `AbortSignal`; the runtime cancels the backend with `pg_cancel_backend` and
discards the connection instead of returning it dirty to the pool. A full pool fails fast with
`DbError(category=unavailable)` and the route answers 503 with `Retry-After`.

### Errors and retries

Repositories raise `DomainError(message, code, status, { fields, details, retryable })`. Driver and
connection failures become `DbError` with a SQLSTATE and category:

| Condition | Category | HTTP |
| --- | --- | --- |
| 40001, 40P01, 55P03 | retryable | 503 `db_busy`, `Retry-After: 1` |
| 57014 (statement/query timeout, canceled) | timeout | 503 `db_timeout` |
| 08xxx, 53300, 57P01-57P03, pool connect timeout | unavailable | 503 `db_unavailable` |
| 23505, 23503 | constraint | 409 `conflict` |
| 23502, 23514, 22xxx | constraint | 400 `bad_request` |

`withRetry` retries only retryable SQLSTATEs with full jitter and bounded attempts; timeouts are
never retried automatically because the server may have committed — the client replays the same
`Idempotency-Key` instead. SQL text, constraint names and driver messages never reach the client,
logs or metrics.

### Money and optimistic concurrency

SQL keeps `numeric(18,2)`; the API returns decimal strings. Today's summary and wealth never mix
currencies: the ILS figure is the base bucket and `netWorthByCurrency` reports each bucket. Sums
and differences use `@penny/core/money` (bigint minor units). `transactions`, `accounts`,
`assets`, `goals`, `budgets` and `planned_items` carry a `version`; a mutation that presents a
stale `If-Match` (or `version`) fails with 409 and `details.currentVersion`, and the UPDATE is
conditional on the expected version so two concurrent writers cannot both win.

### Idempotency, outbox and pagination

`runIdempotent` stores one row per `(workspace_id, actor_key, route, key)` in the same transaction
as the business writes. Same key + same request hash returns the original status/body and sets
`Idempotent-Replayed: true`; same key + another payload is 409 `idempotency_conflict`. A crash
before commit leaves no row, so there is no stuck in_progress state. Rows expire after 24 hours and
the maintenance job prunes them. Responses over 1 MiB are refused and rolled back.

`outbox_events` are inserted inside the business transaction; `dispatchOutbox` claims eligible rows
with `FOR UPDATE SKIP LOCKED` per workspace, retries with exponential backoff and moves exhausted
events to `dead_at`. Handlers deduplicate by `event_id` for at-least-once delivery. Transaction
listing supports an opaque keyset cursor (`date, id`) backed by
`transactions_workspace_date_id_idx` built concurrently; `offset` remains supported for old clients.

### Migrations

Migrations are forward-only and named `NNNN_name.sql`. Applied files are recorded by name and
SHA-256 checksum; a changed applied file fails, and a database with migrations this build does not
know is refused. Transactional files run under a transaction-scoped advisory lock with
`lock_timeout` and record their `_migrations` row in the same transaction. A file starting with
`-- @penny:non-transactional` runs on one pinned connection under a session advisory lock for
statements such as `CREATE INDEX CONCURRENTLY`; `-- @penny:lock-timeout 250` overrides the lock
timeout in milliseconds. Readiness reports INVALID indexes for recovery.

### Cross-process limits and metrics

Push subscribe/test limits use the same PostgreSQL token buckets (`rate_limit_buckets`) when a real
database client is present, sharing state across processes and restarts. `/api/v3/metrics` combines
process HTTP histograms with database-derived gauges (worker heartbeat age, outbox pending/dead,
oldest pending age, last verified backup age, pg-boss job counts by queue/state), so worker and API
processes are observable from one protected endpoint.
