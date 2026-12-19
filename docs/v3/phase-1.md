# Penny v3.0 Phase 1 status

**Status: In progress** · **Updated:** 2026-12-13 · **Next:** repository port, desktop/Core hooks,
migration matrix, bundled binaries, CI database service.

Phase 1 is not claimed as green: the application still reads SQLite in the route runtime. The
foundation below is implemented, tested and committed.

## Implemented

| Item                                                                  | Evidence                                                             |
| --------------------------------------------------------------------- | -------------------------------------------------------------------- |
| PostgreSQL 17 schema from the frozen 130 migrations                   | `packages/db/migrations-postgres`, `npm run test:v3`                 |
| Money as numeric, booleans, dates, JSONB, generated `personal_amount` | schema assertions in `tests/v3/postgres.test.ts`                     |
| RLS on 96 v2.2 workspace tables plus 5 sync tables                    | policy count 101, cross-workspace insert rejected                    |
| Migration runner with checksums and edit rejection                    | second run skips, `checkPostgresMigrations`                          |
| SQLite -> Postgres ETL with checkpoints, sequences and idempotency    | 119-table fixture, counts/checksums equal                            |
| Verification counts and canonical row checksums                       | `verifyAll`, 119 tables equal                                        |
| Non-superuser app role bootstrap                                      | `penny_app`, NOBYPASSRLS, verified                                   |
| pg-boss wrapper on the same Postgres                                  | `packages/db/src/queue.ts`, typechecked                              |
| Embedded PostgreSQL lifecycle for Electron                            | `desktop/embedded-postgres.cjs`, unit tests                          |
| Core Server database tier                                             | `deploy/v3/docker-compose.yml`, migrate/bootstrap one-shots          |
| Upgrade state machine, runner, HTTP service, UI                       | `tests/v3/upgrade-state.test.ts`, `tests/v3/upgrade-service.test.ts` |
| Sync/device schema, scoped token lifecycle, conflict policy           | `tests/v3/postgres.test.ts` device test                              |
| Bearer sync API: push/pull, idempotency, advisory lock, conflicts     | `tests/v3/sync-api.test.ts`                                          |
| Fresh-install v3 API + all seven hubs read Postgres                   | `/api/v3/*`, `/v3/*`, `tests/v3/postgres.test.ts`                    |
| Account creation + manual entry + category/exclude/approve + goals    | `/api/v3/accounts`, `/api/v3/goals`, `/v3/money`, audit log          |
| PWA install, offline shell, service worker and install prompt         | manifest, `public/sw.js`, `tests/pwa.test.ts`                        |
| Architecture gate covers packages and package edges                   | 1,397 files, 0 cycles, 0 violations                                  |

## Remaining before green

1. Port the SQLite call sites registered in `docs/v3/legacy-port.md` (245 after the phase 1 data-safety additions,
   244 at the 2026-12-17 re-baseline; Recap and Planned ported) to the async `SqlClient` domain by
   domain, keeping the v2.2 app available until cutover.
2. Wire the upgrade live hooks (stop, switch config, start, health, rollback) for desktop and Core.
3. Add v2.0/v2.1 fixtures, 100k/1M rows, crash/resume at every checkpoint and the PITR/restore drill.
4. Bundle, sign and notarize PostgreSQL binaries for the desktop installers.
5. Add `test:v3` to CI with a PostgreSQL 17 service so the gate is blocking.
6. Add the desktop installer/upgrade path evidence and a first-run smoke on Windows.

## Commands

```bash
npm run check:v3:baseline
npm run test:v3
npm run v3:db:migrate -- "$PENNY_DATABASE_URL"
npm run v3:db:etl -- "$PENNY_SQLITE_PATH" "$PENNY_DATABASE_URL"
npm run v3:db:verify -- "$PENNY_SQLITE_PATH" "$PENNY_DATABASE_URL"
npm run v3:upgrade
```
