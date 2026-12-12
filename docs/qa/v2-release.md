# Penny v2.0.0 release record

**Status:** in progress · **Branch:** `release/v2.0.0` from signed tag `v1.4.0` (`a753bcf1`)
**Target:** v2.0.0 · **Plan:** `1796688094640-penny-v2-premium-comprehensive.md`
**Claim:** engineering/design 10/10 against the automated gate matrix below. Never "market 10/10".

This file is the release evidence log. A row is green only when the command in the cell has run on
the release candidate and the evidence is committed under `qa/` or linked here. A gate that cannot
run blocks the tag; it is not waived. Update the measured value, not the intent.

## Gate matrix

| Area           | Gate                                                                                                                      | Command / evidence                                                                                  | Current |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------- |
| Correctness    | 0 open P0/P1; 0 money-consistency failures; 0 unresolved integrity mismatches                                             | `npm run test:money`, `npm run test:integrity`, aggregate-consistency suite                         | Pending |
| UX             | One Home, one nav graph, every page ≤2 clicks; all 10 search tasks pass                                                   | `npm run test:navigation`, `npm run test:search-tasks`                                              | Pending |
| Design         | One token source; 100% of money via `<Money>`; 0 component hex colours; 0 arbitrary text sizes; 3 state components only   | `npm run check:tokens`, `npm run check:design-invariants`                                           | Pending |
| Visual         | 40 routes × he/en/ru × light/dark, 0 unapproved diffs, includes `/benefits` `/tax` `/pension` `/debt` `/housing` `/vault` | `npm run visual` in `mcr.microsoft.com/playwright:v1.64.1-noble`                                    | Pending |
| Accessibility  | 0 serious/critical axe; rendered contrast AA; keyboard P0 paths                                                           | `npm run test:a11y`, `npm run test:contrast`                                                        | Pending |
| Performance    | p95 ≤500 ms at 36k rows / 1 connection / 10 s; no >10% regression; LCP ≤1.5 s p75 on 5 screens; charts out of initial JS  | `npm run check:perf`, `npm run check:bundle`, `npm run check:lcp`                                   | Pending |
| Reliability    | restore drill, chaos 6/6, 600 s soak 0 errors, upgrade v1.4→v2, SQLCipher migration + rollback                            | `npm run restore:drill`, `npm run qa:chaos`, `npm run test:soak`, `npm run test:upgrade-v2`         | Pending |
| Security       | 0 High/Critical audit; Trivy 0 fixable High/Critical; signed tag verified; 2FA; encrypted DB; no Telegram/accountant leak | `npm run security:gate`, `npm run security:image`, `npm run test:2fa`, `npm run test:db-encryption` | Pending |
| Coverage       | server 90/90 aggregate + critical files 90/90; premium components 90/90; expanded mutation ≥90                            | `npm run test:coverage`, `npm run test:coverage:components`, `npm run test:mutation`                | Pending |
| i18n           | he/en/ru key parity; no raw keys; no hardcoded copy; RTL/LTR visual                                                       | `npm run test:i18n`, visual matrix                                                                  | Pending |
| Issues         | 0 open GitHub issues; ledger covers all 132                                                                               | `npm run check:issues`                                                                              | Pending |
| Install/update | source, Docker, Windows, macOS, Linux service, desktop; update + rollback                                                 | `npm run qa:install`                                                                                | Pending |
| Docs/release   | README/ROADMAP/CHANGELOG/docs/website consistent; release notes from CHANGELOG                                            | `npm run check:release`, docs link check                                                            | Pending |

**Latest measured state (`ad2e586c` plus the Phase 1 gate changes, 2026-12-10):** `npm run qa:all`
is green: 6,539 unit tests passed / 1 skipped, 328 component tests passed, server coverage 96.05 /
90.13 / 97.17 / 97.60, component lines 21.69, security gate green, and the new data-integrity,
evidence, completeness, export-wipe and roadmap-sync gates green. The remaining Pending rows
(visual, a11y, performance, reliability, install matrix) have not been run by this session, and
`check:issues` still needs the GitHub mirror. External dependencies D1-D6 block the tag.

## Published v2.0.0 (2026-12-10)

- Release workflow **48488629953** green: gate, trivy image, visual, macOS + Windows desktop builds, attest, publish.
- Protected `release` environment deployment **8433711139** approved by the owner (D6 resolved).
- GitHub Release: https://github.com/Sergey-Bar/Penny/releases/tag/v2.0.0
- Assets (8): `Penny-2.0.0-arm64.dmg`, `Penny-2.0.0-x64.dmg`, `Penny-Setup-2.0.0.exe`, `v2.0.0.zip`, `v2.0.0.tar.gz`, `Penny-v2.0.0.sbom.cdx.json`, `SHA256SUMS.txt`, `SHA256SUMS.txt.sig`.
- CHANGELOG: full 2.0.0 section; website footers link "what's new" to it on 51 pages.

## Release ritual (order)

1. Feature freeze on `release/v2.0.0`; run the full gate matrix above on the release commit.
2. Upgrade tests: v1.0.0, v1.1.3, v1.2.0, v1.3.0 and v1.4.0 → v2.0.0, including SQLCipher migration
   and documented rollback (restore the pre-upgrade backup; code-only rollback is not supported
   across the encryption boundary).
3. Install matrix: source, Docker, Windows, macOS, Linux service, desktop; update and rollback.
4. Run visual/a11y/perf/security/ZAP/Sonar evidence in the pinned environments.
5. `npm run check:issues` must report zero open GitHub issues and a complete ledger.
6. Bump `package.json`, `package-lock.json`, `sonar-project.properties`, `ROADMAP.md`,
   `CHANGELOG.md`, README/docs and the generated website pages.
7. Sign and push the tag; the release workflow is the only publisher; verify stable download links.
8. Publish this file with the measured scorecard and the external gaps below.

## Explicit external gaps / non-gates

These are recorded, not hidden. See `docs/qa/v2-external-dependencies.md` for owners and evidence.

- Human usability study is not a release gate; the claim is engineering/design 10/10 only.
- External penetration test is not a gate in this cycle; internal ASVS L2, ZAP and Sonar evidence
  stand in. Record as an accepted external gap.
- Native Russian linguistic review (#367) is a release **dependency**, not a non-gate. Machine
  translation alone does not satisfy the issue.
- Market "10/10" is never claimed.

## Evidence log

Append one section per gate run. Keep the command, the commit, the environment and the measured
numbers. Do not paste claims without an artifact path.

### Baseline — v1.4.0 (`a753bcf1`, 2026-12-08)

Recorded before v2 source work, from `docs/qa/scorecard.md` and the v1.4.0 release record:

- Tests: 6,023 unit + 321 component tests.
- Coverage: server 96.26 statements / 90.80 branches / 96.89 functions / 97.73 lines; all-component
  lines 22.93; named P0 components at 90/90 except documented import-workbench branch variance.
- E2E: full-route 240 passed / 0 failed / 0 flaky; a11y 39/39; visual 81/81 in the pinned image.
- Reliability: chaos 6/6; restore drill 1,000 transactions / 110 migrations / 3.1 s.
- Security: `security:gate` green, 0 High/Critical; six moderate glob/rimraf advisories accepted to
  2027-03-01; Trivy image 0 fixable HIGH/CRITICAL (139 unfixable accepted).
- Open issues: 132, matching the program ledger exactly.
- Known invalid baseline: `qa/reports/load.json` was captured with 10 connections (451/460 ms p95).
  It must be replaced with the 36k rows / 1 connection / 10 s profile before v2 perf claims.

### MCP write drafts — 2026-12-09

- `mcp_write` is a global opt-in, off by default (Settings > AI > MCP write) with the five allowed
  tools named and a plain warning. Off means the MCP server advertises only the read tools.
- `src/server/mcp/drafts.ts` stores a draft in `mcp_drafts`; the Inbox shows it and the person
  approves or rejects. Approving applies through the same query as the screen and writes one
  `audit_log` row with `actor: mcp` and an undo payload; rejecting writes nothing.
- The proxy allows the local MCP token on `GET/POST /api/mcp/drafts` and
  `PATCH /api/mcp/drafts/:id` only; the routes refuse with the flag off. No delete, no money
  movement, no settings and no credentials.
- Evidence: `tests/mcp-drafts.test.ts` (8), `tests/mcp.test.ts` (write-tool exposure and refusal),
  route manifest and authz matrix (672). `docs/security.md` §7a.

### Domain engines and cockpits — 2026-12-08 (`85b86e4a`)

- Pension clearing-house parser with product mapping (pension/provident/study fund/managers
  insurance), masked policy numbers, duplicate identity and a mismatch check; the existing pension
  upload falls back to it for the official export. Tests: `tests/pension-clearing.test.ts`.
- Tax center engine: 2026 capital-gains rate, surtax parameter, real vs nominal gain, loss offset
  and carry-forward, what-if sale, form checklists (135/867/1320/1325/46/credit points) with year
  and source. Tests: `tests/tax-center-v2.test.ts`.
- Pension liquidity and household retirement income from fund annuities, National Insurance and
  other annuities; missing data stays missing; FI uses the computed figure only when at least one
  source is known. Tests: `tests/retirement-income.test.ts`.
- Form 161d estimate: ₪9,430 ceiling, 57.5%, ₪976,005 basket, 1.35 combination formula; tests
  `tests/form-161d.test.ts`.
- Debt cockpit (`/debt`) and housing cockpit (`/housing`) with purchase-tax brackets for 2026,
  closing costs, LTV/PTI/stress test, ownership costs, rental yield and sale proceeds.
- Payslip decoder (`/payslip`) with line explanations and month comparison.
- Corporate actions (dividends, withholding, splits), household privacy/consent/separation dry-run,
  managed-person POA report, tag budgets, safe-to-spend/rollover, shared/recurring goals, calendar
  heatmap, portfolio analytics, card billing month, ISO currency list and AI provider presets.
- Local connector contract v1 + reference connector + docs; MCP write-model with flag off by
  default, scoped tokens, draft approval and audit.
- Evidence: `npm run qa:all` green on `2440cee8`: 5,997 unit tests passed / 1 skipped; 321
  component tests passed; server coverage 95.93 / 90.09 / 96.65 / 97.45; component lines 22.03;
  typecheck, lint, format, encoding, tokens, release, knip, OpenAPI, test-focus and security gate
  green.

### Programme progress — 2026-12-08

- Phase 0: `release/v2.0.0` opened from `v1.4.0`; CHANGELOG scoped; QA artifacts and the 132-issue
  ledger created; `check:issues --coverage-only` green.
- Phase 1A: money/import rules landed — normalized views (113), flow-type trigger fix (114), FX
  conversion for Financy/PayPal/Moneytor balances and statements, personal-share aggregates,
  refund semantics, possible-duplicate review, safe rules with undo, VAT deductibility + patur
  ceiling, scheduled price alerts, Moneytor asset kinds, newer-`as_of` balance guard.
  Evidence: `npm run test:unit` 6,092 passed / 1 skipped; aggregate consistency matrix passes.
- Phase 1B: SQLCipher database at rest (`112`/encryption module, vercel alias driver), portable
  backup carries the DB key, health/hourly snapshots open with the key; TOTP 2FA with hashed
  recovery codes, lockout, replay protection and audit (`115`); Telegram `/accountant` respects
  hide-amounts; pension error screenshots are opt-in only. Evidence: `test:db-encryption`,
  `test:2fa`, backup tests.
- Verified closures: 62 of the 132 issues are closed with evidence comments; remaining work is the
  larger product epics. `npm run qa:all` green on 2026-12-08: 6,092 unit tests and 321 component
  tests passed; server coverage 96.02 / 90.47 / 96.75 / 97.51; security gate green; knip clean.

### Phase 1 gates and integrity matrix - 2026-12-10

- DI-01: `tests/data-integrity-scenarios.test.ts` is a 30-scenario matrix over the real migration
  schema. It covers duplicate groups, split sums, split sign, category kind, account identity,
  foreign keys, orphan import rows and jobs, stale pending rows, balance drift, as-of ordering,
  deleted and foreign-currency rows, business share, refunds, internal transfers, flow totals and a
  refund edited back to income.
- DI-01 found and fixed a real false positive: allocation parts are positive absolute agorot, but
  the integrity query compared them with the negative charged amount. Every valid split would have
  been reported as a mismatch. The query now compares the absolute amount and separately flags an
  allocation attached to a non-expense row.
- New gates, all wired into `qa:all`:
  - `check:data-integrity` - 30/30 scenarios pass; report `qa/reports/data-integrity.json`.
  - `check:evidence` - 24/24 checks; every suggestion type has a source, as-of and formula, and the
    feed drops a draft that breaks the contract.
  - `check:data-completeness` - 8/8 checks for the DOM-11 per-domain score and next action.
  - `check:export-wipe` - 6/6 checks; every workspace table is exported or omitted with a reason,
    child split and import rows travel with the parent, and deleteWorkspace wipes all of them.
  - `check:roadmap-sync` - the existing 268-issue register and 7 epics pass the rendered-body gate.
  - `check:source-freshness` - 8/8 checks; each configured provider is fresh, stale (over 48h),
    never-synced or in an active error cooldown, and a success clears the cooldown.
  - `check:docs` - 390 docs; every relative local link resolves. Fixed the stale
    `docs/roadmap/BOARD.md` link to the root roadmap.
  - `check:accepted-risks` - all 14 open accepted/deferred risks have an owner, evidence and a
    future expiry; the gate fails on an expired or ownerless exception.
  - `check:architecture` - 1,226 files, 0 static runtime cycles and 0 layer violations; report
    `qa/reports/architecture.json`. `check:cycles` runs the cycle half alone. The graph is built
    from the TypeScript AST and excludes type-only, self and deferred `import()` edges by the
    explicit rule in `docs/architecture.md`.
- DB-02: the secrets key and the SQLCipher database key use Windows Credential Locker or macOS
  Keychain through `src/server/lib/key-store.ts`, with the documented owner-only file fallback for
  Docker/Linux and `PENNY_KEYCHAIN=off` on a desktop. An existing `.encryption-key` or `.db-key` is
  adopted into the keychain and the file removed only after a verified OS write; a read error or a
  key that is not 32 bytes of hex refuses to start instead of generating a new key and losing saved
  credentials. Evidence: `tests/key-store.test.ts` plus the encryption, legacy-key, db-encryption
  and portable-backup suites.
- SEC-03: bank scrapes run in a separate Node process (`src/server/scrapers/isolate.ts` and
  `worker.mjs`) with credentials on stdin, a minimal environment, no database import, a 768 MB heap
  cap, a wall clock (10 min for manual 2FA), a 32 MB output cap and a process-tree kill. A small
  resolve-only loader uses Node's transform-types, so there is no build step or new dependency.
  `PENNY_SCRAPER_ISOLATION=on` (default) falls back in-process with a one-time warning; `required`
  fails closed. Evidence: `tests/scraper-isolation.test.ts` (7 checks, including a real worker
  import probe) and the `check:architecture` boundary gate.
- DB-03: `POST /api/ops/rotate-key` (admin, `{"confirm":"rotate"}`) rotates the SQLCipher database
  key. A journal holding both keys is written before the rekey, so an interrupted rotation is
  completed on the next start; the live file is rekeyed first and the stored key is updated only
  after it opens, then the pre-migration and hourly snapshots are re-wrapped (a backup that cannot
  be rekeyed keeps its old key as `.dbkey`). Evidence: `tests/rotate-db-key.test.ts` covers the
  live rotation, backup re-wrap and an interruption after the live rekey; `restore:drill` covers
  the recovery half.
- Full gate (`npm run qa:all`): green — typegen, typecheck, lint, format, encoding, tokens,
  release, roadmap-sync, knip, deps, assets, repo, architecture, complexity, duplication, the
  focused domain gates, openapi, authz, data-integrity, evidence, external-evidence,
  data-completeness, export-wipe, source-freshness, docs, docs-parity, schema-docs, accepted-risks,
  then coverage 95.99 statements / 90.05 branches / 97.16 functions / 97.53 lines and 331 component
  checks. The platform keychain providers and the ESM migrator fallback are v8-ignored in unit
  coverage because they run on the device matrix and in the schema-export worker, not in the CJS
  test build.
- OPS-05: the nightly workflow runs chaos, load/soak and a restore drill on a schedule
  (`.github/workflows/qa-nightly.yml`); the restore drill also runs in CI and release.
- OPS-08: the diagnostics route is tested against a real database: it reports counts and recent
  errors by scope/code only, with merchants, amounts, credentials and account numbers redacted
  (`tests/diagnostics-route.test.ts`).
- P-01: cross-border providers are in the source registry with `mode: api` and a file fallback,
  and their credentials follow the per-profile owner/share filter. They are read-only by design:
  a sync reads and stores; it never writes to the provider.
- DOM-12: the what-if engine now covers expense, extra income, recurring cost, a housing down
  payment, pension income from a retirement date and an annual investment return, with clamping and
  the base forecast untouched. `/planning` exposes all dimensions and a baseline/scenario chart,
  linked from Financial independence. Evidence: `tests/scenario.test.ts` (6 checks).
- HH-17: a member's own monthly budget lives in `member_budgets` next to the household `budgets`
  table. `/api/budgets/members` lists all expense categories with the member amount and the month's
  spend, upserts and clears a row, and writes an audit entry. Only the member's own non-excluded
  expense rows count; income, shared spending and excluded rows stay out. The Household settings
  card edits it without touching the household budget. Evidence: `tests/member-budgets.test.ts`.
- IN-05: local IMAP ingestion with an app password. The config (host, port, user, folder, allowlist,
  enabled) is stored as an encrypted envelope and the UI never returns the password. Only listed
  senders are read; a bank alert becomes a pending captured charge through the same parser as a text
  message; PDF/CSV/XLSX/OFX/QIF attachments under 10 MB (max 5) go to the documents inbox. The poll
  reads 50 messages, starts at seven days, never sends/moves/deletes mail and logs no body or
  credentials. `imapflow` 2.12.2 and `mailparser` 3.15.4 are MIT. Evidence:
  `tests/email-ingest.test.ts` (12 checks), `POST /api/integrations/email[/poll]`, the settings card
  on Data, and the five-minute scheduler in instrumentation.
- Internal audit: `docs/qa/internal-audit.md` records the Wave 7 A–Z state — 34 done and evidenced,
  9 partial with the exact remaining gap, and the three blocked/time-based items (WEB-01,
  OPS-02 history, OPS-03 baselines in the Linux image). It is the source for the final report, not
  a replacement for the open external packs.
- P-22: a manual row and its bank twin pair as duplicates. Merging keeps the bank row, carries the
  manual category and tags, hides the manual row and adds no sync run, so there is no re-download and
  no double count. Evidence: `tests/manual-bank-link.test.ts`.
- P-23: reconcile merge, dismiss, remove and undo are covered with audit; the cleanup sheet has a
  component test. Evidence: `tests/reconcile.test.ts`, `tests/components/cleanup-sheet.test.tsx`.
- P-25: credentials for an Israeli bank, an Israeli card and two international providers coexist;
  each provider's rows stay separate and the registry groups them as bank, card and international.
  Evidence: `tests/multi-provider.test.ts`.
- P-24: a synced row's amount, date and account are not editable: the PATCH route reads only
  tags/owner/kind/approve and the PUT route only category, so extra fields are ignored. Tags, owner,
  kind and category changes now write an audit row. Evidence: `tests/transaction-metadata-lock.test.ts`
  (locked fields unchanged, metadata applied, audit present).
- P-20: the Connections screen states are covered by component tests: the empty state opens the add
  tab, a failed load shows the retry action, and a connected credential shows its card plus the
  owner-review prompt with the Household link. Evidence:
  `tests/components/connections-hub-states.test.tsx`.
- P-21: two user-chosen daily hours are stored and validated, `getNextRunAt` returns the earlier of
  the two upcoming slots, and open-app sync remains the `?sync=1` auto-start plus the scheduler's
  catch-up tick. Evidence: `tests/sync-hours.test.ts` and the sync-schedule/scheduler suites.
- P-26: the history window is user-chosen from 1 to 36 months. `syncStartDate` clamps and is used by
  the orchestrator; choosing 24 months fetches two years, and a later manual sync covers the same
  window so older rows arrive on demand. Evidence: `tests/sync-window.test.ts`.
- DB-10: the schema reference is generated from the live migrator, not from parsing SQL text.
  `npm run docs:schema` writes `docs/schema-reference.md` (119 tables, 1,023 columns and every
  foreign key), `docs/schema.md` links to it, and `check:schema-docs` fails when a migration changes
  the schema without regenerating it. The reader runs the real migrations in an in-memory database
  through the same transform-types loader as the scraper worker.
- P-27: disconnecting a source deletes only the credential. Its transactions stay readable, another
  provider keeps syncing, and the connection disappears from the list with no dangling sync state.
  Evidence: `tests/sync-revocation.test.ts` (3 checks over a real database and the sync helpers).
- IN-01: `src/lib/sources.ts` is the source registry. It wraps every bank/card provider, adds the
  file formats (CSV, XLSX, OFX/QFX, QIF, HTML) and message sources, and gives each a group, mode,
  fallback and health mode. The Connections setup list is derived from `CONNECTABLE_SOURCES`, and
  `check:source-registry` (5/5) fails if a provider or a corpus format is missing.
- IN-04: the import corpus is `tests/fixtures/import-corpus` with a manifest and a real check:
  CSV layouts for Isracard, Max, Cal, Hapoalim, Leumi (semicolon) and Discount, OFX SGML and XML,
  QIF, HTML-as-XLS and a generated XLSX; each case asserts the inferred source, row count, date and
  amount. `check:import-corpus` (12/12) is wired into `qa:all`.
- Wave 1 exit: `docs/qa/wave-1-exit.md` records the ARCH, DB, SEC and HH items with the commands
  and results (money 15, integrity 15, data-integrity 30/30, export-wipe 6/6, restore drill RTO 7 s,
  anonymity clean, unit 6,314 passed).
- DB-07: billing-cycle boundaries have direct tests in `tests/card-month.test.ts` (charge-day
  cut-off, posting delay across the cut-off, period, totals, next charge, invalid cycle), on top of
  the existing household-month and Israel-time suites (`date-utils`, `golden-month`, `home-month`).
- HH-11/HH-19: `bank_credentials` now carries `credential_owner_profile_id` and an explicit
  `credential_visibility` (`private`/`shared`). A new credential belongs to the signed-in member and
  defaults to private; a legacy row keeps a null owner and `shared`, so the migration changes no
  visibility. `/api/integrations` filters by viewer, a hidden id returns 404, and only the owner or
  an admin may change the share. The Connections screen shows a review prompt for unowned legacy
  credentials. Evidence: `tests/credential-ownership.test.ts`, `tests/privacy.test.ts` and the
  account-privacy suite.
  - `check:complexity` - 1,231 files, 32,293 decision tokens, seven allowlisted files over the
    1,000-line cap; the ratchet is `scripts/qa/complexity-budget.json` and a new god file fails.
  - `check:duplication` - 0.54% of meaningful lines are in repeated eight-line blocks; no new file
    may exceed 50% and the one allowlisted page may not grow.
  - `check:credential-ownership` - 4/4 checks for the HH-11 share model; report
    `qa/reports/credential-ownership.json`.
  - `check:bookkeeping` - 18 checks across business, VAT and tax-reserve suites; report
    `qa/reports/bookkeeping.json`.
  - `check:ai-providers` - 20 checks across the provider factory, parse and extra suites; report
    `qa/reports/ai-providers.json`.
  - `check:external-evidence` - 10 evidence packs, 10 open, 0 collected; the packs and the
    no-fabrication rule live in `docs/qa/evidence/external/`. The gate refuses a `collected`
    status without a redacted summary and a fully checked pack.
- MC-09: one balance-write rule now lives in `src/server/db/queries/balance-upsert.ts`.
  A newer as-of always wins; on the same day manual beats file, file beats sync and sync beats a
  calculated value, with the latest same-priority write replacing the earlier one. Both
  `upsertAccountBalance` and the scraper `saveAccountBalances` path use it, so a linked and a legacy
  row follow the same rule. Evidence: `tests/balance-upsert.test.ts` plus the existing account and
  asset suites (42 tests green).
- MC-12: export, backup-create and backup-restore now write one audit row each through
  `src/server/audit/actions.ts`; the detail is bounded and never holds a passphrase or file bytes.
  Evidence: `tests/audit-actions.test.ts` (3 tests) plus the backup suites.
- Export now covers the user-data tables that were missing (tax lots and sales, person loans,
  managed persons, vault, document inbox, payees, audit and control audit, resources and more) and
  exports split allocations and import rows through their parent. Omitted tables have a written
  reason. `deleteWorkspace` now deletes `access_audit`, which has no foreign key.
- Evidence: `tsc --noEmit`, eslint, prettier and knip are clean on the changed files. Full
  `npm run qa:all` is green on this working tree: 6,539 unit tests passed / 1 skipped, 328
  component tests passed, server coverage 96.05 / 90.13 / 97.17 / 97.60, component lines 21.69.
  Changed-module line coverage is 100% for `data-completeness`, `export/workspace` and
  `finance/integrity`, and 96.5% for `insight-evidence`.
- CodeRabbit config is committed, but the GitHub App install is an owner action (expiry
  2026-12-31) and is recorded in `docs/qa/github-settings.md`.
- Still open in Phase 1: the remaining MC/API/SEC/DB/HK issues and DOM-11 UI wiring. This entry
  does not claim Phase 1 exit.
