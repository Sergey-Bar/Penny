# Penny 5: Premium Israeli Household Finance OS

**Baseline:** `4.0.0-rc.1` (v3 PostgreSQL surface + legacy v2.2 rollback runtime, 241 registered legacy files).
**Owner:** R&D lead / product + engineering.
**Hard constraints:**
- **No financial licence, no custody, no money movement, no advice, no filing, no insurance/credit brokerage.** Penny reads, organises, explains, calculates and exports. Every regulatory-looking feature ships with an official source, a checked date, an assumption panel and a plain "not advice / not a filing" boundary.
- **No OS code-signing certificate or store distribution.** Do not plan on Apple notarization, Windows EV certificates, App Store or Google Play. Ship PWA + Docker + source as first-class; keep the optional desktop build clearly marked as **unsigned** with SHA-256 checksums, build instructions, SmartScreen/Gatekeeper steps and no false "verified publisher" copy. SSH-signed Git tags remain source provenance only.
- **Clean-room inspiration.** MoneyMatter is AGPL-3.0. Never copy its code, assets, wording, screenshots or data structures. Use only public feature descriptions, then implement with Penny's own design, Israeli rules and privacy model.
- **Local-first by default.** No hosted Penny service, no data sale, no mandatory cloud, no telemetry without explicit opt-in. Anything leaving the device is opt-in, scoped, auditable and revocable.
- **Evidence over fluency.** Every number has an as-of date, source and formula or citation. Prefer "here is the calculation and the next check" over recommendations.

## North star

A household in Israel opens Penny and gets a correct, current, complete and explainable answer in under ten seconds on the phone it already owns:

> "What is true now, what is committed, what is missing, and what is the next safe check?"

Penny must beat general finance apps on four axes they cannot copy quickly: **Israeli depth**, **local-first trust**, **one household workspace**, and **exit/recovery as a feature**.

## Current truth and the real gaps

Penny already has a wide engine: 18 Israeli banks/cards, CSV/OFX/XLSX/PDF import, rules, categories, payees, multi-currency, budgets, goals, trackers, recurring/planned, loans/mortgage, pension, insurance, tax/VAT, investments/markets, vehicles/ventures, FIRE, Pip/MCP, household profiles, backups, PWA, Docker, desktop and remote access. The problem is not missing screens; it is **fragmented surfaces, incomplete money contracts, partial v3 ports and trust UX**.

| Area | What exists | Premium gap to close |
| --- | --- | --- |
| Bank sync | 18 Israeli sources, connections, sync logs, encrypted credentials | Health/freshness badges, re-auth/2FA recovery, per-account retry, review queue, duplicate detection, clear fallback when a provider breaks; optional licensed aggregator only via user-supplied config |
| Import | CSV/OFX/XLSX/PDF, smart sheets, v3 pending/import batches | Clean-room AI-assisted mapping with consent/local fallback, preview/validation, duplicate detection, rollback, broker/IBKR-style import, saved profiles |
| Transactions | v3 Control Tower, bulk actions, undo, receipts route, legacy trash | v3 split/refund/transfer pairing, receipts UI, review/approve queue, saved views, bulk tags/payee/notes, trash restore, notes on splits, cross-account splits |
| Categories/tags/payees | v3 categories, tags, payee repository, aliases/merge | Archive categories, hierarchical drilldown, tag budgets, top-payee widget, payee merge UI in the Money hub |
| Rules/automation | v3 rules, preview/apply/undo, excluded merchants | Visual builder, rule suggestions from corrections, dry-run conflicts, batch order controls, AI suggestions that never write silently |
| Subscriptions/recurring | Legacy recurring/subscriptions page, planned engine | v3 subscription hub, price-increase detection, renewal calendar, reminders, cancel tracking, recurring income in Ready-to-Assign as an option |
| Budgeting/goals/trackers | Budgets, envelopes, goals, trackers repos, FIRE core | Pay-schedule budgets, templates, rollover controls, alerts/pace, shared goals, goal account allocation + ETA/what-if, tracker budgets/receipts/sharing |
| Analytics/reports | Pivot, net-worth drivers, overdraft, recap, daily analytics | Cash-flow projection, Sankey/money flow, category drilldown, account analytics, anomaly insights, custom report builder and export |
| Dashboard | v3 Today + daily-spend + safe-to-spend | Widget registry, user layout, quick actions, calendar view, "what changed" and "what is due" sections |
| Net worth/wealth | Assets, loans, properties, vehicles/ventures, pension, insurance repos | One v3 Wealth timeline, manual valuations, contribution drivers, pension as separate locked asset, coverage map, debt/payoff views |
| Investments | Markets/watchlist/alerts, lots, dividends, tax lots in core/DB | v3 portfolio, manual assets without tickers, commodities, splits/dividends, FX-aware real return, benchmarks, allocation/exposure, what-if sell tax |
| Retirement/FIRE | Pension/Monte Carlo/FIRE engines, legacy `/fi/planning` | v3 planner using real spending/saving, liquid vs locked wealth, bridge to 67, withdrawal order, sequence risk, milestones/life events on projections |
| Tax/business | Tax center, VAT, forms, tax lots, business report | Withholding reconciliation, `what if I sell` on real holdings, dated 2027 pack, accountant package, reserve, all official sources; no filing |
| AI/MCP | Pip, read-only MCP, provider keys | OAuth-scoped MCP (read / write / delete opt-in), server card/discovery, golden evals, rate limits/audit, approval-first AI categorization with instructions and local model fallback |
| Family sharing | Profiles, household, workspaces, device pairing | Roles/permissions, private/shared/joint views, per-member cards, shared goals/trackers, invites, audit log, safe member removal |
| Security/privacy | App lock, encrypted credentials/backup, redaction, devices | Passkeys/2FA, session management, audit viewer, CSP/security headers, SBOM, pen-test readiness, opt-in diagnostics, data minimization |
| Export/backup | JSON/CSV/XLSX/OFX exports, encrypted backup/restore/wipe | Scheduled encrypted backups, destinations (local/WebDAV/S3-compatible), verify-before-restore UI, receipts/documents included, recovery key flow |
| Self-hosting/ops | Docker, desktop embedded Postgres, update checks | One-command compose + TLS helper, healthchecks, backup/upgrade/rollback runbook, ARM/x64 matrix, unsigned-install trust page |
| Navigation/i18n/a11y | v3 shell, he/en/ru core, PWA, accessibility menu | Consolidate duplicate v2/v3 flows into one IA, full keyboard/screen-reader path, 200% zoom, RTL parity, no dead routes/copy |

## Product information architecture (target)

One primary v3 workspace, reachable in two clicks, with legacy URLs redirecting until the legacy runtime is removed:

1. **Today** - safe-to-spend, due soon, anomalies, goal pace, next safe check, quick add.
2. **Money** - accounts, transactions, import/inbox, review queue, receipts, splits/refunds/transfers, payees, rules, subscriptions.
3. **Plan** - budgets, goals, trackers, calendar, forecast, planned/recurring.
4. **Wealth** - net worth, investments, pension/study funds/severance, property, vehicles/ventures, loans/mortgage, insurance/protection.
5. **Tax & Business** - tax center, capital gains/dividends, VAT, tax reserve, accountant export, official sources.
6. **Household** - profiles/roles, shared/private views, documents/vault, legacy document, devices/pairing, audit.
7. **AI** - Pip, MCP clients/scopes, AI categorization queue, provider registry, privacy controls.
8. **Data & Settings** - setup, connections, backups, export/wipe, security, appearance/language, diagnostics, releases.

## Release wave plan

No time estimates; each wave closes only when its exit evidence is green. Each wave gets a changelog section, updated docs/parity register, OpenAPI/policy/inventory refresh and a two-reviewer code review for money/security/migrations.

### Wave 0 - Foundation, trust and cleanup (must ship before feature waves)

**Outcome:** one money contract, no duplicate truth, honest unsigned release story and a clean v3 base.

**Workstreams**
- **Money contract v1** (`packages/core/src/money.ts`, `fx.ts`, `period.ts`; `packages/db/src/repositories/core.ts`, `transaction-row.ts`, `summary-reports.ts`): define one normalizer for sign, date, FX-at-date, transfers, refunds, splits, business share, tags and excluded rows; every total and widget reads it. Add a golden scenario matrix for double-count, forgotten money, stale balance, foreign currency, refund, split, transfer, cash, business share and archived category.
- **Data completeness and reconciliation**: per-account reconciliation view, freshness/as-of markers, missing-data checklist, "why this number" evidence drawer on every card.
- **v3 consolidation**: move missing core flows from legacy into v3 (accounts, payees, subscriptions, trackers, goals detail, investments, loans, insurance, pension/retirement, calendar, trash, reports). Keep legacy URLs as redirects; extend `docs/v3/legacy-port.json` and `check:legacy-port`; no new feature may land only in v2.
- **Unsigned release policy**: update release/trust docs and UI to state exactly what is unsigned, publish SHA-256/SBOM/build-from-source, replace signing evidence in `docs/qa/v3.0-release.md` with an unsigned-install proof and keep external items open honestly. PWA + Docker + source are default; desktop is labelled optional unsigned.
- **Security baseline**: passkeys/2FA verification, session list/revoke, CSP and security headers, audit-log viewer, encrypted credential/key recovery flow, dependency/SBOM checks, pen-test checklist (external execution remains an honest open gate).
- **Quality baseline**: performance budgets (p95, LCP, bundle size), query index review for 36k/100k rows, axe/keyboard/200% zoom checks, i18n key parity and no-dead-key test, `knip` zero, complexity/duplication budgets, no god files, code-review rubric.

**Exit evidence**
- `npm run qa:all`, full `test:v3`, restore drill, e2e/visual/a11y, perf checks green.
- 0 unresolved money-contract scenarios; every top card links to an evidence row.
- No new v2-only surfaces; legacy register shrinks in the same wave.

### Wave 1 - v5.0 "Everyday Money OS"

**Outcome:** daily money management is faster and more complete than the reference product, in Hebrew RTL and English.

**Ship**
- **Today 2.0**: safe-to-spend, due-soon calendar, anomalies, goal pace, one "next safe check", quick-add transaction/receipt, widget visibility.
- **Transactions 2.0**: v3 split transactions with per-split notes/categories/tags, refund-to-purchase pairing, transfer detection, receipt upload/preview/attach, trash restore/purge, review/approve queue for imported items, saved filter views, bulk edit of category/tags/payee/notes/owner/business share, full undo/audit.
- **Import 2.0**: wizard with preview, column mapping profiles, duplicate/transfer/refund detection, batch rollback; clean-room PDF/statement parser; optional AI mapping behind explicit consent with local fallback; broker-style CSV import.
- **Categories/tags/payees 2.0**: archive categories without losing history, parent/child drilldown with "no subcategory" row, tag budgets, payee hub with merge/alias/top payees/date filters.
- **Rules & subscription hub**: visual rule builder, suggestion inbox based on manual corrections, dry-run preview/conflict order, subscription price-increase history, renewal reminders, installments/BNPL tracker, recurring income toggle for Ready-to-Assign.
- **Mobile/PWA polish**: offline queue for all common writes, conflict resolution UX, install/unsigned guidance, push subscription with quiet hours, share-target receipt/statement intake, bottom navigation and one-hand actions.

**Exit evidence**
- Core jobs (add, import, categorize, split, refund, review, reconcile, find receipt, find subscription) tested end-to-end in he/en light/dark/mobile.
- 0 silent money errors in the Wave 0 matrix; import rollback restores counts/checksums.
- Top 10 task paths reachable in <=2 clicks; keyboard-only and screen-reader paths pass.

### Wave 2 - v5.1 "Plan, Analyze and Decide"

**Outcome:** a household can plan the month and diagnose the year without spreadsheets.

**Ship**
- **Budgeting 2.0**: pay-schedule periods, weekly/biweekly/monthly custom periods, zero-based/envelope modes, rollover controls, templates, tag-based envelopes, shared budgets, pace alerts and quiet notifications.
- **Goals 2.0**: attach goals to account balance shares (up to 100% per account), pace from real balances or planned monthly amount, finish-date projection, what-if sandbox, shared goals, reached notification, goal impact on safe-to-spend.
- **Trackers 2.0**: trips/renovations/projects with budget limit, tags, accounts, receipts, share with member, drilldown to transactions.
- **Forecast and calendar**: planned + recurring + salary dates with optional recurring income, low-balance warning, holiday/Shabbat-aware calendar, bill reminders.
- **Analytics 2.0**: cash-flow projection, money-flow/Sankey, category drilldown with breadcrumbs, account analytics (in/out/transfers/FX), anomaly detection (new payee, price jump, unusual category spike), period comparison, custom reports with CSV/XLSX export, every figure under the evidence contract.
- **Financial health score**: explainable breakdown (emergency fund, debt load, savings rate, fixed commitments, diversification, coverage gaps, data completeness) with "what changed" and "what to check", never a judgment or advice.
- **Dashboard widget builder**: registry of widgets, drag/reorder/hide, per-profile layout, empty-state actions, accessible keyboard alternative.

**Exit evidence**
- All analytics totals reconcile to the money contract; projection formulas and assumptions shown with source/as-of; no advice wording in copy audit.
- Budget/goal/tracker scenarios covered by unit + v3 DB + component + visual/a11y tests.

### Wave 3 - v5.2 "Israeli Wealth, Tax and Retirement"

**Outcome:** the deepest Israeli household wealth and tax workspace, with no filing or advice boundary.

**Ship**
- **Investments 2.0**: v3 portfolio, manual assets without tickers, commodities, dividends and splits, cost basis/FIFO lots, FX-aware real return, benchmarks, allocation/sector/geography exposure, price alerts/watchlist, corporate-action import, concentration warnings.
- **Loans/mortgage 2.0**: v3 amortization and payoff, extra-payment and refinance what-if, multiple tracks, fixed/variable changes, historical principal/interest split, link payment split to mortgage/loan, stress test.
- **Vehicles & ventures**: valuation/depreciation, running cost per km/month, resale estimate; venture deals with stages, cash flows, ownership %, MOIC/IRR, both feeding net worth with evidence.
- **Insurance/protection map**: policies, beneficiaries, deductibles, renewals linked to recurring payments, duplicate-cover and gap analysis (income, dependants, debt, assets), not counted as an asset, no advice.
- **Pension/study fund/severance**: link real pension/study-fund accounts, fees and tracks, lock dates/liquidity, severance projections on job change, annuity vs lump-sum calculator, withdrawal order, bridge to 67, survivor/divorce financial split calculators with sources.
- **FIRE/retirement planner 2.0**: real spending/saving inputs, liquid vs locked wealth, Monte Carlo ranges, sequence risk, life events/milestones (bonus, car, home, birth, aliyah, retirement, pension access) on cashflow/net-worth/FIRE charts, withdrawal stress tests.
- **Tax center 2.0**: dated 2026/2027 packs with checked dates, withholding reconciliation, real-holdings "what if I sell" with FIFO lots/FX, substantial-shareholder 30% track, surtax, rental, forms checklist, tax reserve, VAT/business export/accountant package, sources and staleness banner; no filing.

**Exit evidence**
- Every tax/pension/insurance/mortgage figure has a source/year/as-of/formula; calculator golden tests for 2026/2027; advisories and disclaimers reviewed.
- Wealth/FIRE/tax views prove parity with legacy outputs where both exist, then legacy view is redirected/removed.

### Wave 4 - v5.3 "AI, Family and Everywhere"

**Outcome:** AI and household collaboration are powerful, private and scoped.

**Ship**
- **AI provider registry**: all supported cloud/local CLI providers in one registry with tests, one-click local Ollama setup, no keys in logs/exports, per-provider privacy note.
- **AI categorization 2.0**: user-written instructions, category list/payee/note context, confidence + reason, suggestions queue requiring approval, rule fallback, local-only mode, batch undo, evaluation golden set, no silent writes.
- **MCP 2.0**: local + remote MCP with OAuth 2.0 scopes (read, write, delete opt-in), consent screen naming scopes, revocation, rate limits, audit, tool allowlist, injection-safe read tools, server card/well-known discovery, compatible-client docs; read-only default.
- **Pip 2.0**: evidence-backed answers, deterministic fallback, proactive briefings (quiet hours, no engagement loops), explainable anomalies, source drawer, Hebrew-first, answer latency budget.
- **Family sharing 2.0**: workspace roles/permissions, private/shared/joint account visibility, per-member cards, shared budgets/goals/trackers, invites via expiring pairing codes, member removal with access revoke, audit trail, child/teen safe view.
- **Notifications/remote**: browser push with quiet hours, email/Telegram opt-in, remote-access hardening and clear status, device pairing/certificates, revoke sessions.
- **Accessibility and languages**: AA+ contrast, reduced motion, 200% zoom, screen-reader labels for every chart/table, Hebrew RTL + English parity, Russian core; decide and document Arabic as later/out of scope rather than half-shipping it.

**Exit evidence**
- MCP authz matrix and prompt-injection/secret-redaction tests; AI categorization approval tests; family permission matrix tests.
- Accessibility audit green on primary loops; visual matrix he/en light/dark/mobile green.

### Wave 5 - v5.4 "Exit, Trust, Operations and Scale"

**Outcome:** zero-touch self-hosting, provable exit/recovery and removal of the legacy runtime.

**Ship**
- **Self-hosting/ops**: one-command Docker Compose, reverse-proxy/TLS helper, healthchecks, backup/upgrade/rollback scripts and UI, arm64/x64 matrix, diagnostics bundle redaction, resource limits, fresh-install and upgrade E2E.
- **Backup/export 2.0**: scheduled encrypted backups, local/WebDAV/S3-compatible destinations, retention/rotation, verify-before-restore UI, recovery-key flow, export of transactions/assets/goals/receipts/documents/settings/audit; wipe remains typed-confirmation and tested.
- **Legacy removal**: port remaining legacy-import surfaces until `docs/v3/legacy-port.json` has 0 files and `check:legacy-port` enforces no legacy imports; delete dead stores/routes only after redirects, parity tests and rollback tag/backup exist.
- **Docs/knowledge center**: every feature has a sourced guide in he/en (and ru core), official links, version/checked dates, troubleshooting, and "what Penny does not do" boundary.
- **Community and scale**: contributor issues mapped to waves, architecture diagrams, ADRs for money contract/MCP/family roles/backup, performance evidence at 100k/1M, resilience/chaos tests, support and incident runbooks.
- **Release integrity**: release record with two-reviewer code review, security review for money/security/migrations, signed Git tag, checksums/SBOM, unsigned installer trust page, no fabricated external evidence.

**Exit evidence**
- Fresh-machine install to first useful answer in under five minutes (documented and automated).
- Restore drill proves full recovery; 0 legacy files; knip/tests/gates green; external evidence status honest (open items are explicitly listed, not hidden).

## Parity backlog mapped from the reference product's public roadmap

These are the explicit "borrow the idea, do it better" items, in priority order:

1. **Pension as a separate locked asset** with liquidity dates affecting FIRE/net worth.
2. **Dividends, splits, cost basis/FIFO lots, FX-aware real return, commodities and manual investments**.
3. **Tax center with what-if sell on real holdings, withholding, forms, reserve and dated sources**.
4. **Retirement planner with life events/milestones, Monte Carlo, liquid vs locked wealth and withdrawal order**.
5. **Insurance/protection gap map** linked to recurring payments and financial resilience, never an asset.
6. **Payee analytics + top payees + merge/alias workflow**.
7. **Cash-flow projection and balance trend forecast** with explicit assumptions.
8. **Anomaly insights** (new payee, price jump, category spike, duplicate charge) with quiet alerts.
9. **Custom/manual investments** without tickers and broker-style full import with cash-link matching.
10. **Loan/mortgage tracker** with amortization, extra payments, refinance and principal/interest history.
11. **Financial health score** that is explainable and evidence-based.
12. **Account analytics** (money in/out/transfers/FX) and per-account drilldown.
13. **Archive categories** with history preserved and "show archived" affordance.
14. **Mark imported transactions for review** with approve/ignore and queue.
15. **Calendar view** for planned/recurring/spending heatmap, holiday-aware.
16. **Recurring income in Ready-to-Assign** as an opt-in per period.
17. **Drilldown into subcategories** in analytics and dashboard (breadcrumb + "no subcategory").
18. **Portfolio analytics** (allocation, sector/geography, performance, concentration).
19. **Trash with restore/purge** for transactions and linked relationships.
20. **Split-payment descriptions and cross-account splits/refund links**.
21. **Trash for documents/receipts** with retention policy.
22. **Commodities** tracked by quantity + source price, included in net worth.
23. **Native mobile is not a blocker**: PWA installable, offline and share-target first; do not plan app-store signing/distribution.

## No-licence and no-signing guardrails (must be visible in product and docs)

- Feature copy uses "estimate", "calculation", "track", "check", "source", "as of"; never "guaranteed", "recommended investment", "file your tax", "we will move your money", "approved by".
- Never store or transmit bank credentials to a Penny-hosted service; credentials stay encrypted on the user's machine/server, or go directly to a user-configured provider/aggregator that holds its own licence. Any cloud AI/bank connector is opt-in with a clear data-flow diagram.
- No order execution, no credit/loan origination, no insurance sales, no tax filing, no legal/estate drafting. Official links and checklists only.
- External evidence gates that require a licence, signing certificate or regulated partner must be rewritten as **not applicable under current model**, while the real open gates (penetration test, legal/privacy review, native Russian review, real-device/usability beta) stay open until actually completed.
- Release/trust pages state clearly: unsigned desktop builds, SHA-256 checksums, build-from-source/SBOM, PWA and Docker recommended, how to verify, how to report a vulnerability.
- No competitor names, logos, screenshots or copied marketing in the product or website; write an internal clean-room note for any borrowed concept.

## Validation and definition of 10/10

Every wave is gated by:
- `npm run qa:all`, full `test:v3`, `test:security`, `restore:drill`, `check:release`, `check:docs-parity`, `check:seo`, `check:legacy-port`, `check:architecture`, `check:complexity`, `check:duplication`, `knip`, OpenAPI/policy/inventory freshness.
- Unit + v3 PostgreSQL parity + component + E2E + visual (he/en light/dark/mobile) + accessibility + performance + offline + backup/restore tests.
- Code review: two reviewers for money/security/migrations; one reviewer for UI/copy; PR checklist includes evidence/as-of, empty/error/loading states, keyboard/axe, no real data, no advice wording.
- Product metrics tracked per release: time to answer <10s, first run <5min, top tasks <=2 clicks, 0 silent money errors, p95 <=500ms at 36k rows, LCP <=1.5s p75, 0 serious/critical axe, data completeness score, export/restore success, legacy imports to 0, external evidence status honest.
- Market claims stay honest: engineering/design can be called 10/10 only when these gates pass; market 10/10 requires real beta/usability/security/legal evidence.

## Recommended first implementation slice (after this plan is approved)

Do these in order and release them before feature expansion:

1. **Money contract + evidence drawer** in `packages/core` and `packages/db` with golden tests; wire Today, Money, Plan, Wealth, Tax and reports to it.
2. **v3 IA port** of accounts, payees, subscriptions, import/inbox/review, goals detail and wealth surfaces, with legacy redirects and legacy-port count decreasing.
3. **Transactions 2.0** (split/refund/transfer, receipts, review queue, trash, bulk edit, undo) on the v3 Control Tower.
4. **Unsigned trust/ops release**: checksums/SBOM, unsigned warning, backup verify/restore UI, audit viewer, CSP/security headers, session/device management; update release evidence honestly.
5. **First premium differentiator**: Israeli tax what-if-sell on real lots + pension-as-locked-asset + FIRE/retirement link, because competitors do not have Israeli depth and it directly closes the "what should I check?" question without advice.
