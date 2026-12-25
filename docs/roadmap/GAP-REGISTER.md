# Gap and bug register (2026-12 premium finance plan)

**Opened:** 2026-12-21 · **Source plan:** `.kilo/plans/1797887551617-penny-premium-fintech-plan.md` §4.3
**Rule:** every item is verified in code before it is marked fixed. A fix needs a test that fails
without it and a gate that keeps it green.

Status legend: **fixed** = verified in code with a regression test; **partial** = mitigation exists
but the acceptance case is not fully proven; **open** = verified gap; **verify** = needs a deeper
pass before closing.

| ID | Priority | Verified status | Evidence in code / tests | Gate |
|---|---|---|---|---|
| BUG-01 FX fallback | P0 | fixed | `src/lib/fx-convert.ts` (`convertToIls` returns `null`, `normalizeCharge` keeps the foreign amount, `displayMoney.missingRate`); `tests/fx-convert.test.ts`, `tests/money-contract-exact.test.ts` | `check:money-paths` |
| BUG-02 legacy import sign | P0 | fixed | `src/lib/import/classify.ts` (refund stays an expense; bank/card conventions explicit); `src/server/lib/import/legacy-row.ts`; `tests/import-classify.test.ts`, `tests/import-corpus.test.ts` | `check:import-corpus`, `check:money-paths` |
| BUG-03 duplicates / transfers / refunds | P0 | fixed | `src/lib/import/dedupe.ts` (one-to-one scored matches), `src/server/finance/pairing.ts`, `src/server/lib/import/reclassify.ts`; `tests/import-dedupe.test.ts`, `tests/data-integrity-scenarios.test.ts` | `check:data-integrity` |
| BUG-04 sync lease heartbeat | P0 | fixed | `src/server/sync/lock.ts` (`autoHeartbeat` every 30 s on a 300 s lease; credential locks); `tests/sync-lock.test.ts`, `tests/sync-lock-race.test.ts` | `check:data-integrity` |
| BUG-05 workspace fallback | P0 | partial | `src/server/lib/workspace-context.ts` rejects unknown/invalid headers and multi-user mode always derives membership from the signed-in user (`tests/workspace-context.test.ts`); a missing header in single-user mode still resolves the first workspace | `check:family-isolation` |
| BUG-06 PII/secrets in errors | P0 | fixed | `src/server/lib/redact.ts` (`redact`, `redactKnownSecrets`, `redactError`); `tests/redact.test.ts`, `tests/backend-redaction.test.ts`, `tests/scraper-redaction.test.ts` | `check:security` (unit) |
| BUG-07 backup/restore/export coverage | P0 | fixed | `src/server/export/workspace.ts` table classification; `tests/export-wipe.test.ts`, `tests/backup.test.ts`, `tests/v3/restore-drill.test.ts` | `check:export-wipe`, `check:backup-restore`, `restore:v3` |
| BUG-08 PWA/mobile | P1 | partial | install manifest, service worker, share target, safe-area CSS, offline queue and mobile e2e pass in CI; the real-device rotation/notch/offline pass stays open in `docs/qa/evidence/external/plat-02-device-matrix.md` (external) | `e2e:rest` (mobile), external pack |
| BUG-09 estimated valuations | P1 | fixed | missing prices stay null and are listed by the investments `missingPrices` banner (`src/components/investments/investments-view.tsx`, `src/server/db/queries/assets.ts`); `tests/portfolio-net-worth-unpriced.test.ts`, `tests/assets-queries.test.ts` | unit |
| BUG-10 duplicate navigation / dead links | P1 | fixed | one model: Home + five content areas (Money, Plan, Wealth, Household, Insights) in `src/lib/navigation.ts`, mobile dock Home/Money/+/Plan/More, sidebar, section tabs and one command palette; `page-wheel-nav` and `analytics-nav` removed; /today and /focus redirect to Home, /subscriptions to /recurring, /insights in next.config.ts; en/he/ru labels | `check:nav` |
| BUG-11 date boundaries | P1 | fixed | `src/lib/dates.ts`, `src/lib/card-month.ts`, `src/lib/finance-period.ts`; date tests in `tests/` and `tests/v3/` | unit |
| BUG-12 large import | P1 | fixed | the permanent check:money-paths gate now parses and drafts 100,000 CSV rows in one pass, pins the 5000-row resumable chunk contract (20 chunks, one undo group) and the maxRows cap (	ests/import-scale.test.ts); PENNY_PERF=1 tests/perf-large.test.ts (36k rows through real routes), 	ests/v3/scale.test.ts and CI PENNY_V3_ETL_ROWS=100000 cover the storage side; resume/token replay/undo are covered by 	ests/import-save-branches.test.ts and 	ests/import-undo-ref.test.ts | check:money-paths |
| BUG-13 new-year tax pack | P1 | fixed | `src/lib/tax-pack.ts`; `tests/tax-pack.test.ts` | unit |
| BUG-14 hide amounts / quiet hours | P1 | fixed | Telegram hides amounts and honours quiet hours (`src/server/bot/*`); Web Push payloads drop amounts and extra fields (`safePushPayload`) and now skip the fan-out inside workspace quiet hours (`sendPushToWorkspace`, `tests/push-server.test.ts`), with the explicit test button bypassing quiet hours | `check:localization`, unit |
| BUG-15 accessibility | P1 | fixed (automated) + external manual audit | axe sweep (`e2e/a11y.spec.ts`, serious/critical, every release route in light and dark) runs inside `npm run e2e:rest` and passed in CI on 2026-12-22; contrast is covered by `tests/theme-contrast.test.ts`; the manual WCAG 2.2 AA keyboard pass is the open external charter `docs/qa/a11y-manual-charter.md` | `e2e:rest` (a11y project) |
| BUG-16 loading/empty/error/offline/stale states | P1 | partial | the v3 Home has loading (`loading.tsx`), empty, error/setup, as-of/stale and global offline shell states; legacy hub screens share state components but do not have a per-screen matrix test | `check:nav` |
| BUG-17 provider health | P1 | fixed | `src/server/sync/provider-health.ts` per credential; `tests/sync-provider-health.test.ts` | `check:data-integrity` |
| BUG-18 family/profile isolation | P0 | fixed | route-by-role matrix in `tests/v3/route-authz.test.ts` (admin/editor/viewer/foreign, 401/403, audit), share/profile/workspace tests in `check:family-isolation`, viewers cannot create or approve MCP drafts (`tests/v3/mcp-drafts.test.ts`), and the gate checks every v3 route has a role rule and workspace scoping | `check:family-isolation`, `test:v3` |
| BUG-19 documents/receipts | P1 | fixed | `src/server/documents/*`, upload limits in `src/proxy.ts`, tests `tests/documents-*.test.ts` | unit |
| BUG-20 AI/MCP prompt injection | P0 | fixed | RiseUp text is sanitized and kept inert (`tests/riseup.test.ts`); the AI planner only ever plans read tools; the MCP contract exposes five draft tools and no delete/write/wipe tool; an injection corpus covers all three (`tests/prompt-injection.test.ts`, run by `check:provider-contracts`) | `check:provider-contracts` |
| BUG-21 MCP "read-only" contradiction | P0 | fixed | `src/server/lib/mcp-write-contract.ts` (5 draft tools, validator, consent), `docs/mcp.md` + READMEs + site pages say "read-only by default, drafts opt-in, approval in the Inbox, no delete"; `scripts/qa/check-mcp-parity.mjs` checks tool lists, migrations, proxy allowlist, docs, settings copy and built pages | `check:mcp-parity` |
| BUG-22 stale RiseUp status | P0 | fixed | `src/server/riseup/` (PAT bearer client, `budget:read`, 30-day, 60/min + 1000/day, month backfill capped at 12, mapping by `isIncome`, deny list for context/feedback), registry and bank-providers updated, docs/connections/compare re-dated 22 Dec 2026, synthetic fixtures in `tests/riseup.test.ts` | `check:provider-contracts` |
| BUG-23 SQLite in MCP drafts | P0 | fixed | `/api/v3/mcp/drafts` and `[id]` routes (roles admin/editor, viewer reads) over the PostgreSQL `mcp_drafts` table with RLS; the legacy `/api/mcp/drafts` paths delegate to PostgreSQL when `PENNY_V3=1`; `tests/v3/mcp-drafts.test.ts` proves approval-once, audit and zero SQLite writes | `check:mcp-parity`, `test:v3` |

The verified gap map and 4.1 closure status live in
[COMPETITIVE-GAP-MAP.md](COMPETITIVE-GAP-MAP.md). Rows G0-G4 are verified in code with tests on
2026-12-23; later waves stay `verify` until evidence exists.

| ID | Priority | Verified status | Evidence in code / tests | Gate |
|---|---|---|---|---|
| G-C1 goal simulation | P1 | fixed | `src/lib/goal-feasibility.ts` monthly pool simulation; `tests/goal-feasibility.test.ts` | unit |
| G-C2 recurring income | P1 | fixed | `src/lib/simple-cashflow.ts` monthly recurrence from history (not category); `src/server/insights/recurring.ts` price change tolerance; `tests/simple-cashflow.test.ts` | unit |
| G-C3 progressive tax benefit | P1 | fixed | `src/lib/tax-benefits.ts` annual bracket tax instead of one marginal rate | unit |
| G-C4 life events change FI target | P1 | fixed | `src/lib/fi.ts` events resize the target with ongoing spending or explicit targetChange | unit |
| G-C5 day totals across pages | P1 | fixed | `src/server/db/queries/transactions/reads.ts` server day totals; `tests/qa-regressions.test.ts` | unit |
| G-C6 dependent scrape cancel | P1 | fixed | `src/server/sync/orchestrator.ts` AbortSignal; `src/server/scrapers/isolate.ts` kill worker/browser; `tests/scraper-isolation.test.ts` | unit |
| G-C7 restart keeps proposal/status | P1 | fixed | `src/server/bot/sms.ts` persisted `sms_proposals`; `src/server/pension/sync.ts` recovers status from logs; tests | unit |
| G-C8 holiday table bounds | P1 | fixed | `src/lib/holidays.ts` table through 2050 and null beyond; `src/lib/periodic.ts` documents the spike heuristic | unit |

## P0 closure order

1. BUG-21 — one truthful MCP story on every surface (default read-only, drafts opt-in, approval, no
   delete), enforced by `check:mcp-parity`.
2. BUG-23 — MCP drafts move to PostgreSQL (`0021_mcp_drafts.sql` + repository + `/api/v3` routes);
   the v3 runtime never writes drafts to SQLite.
3. BUG-22 — RiseUp adapter (PAT, scopes, 30-day token, 60/min + 1000/day), mapping with `isIncome`
   direction and `external_id = riseup:<transactionId>`, fixtures and contract tests.
4. BUG-05 / BUG-18 — `check:family-isolation` matrix over roles, profiles and two workspaces.
5. BUG-03 / BUG-01 / BUG-02 — `check:money-paths` golden matrix over every import/sync/ledger path.
6. BUG-07 — `check:backup-restore` (export → wipe → restore round trip, >10 MB, documents).

## Stage 1–6 map (plan §6.2)

The plan's longer stages (single PG runtime, Home redesign, Israeli depth, family shared config,
remote MCP OAuth, external legal/security/usability evidence) remain tracked in
`docs/roadmap/PLAN-2027.md` and `docs/v3/status.md`. This register closes the trust bugs first; the
new gates below are wired into `qa:all` so later slices cannot regress them.

### Status after 4.0.0-rc.2 (2026-12-22)

- §18 actions 1, 3, 5, 6, 7, 9, 10, 11 and 12 are covered: the register, the money-path/isolation/
  backup gates, the nav consolidation, the RiseUp PAT adapter and scraper CSV/JSON import, the MCP
  parity and PostgreSQL drafts, and the install/checksum/licence/advice wording.
- Action 2 (IA) is covered by Home + five content areas (Money, Plan, Wealth, Household, Insights),
  the Home/Money/+/Plan/More mobile dock, and `docs/roadmap/NAV-MAP.md`; the legacy pages
  `/control`, `/recap`, `/pivot` and `/calendar` redirect to the control, recap, pivot and calendar
  tabs of Home, Overview, Reports and Planned (`check:nav` and e2e cover them).
- Action 8 (Home) is covered on `/v3`: one safe-to-spend hero until the end of the month with a
  "why?" breakdown (account balance, remaining budget commitments, remaining goals, buffer, days
  left), and three cards (what's ahead, what changed vs last month, what needs a decision from
  Inbox documents and transactions to review), with as-of, empty, loading, error and offline shell
  states. The legacy v2.2 Home views are unchanged.
- Evidence collected on 2026-12-22 besides CI: `PENNY_PERF=1` perf-large (36k rows through real
  routes) passed; v3 scale at 36k rows passed; the axe sweep in `e2e:rest` ran the release routes in
  light and dark with zero serious or critical violations.
- What is still not closable from code in this repository: the external Stage 6 packs
  (penetration test, legal/privacy review, native Russian review, real devices, beta households,
  signing), the full legacy-to-PostgreSQL runtime retirement (tracked in `docs/v3/status.md`), and
  the remaining long-run feature depth rows in plan §5.2 (remote MCP OAuth/scopes, RSU and option
  grant modeling, deeper vehicle/FIRE scenario UI). Shared config, audit history, the Exit bundle,
  price alerts, mortgage multi-track, investment lots/dividends/splits, FIRE Monte Carlo and the
  Israeli tax packs now exist.
- Stage 6 evidence (penetration test, legal/privacy review, native Russian review, real devices,
  beta households, signing) is external and stays open in `docs/qa/evidence/external/index.json`;
  nothing here changes those statuses.
- Follow-up pass: the Exit bundle (dry-run preview, async `export_bundle` job, manifest, SHA-256
  and document index, three newest files kept, admin-only download, `/v3/data` panel) landed with
  its unit and PostgreSQL tests, and the 100k-row import pipeline became a permanent
  `check:money-paths` gate (`tests/import-scale.test.ts`).
- Alias pass: `/control`, `/recap`, `/pivot` and `/calendar` are redirects to their content-area
  tabs now (`/?view=today&tab=control`, `/overview?tab=recap`, `/reports?tab=pivot`,
  `/planned?tab=calendar`), with the tab views rendering the same components and headings.
- Shared-config pass: categories, budgets and rules export as a checksummed
  `penny-shared-config` snapshot; import previews the merge and applies it add-only or
  prefer-import without deleting anything (`packages/db/src/shared-config.ts`, `/v3/settings/
  shared-config`, `/api/v3/shared-config`), with PostgreSQL and route-role tests and en/he/ru/fr
  copy.
- Evidence pass (2026-12-23): `bench:v3` at 36k rows, the 10 s HTTP load and 30 s soak scripts and
  `check:perf` were run on the current tree; results and the nightly/release split are recorded in
  `docs/qa/perf-evidence.md`. The scheduled `qa-nightly.yml` and release 100k/1M ETL gates remain
  the authoritative baselines.
