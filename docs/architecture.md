# Architecture map

A one-page map of the modules and the decisions behind them. The folder convention is in
`CONTRIBUTING.md`; the migration path is in `docs/qa/migrations.md`.

## Runtime

```
Browser / PWA
  -> Next.js app router (src/app, src/components)
  -> API routes (src/app/api) with the one handle wrapper and error envelope
     -> /api/v3/* and the /v3 hubs: PostgreSQL 17 through @penny/db
     -> legacy v2.2 routes: SQLite through src/server/db
  -> domain services (src/server/*, packages/core)
  -> @penny/db SqlClient (packages/db) with workspace RLS as `penny_app`
  -> PostgreSQL 17 primary (Docker, Core Server or embedded on Windows)
  -> archive, keys and documents in data/
```

## Profiles (v5)

One typed resolver (`src/lib/runtime-profile.ts`) selects `PENNY_PROFILE=desktop|server|cloud`.

- `desktop`: embedded PostgreSQL, local filesystem, local worker, full scraping/local AI.
- `server`: external/Docker PostgreSQL, persistent worker, filesystem or PostgreSQL storage, full features.
- `cloud`: managed PostgreSQL only through the pooled `penny_app` URL with TLS verify-full, mandatory
  auth, PostgreSQL `StoragePort` (`workspace_files`, 3 MB chunk uploads), protected bounded
  `/api/v3/cron` instead of a worker, and explicitly unsupported local-only features
  (`docs/cloud.md`, `docs/adr/0012-personal-cloud-profile.md`). Cloud rejects owner credentials.

The v3 runtime is PostgreSQL. `packages/db` owns the schema, migrations (with a bundled checksum
manifest so readiness does not read files at runtime), repositories, sync and push tables; every v3
query runs inside a workspace transaction so RLS applies. The legacy source files registered in
`docs/v3/legacy-port.json` (154 files, 19 still referencing SQLite; full tree 94 files) that still
call the synchronous SQLite layer are temporary Phase 2 debt on the way to the single PostgreSQL
runtime.
The Windows installer owns an embedded PostgreSQL 17 cluster; Docker and Core Server run PostgreSQL
as a service or compose tier (`deploy/v3`, `docs/v3/postgres.md`, `docs/v3/core-server.md`).

The app is local-first. No hosted service is required, and every external connection (bank, AI,
Telegram, phone access) is opt-in and has a local fallback.

## Layers

| Layer           | Path                       | May depend on              | Must not depend on          |
| --------------- | -------------------------- | -------------------------- | --------------------------- |
| Primitives      | `src/lib`, `packages/core` | other primitive modules    | `src/server`, `src/app`     |
| Database        | `packages/db`              | `packages/core`, `src/lib` | `src/app`, `src/components` |
| Server          | `src/server`               | `src/lib`, `packages/db`   | `src/app`, `src/components` |
| UI              | `src/components`           | `src/lib`, design tokens   | `src/server`, `packages/db` |
| Routes / pages  | `src/app`                  | all of the above           | none by layer rule          |
| Shared contract | `tests/fixtures`           | nothing                    | product code                |

`src/lib/api.ts` is the browser client barrel over `src/lib/api/*` and is the one exception to the
"lib may not import server" rule: it is the client boundary, not a server module.

## Import graph and gates

`npm run check:architecture` builds the import graph from the TypeScript AST and fails on a runtime
cycle or a layer violation; `npm run check:cycles` runs the cycle check alone. Both write
`qa/reports/architecture.json`. `npm run health:report` writes the same cycle set into the code-health
scorecard, so the two reports cannot disagree.

Cycle exclusions are explicit, not inferred:

- `import type`, `export type`, `export { type X } from` and inline `import("...").T` annotations are
  type-only and are not runtime dependencies.
- `import("...")` calls inside a function are deferred: they load after evaluation, so they cannot
  create an initialization cycle. They still count for layer direction.
- a file importing itself is never a dependency and is dropped.
- everything else is a static runtime edge and a cycle there is a failure.

Layer direction is checked on static and deferred edges. `src/lib/api.ts` is the documented exception:
it is the browser client boundary, so it may name server types for the contract. A runtime import
from `src/lib` to `src/server` anywhere else is a violation.

## Domain modules

- `packages/db` - PostgreSQL schema and migrations, `SqlClient`, workspace RLS, SQLite-to-Postgres
  ETL, repositories, sync tables and push subscriptions.
- `packages/core` - pure finance engines: tax, pension, Monte Carlo and daily analytics, with the
  versioned Israeli constants.
- `packages/design` - semantic tokens and the Penny Glass surfaces shared by the app and website.
- `src/app/v3` and `src/app/api/v3` - the v3 hubs and versioned API; each route has a policy,
  OpenAPI entry and audit for mutations.
- `src/server/v3` - v3 bootstrap, first-run household/category seed, ETL entry and upgrade service.
- `src/server/push.ts` and `src/lib/push-*` - VAPID keys, provider allowlist, subscriptions and
  delivery; payloads carry no amounts or account names.
- `src/lib/sync` - the device sync queue, IndexedDB adapter and typed sync API client; the server
  side is `packages/db/src/sync` with the versioned conflict-resolution endpoint.
- `packages/offline-client` - the reusable durable HTTP mutation queue and IndexedDB storage (same
  idempotency key on the first attempt and replay).
- `src/lib/offline` - the app-side helper that captures the idempotency key, workspace and profile,
  plus the singleton and visible queue state for the v3 forms.
- `src/server/finance` - facts, normalized views, integrity, pairing, reconciliation.
- `src/server/db/queries` - one query module per domain; the balance write rule lives in
  `balance-upsert.ts`. These are the legacy v2.2 writers until the port completes.
- `src/server/sync` - providers, scheduler, orchestration, source freshness.
- `src/server/import` and `src/server/lib/import` - the v2 import path; the legacy path is retired
  by `MC-05`.
- `src/server/jobs` - queue, worker, leases and the maintenance handler.
- `src/server/security` and `src/server/lib` - authz, sessions, encryption, redaction.
- `src/server/ai`, `src/server/pip` - AI providers, evidence, memory and retention.
- `src/server/export` - the readable workspace export.

## Legacy v2.2 modules (rollback)

- `src/lib/api.ts` is a compatibility barrel over `src/lib/api/*`; `core.ts` owns `fetchJSON`,
  headers, idempotency and the error envelope, and the resource modules import it.
- `src/server/db/queries/transactions.ts` is a barrel over `transactions/*`; `shared.ts` owns the
  row types and mapper, `reads.ts` the read models and the remaining modules the write, review and
  import paths.
- `src/lib/types.ts` is a barrel over `src/lib/types/*` grouped by domain; the public import path is
  stable while the definitions stay small.
- `src/lib/benefits.ts` is a barrel over `src/lib/benefits/*` (catalogue, eligibility, matching,
  display); `src/lib/tips-data.ts` is a barrel over `src/lib/tips-data/*` data modules.
- `src/lib/calculators/` is the one pure calculator core. `registry.ts` is the catalogue,
  `public.ts` is the JSON-safe public surface, and `scripts/site/build-calculators.mjs` compiles the
  same core to `website/assets/calculators/core.js` for the generated public pages.
- `src/components/home/simple-home*.tsx` and `pet-*.tsx` are the split UX-10 modules; the page
  imports `SimpleHome` and the public pet exports from the same barrels as before.

## Key decisions

| ADR / decision                               | Topic                                                         |
| -------------------------------------------- | ------------------------------------------------------------- |
| [0001](adr/0001-pip-architecture.md)         | PIP architecture and evidence                                 |
| [0002](adr/0002-cloudflare-remote-access.md) | Cloudflare remote access                                      |
| [0003](adr/0003-tailscale-proxy.md)          | Tailscale proxy                                               |
| `SECURITY.md`                                | Threat model, app lock, network surface, known audit findings |
| `docs/v3/postgres.md`                        | PostgreSQL schema, RLS, ETL, restore and PITR boundary        |
| `docs/v3/status.md`                          | v3 delivery status and the remaining legacy port              |
| `docs/v3/threat-model.md`                    | v3 data classes, boundaries and failure modes                 |
| `docs/qa/security-findings.md`               | Accepted risks with owner and expiry                          |
| `docs/qa/migrations.md`                      | Forward-only migration and restore path                       |
| `docs/qa/data-retention.md`                  | Retention and subject requests                                |

## How a change flows

1. A page or component calls the API client, never a database module.
2. The API route validates, enforces the manifest policy and calls one domain service.
3. A v3 service reads through `@penny/db` inside a workspace transaction; a legacy v2.2 service
   reads a normalized view or the one facts module and writes through a query module.
4. A migration ships with a backup path, a foreign-key check and an export/wipe/restore note. A
   PostgreSQL migration is forward-only and checksummed; the v2.2 SQLite file is the rollback.
5. A changed executable file ships with a test; a changed delete, export or balance path ships with
   the matching gate (`check:data-integrity`, `check:export-wipe`, `check:source-freshness`).
6. `npm run qa:all` is the release gate and `npm run test:v3` is the PostgreSQL gate; the roadmap
   and issue live status is separate.
