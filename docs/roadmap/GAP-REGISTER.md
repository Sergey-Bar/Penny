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
| BUG-08 PWA/mobile | P1 | partial | install manifest, service worker, share target, safe-area CSS and offline queue exist; a real-device pass stays open in `docs/qa/v3.0-release.md` | `e2e:matrix` |
| BUG-09 estimated valuations | P1 | fixed | missing prices stay null and are listed by the investments `missingPrices` banner (`src/components/investments/investments-view.tsx`, `src/server/db/queries/assets.ts`); `tests/portfolio-net-worth-unpriced.test.ts`, `tests/assets-queries.test.ts` | unit |
| BUG-10 duplicate navigation / dead links | P1 | fixed | one model: Home + five content areas (Money, Plan, Wealth, Household, Insights) in `src/lib/navigation.ts`, mobile dock Home/Money/+/Plan/More, sidebar, section tabs and one command palette; `page-wheel-nav` and `analytics-nav` removed; /today and /focus redirect to Home, /subscriptions to /recurring, /insights in next.config.ts; en/he/ru labels | `check:nav` |
| BUG-11 date boundaries | P1 | fixed | `src/lib/dates.ts`, `src/lib/card-month.ts`, `src/lib/finance-period.ts`; date tests in `tests/` and `tests/v3/` | unit |
| BUG-12 large import | P1 | partial | opt-in perf/scale suites exist (`tests/perf-large.test.ts` ~36k rows through the real routes; `tests/v3/scale.test.ts` 36k/100k/1M rows) but are release/nightly evidence, not a PR gate | `bench:v3` (evidence) |
| BUG-13 new-year tax pack | P1 | fixed | `src/lib/tax-pack.ts`; `tests/tax-pack.test.ts` | unit |
| BUG-14 hide amounts / quiet hours | P1 | fixed | Telegram hides amounts and honours quiet hours (`src/server/bot/*`); Web Push payloads drop amounts and extra fields (`safePushPayload`) and now skip the fan-out inside workspace quiet hours (`sendPushToWorkspace`, `tests/push-server.test.ts`), with the explicit test button bypassing quiet hours | `check:localization`, unit |
| BUG-15 accessibility | P1 | partial | axe and keyboard E2E subsets exist (`tests/a11y` E2E, `test:a11y`); manual WCAG 2.2 AA audit is an external gate | `test:a11y` |
| BUG-16 loading/empty/error/offline/stale states | P1 | partial | shared state components exist across hubs; needs a per-screen matrix check | `check:nav` |
| BUG-17 provider health | P1 | fixed | `src/server/sync/provider-health.ts` per credential; `tests/sync-provider-health.test.ts` | `check:data-integrity` |
| BUG-18 family/profile isolation | P0 | fixed | route-by-role matrix in `tests/v3/route-authz.test.ts` (admin/editor/viewer/foreign, 401/403, audit), share/profile/workspace tests in `check:family-isolation`, viewers cannot create or approve MCP drafts (`tests/v3/mcp-drafts.test.ts`), and the gate checks every v3 route has a role rule and workspace scoping | `check:family-isolation`, `test:v3` |
| BUG-19 documents/receipts | P1 | fixed | `src/server/documents/*`, upload limits in `src/proxy.ts`, tests `tests/documents-*.test.ts` | unit |
| BUG-20 AI/MCP prompt injection | P0 | fixed | RiseUp text is sanitized and kept inert (`tests/riseup.test.ts`); the AI planner only ever plans read tools; the MCP contract exposes five draft tools and no delete/write/wipe tool; an injection corpus covers all three (`tests/prompt-injection.test.ts`, run by `check:provider-contracts`) | `check:provider-contracts` |
| BUG-21 MCP "read-only" contradiction | P0 | fixed | `src/server/lib/mcp-write-contract.ts` (5 draft tools, validator, consent), `docs/mcp.md` + READMEs + site pages say "read-only by default, drafts opt-in, approval in the Inbox, no delete"; `scripts/qa/check-mcp-parity.mjs` checks tool lists, migrations, proxy allowlist, docs, settings copy and built pages | `check:mcp-parity` |
| BUG-22 stale RiseUp status | P0 | fixed | `src/server/riseup/` (PAT bearer client, `budget:read`, 30-day, 60/min + 1000/day, month backfill capped at 12, mapping by `isIncome`, deny list for context/feedback), registry and bank-providers updated, docs/connections/compare re-dated 22 Dec 2026, synthetic fixtures in `tests/riseup.test.ts` | `check:provider-contracts` |
| BUG-23 SQLite in MCP drafts | P0 | fixed | `/api/v3/mcp/drafts` and `[id]` routes (roles admin/editor, viewer reads) over the PostgreSQL `mcp_drafts` table with RLS; the legacy `/api/mcp/drafts` paths delegate to PostgreSQL when `PENNY_V3=1`; `tests/v3/mcp-drafts.test.ts` proves approval-once, audit and zero SQLite writes | `check:mcp-parity`, `test:v3` |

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
  the Home/Money/+/Plan/More mobile dock, and `docs/roadmap/NAV-MAP.md`; the four legacy pages
  `/control`, `/recap`, `/pivot` and `/calendar` are still reachable direct pages rather than
  query-tab redirects, so no link breaks and every screen stays within two clicks.
- Action 8 (Home) is covered on `/v3`: one safe-to-spend hero until the end of the month with a
  "why?" breakdown (account balance, remaining budget commitments, remaining goals, buffer, days
  left), and three cards (what's ahead, what changed vs last month, what needs a decision from
  Inbox documents and transactions to review), with as-of, empty, loading, error and offline shell
  states. The legacy v2.2 Home views are unchanged.
- Stage 6 evidence (penetration test, legal/privacy review, native Russian review, real devices,
  beta households, signing) is external and stays open in `docs/qa/evidence/external/index.json`;
  nothing here changes those statuses.
