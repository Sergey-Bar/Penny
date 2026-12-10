# Database size, vacuum and query budget

The database is a local SQLCipher file. Its practical budget is a household, not a data warehouse.

## Size budget

| Dataset | Rows | Expected file size | Notes |
| ------- | ---- | ------------------ | ----- |
| Small household | 10k-30k transactions | tens of MB | normal |
| Large household | 100k transactions | about 100-200 MB with indexes | benchmarked below |
| Warning | 500k transactions | 2+ GB | export older years or archive |
| Refuse | free disk below 500 MB | n/a | hourly backups already skip below the reserve |

The app stores one row per transaction, allocation, tag and link; attachments live as files in
`data/receipts`, `data/vault` and `data/policies`, not as database blobs.

## Maintenance

- The nightly `maintenance.cleanup` job prunes idempotency keys, expired locks, PIP retention,
  metrics older than 90 days, audit older than 180 days and finished jobs older than 7 days.
- `ANALYZE` runs after a large import or a benchmark seed so the planner sees the new row counts.
- `VACUUM` is a manual maintenance action, never inside a request. Run it from the app's data
  maintenance path or a stopped server:
  `sqlite3 data/penny.db "PRAGMA wal_checkpoint(TRUNCATE); VACUUM;"` with the SQLCipher key.
- `VACUUM INTO` is used for the hourly snapshot; it needs free space for a second copy.
- Do not delete `-wal` or `-shm` by hand while the server is running.

## Query budget at 100k rows

`node scripts/bench-backend.mjs --rows 100000 --runs 5` on the release tree:

| Query | p50 | p95 |
| ----- | --- | --- |
| transactions by date | 0.13 ms | 0.17 ms |
| transactions by merchant | 0.02 ms | 0.04 ms |
| transactions by category | 28.5 ms | 29.5 ms |
| monthly summary | 81.8 ms | 85.0 ms |
| flow totals | 262.0 ms | 266.1 ms |
| category transactions view | 315.0 ms | 346.4 ms |
| idempotency lookup | 0 ms | 0 ms |

Worst p95 is 346 ms against a 2,000 ms ceiling. The list query plan is
`SEARCH transactions USING INDEX idx_transactions_workspace_date (workspace_id=? AND date>? AND date<?)`.

## Regression guards

- `tests/query-plan.test.ts` asserts the list, merchant/category and job-claim indexes.
- `npm run bench:backend -- --rows 20000 --runs 5` runs in CI; the 100k run above is the manual
  ceiling check.
- `npm run check:data-integrity` and `check:export-wipe` guard data shape and deletion.
- `restore:drill` proves a backup of a large database still opens.
