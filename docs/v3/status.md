# Penny v3.0 implementation status

**Branch:** `release/v3.0.0` (merged with `origin/main` at `f455ad61`) · **Date:** 2026-12-13.
**Not released:** no v3.0.0 tag, no push, no GitHub release.

## Green gates

| Gate                                       | Result                                                                                 |
| ------------------------------------------ | -------------------------------------------------------------------------------------- |
| `npm run qa:all`                           | exit 0 after the merge                                                                 |
| `npm run test:v3`                          | 19 tests / 4 files, PostgreSQL 17; schema, ETL, resume, repositories, sync and upgrade |
| `npm run build`                            | Next production build includes `/v3`, `/v3/money` and `/control/tower`                 |
| `npm run check:release`                    | v2.2.0 contract unchanged (not a v3 release)                                           |
| `npm run check:docs` / `check:docs-parity` | 447 docs, every link and bilingual heading pair resolves                               |
| `npm run check:architecture`               | 1,376 files, 0 cycles, 0 layer violations                                              |

## Delivered

- **Phase 0 gate:** ADRs 0004-0008, generated inventory (130 migrations, 119 tables, 4 views, 8
  triggers, 139 indexes, 211 API routes, 115 pages), threat model, upgrade-wizard spec,
  clean-room reference register, team plan and gate scripts.
- **Phase 1 foundation:** PostgreSQL 17 baseline/views/RLS/triggers/ETL/sync migrations; async
  `SqlClient`; checksum migration runner; SQLite-to-Postgres ETL with checkpoints, count/checksum
  verification and idempotent reruns; app-role bootstrap; pg-boss wrapper; embedded PostgreSQL
  lifecycle; Core Server database compose; upgrade state machine, runner, HTTP service, localized
  progress UI, backup and rollback; bearer sync API with idempotency, advisory locks, money-review
  conflicts and device auth.
- **Phase 2 first slice:** `@penny/design` semantic tokens, Penny Glass surfaces with a solid
  fallback, and `/control/tower` transaction grid with filters, saved views, bulk
  hide/show/categorize/approve, undo and axe test.
- **Phase 4 finance depth:** pure `@penny/core` tax, pension, Monte Carlo and daily-analytics
  engines with 2026 Israeli rules, the `/v3/planning` UI and a 15-flag registry. See
  `docs/v3/finance-depth.md`; external tax filing, pension imports and advice remain out of scope.
- **Phase 2/4 PWA and daily surface:** `/v3` now renders a real-transaction daily-spend card
  (burn, month-end projection, anomalies, top categories), and `/share` is a PWA share target that
  opens the normal confirm form with the parsed amount and merchant. Push subscriptions and the
  offline mutation queue remain open.
- **Release contract:** app and workspace packages are at `3.0.0`; `docs/qa/v3.0-release.md` is the
  single skip register and explicitly withholds the GA tag.
- **Desktop Embedded Postgres:** the Windows installer bundles PostgreSQL 17.12, owns the cluster
  under the per-user data folder, starts it on loopback, applies the v3 schema before serving and
  opens `/v3`. A first run with an existing `penny.db` makes a verified backup, imports the legacy
  data, verifies counts and surfaces any checksum warning before the first page. The app stops the
  cluster on quit. PWA push subscription storage, VAPID key generation and a settings page are in;
  push delivery requires the browser/PWA to be online. macOS binaries and signed installers remain open.
- **Shared packages:** `@penny/core` exact money/date/FX/safe-to-spend; `@penny/contracts` API,
  money and sync Zod schemas; npm workspaces and package-boundary checks.
- **Fresh-install v3:** no in-place upgrade gate; `PENNY_V3=1` serves the PostgreSQL app at `/v3`,
  seeds a household and 63 default categories, and the PWA manifest starts there.
- **v3 Postgres runtime:** Today dashboard, `/v3/money` Control Tower with `source="v3"`, and
  `/api/v3/{health,today,categories,transactions}` with category/exclude/approve mutations and audit.
- **PWA:** install manifest and shortcuts, service worker with offline shell, cache-first hashed
  assets, push/notification click handlers, Chrome install prompt and iOS Share instructions.
- **CI:** a blocking `v3-db` job runs the inventory, baseline and `test:v3` against PostgreSQL 17.

## Open gates

### Phase 1 (partially green)

The v3 core path runs on PostgreSQL: `/api/v3/*` and every `/v3` hub read Postgres (Today, Money,
Plan, Wealth, Obligations, Household, Pip), transaction/category writes use Postgres with audit, and
a fresh install seeds a household plus 63 categories. The remaining port is the legacy v2.2 route
surface: 179 source files still call the synchronous SQLite layer. The domain-by-domain async port,
100k/1M runs, PITR drill, bundled signed binaries and the desktop installer path remain.

### Phase 3 (PWA delivered, native no longer required)

The client is an installable PWA: standalone display, safe-area insets, offline shell, manifest,
service worker, install prompt and iOS Add-to-Home-Screen instructions. Web push handlers exist; a
push subscription service, share target, full offline queue and the remaining hub screens are still
open. No App Store/Play/signing identity is required for v3.0.0.

### Phase 4-5 (not started)

Domain depth (lots/dividends/splits/FX, real estate, vehicle, business, pension, insurance, debt, tax,
projections/stress, accountant packs) and the wider Pip OS work (context graph, memory, proactive
triggers, MCP OAuth/scopes/audit, mobile voice/widgets, evals) remain. Existing screens cover part
of the surface; they are not the v3 gate.

### Phase 6 (external gates)

Penetration testing, legal/privacy review, and the signed release workflow/credentials are external.
A PWA does not need App Store/Play review, but the security and legal evidence is still required
before a v3.0.0 tag. No tag or release is claimed.

## Next safe steps

1. Port the remaining legacy query modules to `@penny/db` domain by domain; move each `/v3` hub
   redirect to a real Postgres page and keep the v2.2 app available until it is replaced.
2. Finish the PWA surface: push subscription, share target, offline queue policy and the remaining
   Today/Money/Plan/Wealth/Obligations/Household/Pip screens.
3. Add 100k/1M row runs, v2.0 fixture replay, crash injection and a PITR restore drill; the CI
   PostgreSQL job is already blocking.
4. Bundle verified PostgreSQL binaries for the desktop helper, then decide whether the v3.0.0
   desktop profile ships as Core Server only or includes the embedded cluster.
5. Complete the penetration test and privacy/legal review, then tag v3.0.0 from the release
   workflow with its SBOM, checksums and evidence.
