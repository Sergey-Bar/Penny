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
