# Internal program audit (Wave 7, historical)

Date: 2026-12-11 · Branch: `feat/code-health-audit`

> **Historical snapshot.** This audit predates the v3.0.0-v3.0.5 releases. Its "do not merge"
> instruction applied to that local branch only and is superseded by the published releases and
> `docs/qa/v3.0-release.md`. Do not use this page as the current merge gate.

This is the internal A–Z audit. It records what is actually built and evidenced, not what the issue
register's baseline said before the work. External issues are not listed here; they have packs in
`docs/qa/evidence/external/` and stay open.

## Done and evidenced

| Issue | Evidence |
| --- | --- |
| ARCH-01 | `check:architecture`/`check:cycles` (0 cycles, 0 layer violations); four static cycles removed; `tests/import-graph.test.ts` |
| DB-02 | OS keychain for both keys with owner-only file fallback; `src/server/lib/key-store.ts`, `tests/key-store.test.ts`, `docs/security.md` |
| DB-03 | Key rotation with recovery journal and backup re-wrap; `POST /api/ops/rotate-key`, `tests/rotate-db-key.test.ts` |
| DB-04 | One documented path per migration class; `check:migrations` (129 unique prefixes), `docs/qa/migrations.md` |
| DB-07 | Card billing month, household month and Israel time; `tests/card-month.test.ts`, `date-utils`, `golden-month`, `home-month` |
| DB-09 | Full export and per-table wipe proof; `check:export-wipe` 6/6 |
| DB-10 | Schema reference generated from the live migrator; `docs/schema-reference.md`, `check:schema-docs` |
| SEC-01 | Route policy + authz manifest; `tests/fixtures/route-policy.json`, `tests/security/authz.test.ts`, `check:openapi` |
| SEC-03 | Bank scraper in a separate process with limits; `src/server/scrapers/isolate.ts`, `worker.mjs`, `tests/scraper-isolation.test.ts`, `check:scraper-isolation` |
| SEC-06 | Remote-access modes and host allowlist; `docs/remote-access.md`, `docs/security.md`, markers in the app |
| SEC-07 | Incident response runbook with severity, contacts and postmortem template; `docs/qa/incident-response.md` |
| HH-11 | Credential owner and explicit share; migration 131, `src/server/lib/credential-access.ts`, `tests/credential-ownership.test.ts` |
| HH-19 | Legacy credentials stay shared; new credentials get an owner; review prompt; `tests/privacy.test.ts`, Connections copy |
| IN-04 | Format/issuer corpus; `tests/fixtures/import-corpus`, `check:import-corpus` 12/12 |
| IN-01 | One source registry for bank/card, international, file and message sources; `src/lib/sources.ts`, `check:source-registry` 5/5 |
| IN-05 | Local IMAP with an app password, sender allowlist, alert parsing and attachment inbox; encrypted config, 5-minute poll, 7-day first run, 50 messages, 5 files × 10 MB; `tests/email-ingest.test.ts`, `/api/integrations/email` |
| DOM-08 | Decision journal with expected outcome and review date; `src/lib/decision-journal.ts`, `tests/decision-journal.test.ts` |
| DOM-11 | Per-domain completeness; `check:data-completeness` 8/8 |
| OPS-01 | Coverage 96.05/90.13/97.17/97.60 and mutation 92.88; `docs/qa/v2-release.md`, `mutation.yml` |
| OPS-04 | p95 500 ms, LCP 2,500 ms, bundle budget, 100k-row bench; `check:perf`, `e2e`, `bench:backend` |
| P-21 | Two chosen hours, validation, next slot; `tests/sync-hours.test.ts` |
| P-20 | Connection empty, error/retry, connected card and owner-review prompt; `tests/components/connections-hub-states.test.tsx` |
| P-22 | Manual row pairs with its bank twin; merge keeps the bank row, carries metadata and adds no sync; `tests/manual-bank-link.test.ts` |
| P-24 | Synced amount/date/account locked; metadata edits audited; `tests/transaction-metadata-lock.test.ts` |
| P-23 | Reconcile merge/remove/dismiss/undo with audit; `tests/reconcile.test.ts`, `tests/components/cleanup-sheet.test.tsx` |
| P-25 | Bank, card and international providers coexist with separate credentials and rows; `tests/multi-provider.test.ts` |
| OPS-05 | Nightly chaos, load/soak and restore drill; `.github/workflows/qa-nightly.yml` (`qa:chaos`, `test:soak`, `restore:drill`) |
| OPS-08 | Diagnostics bundle from a real database with redaction; `tests/diagnostics-route.test.ts`, `GET /api/diagnostics` |
| P-01 | International providers behind the source registry (`mode: api`, fallback), filtered per profile; `tests/source-registry.test.ts`, `tests/credential-ownership.test.ts` |
| P-26 | 1–36 month window, clamped; `tests/sync-window.test.ts` |
| P-27 | Revocation keeps transactions and other providers; `tests/sync-revocation.test.ts` |
| P-17 | Local-first AI provider layer; `check:ai-providers` 20/20 |
| HH-17 | Per-member monthly budgets next to the household budget; `member_budgets`, `/api/budgets/members`, Household settings card, `tests/member-budgets.test.ts` |
| DOM-12 | Five-dimension what-if (expense, income, recurring cost, housing, retirement pension, investment return) in `src/lib/scenario.ts` and `/planning`; `tests/scenario.test.ts` |
| BOOK-01 (partial) | Business, VAT and tax-reserve suites; `check:bookkeeping` 18/18 — accountant export still to audit |

## Partial — code exists, closure not met

| Issue | What exists | What remains |
| --- | --- | --- |
| ARCH-02 | Shrink-only complexity/duplication gates | Split the seven allowlisted god files (api.ts, transactions.ts, types.ts, benefits.ts, tips-data.ts, avatar-art.tsx, demo/seed.ts) |
| UX-10 | No page over 600 lines (max 437) | 11 components over 600 lines (insurance-page 965, financial-control 925, sidebar 799, pip-panel 782, bank-step 778, pet-card 772, planned-page 701, tax-center 678, calculators 674, asset-dialog 647, simple-home-parts 630); split by card and add component tests |
| FE-02 | Shared EmptyState/QueryState exist | Audit every data surface for one state set; add a discipline test |
| FE-03 | p95, LCP and bundle budgets; route budget in `check:perf` | Prove lazy chart loading and list virtualization; add a route-JS budget |
| CALC-01 | 16 app calculators, calculator/boundary tests | Complete the catalogue and add golden tests per calculator |
| DOM-13 | Tax centre and benefits surfaces | Coverage of the listed benefit tracks and forms 135/867/1320/1325 |
| OPS-03 | 20 routes × 4 desktop/mobile light/dark, Linux baselines | 40 routes × 3 locales, with fresh baselines in the Playwright image |
| OPS-09 | Incident runbook | Tabletop evidence with owners |
| HH-17 | Goals have owner/visibility; settle exists | Per-member budgets (budgets are still workspace-category unique) and a member scope test |

## Blocked or not started

| Issue | Why |
| --- | --- |
| WEB-01 | Public calculator surface is thin; depends on CALC-01's complete catalogue and SEO/structured-data work. |
| OPS-02 | A flake history needs nightly runs on `main`; the CI job exists but the history is time-based. |
| OPS-03 baselines | New routes/locales need baselines generated in the pinned Linux Playwright image, not on this Windows worktree. |

## Merge gate at the time (historical, superseded)

`qa:all` was green on that branch, but the plan's gate was the internal program complete. It was
not: 34 items were done, 9 partial and 3 blocked, so the branch stayed local. The v3.0.0-v3.0.5
releases later shipped on `main` with their own gate evidence in `docs/qa/v3.0-release.md`.

The remaining work needs decisions or resources the repository cannot create:

1. **CALC-01 / WEB-01** — product decision on the final calculator list and the public pages, then
   golden tests, SEO and structured data.
2. **BOOK-01 / DOM-13** — decide the invoice/accountant scope and which tax/benefit forms to cover.
3. **UX-10 / ARCH-02 / FE-02 / FE-03** — split the top components/files and add lazy charts and list
   virtualization. Every split of a visual route needs fresh baselines in the pinned Linux
   Playwright image, not on this Windows worktree.
4. **OPS-03** — run the visual update in the Linux image for 40 routes × 3 locales × light/dark.
5. **OPS-09 and the Wave 6 external issues** — real people and real tests. The packs and the guards
   are ready; no participant, penetration test, store review or maintainer is fabricated.

Until those are resolved the branch stays local: no push, no PR and no merge.

## Next order

1. CALC-01 catalogue + golden tests, then WEB-01 public pages.
2. FE-03 lazy charts/virtualization and a route budget.
3. UX-10 split the top three components (insurance, financial control, sidebar) with visual baselines.
4. OPS-03 40×3 matrix and baselines in the Linux image; OPS-09 tabletop.
5. ARCH-02 split the seven files as each changes.
6. BOOK-01 / DOM-13 content scope, then implementation.
