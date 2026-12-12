# Architecture map

A one-page map of the modules and the decisions behind them. The folder convention is in
`CONTRIBUTING.md`; the migration path is in `docs/qa/migrations.md`.

## Runtime

```
Browser / PWA
  -> Next.js app router (src/app, src/components)
  -> API routes (src/app/api) with the one handle wrapper and error envelope
  -> domain services (src/server/*)
  -> SQLite via better-sqlite3 / SQLCipher (src/server/db)
  -> archive, keys and documents in data/
```

The app is local-first. No hosted service is required, and every external connection (bank, AI,
Telegram, phone access) is opt-in and has a local fallback.

## Layers

| Layer            | Path                 | May depend on                 | Must not depend on            |
| ---------------- | -------------------- | ----------------------------- | ----------------------------- |
| Primitives       | `src/lib`            | other `src/lib` modules       | `src/server`, `src/app`        |
| Server           | `src/server`         | `src/lib`                     | `src/app`, `src/components`    |
| UI               | `src/components`     | `src/lib`, design tokens      | `src/server`                   |
| Routes / pages   | `src/app`            | all of the above              | none by layer rule             |
| Shared contract  | `tests/fixtures`     | nothing                       | product code                   |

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

- `src/server/finance` - facts, normalized views, integrity, pairing, reconciliation.
- `src/server/db/queries` - one query module per domain; the balance write rule lives in
  `balance-upsert.ts`.
- `src/server/sync` - providers, scheduler, orchestration, source freshness.
- `src/server/import` and `src/server/lib/import` - the v2 import path; the legacy path is retired
  by `MC-05`.
- `src/server/jobs` - queue, worker, leases and the maintenance handler.
- `src/server/security` and `src/server/lib` - authz, sessions, encryption, redaction.
- `src/server/ai`, `src/server/pip` - AI providers, evidence, memory and retention.
- `src/server/export` - the readable workspace export.

## Depth modules (v2.2)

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

| ADR / decision | Topic |
| -------------- | ----- |
| [0001](adr/0001-pip-architecture.md) | PIP architecture and evidence |
| [0002](adr/0002-cloudflare-remote-access.md) | Cloudflare remote access |
| [0003](adr/0003-tailscale-proxy.md) | Tailscale proxy |
| `SECURITY.md` | Threat model, SQLCipher, app lock, network surface |
| `docs/qa/security-findings.md` | Accepted risks with owner and expiry |
| `docs/qa/migrations.md` | Forward-only migration and restore path |
| `docs/qa/data-retention.md` | Retention and subject requests |

## How a change flows

1. A page or component calls the API client, never a database module.
2. The API route validates, enforces the manifest policy and calls one domain service.
3. The domain service reads a normalized view or the one facts module, and writes through a query
   module.
4. A migration ships with a backup path, a foreign-key check and an export/wipe/restore note.
5. A changed executable file ships with a test; a changed delete, export or balance path ships with
   the matching gate (`check:data-integrity`, `check:export-wipe`, `check:source-freshness`).
6. `npm run qa:all` is the release gate; the roadmap and issue live status is separate.
