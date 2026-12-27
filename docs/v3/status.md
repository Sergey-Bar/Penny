# Penny v3.0 implementation status

**Branch:** `main` · **Date:** 2026-12-26 · **Current release candidate:** `5.0.0` · **Version:** `5.0.0`.
**Not a market GA:** v3.0.0 is the final self-hosted/PWA engineering release, and
3.0.1-3.0.5 are published bug-fix patches; `5.0.0` is the current release candidate (see
`CHANGELOG.md`). The tags are SSH-signed and GitHub-verified. External signing,
penetration testing, legal review, native Russian review, real devices and beta evidence remain
open in `docs/qa/v3.0-release.md`.

## v5.0.0 profile and cloud status (2026-12-27)

- `PENNY_PROFILE=desktop|server|cloud` is the single runtime profile resolver
  (`src/lib/runtime-profile.ts`, `src/server/runtime/profile.ts`); cloud configuration fails fast
  with stable codes.
- Optional personal cloud profile: `docs/cloud.md` / `docs/he/cloud.md`, `npm run cloud:setup`,
  `npm run check:cloud`, PostgreSQL `StoragePort` and `0045_workspace_files.sql`, protected
  `/api/v3/cron`, bundled migration manifest, readiness without filesystem migrations.
- The root route tree is canonical in the parity map (`docs/v3/route-parity.md`); `/v3` redirects
  and removal of the legacy SQLite runtime remain Phase 1/2 work recorded in
  `docs/qa/final-release.md`.

## Green gates

| Gate                                       | Result                                                                                                                     |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `npm run qa:all`                           | pass on the `5.0.0` candidate                                                                                         |
| `npm run test:v3`                          | PostgreSQL 17: schema, RLS incl. push, ETL v2.0/v2.1, 100k/1M, crash/resume, repositories, sync, upgrade, pg restore drill |
| `npm run restore:v3`                       | real `pg_dump -Fc` / `pg_restore` into a fresh database with counts, checksums and RLS                                     |
| `npm run build`                            | Next production build includes `/v3`, `/v3/money`, `/v3/planning` and `/share`                                             |
| `npm run check:release`                    | `5.0.0` contract: package, lock, sonar, ROADMAP, CHANGELOG and website agree                                          |
| `npm run check:docs` / `check:docs-parity` | every link and bilingual heading pair resolves                                                                             |
| `npm run check:architecture`               | 0 cycles and 0 layer violations                                                                                            |

## Delivered

- **Phase 0 gate:** ADRs 0004-0008, generated inventory, threat model, upgrade-wizard spec,
  clean-room reference register, team plan and gate scripts.
- **Phase 1 foundation:** PostgreSQL 17 baseline/views/RLS/triggers/ETL/sync migrations; async
  `SqlClient`; checksum migration runner; SQLite-to-Postgres ETL with checkpoints, count/checksum
  verification and idempotent reruns; app-role bootstrap; pg-boss wrapper; embedded PostgreSQL
  lifecycle; Core Server database compose; upgrade state machine, runner, HTTP service, localized
  progress UI, backup and rollback; bearer sync API with idempotency, advisory locks, money-review
  conflicts, device auth and a versioned resolve endpoint; an offline queue client with IndexedDB,
  ordering, retry/backoff, dead-letter recovery and conflict hand-off.
- **Phase 2 first slice:** `@penny/design` semantic tokens, Penny Glass surfaces with a solid
  fallback, and `/control/tower` transaction grid with filters, saved views, bulk
  hide/show/categorize/approve, undo and axe test.
- **Phase 4 finance depth:** pure `@penny/core` tax, pension, Monte Carlo and daily-analytics
  engines with 2026 Israeli rules, the `/v3/planning` UI and a 15-flag registry. See
  `docs/v3/finance-depth.md`; external tax filing, pension imports and advice remain out of scope.
- **Phase 2/4 PWA and daily surface:** `/v3` renders a real-transaction daily-spend card, `/share`
  is a share target, and `/settings/notifications` stores one browser subscription per workspace.
  Push delivery drops 404/410 endpoints, only accepts known push providers, caps the fan-out per
  workspace, rate-limits subscribe/test, runs the VAPID file at 0600 and never puts amounts or
  account names in the payload. The queue client, conflict-resolution endpoint, owner `/v3/sync`
  page, a durable HTTP queue for the v3 forms and [device pairing/list](../../src/app/api/v3/devices/route.ts)
  are in ([API tests](../../tests/v3/devices-api.test.ts)); mobile packaging remains open.
- **Release contract:** the app package is at `5.0.0` (shared workspace packages remain at
  `3.0.5`); `docs/qa/v3.0-release.md` is the single skip register and explicitly withholds the GA tag.
- **Desktop Embedded Postgres:** the Windows installer bundles PostgreSQL 17.12, owns the cluster
  under the per-user data folder, starts it on loopback, applies the v3 schema before serving and
  opens `/v3`. A first run with an existing `penny.db` makes a verified backup, imports the legacy
  data, verifies counts and surfaces any checksum warning before the first page. The app stops the
  cluster on quit. macOS DMGs now carry both arm64 and x64 PostgreSQL payloads; a real-Mac
  smoke and signed installers remain open.
- **Fresh-install v3:** no in-place upgrade gate; `PENNY_V3=1` serves the PostgreSQL app at `/v3`,
  seeds a household and 63 default categories, and the PWA manifest starts there.
- **v3 Postgres runtime:** Today dashboard, `/v3/money` Control Tower with `source="v3"`, and
  `/api/v3/{health,today,categories,transactions}` with category/exclude/approve mutations and audit.
- **Legacy port (Recap, read-first):** Recap reads PostgreSQL through `getRecap` inside a workspace
  transaction (RLS), `/api/v3/recap` is in the route policy and OpenAPI, `/v3/recap` renders month
  and year modes, and `tests/v3/recap.test.ts` proves SQLite-vs-Postgres parity.
- **Legacy port (Planned, first write domain):** `packages/db/src/repositories/planned.ts` keeps
  the full payload (payments, card timing, candidates, totals) and writes create/update/status/
  delete/link/unlink/reject/match in workspace transactions with one audit row each;
  `/api/v3/planned`, `/api/v3/planned/[id]`, `/api/v3/planned/act` and `/v3/planned` are live, and
  `tests/v3/planned.test.ts` proves payload parity plus every mutation. The parser left the legacy
  register, which is now 245 files at `docs/v3/legacy-port.json`; `npm run check:legacy-port` keeps
  it shrinking.
- **Legacy port (Rules):** `packages/db/src/repositories/rules.ts` serves the rule list and preview
  and writes create/delete/apply/undo plus excluded-merchant deletion in workspace transactions,
  with one audit row per mutation and a one-day `reconcile_undo` snapshot for retroactive applies.
  `/api/v3/rules`, `/api/v3/rules/[id]`, `/api/v3/rules/preview`, `/api/v3/rules/undo`,
  `/api/v3/excluded-merchants` and `/v3/rules` are live; `tests/v3/rules.test.ts` proves list,
  preview, apply/undo and excluded-merchant parity.
- **Legacy port (Categories):** `packages/db/src/repositories/categories.ts` lists, creates, renames/
  moves, deletes and bulk-toggles budget modes inside workspace transactions with one audit row per
  mutation; `/api/v3/categories`, `/api/v3/categories/[id]`, `/api/v3/categories/budget-modes` and
  `/v3/categories` are live, and `tests/v3/categories.test.ts` proves CRUD/budget-mode parity.
- **Legacy port (Category detail):** `packages/db/src/repositories/category-detail.ts` serves the
  category detail (children rollup, budgets and auto average, daily spend, top merchants and the
  50-row transaction list) from PostgreSQL; `/api/v3/categories/[id]/detail` and the v3 client are
  live, and `tests/v3/category-detail.test.ts` proves parity against the v2.2 route.
- **Legacy port (Preferences):** `packages/db/src/repositories/preferences.ts` reads and writes
  `synced_preferences` with the optimistic revision lock and a `preference.set` audit row; the
  household key is shared, other keys bind to the profile. `/api/v3/preferences` and the v3 client
  are live, and `tests/v3/preferences.test.ts` proves GET/PUT/conflict parity.
- **Legacy port (Payees):** `packages/db/src/repositories/payees.ts` lists payees, creates/aliases/
  assigns, previews/merges, backfills and reports inside workspace transactions with one audit row
  per write; `/api/v3/payees` and the v3 client are live, and `tests/v3/payees.test.ts` proves
  list/report/preview plus every mutation.
- **Legacy port (Currencies):** `packages/db/src/repositories/currencies.ts` reads the currencies used
  by transactions/assets and the global base; `/api/v3/currencies` prices them from the existing
  daily-rate fetcher and the v3 client is live. `tests/v3/currencies.test.ts` proves usage/base
  parity.
- **Legacy port (Settings):** `packages/db/src/repositories/settings.ts` reads/writes global,
  workspace, profile/display-name and household settings in one transaction with the v2.2 field
  rules and a `settings.update` audit row; `/api/v3/settings` and the v3 client are live, and
  `tests/v3/settings.test.ts` proves default GET, a full patch, validation and audit parity.
- **Legacy port (Reports):** `packages/db/src/repositories/reports.ts` serves the pivot, net-worth
  drivers and overdraft reports from PostgreSQL inside workspace transactions; the pure helpers
  moved to `@penny/core`, the three `/api/v3` routes are in policy/OpenAPI, and
  `tests/v3/reports.test.ts` proves parity and isolation.
- **Legacy port (Summary widgets):** `packages/db/src/repositories/wellbeing.ts` and
  `trackers.ts` serve the wellbeing history and tag/account/payee tracker spend from PostgreSQL;
  `/api/v3/wellbeing` and `/api/v3/trackers/spend` are in policy/OpenAPI, and
  `tests/v3/summary-widgets.test.ts` proves parity.
- **Legacy port (Tax rights):** `packages/db/src/repositories/tax.ts` serves the business report,
  profile/mode settings, VAT estimate/deadlines/tasks, accountant package and FIFO tax lots, sales,
  dividends and summary from PostgreSQL with audit rows; `/api/v3/business*`, `/api/v3/tax/*`,
  `/v3/business` and `/v3/tax` are in policy/OpenAPI, and `tests/v3/tax-rights.test.ts` proves
  SQLite-vs-Postgres parity, isolation and writes. The shared VAT/export logic lives in
  `@penny/core/vat` and `src/lib/business-export.ts`, and the legacy register is now 241 files.
- **Planning inputs on real data:** `/v3/planning` loads `GET /api/v3/planning/inputs` from
  PostgreSQL (observed salary, business profit, rent, dividends, assets, tax lots and spending),
  shows source and as-of per section, lists missing data, and saves explicit overrides with an
  as-of date through `POST /api/v3/planning/overrides` and an audit row; `tests/v3/planning-inputs.test.ts`
  and the planning component tests cover it.
- **Legacy port (v3.3 completion):** every domain in the legacy register is now marked ported with
  PostgreSQL repositories and `/api/v3` surfaces: household profiles/loans/shares/snapshots/care/
  support/managed and workspace split; setup status/onboarding/recommended; transaction writes,
  tags, owners, kids, trash and edits; import batches/pending/profiles/accounts/receipts; price
  alerts and market watchlist; Pip threads/memory/status; workspace/life/legacy/data controls; and
  inbox/vault document lists. The remaining legacy files stay only as the v2.2 rollback runtime.
- **Legacy port (Transaction reads):** `packages/db/src/repositories/transaction-summary.ts` serves the
  transactions summary and merchant rows from PostgreSQL; `/api/v3/transactions/summary` and
  `/api/v3/transactions/merchants` are in policy/OpenAPI, and
  `tests/v3/transaction-summary.test.ts` proves parity.
- **PWA:** install manifest and shortcuts, service worker with offline shell, cache-first hashed
  assets, push/notification click handlers, Chrome install prompt and iOS Share instructions.
- **CI and release gates:** CI keeps the blocking `v3-db` job, and the release workflow now has a
  blocking `v3-db` job that runs the suite at 100k and 1M ETL rows plus the restore drill before
  `publish`.

## Open gates

### Phase 1 (partially green)

The v3 core path runs on PostgreSQL: `/api/v3/*` and every `/v3` hub read Postgres (Today, Money,
Plan, Wealth, Obligations, Household, Pip), transaction/category writes use Postgres with audit, and
a fresh install seeds a household plus 63 categories. The remaining port is the legacy v2.2 route
surface registered in `docs/v3/legacy-port.md`: 245 source files after the phase 1 data-safety additions (244 at the
2026-12-17 re-baseline), with Recap, Planned, Rules, Categories, Category detail, Preferences, Payees, Currencies and
Settings, Reports, Summary widgets and Transaction reads ported (`packages/db/src/repositories/recap.ts` + `planned.ts` + `rules.ts` +
`categories.ts` + `category-detail.ts` + `preferences.ts` + `payees.ts` + `currencies.ts` + `settings.ts` + `reports.ts` +
`wellbeing.ts` + `trackers.ts` + `transaction-summary.ts`, the matching
`/api/v3` routes and the `/v3` surfaces, and the parity tests). The domain-by-domain async port, the
live upgrade hooks and the macOS real-device smoke and signed binaries remain.

### Phase 3 (PWA delivered, native no longer required)

The client is an installable PWA: standalone display, safe-area insets, offline shell, manifest,
service worker, install prompt and iOS Add-to-Home-Screen instructions. Web push subscriptions and
delivery are in. The owner conflict page and the visible offline queue for transaction, budget, goal
and asset creates, the transaction categorise/exclude/approve toggles and
[device pairing/list](../../src/app/api/v3/devices/route.ts) are in
([tests](../../tests/v3/devices-api.test.ts)) and a
[data page](../../src/app/v3/data/page.tsx) with [JSON export](../../src/app/api/v3/data/export/route.ts),
an async [Exit bundle](../../src/app/api/v3/data/export/jobs/route.ts) (all exported tables, document
index, manifest, SHA-256, dry-run [preview](../../src/app/api/v3/data/export/preview/route.ts), the
three newest files kept; [tests](../../tests/v3/exit-bundle.test.ts)) and a previewed,
typed-confirmation [wipe](../../src/app/api/v3/data/wipe/route.ts)
([tests](../../tests/v3/data-transfer.test.ts)) and a redacted
[diagnostics bundle](../../src/app/api/v3/diagnostics/route.ts)
([tests](../../tests/v3/diagnostics.test.ts)) are in; an admin-only
[audit history](../../src/app/v3/audit/page.tsx) with cursor paging, action filters and before/after
details ([API](../../src/app/api/v3/audit/route.ts), [tests](../../tests/v3/audit.test.ts)) is in;
a checksummed [shared household config](../../src/app/v3/settings/shared-config/page.tsx) with
export, dry-run preview and add-only/prefer-import merge
([API](../../src/app/api/v3/shared-config/route.ts), [tests](../../tests/v3/shared-config.test.ts))
is in;
36k/100k/1M scale evidence is filed, the
[maintenance and index runbook](maintenance.md) and the [money contract](money-contract.md) with its
golden fixture matrix are in; the dedicated mobile client and the remaining
hub screens are still open. No App
Store/Play/signing identity is required for v3.0.0; it is a self-hosted/PWA release, not a store app.

### Phase 4-5 (not started)

Domain depth (lots/dividends/splits/FX, real estate, vehicle, business, pension, insurance, debt, tax,
projections/stress, accountant packs) and the wider Pip OS work (context graph, memory, proactive
triggers, MCP OAuth/scopes/audit, mobile voice/widgets, evals) remain. Existing screens cover part
of the surface; they are not the v3 gate.

### Phase 6 (external gates)

Penetration testing, legal/privacy review, native Russian review, real devices, beta evidence and the
signed release credentials are external. A PWA does not need App Store/Play review, but the security
and legal evidence is still required before a market GA. No tag or release is claimed here.

## 3.4.0 and 3.5.0 (2026-12-21)

- **3.4.0 product surface:** Settings reduced to five groups with explicit redirects for merged pages
  (language, tags, pip, telegram, legacy), `/v3/settings` uses the shared settings index, release
  rows have real download/install/copy actions, `/v3/setup` provides a resumable wizard over
  `/api/v3/setup/*`, the install prompt covers iOS/Android/desktop, and the public website no longer
  ships the Pip widget or BoopFace assets (old reference page redirects to AI and MCP in he/en/ru).
- **3.4.0 backend:** `/api/v3/setup/{ai,bank,bank/test}`, `/api/v3/documents/{status,[id]/apply,[id]/match}`
  and inbox approve/ignore are in route policy, roles and OpenAPI; writes use workspace transactions,
  audit rows and idempotency; `check:legacy-port` stays clean.
- **3.5.0 finance depth:** dated 2026/2027 tax packs (2027 clearly marked provisional with source and
  checked date), 30% substantial-shareholder track, monthly tax reserve and a 1320/1325/867/135 forms
  checklist in Planning Lab, plus one shared safe-to-spend number on `/v3` Today. Golden tests cover
  both packs, the shareholder track, reserve/forms and safe-to-spend.
- **4.0.0-rc.1 candidate:** the 3.4/3.5 work plus `knip` cleanup (removed three duplicated settings
  cards and an unused server export) is packaged as `4.0.0-rc.1`. **GA remains blocked:** the legacy
  register still contains 241 files (v2.2 rollback runtime), and the ten external evidence packs are
  still open. No 4.0.0 GA tag or evidence status was changed.

## Next safe steps

1. Port the remaining legacy query modules to `@penny/db` domain by domain (the register is
   `docs/v3/legacy-port.md`; the remaining Summary/Reports are next); move each `/v3` hub redirect to a real
   Postgres page and keep the v2.2 app available until it is replaced.
2. Finish the PWA surface: wire the queue into the remaining edit controls, package the mobile
   client, and finish the Today/Money/Plan/Wealth/Obligations/Household/Pip screens.
3. Run the macOS DMG on Apple Silicon and Intel machines. The package now ships both
   `darwin-arm64` and `darwin-x64` PostgreSQL payloads, but a real-Mac smoke is still required
   before claiming macOS support; if it fails, ship Windows-only and document macOS as source/Docker.
4. Complete the penetration test, privacy/legal review and native Russian review, then decide the
   next v3 patch tag instead of reusing a published one.
5. Run a patch release only after the signed tag exists; never reuse a v3.0.0 tag. See
   `docs/v3/final-release.md`.
