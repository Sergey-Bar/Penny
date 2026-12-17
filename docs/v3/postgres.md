# Penny v3 PostgreSQL layer

**Status:** Phase 1 foundation, 2026-12-14. The Postgres schema, ETL, RLS, migration runner,
restore drill and regression tests exist and pass against PostgreSQL 17. The v2.2 app routes still
read SQLite; the domain-by-domain repository port is the remaining Phase 1 work. PITR is not claimed:
continuous WAL archiving belongs to the operator.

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
   route runtime. This is the repository port tracked in `docs/v3/legacy-port.md` (244 files at the
   2026-12-17 re-baseline), domain by domain.
2. Wire the upgrade service's live hooks (stop app, switch config, start app, health) for the
   desktop and Core profiles.
3. Bundle verified PostgreSQL binaries for the macOS installers and sign/notarize them; keep the
   Windows installer as the verified desktop path until then.
4. Complete the external security/legal evidence before a market GA. The engineering-level v3.0.0
   release does not claim it.
