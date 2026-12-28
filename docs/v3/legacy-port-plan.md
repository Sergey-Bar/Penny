# v2.2 → PostgreSQL legacy port — tracked plan for the next release

This is the remaining Phase 0 work. The PostgreSQL-only surfaces (v3 routes, Finance 360,
integrations, new migrations, mobile companion, bootstrap, one-time importer) are already clean;
the files below are the old synchronous SQLite pages and their helpers.

## Current state

Run `npm run v3:port-status` for the live split by domain. At the time of writing:

- 151 legacy files are registered in `docs/v3/legacy-port.json`; 16 still reference SQLite or
  `.prepare(` (42 prepare calls).
- Across `src/`, 75 files still touch SQLite (`src/server/db` / `getDb()` / `.prepare(`), with 530
  `.prepare(` calls; 59 of those files are not yet in the registered work packages.
- SQLite-only SQL that must be translated: `datetime('now')`, `julianday(...)`,
  `lastInsertRowid`, `INSERT OR IGNORE/REPLACE`, `db.transaction`, `sqlite_master`, `PRAGMA`.

## Delivery batches (each keeps `npm test` + `test:v3` green)

1. **Kernel and shared helpers** (`src/server/db/index.ts`, `queries/*`, encryption, backup
   format): replace `getDb()` with async PostgreSQL repositories, remove `better-sqlite3` from
   `next.config.ts`, `package.json`, `Dockerfile`, and `packages/db/package.json`. Port the SQLite
   error mapping only after no caller needs it.
2. **Accounts, transactions and budgets**: convert the read/write query modules and their routes
   (the largest batch, ~1,278 queries) to `@penny/db` repositories with transaction clients,
   preserving dedupe, money rounding and workspace RLS.
3. **Assets, pension, insurance and household**: move the synchronous loaders used by server
   components to async repository calls; keep the new Finance 360 fact graph as the target for
   household data.
4. **Import, sync, demo and backup**: switch demo seeding and import jobs to PostgreSQL, move
   SQLite backup/restore to encrypted PostgreSQL dumps, and keep `tools/legacy-sqlite-import/` as
   the only SQLite reader.
5. **Auth, settings, AI/MCP and support routes**: port the remaining synchronous routes, then
   remove `PENNY_V3` and the `/v3` prefix so there is one route tree and one ledger.
6. **Cleanup and gate flip**: delete `docs/v3/legacy-port.json`, `src/server/db/*`,
   `packages/db/src/etl/sqlite.ts`, `schema/sqlite-manifest.json`, SQLite migrations/tests and
   scripts, then make `npm run check:pg-only -- --strict` the `qa:all` gate and bump the release.

## Per-batch definition of done

- Every changed query is parameterized PostgreSQL SQL with `$n` placeholders, explicit dates and
  numeric coercion where SQLite used to return numbers.
- Transactions pass a client/tx handle; no implicit global connection state.
- Workspace isolation is asserted by `test:v3` and `check:family-isolation`.
- The batch removes its files from `docs/v3/legacy-port.json`; `check:legacy-port` stays green.
- No new SHA placeholders: update `scripts/qa/complexity-budget.json` only with a split or an
  accepted review note.
