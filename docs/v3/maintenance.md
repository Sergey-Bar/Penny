# v3 PostgreSQL maintenance and scale

The v3 primary database is PostgreSQL 17. This runbook is for the operator of a self-hosted or
embedded cluster. It records the current scale evidence and the routine that keeps the query
budgets honest. It does not replace the restore drill or PITR runbook.

## Current evidence

Measured on 2026-12-16 against PostgreSQL 17 with the repository app queries, ten warm runs each:

| Rows      | Today summary p95 | Transaction list p95 | Total / page    | Database | Report                                                          |
| --------- | ----------------- | -------------------- | --------------- | -------- | --------------------------------------------------------------- |
| 36,000    | 29.2 ms           | 18.1 ms              | 36,000 / 100    | 54 MB    | [v3-scale-36000.json](../../qa/reports/v3-scale-36000.json)     |
| 100,000   | 50.6 ms           | 32.9 ms              | 100,000 / 100   | 125 MB   | [v3-scale-100000.json](../../qa/reports/v3-scale-100000.json)   |
| 1,000,000 | 317.7 ms          | 104.4 ms             | 1,000,000 / 100 | 1,055 MB | [v3-scale-1000000.json](../../qa/reports/v3-scale-1000000.json) |

The 36k interaction budget is p95 <= 500 ms; both queries stay far below it. The 1M read returns
all 1,000,000 rows in `total` and a full 100-row page, so the limit does not silently truncate.
Reproduce with:

```bash
# PowerShell
$env:PENNY_V3_SCALE_ROWS="36000,100000,1000000"; npm run bench:v3

# POSIX
PENNY_V3_SCALE_ROWS=36000,100000,1000000 npm run bench:v3
```

The benchmark needs Docker (it pulls the public ECR Postgres mirror) or `PENNY_TEST_PG_URL`. It is a
release/nightly command, not a PR gate.

## Index review

`EXPLAIN (ANALYZE, BUFFERS)` in the 1M report shows the transaction list uses
`idx_transactions_ws_date_excluded` for `(workspace_id, date, is_excluded)` and
`idx_accounts_number` for the account join; the account balance subquery and month aggregate use
the same workspace/date indexes. The 1M unfiltered `count(*)` uses a parallel seq scan because it
reads every row; that is expected and remains under the list budget. No new index is required at the
recorded sizes.

Review candidates before adding another index:

- `idx_transactions_ws_date_excluded` covers the transaction list and month range.
- `idx_transactions_workspace_date` covers workspace/date scans without the exclusion column.
- `idx_transactions_ws_category_date`, `idx_transactions_ws_flow_date` and
  `idx_transactions_ws_merchant` cover the filtered views.
- Every new index pays write cost on sync and ETL. A duplicate or unused index is a bug, not a
  safety net.

## Routine

- **Autovacuum:** keep the defaults; the tables are append-heavy and the 1M run is 1 GB. Do not
  disable it.
- **Weekly (quiet window):** `VACUUM (ANALYZE) transactions;` outside a transaction. Use plain
  `VACUUM`, not `VACUUM FULL`; `FULL` takes an exclusive lock and needs free disk equal to the table.
- **After a large ETL or wipe:** run `ANALYZE;` so the planner sees the new distribution.
- **Monthly:** inspect table/index bloat and unused indexes, then decide; do not rebuild indexes on a
  schedule.
- **Backups:** `npm run restore:v3` is the release restore drill. Keep encrypted `pg_dump -Fc` files
  off the host. PITR is operator-owned and depends on WAL archiving; the app does not claim it.
- **Disk:** the files are not SQLCipher-encrypted. The host volume must be encrypted, and the
  credential key stays in the OS keychain or owner-only file.
- **Connections:** keep the pool small on a desktop install; the scale run used four connections.

Useful checks:

```sql
-- table and index size
SELECT relname, pg_size_pretty(pg_total_relation_size(oid)) AS total
FROM pg_class WHERE relname IN ('transactions', 'accounts', 'account_balances')
ORDER BY pg_total_relation_size(oid) DESC;

-- unused indexes (ignore a short observation window)
SELECT schemaname, relname, indexrelname, idx_scan
FROM pg_stat_user_indexes WHERE idx_scan = 0 ORDER BY relname, indexrelname;

-- cache hit ratio for the workspace database
SELECT sum(blks_hit)::numeric / nullif(sum(blks_hit + blks_read), 0) AS hit_ratio
FROM pg_stat_database WHERE datname = current_database();
```

## When a budget fails

1. Re-run the 36k case and keep the JSON report with the run that failed.
2. Read the plan in the report; a seq scan at 1M is not automatically a regression, but a missing
   workspace/date index on a filtered query is.
3. Check table bloat and stale statistics before adding an index; run `ANALYZE` first.
4. If a new index is required, ship it as a new forward-only migration with a measured before/after
   plan, not by editing history.
5. A regression that exceeds 500 ms at 36k blocks the release until the plan or the index is fixed.

## Hardened operations

### Health and readiness

`GET /api/v3/health` is a liveness probe (cheap, reports only whether PostgreSQL is configured and
reachable). `GET /api/v3/health/ready` (and `GET /api/health/ready` when `PENNY_V3=1`) is the
readiness probe. It checks: a real `SELECT 1`, pending/changed/unknown migrations, that the
connection role is limited (not superuser, no BYPASSRLS/CREATEDB/CREATEROLE and no CREATE on
`public`), zero INVALID indexes, and — when `PENNY_V3_REQUIRE_WORKER=1` — a worker heartbeat newer
than `PENNY_V3_WORKER_MAX_AGE_SECONDS` (60 s default), and — when `PENNY_V3_REQUIRE_BACKUP=1` — a
verified backup newer than `PENNY_BACKUP_MAX_AGE_HOURS` (26 h default). Responses carry stable
codes (`migrations_pending`, `role_unsafe`, `invalid_index`, `worker_stale`, `backup_stale`) and
never contain connection strings, paths or rows. `GET /api/v3/metrics` is admin/ops-token only and
renders Prometheus text with route/status/class/queue labels only.

### Worker

Run `npm run v3:worker` (or the same command as a separate service/container) against the owner
`PENNY_DATABASE_URL`; the HTTP process never schedules jobs. The worker owns pg-boss queues
(`outbox_dispatch`, `maintenance`, `backup_run`, `restore_drill`, dead-letter `dead_letter`), schedules outbox
dispatch every minute, maintenance hourly, an encrypted verified backup daily and a restore drill
weekly, writes `worker_heartbeats`, drains gracefully on SIGTERM/SIGINT, and
runs the same typed job definitions (`packages/db/src/jobs/registry.ts`) with timeout, retry limit,
backoff, priority, concurrency and dead-letter settings. Maintenance covers expired sessions,
rate-limit buckets, expired idempotency keys and ANALYZE.

### Backups, encryption, verify and restore drill

`packages/db/src/ops/backup.ts` writes a `pg_dump -Fc` custom dump, encrypts it with AES-256-GCM
under a 32-byte `PENNY_BACKUP_KEY` (base64 or 64 hex; a key is mandatory — the module refuses to
write plaintext), verifies the checksum/size manifest, and records a `backup_runs` row. File layout:
magic `PNB1` | 12-byte IV | ciphertext | 16-byte GCM tag; any modified byte or wrong key fails
authentication. `verifyEncryptedBackup` checks the manifest, decrypts with authentication and runs
`pg_restore --list`. `runEncryptedRestoreDrill` restores into a throwaway database, confirms the
schema and drops it; run it on a schedule and record the result. `pruneBackups` keeps the newest N
files and deletes files older than the retention window. PITR (WAL archiving) remains
operator-owned: it is documented as an option, not enabled by default.

### Incident playbook

1. `GET /api/v3/health/ready` tells you which check failed; metrics/logs carry route and error
   class only.
2. Pool exhaustion: check for long transactions and the 15 s idle-in-transaction limit; the app
   answers 503 early rather than hanging.
3. A failed concurrent index build leaves an INVALID index: drop it and rerun the migration (its
   statements are idempotent); readiness reports `invalid_index` until then.
4. A changed-migration error means the binary is older than the database or history was edited:
   deploy the matching build; never hand-edit checksums.
5. Restore: decrypt with `PENNY_BACKUP_KEY`, `pg_restore` into a new database, point
   `PENNY_DATABASE_URL` at it, run `npm run v3:db:migrate` and the readiness probe.
