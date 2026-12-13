# Penny v3 PostgreSQL layer

**Status:** Phase 1 foundation, 2026-12-13. The Postgres schema, ETL, RLS, migration runner and
regression tests exist and pass against PostgreSQL 17. The v2.2 app routes still read SQLite; the
domain-by-domain repository port is the remaining Phase 1 work.

## What exists

| Piece                                                 | Location                                      | Evidence                                      |
| ----------------------------------------------------- | --------------------------------------------- | --------------------------------------------- |
| Baseline, views, RLS, triggers, ETL bookkeeping, sync | `packages/db/migrations-postgres/0001`-`0006` | applied to PostgreSQL 17 in `npm run test:v3` |
| Generator for the baseline                            | `scripts/v3/generate-baseline.mjs`            | `npm run check:v3:baseline`                   |
| SQL client, transaction and workspace context         | `packages/db/src/client.ts`                   | 1,000-row fixture and RLS tests               |
| Migration runner with checksums                       | `packages/db/src/migrate.ts`                  | second run skips, edited history fails        |
| SQLite to Postgres ETL and verification               | `packages/db/src/etl/*`                       | counts and checksums equal on the fixture     |
| Application role bootstrap                            | `packages/db/src/bootstrap.ts`                | non-superuser, `NOBYPASSRLS`, DML only        |
| pg-boss queue wrapper                                 | `packages/db/src/queue.ts`                    | typechecked, wired to ADR 0006                |
| Core Server database tier                             | `deploy/v3/docker-compose.yml`                | migrations + bootstrap run as one-shots       |

## Schema

The baseline is generated from the frozen v2.2 migration set: **130 migrations -> 119 tables**, 4
views, 8 triggers and 139 indexes. The v3 additions add `_migrations`, `migration_runs`,
`migration_checkpoints`, `devices`, `device_token_lookup`, `sync_changes`, `sync_cursors` and
`sync_conflicts` (the existing `device_tokens` table is extended rather than recreated). The full
test database has 127 base tables and 100 RLS policies.

Type policy:

- money is `numeric(18,2)`; quantities `numeric(28,8)`; percentages/rates `numeric(7,4)` or
  `numeric(9,6)`; generic measures `numeric(20,6)`;
- `0/1` booleans are real booleans for the curated flag list;
- business dates are `date` and the client keeps them as calendar strings (`pg` date parser is
  configured so a non-UTC host does not shift the day);
- timestamps are `timestamptz`; JSON fields are `jsonb`; encrypted blobs are `bytea`;
- identifiers are quoted in DDL and FKs are `DEFERRABLE INITIALLY DEFERRED` so the ETL can insert in
  any order and still enforce integrity at commit.

`transactions.personal_amount` is a stored generated column with the same expression as v2.2.
The four views are created with `security_invoker = true`.

## RLS

Every table with `workspace_id` has `ENABLE` and `FORCE ROW LEVEL SECURITY` and a policy:

```sql
workspace_id = NULLIF(current_setting('app.current_workspace', true), '')::bigint
```

The application connects as `penny_app` (non-superuser, `NOBYPASSRLS`). `withWorkspace` sets the
setting for a transaction. `bootstrapAppRole` grants only DML and sequence usage.

Exception: `device_token_lookup` has no RLS because a device token is presented before a workspace
context exists. It stores a SHA-256 hash, ids, scopes and times, never a token or household value.
This is recorded in the threat model.

## ETL

`npm run v3:db:etl -- <sqlite> <postgres-url>` copies every source table in FK order, writes a
`migration_runs` row and per-table checkpoints, resets identity sequences and reports row counts.
`npm run v3:db:verify -- <sqlite> <postgres-url>` compares counts and a canonical SHA-256 checksum
of every row. Money is rounded once to the target scale; JSON is canonicalized; booleans are mapped;
generated columns are excluded from the copy and recomputed by Postgres.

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
- 127 tables, 4 views, 8 triggers, 100 policies;
- numeric money, boolean flags, generated `personal_amount`, deferrable FK;
- RLS visibility and a cross-workspace insert rejection as `penny_app`;
- SQLite fixture ETL: 119 tables, 12.345 -> 12.35, false flags, JSONB, checksums equal, idempotent
  rerun, sequence reset;
- device token create/authorize/revoke and the money-review conflict policy;
- upgrade state machine, live upgrade service, backup, progress and rollback.

The suite is not in `qa:all` yet because it needs Docker or a PostgreSQL service; the CI job must
provide one before the gate becomes blocking.

## Remaining before Phase 1 is green

1. Port each repository/query module to the async `SqlClient` and remove the SQLite path from the
   route runtime. This is the 179-file repository port, domain by domain.
2. Wire the upgrade service's live hooks (stop app, switch config, start app, health) for the
   desktop and Core profiles.
3. Add the v2.0/v2.1 fixtures, 100k/1M row runs, crash/resume at every checkpoint, and the PITR
   drill to the migration matrix.
4. Bundle verified PostgreSQL binaries for the desktop installers and sign/notarize them.
5. Make the v3 database test part of CI with a PostgreSQL service and keep it blocking.
