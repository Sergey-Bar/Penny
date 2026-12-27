# Penny 5.0.0 final release blocker register

**Updated:** 2026-12-27
**Branch:** `release/v5.0.0` (integrated with `origin/main` at `55ed025ee` and PRs #1154/#886)
**Rule:** every internal row needs a failing-then-passing regression test and a gate; external items
are either evidenced in `docs/qa/evidence/external/` or accepted with an owner and expiry. Public
claims never exceed evidence.

## Current gate status

| Gate | State on 2026-12-27 |
| --- | --- |
| `npm run typecheck` | pass |
| `npm run check:migrations` | pass (legacy SQLite 140 prefixes unique; 45 PostgreSQL migrations + bundled manifest match) |
| `npm run check:release` | pass (`5.0.0` contract, 3916 stable download links) |
| `npm run check:docs-parity` | pass (7 document pairs, 238 site pages with en/ru/fr twins) |
| `npm run check:pg-only` (non-strict) | pass (PostgreSQL-only surfaces clean; 28 legacy files remain, 154 registered) |
| `npm run check:cloud` | pass (profile, TLS/role rules, StoragePort, 45 migrations, guarded routes, bilingual guide) |
| `npm run check:pg-only -- --strict` | open — legacy SQLite runtime still present (Phase 2) |
| `npm run qa:all`, `test:v3`, `restore:v3`, E2E/a11y/visual/install smoke | open — Phase 4 evidence after the port and cloud staging smoke |

## Open PR dispositions (recorded 2026-12-27)

| PR | State | Disposition |
| --- | --- | --- |
| #1154 `feat/v5-360-platform` | open, conflicting | Superseded by this integration branch; Household 360/finance360/companion/insurance/rights code is present. Close with a link when the release PR opens/merges. |
| #886 `feat/local-competitive-wave` | open draft | Superseded by this integration branch; rules v2, card cycles, report pack, API tokens, webhooks, destinations, watch-only wallets, SMS proposals, performance and OCR are integrated. Close with a link when the release PR opens/merges. |
| #1162 add another login | open, mergeable | Fold into the release branch (or main first) and record the merge; not yet merged. |
| #1161 household access clarity | open, mergeable | Fold into the release branch and record the merge; not yet merged. |
| #1160 card details/filter | open, legacy SQLite | Port to the PostgreSQL transaction API + `/api/v3` and merge the replacement; #1160 then closes as superseded. Open. |
| #1159 scraper worker sandbox | open | Fold after rebase; keep out of cloud via capability/module-graph gate (`check:cloud`). Open. |
| #1163 bump `unpdf` 3.1.0 | open, failing | Do not merge red; evaluate the 3.x API in a dedicated change or close and keep 2.2.3. Open. |
| #1158 mobile vitest bump | open | Reconcile with #1156 into one mobile lockfile update; close the duplicate. Open. |
| #1156 mobile vitest bump | open | Same combined update as #1158. Open. |
| #998 bump `axios` dev | open, failing | Check usage/allowlist; fix the failing test or close as stale. Open. |
| #1136 refresh site usage snapshot | open, blocked | Superseded by the final `npm run site:build` refresh; close after the rebuilt site is merged. Open. |
| #1164 / #1165 | merged on main | Incorporated by merging `origin/main`; README/Hebrew guide/RTL changes preserved. Done. |

## Internal blockers and verification rows

| ID | Source | Owner | Exact path / closure test or evidence | Status / gate |
| --- | --- | --- | --- | --- |
| BUG-05 workspace fallback | `docs/roadmap/GAP-REGISTER.md` | Security owner | Remove missing-header first-workspace fallback (API + server pages, member/admin/foreign); cloud now blocks `auth_not_configured` until admin exists (`check:cloud`, `tests/cloud-profile.test.ts`) | partial — legacy single-user fallback remains; `check:family-isolation` |
| BUG-12 large import | `docs/roadmap/GAP-REGISTER.md` | Import owner | `tests/import-scale.test.ts`, `check:money-paths`, `PENNY_PERF=1 tests/perf-large.test.ts`, `tests/v3/scale.test.ts`; attach 100k report to release run | fixed in code; 100k/1M evidence pending in release run |
| BUG-15 accessibility | `docs/roadmap/GAP-REGISTER.md` | Frontend owner | `e2e/a11y.spec.ts` in `e2e:rest`; manual WCAG pass external charter `docs/qa/a11y-manual-charter.md` | automated fixed; manual external open |
| BUG-16 loading/empty/error/offline states | `docs/roadmap/GAP-REGISTER.md` | Frontend owner | per-screen matrix test for every ported screen that fetches data | partial — `check:nav` |
| G5 external transfers | `docs/roadmap/COMPETITIVE-GAP-MAP.md` | Money owner | destinations code/tests (`tests/finance-destinations-coverage.test.ts`, `tests/competitive-services.test.ts`); parity matrix still required | verify — add parity/coverage evidence |
| G6 report packs | `docs/roadmap/COMPETITIVE-GAP-MAP.md` | Reports owner | report pack code/tests and scheduled saved report definitions | verify |
| G7 local API tokens/webhooks/connector runner | `docs/roadmap/COMPETITIVE-GAP-MAP.md` | Platform owner | `packages/db` tokens/webhooks + `/api/v1`; tests `tests/competitive-services.test.ts`; connector runner still evaluated | verify |
| G8 withholding/annual pack | `docs/roadmap/COMPETITIVE-GAP-MAP.md` | Tax owner | tax withholding + annual pack tests | verify |
| G9 watch-only wallets | `docs/roadmap/COMPETITIVE-GAP-MAP.md` | Wealth owner | `tests/competitive-services.test.ts` watch-only tests | verify |
| G12 connectors | `docs/roadmap/COMPETITIVE-GAP-MAP.md` | Integrations owner | connector SDK + explicit unsupported behaviour; verify used or explicitly unsupported | verify |
| G17 scale/quality | `docs/roadmap/COMPETITIVE-GAP-MAP.md` | Release owner | 100k/1M evidence, a11y/visual/restore drill | verify — pending release run |
| G18 community mirror | `docs/roadmap/COMPETITIVE-GAP-MAP.md` | Community owner | issue mirror/good-first/release-process evidence | verify |
| P-01 international bank sync | `docs/qa/deferred-2027.md` | Sync owner | read-only registry + manual/file fallbacks; no Plaid/TrueLayer/SEPA contract | deferred, expiry 2027-06-30 |
| Legacy SQLite runtime removal | `docs/v3/legacy-port-plan.md` | Platform owner | `npm run check:pg-only -- --strict` zero hits, delete `src/server/db`, `better-sqlite3` from root, register removed | open — 94 src files / 681 `.prepare(` calls remain (19 of 154 registered) |
| `PENNY_V3`/dual runtime flags | `docs/qa/evidence/external/5-0-open-evidence.md` | Platform owner | remove `PENNY_V3`, `PENNY_BACKEND_V2`, `backend-mode.ts`, `/v3` pages | open — Phase 1/2 |
| Personal cloud profile | this plan | Platform owner | `docs/cloud.md`, `docs/he/cloud.md`, `PENNY_PROFILE`, capability resolver, `StoragePort`, `0045_workspace_files.sql`, `cloud:setup`, `check:cloud` | implemented; live Vercel + Neon staging smoke open |

## External evidence and accepted risks

| ID | Source | Owner | Exact path | Closure / expiry | Status |
| --- | --- | --- | --- | --- | --- |
| MKT-01 usability study | `docs/qa/evidence/external/index.json` | Product owner | `docs/qa/evidence/external/mkt-01-usability.md` | 12-18 households, 80% task success; expiry 2027-03-31 | open — accepted risk |
| MKT-02 beta cohort | external index | Support owner | `docs/qa/evidence/external/mkt-02-beta-cohort.md` | 20-50 households; expiry 2027-03-31 | open — accepted risk |
| MKT-03 penetration test | external index | Security owner | `docs/qa/evidence/external/mkt-03-penetration.md` | High/Critical closed; expiry 2027-03-31 | open — accepted risk |
| MKT-04 native review | external index | Product owner | `docs/qa/evidence/external/mkt-04-native-review.md` | Russian signed; Arabic out of scope; expiry 2027-03-31 | open — accepted risk |
| MKT-07 market 10/10 claim | external index | Product owner | `docs/qa/evidence/external/mkt-07-market-claim.md` | after MKT-01/02/03; expiry 2027-03-31 | open — no claim made |
| SEC-04 external penetration test | external index / `docs/qa/deferred-2027.md` | Sergey-Bar | `docs/qa/evidence/external/sec-04-penetration.md` | internal scans clean, not an external test; expiry 2027-03-31 | open — accepted risk |
| DOC-08 bus factor | external index | Maintainer | `docs/qa/evidence/external/doc-08-bus-factor.md` | two maintainers per critical area; expiry 2027-06-30 | open — accepted risk |
| PLAT-02 real-device matrix | external index | Release owner | `docs/qa/evidence/external/plat-02-device-matrix.md` | one iPhone + Android per release; expiry 2027-03-31 | open — accepted risk |
| IN-02 scraper beta exit | external index | Ingestion owner | `docs/qa/evidence/external/in-02-scraper-beta.md` | sustained cycle, 3 nightly, 0 P1, 50 syncs/provider; expiry 2027-03-31 | open — accepted risk |
| DOC-04 contributor path | external index | Community owner | `docs/qa/evidence/external/doc-04-contributor-path.md` | verified by a new contributor per quarter; expiry 2027-06-30 | open — accepted risk |
| Pension/insurance professional review | `docs/qa/evidence/external/5-0-open-evidence.md` | Product owner | `docs/qa/evidence/external/5-0-open-evidence.md` | licensed review of catalog copy/calculators; expiry 2027-03-31 | open — accepted risk; claims stay softened |
| Tax/NI professional review | 5-0-open-evidence | Tax owner | `docs/qa/evidence/external/5-0-open-evidence.md` | professional review of rights catalog/ranges/dates; expiry 2027-03-31 | open — accepted risk |
| Legal review of wording/disclosure | 5-0-open-evidence | Product owner | `docs/qa/evidence/external/5-0-open-evidence.md` | legal review of connector/affiliate/not-financial-advice; expiry 2027-03-31 | open — accepted risk |
| 100k/1M streaming import evidence | 5-0-open-evidence | Import owner | release workflow run report | attach report to release run | open |
| Cloud staging smoke | this plan | Release owner | fresh Vercel + Neon free setup, login/2FA, import, RLS, export/wipe, branch restore, unsupported actions, cron | run before tag | open |

## Release metadata and tag

- `package.json`, `package-lock.json`, `sonar-project.properties`, `ROADMAP.md`, `ROADMAP.he.md`,
  `CHANGELOG.md`, `CHANGELOG.he.md`, `CHANGELOG.ru.md` are at `5.0.0`; dates and notes must be
  updated on the actual final release date.
- The signed tag `v5.0.0` is created only on green `main`; only the release workflow publishes.
