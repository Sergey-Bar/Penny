# Changelog

All notable changes to Penny. Versions follow [Semantic Versioning](https://semver.org/); dates are Israel time.

## [4.0.0-rc.2] - 2026-12-22

**Trust fixes from the 2026-12 premium finance plan (rc.2).**

- MCP is described truthfully everywhere: read-only by default, five opt-in draft tools (`penny_set_category`, `penny_add_transaction`, `penny_create_rule`, `penny_add_note`, `penny_add_tag`), approval in the Inbox, audit and no delete, money movement, settings change or credential access. `docs/mcp.md`, both READMEs, feature, doc, guide and FAQ pages and the MCP server instructions agree; `npm run check:mcp-parity` guards the tool names, docs, settings copy and built pages.
- MCP drafts run on PostgreSQL in the v3 runtime: `GET/POST /api/v3/mcp/drafts` and `GET/PATCH /api/v3/mcp/drafts/[id]` use the existing `mcp_drafts` table with RLS (viewer reads, admin/editor writes), and the legacy `/api/mcp/drafts` path delegates to PostgreSQL when `PENNY_V3=1` so no draft write touches SQLite there. Tests cover flag-off refusal, approval-once, audit rows, every draft tool and workspace isolation.
- RiseUp is an official read-only adapter (`src/server/riseup/`): PAT bearer (`riseup_pat_`), `budget:read`, 30-day tokens, 60/min and 1000/day, `cashflowMonth` backfill capped at 12 months, direction from `isIncome`, `riseup:<transactionId>` identifiers, an unassigned bucket for a missing `accountNumberHash`, installment and excluded flags, sanitized free text, and an explicit deny list for `get_riseup_context` and `send_riseup_feedback`. Registry, bank providers, connections/open-banking docs and the re-dated compare pages (22 December 2026) now say so; `npm run check:provider-contracts` blocks the old "no personal API" claim.
- Import reads JSON arrays of transactions (and `{transactions:[...]}`) and ships a bank-scraper CSV/JSON preset (`scraper-csv`, no competitor name in product copy); ISO timestamps map to their day. Browser scrapers map `NO_PROXY` to Chromium's `--proxy-bypass-list` and pass `ALL_PROXY` to the isolated child.
- Navigation keeps one model: the page wheel and the duplicate analytics card are removed; the sidebar, mobile dock, section tabs and command palette remain. `npm run check:nav` guards it.
- Navigation now has Home and five content areas (Money, Plan, Wealth, Household, Insights), with a Home / Money / + / Plan / More mobile dock and en/he/ru labels; `tests/navigation-routes.test.ts` pins the six areas.
- The v3 Today home has one safe-to-spend hero with a "why?" breakdown (balance, remaining budget, goals, buffer, days left) and three cards: what's ahead, what changed vs last month, and what needs a decision from Inbox documents and transactions to review; `countTransactionsNeedingReview` and the breakdown are unit-tested.
- Web Push now honours workspace quiet hours (the explicit test send bypasses them), and a prompt-injection corpus test covers RiseUp notes, the AI planner and the five-tool MCP contract.
- New gates wired into `qa:all` and CI: `check:nav`, `check:mcp-parity`, `check:provider-contracts`, `check:money-paths`, `check:family-isolation`, `check:backup-restore`, `check:localization`. `docs/roadmap/GAP-REGISTER.md` records the verified state of BUG-01..23.
- `docs/install.md` explains how to check `SHA256SUMS.txt` and the unsigned-installer limits; both READMEs link to it.

## [4.0.0-rc.1] - 2026-12-21

**Release candidate for v4 GA — not market GA yet.**

- Carries the full 3.4.0 and 3.5.0 product, website, settings, backend and finance-depth work: a Pip-free public site, five-group settings with explicit redirects, the shared/guided v3 setup, dated 2026/2027 tax packs, the 30% substantial-shareholder track, forms/reserve and one safe-to-spend number.
- Polish: `knip` reports no unused files or exports (removed the three duplicated settings cards and an unused server export), `check:duplication` is 0.55%, encoding/tokens/architecture/legacy-port/contract/OpenAPI/SEO/docs-parity/site checks pass, and the site What's New page carries this candidate.
- **GA is withheld on purpose:** `docs/v3/legacy-port.json` still registers 241 legacy SQLite files as the v2.2 rollback runtime, and the ten external evidence packs in `docs/qa/evidence/external/index.json` remain `open` (penetration test, legal/privacy review, native Russian review, real devices/beta, signing). See `docs/qa/v3.0-release.md`; no evidence status was changed or fabricated.

## [3.5.0] - 2026-12-21

**Financial depth: dated tax packs, shareholder track, and one safe-to-spend number.**

- `@penny/core/tax` now exposes dated 2026 and 2027 tax packs (`TAX_PACKS`, `taxPack`). The 2027 pack carries the 2026 figures forward with `basis: "carried-forward"`, `provisional: true`, its source and checked date instead of inventing rates. `capitalGains`/`dividends` accept the 30% substantial-shareholder track; `taxCenter` reports the tax year, monthly tax reserve and a 1320/1325/867/135 forms checklist (with relevance flags).
- Planning Lab has a 2026/2027 year switch, substantial-shareholder toggle, a source/checked-date staleness banner, monthly reserve stat and the forms checklist; all inputs still come from PostgreSQL planning inputs with explicit source/as-of/missing markers.
- `/v3` Today shows the shared safe-to-spend number from `@penny/core/safe-to-spend`: total available balance minus remaining budget and goal commitments, plus the per-day figure and an overspend flag, so tax projections never present a second competing number.
- Golden tests cover the 2026/2027 packs, the 30% track, forms/reserve, and safe-to-spend; contract, route policy, OpenAPI, inventory and legacy-port checks stay green.

## [3.4.0] - 2026-12-21

**Settings cleanup, guided setup, and a Pip-free public site.**

- Settings keeps five groups of at most five rows: Personal (general, appearance with language, accessibility), Money (currencies, categories with tags, payees, account groups), Connections (connections, rules, sync logs, notifications with push/channels/reminders, remote access with Telegram), AI & access (AI with Pip, household with the family document link, devices, privacy) and Data (data, releases). The old language, tags, pip, telegram and legacy URLs are explicit redirects to the merged section; `/settings/household` links to `/v3/household/legacy`.
- `/v3/settings` now renders the shared settings index and v3 data shortcuts instead of duplicating cards; `/settings/privacy` keeps security and points to remote, notifications and releases; `/settings/releases` upgrade rows have real download, install-guide and copy-command actions.
- New `/v3/setup` wizard reads `/api/v3/setup/{status,onboarding,recommended}`, persists progress, supports skip/resume, applies the recommended setup and saves a first AI choice; `/v3` offers a resume banner when onboarding is unfinished. `InstallPrompt` covers the iOS, Android and desktop paths.
- The public site is free of the Pip widget: `pip.js`, the BoopFace assets, `.pip-*` styles, `site.js` loading, docs/FAQ/feature/legal references and the `docs-pip-assistant` reference page are removed; the retired page and its localized copies redirect to AI and MCP (noindex). Website copy and the Russian translation cache are regenerated.
- New v3 APIs: `POST /api/v3/setup/ai`, `GET/POST /api/v3/setup/bank`, `POST /api/v3/setup/bank/test` (validated 501 while the scraper service stays separate), `GET /api/v3/documents/status`, `POST /api/v3/documents/[id]/{apply,match}` and `PATCH /api/v3/inbox/[id]` with approve/ignore, audit rows and idempotency. Route policy, route roles, OpenAPI and the v3 inventory are in sync; `check:legacy-port` stays clean.
- New tests cover the settings IA/dead pages/redirects, the Pip-free site scan, and the public-site version expectations (What's New 3.4.0).

## [3.3.0] - 2026-12-21

**In short**

- deepen the v3.3 port with more legacy parity endpoints: insurance policies, credit scores, expense shares settlement, and Pip thread detail/messages/feedback on `/api/v3`.
- keep the legacy register clean and the OpenAPI/policy/role tables in sync.

## [3.2.0] - 2026-12-21

**v3 usability and operations polish.**

- The v3 runtime renders its own responsive shell (`/v3/settings` included) without mounting the legacy sidebar, top bar or SQLite queries; `/setup` redirects to `/v3` in a v3 process.
- `/v3/data` now creates passphrase-encrypted PostgreSQL backups (`.pennyv3`) under `data/backups/v3`, restores uploads after a pre-restore safety dump, requires app-lock reauth, and shows a localized admin-only page to non-admin roles.
- Added `/v3/import` (CSV statement import + v2.2 ETL instructions) and `/v3/pair` (QR/link device pairing token), localized sync conflict labels and dates.
- Health checks: Docker healthchecks, desktop startup and self-host scripts use `/api/health/ready`, which now verifies the v3 schema version; `/v3` shows a classified setup screen (not configured / transient / migrations incomplete).
- Desktop shell keeps a stable persisted port, localizes startup/dialogs in Hebrew/English/Russian, shows staged startup with retry/log/quit, and treats a locked `/api/update` as retry later.
- PWA: runtime manifest (`/v3` start URL, locale-aware lang/dir), versioned offline cache with localized offline shell and queued-mutation status, and a smarter install prompt.
- Russian API/error wording and `uiLang` support; Planning Lab defers the 5,000-path Monte Carlo recomputation while typing.
- Navigation now has one source (`src/lib/navigation.ts`) for the sidebar, command palette, `/more`, page wheel and mobile dock; the legacy navigation shim and four unreferenced components were removed, and `DataState` was unified into `QueryState`.
- All 13 browser `window.confirm`/`window.prompt` flows use the branded, accessible `ConfirmDialog`/`PromptDialog`; dialog and sheet transitions share Base UI animation attributes, and sheets scroll internally with a sticky footer on mobile.
- Pension scrapers run in an isolated child process with a minimal environment, stdin credentials, heap/wall-clock/output caps, process-tree kill and an OTP/session bridge (`tests/pension-isolation.test.ts`); SQLCipher and scraper-isolation security docs now match the implementation.
- The tax-rights domain is ported to PostgreSQL (`packages/db/src/repositories/tax.ts`, `/api/v3/business*`, `/api/v3/tax/*`, `/v3/business`, `/v3/tax`) with parity/isolation tests; the legacy register is 241 files.
- Planning inputs load from PostgreSQL (`/api/v3/planning/inputs`, `/api/v3/planning/overrides`), show source and as-of per section, list missing data, and save audited manual overrides with an as-of date.
- All 22 domains in the legacy register are marked ported with PostgreSQL repositories and `/api/v3` routes covering household (profiles, shares, loans, snapshots, care costs, child support, external payments, managed people, separation split), setup/onboarding/recommended, transaction writes/tags/owners/kids/trash/edit, import batches/pending/profiles/accounts/receipts, price alerts and market watchlist, Pip threads/memory/status, workspaces/life/legacy/data controls, and inbox/vault document lists.

## [3.1.0] - 2026-12-18

**Legacy port (v3.1).** The first eight v2.2 domains now read and write PostgreSQL through `@penny/db` with workspace RLS, audit and SQLite-vs-Postgres parity: Recap, Planned, Rules, Categories, Preferences, Payees, Currencies and Settings. `npm run check:legacy-port` keeps the remaining 212 files in a shrink-only register, so the v2.2 app stays the rollback runtime until the next slices land.

- New v3 surfaces: `/v3/recap`, `/v3/planned`, `/v3/rules` and `/v3/categories`; APIs under `/api/v3/{recap,planned,rules,categories,preferences,payees,currencies,settings}` with route policy and OpenAPI.
- Every write writes one audit row; planned link/unlink, rules apply/undo and category delete keep their inverse paths.
- The v3 UI shares the planned, rules and category components with the legacy runtime and adds the category manager, excluded-merchant list and currency/settings clients.
- 212 legacy files remain across category detail, setup, summary/reports, connections, import, documents, pension/insurance/investments, household, tax/rights, AI/MCP and platform support.

**Pseudonymous usage count.** The project can now see how many households are active without a
user database. One heartbeat per install per UTC day, after a one-time notice; the payload is exactly
`schema`, `installId` (random 128-bit, made locally), `version`, `install` and `firstRun`. No IP, OS,
locale, timezone, workspace, profile, household, accounts, transactions, amounts, names or free text.

- Settings → Privacy has the switch, the "what is sent" details and "Reset identifier"; the first-run
  banner offers "Turn off" and "Continue". Absent `usage_stats` means on after the notice.
- The collector is a separate Cloudflare Worker + D1, deployed independently; its URL comes from a
  repository variable and is never hardcoded. It stores `HMAC(installId, pepper)` per install per day,
  deletes rows older than 400 days, disables edge logs, and exposes only rounded aggregates
  (`floor to 5`, below 10 is `null`).
- The website hero shows active households (30 days); the footer shows installs (13 months) and
  active this week from a committed daily snapshot (`website/assets/usage.json`). Visitors never call
  the collector. Downloads stay internal (`npm run metrics:downloads`).
- Build plumbing: `PENNY_USAGE_STATS_URL` is empty by default (feature unavailable), `PENNY_USAGE_STATS=0`
  is a hard kill, official installers take the URL from a repository variable, and the strict-egress
  Docker profile does not allowlist the collector.
- Privacy copy, `docs/security.md` 12c, the threat model, retention table, install guide and website
  pages now describe the count instead of claiming there is no server or reporting at all.

## [3.0.5] - 2026-12-15

**TL;DR**

- New Year markets no longer show a 12-month move as YTD before the first session.
- The website now picks the right Mac file when the browser exposes the chip.
- Safari and Firefox cannot expose it, so they say "Most Macs" instead of pretending.
- The download sheet asks GitHub for the latest release every 5 minutes, not every hour.

### Fixed

- `parseChart` uses the last close of the old year as the YTD base until the new year's first
  session. On 1 January, and on the days before the first US session, `changeYtd` is about zero
  instead of repeating the 12-month change. A series that starts this year keeps its first close as
  the base.
- The download sheet reads `architecture` from User-Agent Client Hints on Chromium, puts
  `mac-x64` first on an Intel Mac and `mac-arm64` first on Apple silicon, and falls back to "Most
  Macs" when the browser hides the chip. Other systems keep the exact `data-os` match.
- The latest-release cache is 5 minutes and uses `cache: "no-store"`, so a freshly published patch
  appears on the site without a one-hour stale window.

### Notes

- No schema or migration changes.
- v3.0.0-v3.0.4 remain published; 3.0.5 is the recommended bug-fix patch.
- External signing, penetration testing, legal review, native Russian review, devices/beta,
  Open Banking, store submission and PITR remain open in `docs/qa/v3.0-release.md`.

## [3.0.4] - 2026-12-14

**The short version.** Patch for exchange rate limits. A 429 from Binance, Coinbase or Kraken is
retried instead of leaving crypto balances stale until the next manual sync.

### Fixed

- An exchange HTTP 429 now raises `unavailable` with `retryable: true` and the message
  "Exchange rate limit reached (HTTP 429)", so the sync job retries later. 401 and 403 remain
  `unauthorized`, and other 4xx answers remain non-retryable.
- The Windows currency-view test builds its two migrated databases once and copies them per test,
  which removes the recurring 60-second CI timeout without changing coverage.

### Notes

- No schema or migration changes.
- v3.0.0-v3.0.3 remain published; 3.0.4 is the recommended bug-fix patch.
- External signing, penetration testing, legal review, native Russian review, devices/beta,
  Open Banking, store submission and PITR remain open in `docs/qa/v3.0-release.md`.

## [3.0.3] - 2026-12-14

**The short version.** Patch for Kraken. A temporary service outage or rate limit is now retried
instead of telling the user their key was refused.

### Fixed

- Kraken returns HTTP 200 with an `error` list. `EService:*`, `EAPI:Rate limit exceeded`,
  `EGeneral:Temporary lockout` and `EGeneral:Internal error` now raise `unavailable` with
  `retryable: true`, so the sync job retries instead of setting `noRetry`. `EAPI:Invalid key`,
  `EAPI:Invalid signature`, `EGeneral:Permission denied` and the other key errors stay
  `unauthorized` and are not retried.

### Notes

- No schema or migration changes.
- v3.0.0-v3.0.2 remain published; 3.0.3 is the recommended bug-fix patch.
- External signing, penetration testing, legal review, native Russian review, devices/beta,
  Open Banking, store submission and PITR remain open in `docs/qa/v3.0-release.md`.

## [3.0.2] - 2026-12-14

**The short version.** Patch for Coinbase balances. Funds reserved by open orders are part of the
holding and now sync with the available balance.

### Fixed

- The Coinbase reader adds `hold` to `available_balance` for each account. A coin fully reserved by
  an open limit order is no longer dropped as a zero balance, and a wallet no longer under-reports
  the amount it owns. The existing zero-balance filter still drops an account whose available and
  held amounts are both zero.

### Notes

- No schema or migration changes.
- v3.0.0 and v3.0.1 remain published; 3.0.2 is the recommended bug-fix patch.
- External signing, penetration testing, legal review, native Russian review, devices/beta,
  Open Banking, store submission and PITR remain open in `docs/qa/v3.0-release.md`.

## [3.0.1] - 2026-12-14

**The short version.** Recommended patch for 3.0.0. Coinbase wallets with more than one page of
accounts now sync every holding, and the release image, full route tier and both macOS PostgreSQL
payloads are fixed.

### Fixed

- Coinbase Advanced Trade accounts are read to the last page (`limit=250` plus the `cursor` loop),
  so a wallet with more than 49 accounts no longer loses every coin after the first page. A missing
  or repeated cursor fails with `bad_response` instead of hanging or looping.
- The release Docker image builds from a clean checkout: the four workspace manifests are copied
  before `npm ci`, so `@penny/core` and `@penny/db` link correctly.
- `/settings/notifications` and the five v3 hub fallbacks each render one H1 under the full route
  tier; the duplicate settings heading and the missing `consumerRights.links.tax`/`pension` labels
  are fixed.
- macOS DMGs package both `darwin-arm64` and `darwin-x64` PostgreSQL payloads, and the release
  workflow checks both before upload. A real-Mac smoke remains an external item.

### Notes

- No schema or migration changes since 3.0.0.
- v3.0.0 remains the PostgreSQL/PWA release; 3.0.1 is the recommended bug-fix patch.
- External signing, penetration testing, legal review, native Russian review, devices/beta,
  Open Banking, store submission and PITR remain open in `docs/qa/v3.0-release.md`.

## [3.0.0] - 2026-12-14

**The short version.** Penny 3.0 is the PostgreSQL + PWA generation: a fresh v3 install, household
hubs on Postgres, an encrypted device sync API, browser push subscriptions, and the planning depth a
household needs. The v2.2 app stays available while the remaining legacy routes are ported.

**Release type.** Final self-hosted/PWA engineering release; not market GA. External signing,
penetration test, legal, Russian native review, devices and beta remain open in
`docs/qa/v3.0-release.md`. No market GA or 10/10 claim is made.

### Added

- **PostgreSQL v3 runtime:** fresh-install schema, RLS, snapshots, ETL from the v2 database, pg-boss
  queue, Core Server compose and an upgrade/rollback state machine.
- **v3 hubs and API:** Today, Money/Control Tower, Plan, Wealth, Obligations, Household and Pip read
  Postgres; `/api/v3/*` covers accounts, transactions, categories, goals, budgets, assets and the
  bearer device sync API with idempotency and conflict review.
- **PWA client:** install manifest, offline shell, service worker, shortcuts, safe-area insets,
  install prompt and iOS Add-to-Home-Screen instructions.
- **Browser push subscriptions:** `/settings/notifications` registers the browser, stores one
  subscription per workspace and sends a test. Endpoints are limited to known push providers
  (FCM, Mozilla, Apple, Windows), the fan-out is capped at 10 browsers, subscribe/test are
  rate-limited, 404/410 endpoints are dropped, the VAPID key file is 0600, and the payload carries
  only the title, body, relative URL and tag. A workspace cannot claim or rewrite another
  workspace's endpoint.
- **v3 stability gates:** the release workflow has a blocking `v3-db` job with PostgreSQL 17 that
  runs the suite at 100k and 1M ETL rows and runs `restore:v3`; `publish` depends on it. The suite
  replays v2.0/v2.1 fixtures, crashes at every non-empty table checkpoint, resumes, and verifies
  counts and checksums. `restore:v3` restores a real `pg_dump -Fc` with `pg_restore` into a fresh
  database and verifies counts, checksums and RLS.
- **Finance depth in `@penny/core`:**
  - 2026 Israeli tax engine: monthly brackets, credit points, §45A pension credit, employee and
    self-employed National Insurance, capital gains + surtax, dividends, 10% rental track and one
    annual `taxCenter`.
  - Pension engine: monthly-compounded balance with fees, annuity factor, monthly annuity, §9(7a)
    severance caps, six-year study-fund liquidity and retirement-income gap.
  - Deterministic Monte Carlo: seeded paths, p10/p25/p50/p75/p90, goal probability and real median.
  - Daily analytics: filled daily series, 30-day burn rate, month-end projection, runway, spend
    anomalies and category/payee ranking.
- **Planning UI:** `/v3/planning` runs the tax, pension/severance and Monte Carlo planners locally,
  with no upload and no second safe-to-spend number.
- **Penny Glass:** light/dark translucent tokens with a contrast-tested solid fallback and CSS
  variables.
- **Feature registry:** 15 named gates with env names, defaults, owner and gate description.
- **Website:** 36 canonical calculator pages in Hebrew and English, one URL per calculator, a
  complete sitemap with `lastmod`, and a new `check:seo` gate.

### Changed

- The 2026 Israeli rules live once in `packages/core/src/il.ts`; `src/lib/il-defaults.ts` re-exports
  them, so the app, v3 engines and tests cannot drift.
- `site:build` now rebuilds the canonical calculator pages as well, and CI runs the drift check.
- The push branch was merged into `main` before this release candidate; the PWA surface and the
  stable download links are part of the same release contract.

### Security

- Push subscribe rejects arbitrary HTTPS endpoints, private hosts and URL userinfo, which closes
  the server-side request forgery path through a stored endpoint.
- The push uniqueness key is `(workspace_id, endpoint)`; a workspace can register its own browser
  but cannot reassign another workspace's row.
- Push payloads are built from an allowlist of fields. Amounts, account names, merchant names and
  internal identifiers are never serialized into a notification.
- VAPID private keys are written and re-tightened to owner-only mode.

### Migration

- v3 is a fresh PostgreSQL install, not an in-place upgrade: run the v3 migrations and the fresh
  seed, then set `PENNY_DATABASE_URL`. The v2.2 SQLite app remains the rollback path.
- Existing v2.2 households can run `npm run v3:db:etl` and `npm run v3:db:verify` into a fresh
  database; the SQLite file is not modified.
- The Windows installer owns an embedded PostgreSQL cluster, runs the first-run ETL from `penny.db`
  and opens `/v3`. The app stops the cluster on quit.
- No automatic cutover is claimed; the legacy route surface is ported domain by domain.

### Known limits

- 179 legacy SQLite call sites are not ported; they stay on the v2.2 rollback runtime.
- Planning engines use manual inputs, not real pension/tax/household data.
- The offline mutation queue and live upgrade hooks are not in this release.
- macOS PostgreSQL binaries are not verified on a real Mac; the DMG packages both arm64 and x64
  payloads, but the installer must be smoke-tested before claiming macOS support.
- PITR is operator-owned: Penny ships a dump/restore drill, not a point-in-time recovery service.
- Signed installers, notarization, penetration testing, legal/privacy review, native Russian review,
  real devices, Open Banking contracts, store submission and beta evidence remain open.

### Notes

- External signing, notarization, penetration testing and legal/privacy review are not included.
- The Russian UI falls back to English until the native review line in `docs/qa/v3.0-release.md`
  clears; a full translation is not claimed.
- Estimates in the tax, pension and Monte Carlo planners are planning aids, not advice or a tax
  return.

## [2.2.0] - 2026-12-12

**The short version.** Penny 2.2 adds depth without adding surface: one calculator core shared by
the app and the public site, a safe categorization review flow, smaller modules behind the same
imports, and a release matrix that treats the 40 critical screens as one contract.

### Added

- **Categorization modes** in Settings → General: `Hybrid` (default), `Review everything` and
  `Automatic`. Hybrid writes high-confidence dictionary and rule matches and sends merchant-memory,
  pattern and AI suggestions to the Review Inbox; Review never writes an inferred category;
  Automatic keeps the previous behavior and still records the source and confidence.
- **Review Inbox source and confidence**: each suggested row shows the proposed category, the source
  (dictionary, rule, merchant memory, local model, statement or AI) and a confidence percentage.
  Approve, Reject, Bulk Approve and Undo work from the keyboard; undo returns the row to review and
  keeps merchant memory.
- **One calculator core** in `src/lib/calculators/` with a registry, a source and as-of row for every
  calculator, golden fixtures and a `check:calculators` gate.
- **Public calculator pages** in Hebrew and English at `website/calculators/<slug>.html` and
  `website/en/calculators/<slug>.html`: canonical, hreflang, JSON-LD, assumptions, source date, a
  no-upload notice and a static example that works without JavaScript.
- **Release matrix hooks**: the 40 release routes, WebKit/iPhone/Firefox projects for the matrix,
  a 200% zoom sweep, LCP/CLS/INP budgets and a client bundle budget.

### Changed

- `src/components/home/simple-home.tsx` and `pet-card.tsx` are split into focused modules; the
  public component exports are unchanged and both now sit below 600 lines.
- `src/lib/api.ts`, `src/server/db/queries/transactions.ts`, `src/lib/types.ts`,
  `src/lib/benefits.ts`, `src/lib/tips-data.ts`, `src/components/profiles/avatar-art.tsx` and
  `src/server/demo/seed.ts` are split behind compatibility barrels. Import paths do not change.
- The complexity budget is lowered to the post-split reality; no allowlisted file may grow.

### Fixed

- A rule category in `review` mode now enters the Review Inbox instead of silently clearing the
  review flag.
- An AI result is a suggestion in `hybrid` and `review` even when the model reports high confidence.
- The purchase-tax effective rate is a percent (0.82%), not 0.0082%; the old value also pushed
  `/housing` 15px sideways on iPhone WebKit.
- Goal and add-transaction dialogs return focus to their exact trigger on Escape in WebKit.

### Migration

- No database migration. `categorization_mode` defaults to `hybrid` in `workspace_settings`; the
  existing `category_id`, `category_origin`, `category_confidence`, `category_reasons_json` and
  `needs_review` columns carry the suggestion state.

### Notes

- The 960 visual baselines, the full 3-browser matrix and three green nightlies are release-machine
  gates. They are recorded in `docs/qa/v2.2-release.md` only when they run; no synthetic evidence.
- External studies, the real-device pass and the external penetration test remain deferred and are
  not claimed.

## [2.1.0] - 2026-12-12

**The short version.** Penny 2.1 is a stability checkpoint: key and credential ownership, scraper
isolation, a single architecture map, the release center with stable/beta channels, and internal
security evidence. No new household-facing feature was added on top of 2.0.

### Added

- **Release center** at `/settings/releases`: installed version, latest release, update status,
  stable/beta channel and the upgrade path in one place. `PATCH /api/update` stores the channel and
  beta reads pre-releases with full semver precedence.

### Changed

- **Credential ownership (DB-02/DB-03):** `src/server/lib/key-store.ts`,
  `src/server/lib/owner-only-file.ts` and `src/server/db/rotate-key.ts` cover OS keychain, an
  owner-only fallback and key rotation; `check:credential-ownership` is 4/4.
- **Scraper isolation (SEC-03):** `src/server/scrapers/isolate.ts` and `worker.mjs` isolate every
  scraper process; `check:scraper-isolation` is 10/10.
- **Architecture map (ARCH-01):** `check:architecture` reports 1,252 files, 0 cycles and 0 layer
  violations; the domain map is `docs/architecture.md`.
- **Security evidence:** Trivy lockfile/Dockerfile/image scans are clean, and ZAP baseline (281 URLs)
  and API (230 URLs) finished with 0 FAIL and 0 WARN. The record is
  `docs/qa/internal-security-validation.md`.

### Fixed

- Kraken staked and earning balances are counted under their coin instead of disappearing.
- The website revalidates live GitHub stats on reload instead of serving a stale count.
- The issue mirror accepts closed phase epics, so `check:issues` no longer fails on a finished phase.

### Notes

- This release is a checkpoint. The external studies, real-device pass and external penetration test
  remain deferred in `docs/qa/deferred-2027.md`; they are not claimed here.
- No database migration.

## [2.0.0] - 2026-12-10

**The short version.** Penny 2.0 is the release where the numbers, the privacy and the plan all agree. All **132** v2 issues are closed with evidence. The ledger is `docs/qa/v2-issue-ledger.json`; the release record is `docs/qa/v2-release.md`.

**Try these first (5 minutes):**

1. Open **Home** and switch Today / Focus / Full.
2. Open **/tax** and run "what if I sell".
3. Open **/housing** and change the purchase type.
4. Open **/household** and preview a separation split (dry run).
5. Open **Settings › Currencies** and change the base currency.

### Highlights at a glance

| Area | What is new |
|---|---|
| Money correctness | One FX normalization path, refunds, business share, transfer pairing, newer-balance guard |
| Privacy | Encrypted database, passkey/TOTP, per-account consent, private/totals-only rows |
| Interface | One Home, one navigation graph, one token source, one money formatter |
| Planning | Tax center, pension + Form 161d, debt, home, retirement income, scenarios |
| Household | Structures, split + access revocation, managed parent/POA, child support, care |
| Breadth | Every ISO currency + crypto/metals + selectable base, all AI provider families, MCP drafts |
| Imports | Bank/card CSV/OFX, YNAB/Wallet/Actual/Firefly, Har HaBituach, local connector SDK |

### Money that adds up

- **One normalization path** for every ingestion route; the aggregate views use it, not a second copy.
- **Refunds** are a first-class flow: a refund reduces the original category and never counts as income.
- **Business share** (`personal_amount`) is what budgets, reports and the dashboard total.
- **Transfers** carry pairing evidence; a transfer is not spending.
- **Legacy duplicates** land in a review queue instead of inflating totals.
- **A newer `as_of` balance** wins; an old snapshot cannot overwrite a newer one.
- **Rules are safe**: every rule change has a visible undo window and an audit row.

### Trust, privacy, and safety

- **SQLite is encrypted at rest** (SQLCipher). A missing key refuses to start with a clear message; it never falls back to plaintext.
- **Second factor**: TOTP and passkeys, hashed recovery codes, lockout, revocation and an audit log.
- **Per-account consent**: share fully, show the amount only, or keep private. The server filters another member's private rows and every summary aggregate (income, category spend, history, merchants, breakdown, uncategorized).
- **Remote access**: Tailscale Serve and Cloudflare Access, a local QR handoff, and the Telegram bot on one Settings surface. Serve v1.102.3's full `https://tailscale.com/s/serve-headers` marker is accepted.
- **MCP writes are off by default.** When enabled, five tools can only *draft* (category, manual cash expense, rule, note, tags). A person approves in the Inbox; approval writes one audit row and an undo payload. No delete, money movement, settings or credentials.
- **Release gate**: High-severity audit findings fail, the image is scanned, the tag is verified as signed.

### One calm interface

- **One Home** with Today / Focus / Full saved views; old Home URLs redirect.
- **One navigation graph** (`src/lib/navigation.ts`) drives sidebar, dock, `/more`, palette, page wheel and tabs. Ten core search tasks are tested.
- **Design system**: one token source (`src/app/tokens.css`), website tokens generated from it, Rubik/Assistant typography, one money formatter and one date formatter.
- **Shared states**: `QueryState` / `EmptyState` with stable layout, a retry, and no permanent skeleton. A failed write restores the last confirmed value.
- **Mobile**: transactions first row at 30% of a 375×812 viewport, one compact net line, filters folded behind one button.
- **Accessibility**: keyboard-only pass over Home, budget, transactions, import and currencies; rendered contrast, focus rings and reduced motion.
- **Russian**: a reviewed core (215 strings) with ICU plurals and English fallback; a raw key is never shown.

### Plan with sources

- **Tax center (#175, #176, #173)**: profiles (25% / 30%), real vs nominal gain, loss offset and carry-forward, surtax range, "what if I sell", forms 135/867/1320/1325/46/credit points with year and official link.
- **Pension and retirement (#162, #171, #178, #360, #364)**: funds as a first-class asset, liquidity state, fees, clearing-house import, household income from all sources, Form 161d (₪9,430 / 57.5% / ₪976,005), Monte Carlo p10/p50/p90, withdrawal order.
- **Debt and home (#209, #206, #207)**: weighted cost, payoff order, refinance break-even, LTV/PTI/+2% stress, purchase tax 2026, closing costs, cash to close, prepay-vs-invest, rental yield and sale proceeds.
- **Form 161d** is an estimate with a range and a checklist; it says to check with the Tax Authority.
- Official sources live in `src/lib/tax/sources.ts` with publisher, URL, checked date and review sign-off; `tests/official-sources.test.ts` locks every module figure.

### Household and life

- **Structures (#339)**: single, couple, roommates, blended, single parent; CPI-indexed child support; dated asset snapshots; "they paid" ledger.
- **Split on separation (#342)**: preview what moves/stays/copies, apply in one transaction, revoke the other members and sessions, audit both sides, export "my share".
- **Managed parent (#354)**: separate workspace, guardian/viewer/editor role, POA date/status/review reminder, yearly income/expenses CSV.
- **Life hub**: child plan and teen mode, release grant, wedding/birth planner, estate checklist, long-term-care gap, stage coaching and scenarios, payslip/Form 106, RSU/options/ESPP, insurance cover map, encrypted vault, milestones.

### Every account, every currency, every assistant

- **Currencies**: every ISO 4217 code, crypto (BTC/ETH/USDT/USDC/SOL/XRP), metals (XAU/XAG/XPT), custom codes with a manual rate, correct minor units (JPY 0, KWD 3).
- **Selectable base**: `base_currency` changes the dashboard/reports display; amounts stay ILS-normalized, the provider keeps `shekels()` in sync, and a missing rate falls back to ILS, never zero.
- **AI providers**: Claude, OpenAI, OpenAI-compatible (OpenRouter, Groq, Mistral, DeepSeek, xAI, Azure, LM Studio, llama.cpp, vLLM, LocalAI), native Gemini API, AWS Bedrock (SigV4), Google Vertex, Ollama and CLI agents. Test connection and encrypted secrets in Settings.
- **MCP**: read tools by default; the write flag exposes draft-only tools with Inbox approval and audit.

### Imports and connections

- **Bank/card**: CSV, OFX, app exports and the synthetic fixtures; site failure is a clear error, never a silent empty sync.
- **App exports**: YNAB register, Wallet, Actual, Firefly and the household template, with remembered category mapping and a dry-run count.
- **Har HaBituach**: Excel/CSV/JSON registry import, masked policy numbers, match-by-insurer-and-number so a re-import updates and never duplicates.
- **Local connector SDK v1**: a read-only descriptor/account/transaction contract, a reference connector, validation and docs. No marketplace, no write capability.

### Engineering and release

- Route contracts and an authz matrix for every endpoint, including the new household, managed, MCP and AI routes.
- Migration integrity and duplicate-prefix checks; 126–127 add account shares/member links and managed persons.
- Coverage floors, diff coverage, component coverage, mutation and performance gates; query/bundle/LCP budgets.
- Provider health and dead-letter handling; signed-tag release automation with SBOM/attestation.
- ADRs, bilingual contributor playbook, roadmap index and a 2027 register (`docs/roadmap/`).

### Fixed in 2.0.0

- Tailscale Serve's full URL marker is accepted in the remote identity and trusted-HTTPS checks.
- A member's private account is filtered from rows and every summary aggregate; totals-only stays in totals and hides rows.
- The four largest components were split; no component file in those areas is over 20 KB.
- The transactions table renders one flat list when sorted by description and counts one active filter correctly.

### Changed

- The website is the design reference; `src/app/tokens.css` is the only token source and the website copy is generated from it.
- Money and dates use one formatter; the "show agorot" setting applies everywhere.
- `/focus`, `/today`, `/subscriptions`, `/insights`, `/control` and `/markets` redirect to their owning hub.
- Base currency is a display preference: stored amounts remain ILS-normalized.

### Upgrade and migration

1. Back up the database and the encryption key.
2. Stop the app; replace the image/binary with 2.0.0.
3. Start once; migrations 112–127 apply automatically.
4. Unlock with the existing key; if the key is missing, restore the backup instead of starting plaintext.
5. Check Home, one account sync, and the Inbox.

**Rollback:** v2 → v1.4 is a **restore the pre-upgrade backup**; a code-only downgrade is not supported because of the encryption and schema boundary.

### Verification

- `npm run qa:all` green: typecheck, lint, format, encoding, tokens, release, knip, OpenAPI, test-focus, security gate, server coverage, component coverage.
- **6,400+ tests** across unit/integration/component; 132/132 issue ledger closed; `check:issues` green.
- `check:release`: v2.0.0, 414 stable download links.

### Known limits and external checks

- Not a financial licence: everything is calculated, explained, imported and documented. No advice, custody, money movement, filing or product ranking.
- External records live in `docs/qa/v2-external-dependencies.md`: native Russian review (reviewed core shipped), official-source sign-off (table shipped), Har HaBituach sample (representative five-type fixture), hands-on parity (ten flows), and the protected release environment approval.
- The release notes say "engineering/design 10/10", never "market 10/10".

**Full record:** `docs/qa/v2-release.md`, `docs/qa/v2-scorecard.md`, `docs/qa/v2-issue-ledger.json`, and the GitHub release for `v2.0.0`.


## [1.4.0] - 2026-12-07

The Benefits tab: a small, approved partner catalogue with local, data-backed matching.

### Added

- **Benefits** at `/benefits`: a catalogue of five current partner offers (one bank, three trading
  accounts, one everyday subscription), with values, eligibility, steps, terms, source links, the
  last-checked date and a visible affiliate disclosure.
- **Local matching.** A pure matcher in `src/lib/benefits.ts` reads existing suggestions,
  transactions, assets, policies and settings. It caps every estimate at the offer's published
  maximum, never sums overlapping offers, requires ₪100 of estimated annual impact and shows one
  primary offer per opportunity. No AI, network or partner receives household data.
- **Worth checking** findings for overdraft interest, fund management fees, overlapping insurance,
  price rises, non-grocery subscription leaks and idle cash. These have an internal next step, not
  an affiliate CTA.
- **Trading commission detection** (`עמלת קנייה`, `עמלת מכירה`, `עמלת מסחר`, `commission`) as its
  own suggestion, separate from bank fees.
- **Personalized benefits** can be turned off in Settings → General; the general catalogue and its
  terms remain available.
- **Shared catalogue** in `data/benefits.json` (Hebrew, English and Russian offer copy) with a
  validator for ids, HTTPS links, dates, translations and disclosures. The website offer pages now
  read the same catalogue.
- **Navigation:** a seventh Benefits hub in the sidebar, simple top bar, page wheel and `/more`;
  the five-item phone dock is unchanged.

### Changed

- Suggestions for bank fees, FX, FX markup and trading commissions link to the matching Benefits
  tab or to the relevant local review. Bank-fee totals no longer absorb FX charges or trading
  commissions, so each suggestion measures its own leak.
- The Benefits catalogue is sorted by estimated annual saving, then confidence, then fewer steps.
  Affiliate compensation never affects inclusion, filtering or order.
- Turning personalized matching off now explains the setting in For you and Worth checking and
  links back to Settings, instead of asking for more data.
- Multiple recurring price rises are combined into one Worth checking finding instead of showing
  only the first.

### Migration

- No database migration. The `benefit_personalization` workspace setting defaults to on, so
  existing households keep the new matching until they turn it off.

### Notes

- Affiliate links are labeled and open in a new tab with `rel="sponsored noopener noreferrer"`.
  Referral codes are shown for manual copying and are never auto-filled.
- IBI and Meitav offers in this catalogue carry a published end date of 2026-12-31 and are hidden
  automatically after that date.
- The Docker build context now includes `data/benefits.json`; the server bundles it, so Docker and
  desktop builds do not depend on a runtime data file.

## [1.3.0] - 2026-12-07

Premium foundation: a calmer first-run, a responsive home board, an in-app demo, a professional
recommended setup and a 72-avatar gallery. No schema change beyond migration 111.

### Added

- **First-run Home** with one intentional zero state (connect, import or demo) instead of a wall of
  zero tiles; Quick Start and the setup checklist stay visible.
- **In-app demo workspace** (migration 111): isolated sample household beside the real one, an
  always-visible demo banner with reset/exit, demo badges, and guards that keep sync, banks, AI,
  Telegram, backups, locks, LAN, devices, updates and global settings away from demo rows.
- **Recommended professional setup** in one source of truth, offered during onboarding and once in
  Settings > General: risk profile, allocation, emergency cushion, retirement age, money month,
  daily sync, bill reminders, quiet hours and alerts. Applying it never overwrites budgets, goals,
  assets or learned data.
- **Eight-step onboarding** (welcome, profile, household, connect, review, essentials, protect,
  ready) with a two-pane journey shell, segmented progress, skip/back, household shape, the
  professional preset and honest protection status. Legacy targets and current steps normalize.
- **Avatar gallery** with 72 inline-SVG tiles in seven categories, hover preview, surprise-me,
  photo upload and generated-face fallback. Avatar ids fit the existing field.

### Changed

- Home is one container-aware board: one column on a phone, two from `md`, three from `2xl`;
  the map defaults to a wide tile and only an explicit saved choice overrides it.
- Update checks expose `version.ts` to client and server, always return the full update shape,
  reject equal/older/malformed payloads and cache by the running version.
- Settings > General now owns About/Updates and the one-time recommended-setup card.
- Profiles, profile creation and the "who is using?" screens follow the active workspace, so demo
  profiles never leak into the real household.

### Fixed

- A valid update can no longer be hidden by a stale server-module cache, and a missing or malformed
  update payload cannot render "how_undefined".
- The demo seed no longer writes global language, AI or legacy onboarding when seeding the in-app
  workspace; the desktop shell warns when its version differs from the server.
- Home empty, loading and error states stay inside the active tile width instead of spanning a
  column that no longer exists.

## [1.2.0] - 2026-12-06

P0 remediation, the six-hub information architecture and the guided onboarding. The first release
with the calendar-month contract, the Connections hub and the per-workspace onboarding journey.

### Added

- **Six hubs and one Home.** Home has Today, Focus and Detailed views; Transactions, Budget, Plan,
  Wealth and Insights replace the old menu groups. Every page is mapped in `docs/roadmap/NAV-MAP.md`;
  `/more` is a searchable index and every old URL redirects to its new home.
- **Connections hub** at `/settings/connections`: Connected, Add a source and Import a file in one
  place, with sync, connected pension/investment management and no dead provider cards.
- **Guided onboarding v2:** migration 110, per-workspace progress, resume, phases, optional steps,
  a real Ready checklist, reset, deep links and a home checklist. The fake import animation is gone.
- **Settings** is six groups of at most five rows, with search, a Connections attention dot and the
  same index on mobile.
- **Shared UI primitives:** `QueryState`/`EmptyState` for loading/empty/error, one `formatMoney` and
  the `<Money>` component, and one design-token source plus `check:tokens`.
- **Version 1.2.0** metadata, OpenAPI refresh and a Linux visual baseline update.

### Changed

- Calendar month is the default for "this month" on Home, Transactions, Reports and `/api/summary`;
  budget screens request `basis=budget` and show the explicit period dates. Category spend, previous
  spend and uncategorized rows now use the same budget period as their budget.
- The dashboard budget picker selects a household budget period, not a calendar month.
- Imports: a positive-majority bank export stays income; a card header wins over debit/credit columns;
  a three-character credential is redacted as a standalone token.
- The sync undo guard compares the writer that actually changed the balance, not a fixed file flag.

### Fixed

- #406 summary totals moved with `monthStartDay`; #316 net-worth history ignored `months`; #317 a
  second pension connection could double or delete assets; #318 undo restored an older balance over
  a newer sync; #319 a positive card bill with coverage became a transfer.
- #271–#280 audit fixes are verified: FX/ILS, legacy and card signs, lease expiry, fetchJSON bypasses,
  2027 tax pack, self-employed NI, proxy body cap, desktop update while locked, pension sandbox.
- #313, #315, #332, #333: LAN e2e, Docker build, Docker rollback and the real PENNYBK2 restore drill.
- #387, #397: Connections hub/redirects and the six-hub route map + redirect e2e.
- 2027 documents now say "stale pack", not "checked"; XLSX row cap handles empty sheets; previous
  period includes end-of-day rows; reset-before-first-read works; document undo surfaces the kept
  balance warning; a lost sync lease is logged.
- ZAP 10019/10031 are narrowly registered with an expiry; the address/Host residual is documented.

### Security

- A forged `X-Forwarded-Proto` no longer makes a LAN request look HTTPS, including the Next 16 URL
  scheme. Only Tailscale Serve or Cloudflare Access markers are trusted for remote unlock.
- The loopback Host trust remains a documented residual: bind to loopback when LAN access is off.

### Database and upgrade

- Migration 110 adds `onboarding_progress` and a local-only `onboarding_events` journal.
- `tests/upgrade-v1.2.test.ts` upgrades a real 001–109 database: data and plan survive, FK check is
  empty, a `*-migration.db` backup is created, legacy steps map without false completion, and a
  second workspace does not inherit the old global key. The install-matrix upgrade scope runs it.

### Verification

- `npm run qa:all` exit 0; 5,757 tests; 96.18 / 90.83 / 96.61 / 97.57 server coverage; 278 components.
- P0 e2e 52/52 three consecutive runs; rest 76/76; nightly routes 105; Linux visual 81/81.
- Docker image builds with `PENNY_RUN_TESTS=0`, starts healthy and persists a volume; ZAP baseline
  0 FAIL / 2 reviewed WARN. Release: https://github.com/Sergey-Bar/Penny/releases/tag/v1.2.0

## [1.1.3] - 2026-12-04

Trust release. No new user-facing features: the work is money correctness, security posture,
reliability evidence and release documentation.

### Fixed

- Refunds reduce the category they belong to instead of becoming income; internal transfers, loan
  drawdowns/repayments, installments, VAT and business shares use signed values everywhere.
- Migration 108 guards the spend and cash views: a legacy foreign-currency row is excluded until it
  is converted, instead of being summed as if it were shekels.
- A missing FX rate fails the save with a user-visible warning rather than storing a silent zero.
- Account balances keep the newest `as_of`; an older import can no longer overwrite a newer balance.
- A second pension connection for the same fund no longer doubles the asset.
- Import undo restores the previous balance and leaves no receipt files behind.
- Soft-deleted transactions are excluded from the month summary, the transaction summary, the
  needs-review counts, goal contributions, vacation actuals and insurance premiums, so trashing a
  row immediately changes the totals, inbox badges and goal/insurance figures.
- The Appearance toggle that hides the markets section now saves: `investments-markets` was missing
  from the server preference allowlist and every read/write was rejected with 400.
- The first-paint theme script carries the CSP nonce, so a saved dark/midnight theme is applied
  before hydration instead of after a flash, and the console no longer reports a CSP violation.
- The markets card shows one inline error with retry instead of also firing a duplicate toast.
- Receipt matching compares the unrounded candidate score, so two near-perfect matches no longer
  keep the worse one just because both display as 1.00.
- Pip extracts a merchant after `at`/`with` with or without a space (`at Wolt`, `atWolt`), so
  spending and transaction tools receive the merchant filter.
- Financy transactions whose category is an object use its `name` instead of dropping the category.
- A scheduled digest stores the sent date of the scheduled instant, not the wall-clock date, so a replay or a fixed-date test cannot send the same card twice.
- The backup list shows an error and retry instead of "no backups" when the list request fails;
  automatic backup settings show a loading and error/retry card instead of a blank region, and the
  folder is trimmed before it is saved. Budget goals show distinct loading and failure-with-retry
  states instead of reusing the empty-list copy for both.
- A pension extractor that emits `insurer: ""` falls back to `provider`; the 12-month gentle-mode
  cutoff no longer rolls a leap day into March; a JSON `null`/primitive error body is kept as
  error details instead of being discarded.
- The 2027 tax pack stays `status: "stale"` until the official withholding tables are published.
  The business screen now shows the stale badge and the checked date, and the date is never
  presented as current.
- A sync error is redacted again at the database boundary, so an echoed password cannot reach
  `sync_runs.error_message` even if a caller forgets to sanitize it.
- The app-lock session cookie is `Secure` when TLS terminates at Tailscale Serve or Cloudflare,
  not only when the Next.js request URL is HTTPS.
- Stability fixes from the 2026-12 audit: import classification edges (majority sign, trailing
  minus, description-aware dedupe, `kindSource`), folder/inbox/sheet import containment, LAN and
  remote authorization boundaries, server-side bank provider resolution, uploads served as
  attachments and a minimal environment for CLI agents.

### Changed

- Rewrote the importer date parser and the merchant tokenizer as character/token scans, removing the
  parsed-format regexes that dominated Stryker survivors. Added boundary tables for every supported
  date, serial, merchant suffix and alias shape, plus dedupe, validation and classification edges.
- Full mutation score is now **93.18% covered / 92.88% total** (2,317 killed, 32 timeout, 172
  survived, 8 no-coverage) and the Stryker gate stays at `break: 90` (low 88, high 90). No mutator
  or file was disabled. The two former tails now pass on their own: `money.ts` 94.29 and
  `sync-schedule.ts` 90.91.

### Security

- Forced `tar@8.0.5` for the Electron build toolchain and `minimatch@11.0.10` for the affected
  9.x/10.x copies, clearing the 18 development-only Dependabot alerts. `npm audit --omit=dev`
  reports 0 High/Critical; the remaining moderate `glob`/`rimraf` advisories are in the
  puppeteer-extra temp-profile cleanup used by the custom pension scrapers and are accepted in
  `docs/qa/security-findings.md` with a 2027-03-01 expiry. `security:gate`, `qa:all` and a full
  Windows `desktop:build` pass.
- Recorded the plaintext-SQLite risk as accepted with OS full-disk encryption as the compensating
  control, owner, expiry 2027-06-01 and a re-test command. SQLCipher and the OS keychain remain a
  separate hardening epic. The UI says the database is readable to anyone who can read the data
  folder; it does not claim the database is encrypted at rest.

### Database and rollback

- New migrations: 106 (`description_source`), 107 (duplicate-index cleanup), 108 (currency-guarded
  spend/cash views), 109 (`vat_deductible`).
- No destructive data change. To roll back, stop the app, restore the pre-upgrade backup taken by
  the updater (or `scripts/backup.mjs`), then run the previous image/tag. Migration 108 only
  recreates two views; 106-109 add columns/indexes and are safe to leave in place if a code-only
  rollback is used.

## [1.1.2] - 2026-12-02

Stability and QA release candidate. No new features. Tagging waits for the release-owner rows in
`docs/reviews/qa-2026-12-02-full.md`.

### Fixed

- Sync no longer overwrites a description the person typed. Migration 106 adds
  `transactions.description_source` with a conservative backfill (`cash`/`manual` → `user`,
  everything else → `bank`). Adoption keeps a user description and its `merchant_key`.
- Editing a bank row's note sets `memo_source='user'`, so the next sync keeps it. Editing a
  description refreshes `merchant_key`. Changing the account moves the row to that account's
  credential.
- A texted card charge now matches the card by an exact last-four suffix; an ambiguous suffix falls
  back to the cash wallet instead of the wrong card. Three-decimal SMS amounts round to agorot.
- Manual entry accepts a JSON number only; a numeric string is no longer coerced. The accepted
  maximum is below 10,000,000 (9,999,999.99 is the largest row).
- The Docker installer refuses `/`, a drive root, the home directory, the development repository and
  a non-empty folder that is not a Penny install before deleting anything. `PENNY_DIR` paths with
  spaces are quoted.
- `setup.mjs` checks the platform and Node version before building or installing, and importing the
  module no longer starts an install.
- Windows `start.ps1`/`update.ps1` no longer abort on expected Docker misses ("no such volume" or a
  container that is not healthy yet); quiet probes run with `Continue`, so a clean install and the
  health wait work on stock Windows PowerShell 5.1.
- `npm run e2e:full` now runs the P0 tier and then the rest on the same build, like CI, instead of
  mixing every stateful project in one invocation.
- Recovered two Hebrew strings that had been saved as Windows-1252 mojibake: PDF file-name
  classification (pension/insurance/tax/receipt) and the Hebrew Pip system prompt now match and
  render correctly. `check:encoding` now detects this Hebrew mojibake, not only the Latin sequences.
- The managed hosts block removes an orphan start marker and duplicate blocks; the Windows netstat
  parser no longer mistakes `:412340` for `:41234` or a wildcard bind for loopback.
- `docker-compose.yml` and the start/update scripts accept `PENNY_CONTAINER_NAME`,
  `PENNY_VOLUME_NAME` and `PENNY_IMAGE_TAG` for parallel installs and tests.

### Added

- `tests/install/*`: setup order/platform, hosts idempotency and orphan handling, netstat parsing,
  installer guards and the `$null` contract.
- `tests/manual-entry-contract.test.ts`, `tests/description-source-migration.test.ts` and
  `e2e/manual-entry.spec.ts` (desktop + mobile viewport, idempotency, validation, edit).
- `scripts/qa/install-matrix.mjs` with `source`, `docker`, `upgrade`, `uninstall` and `failure`
  scopes, a JSON report and `--dry-run`; CI jobs `install-contracts` (Windows) and `install-docker`
  (Ubuntu).
- `scripts/qa/coverage-gaps.mjs` (`npm run coverage:gaps`).
- Self-hosted SonarQube support: `scripts/qa/sonar-scan/issues/gate.mjs`, `npm run sonar:*`,
  `sonar-project.properties` for 1.1.2 and `.github/workflows/sonar.yml`. The server and token are
  release-owner actions.

### Changed

- Version is `1.1.2`. Coverage and mutation floors were not lowered. Server line coverage now
  meets the 90% target and the blocking floor is raised to 90; branches are 77.02 vs the 85 target.

## [1.1.1] - 2026-12-02

Stability, bugfix and security-hardening release. No new features and no database migration. Tagging
still waits for the acceptance gates in `docs/reviews/stability-v1.1.1.md`; the version is set so the
release commit is identifiable.

### Fixed

- LAN phone over plain HTTP: `crypto.randomUUID` is a secure-context API, so every mutation from
  `http://<lan-ip>:41234` could throw before `fetch`. A shared `src/lib/random-id.ts` now uses
  `randomUUID` when present, then `crypto.getRandomValues`, and all client call sites use it. This
  covers manual transactions, splits, import, saved views, trackers, ventures and Pip.
- Clipboard and PWA on an insecure origin: clipboard buttons are hidden with a textarea fallback
  note, and the install card only appears when the browser offers installation.

### Changed

- `qa:all` and CI run `check:encoding`, which fails on U+FFFD or UTF-8-read-as-Latin-1 mojibake.
  The CHANGELOG em dash and the Pip truncation ellipsis are repaired.
- `docs/qa/security-findings.md` is the single register for npm audit, Trivy, Dependabot, Code
  Scanning, Secret Scanning, ZAP and ASVS findings; `SECURITY.md` now matches the actual direct
  (25.17.0) and nested (24.43.1) Puppeteer copies.
- ESLint stays on 9.x because the Next.js plugins still declare `<=9` peers; `proxy-agent@8.0.3`
  is pinned as a dev dependency so the tree is valid and `npm sbom` can produce the CycloneDX SBOM.
- Coverage floors ratcheted to 86/75/88/88 (statements/branches/functions/lines) and component
  lines to 7; `check:encoding` now runs in `qa:all` and CI.

## [1.1.0] - 2026-12-02

Configuration only; there is no database migration.

### Always-on home host and Tailscale remote access

- New `proxy` remote-access mode verifies `Tailscale-User-Login` and the Serve marker
  (`tailscale.com/s/serve-headers`) against a lowercased allowlist, requires a `.ts.net` MagicDNS host,
  and fails closed when the marker, user or configuration is missing. `PENNY_REMOTE_ACCESS=off` no
  longer merges a saved host or users.
- HSTS is emitted at runtime for the configured remote host; Tailscale headers are removed before a
  route sees a request on any other host.
- `PENNY_BACKUP_DIR` is validated and takes precedence over the saved folder; `.pennybak` files are
  written `0600` inside a `0700` folder. `/api/diagnostics` now reports the remote mode, host and
  configured flag.
- New `docs/self-host-remote.md`, ADR 0003, `scripts/self-host/*` (install, Serve, backup sync, verify,
  update, real-backup verifier, alert), `deploy/self-host/compose.yml` and systemd timers.
- Docs: remote access, install, security, backend operations and the P0 manual charter cover LUKS/TPM,
  Tailscale ACL, migration order, Telegram relink and a real-backup restore drill.
- Performance: HTTP metrics use a separate SQLite connection, so recording a metric no longer
  invalidates the Home cache on every request. The 36k-row load gate measured `/api/home` p95 2ms at
  the one-connection baseline (29ms at ten) instead of 699ms. Nightly load runs at that baseline so
  `check:perf` compares like for like.
- Security: `X-Powered-By` is disabled; the reviewed ZAP Medium warnings have rules and owners with an
  expiry in `docs/qa/scorecard.md`, while High findings still fail the scan.

## [1.0.0] - 2026-12-01

One release containing five internal waves. Migrations are additive: `096` Home indexes, `097`
deferred (not needed), `098` external identity, `099` budget metadata, `100` payees, `101` trash,
`102` goal account shares, `103` session metadata and `104` price alerts.

### Wave 1 — foundation, speed and correctness

- Home owner scope now filters `getNeedsAttentionCounts`, so one household member no longer sees
  another member's review totals.
- The Home category card and category scroll share one snapshot read; the full snapshot is read once
  per request and sliced for display.
- `getHistoricalTrend` is one grouped read instead of eight, and `getBankHealth` reads latest runs and
  drift with window functions instead of a query per credential/provider. A fixed three-query budget
  is covered by `tests/home-queries.test.ts`.
- Migration `096_home_query_indexes.sql` adds the Home spend index and the allocation amount index.

### Wave 2 — trust, security and data sources

- Sign-in hashes use scrypt N=2^17 with a versioned `N:salt:hash` format; a successful login upgrades
  a legacy hash atomically, and a failed login writes nothing. Login limits are keyed by address and
  user (`tests/security/rehash-on-login.test.ts`).
- Migration `098_external_identity.sql` adds `external_account_links` and
  `transactions.external_source/external_id`, with a partial unique index and a Wise identifier
  backfill. `src/server/lib/external-identity.ts` resolves links before masked numbers and creates the
  link on first sight.
- New beta connectors: Financy (OAuth client credentials), Moneytor (JWT, Premium), Shavve (read-only
  MCP), PayPal (REST), IBKR Flex (XML) and crypto exchanges (read-only keys). Each has a client,
  mapping/sync adapter and tests; connections are marked `beta: true`.
- Browser scrapers and the generic open-banking connector are marked beta, with badges in setup,
  bank detail, open banking and Home health screens and a one-time beta note.
- OFX/QFX import reads both SGML 1.x and XML 2.x statements into the normal import workbench, and YNAB Outflow/Inflow headers map to debit/credit.
- An aggregator registry and capability matrix documents available, partnership and import-only
  providers (`docs/open-banking-providers.md`, `docs/connections.md`).

### Wave 3 — Pip

- The existing local Pip, approvals and read-only MCP remain the baseline; no write tool is enabled.
- Sign-in sessions record address/user agent; `/settings/devices` lists devices and revokes one immediately.
- Added `/settings/pip`: memory list/add/delete and per-provider consent toggles, backed by the
  existing memory/consent APIs.

### Wave 4 — money, planning and wealth

- Budget schedule engine adds monthly, weekly, biweekly and semi-monthly periods with distinct keys,
  twelve-period assigning and the Ready to Assign formula (carry-in excluded). The budget period API
  now uses the plan's schedule, returns `income`/`readyToAssign`, and can create periods ahead.
- Migration `099` adds budget group labels, account scope and line goals.
- Migration `100` adds payees, aliases and `transactions.payee_id`; the query layer supports lazy
  backfill, aliases, preview/merge (history preserved), default category and a payee report.
- Migration `101` adds `transactions.deleted_at`; spend/cash views and the main list query exclude
  trashed rows; `softDeleteTransaction`, `restoreTransaction`, `purgeDeletedTransactions` and
  `listDeletedTransactions` are tested, with a `/trash` screen and API.
- Migration `102` adds goal account shares, with a database guard that prevents more than 100% of one
  account being promised to goals. Goal queries add progress by share, stale-balance fallback and a
  six-month median pace; `/api/plan` now returns each goal with its shares, progress and pace, and
  accepts a `goalShares` action.
- `/reconciliation` and `/api/reconciliation` show accounts whose bank balance differs from the
  ledger, list the transactions after the balance date, and dismiss a checked difference.
- FX display helpers keep the original currency and show the ILS side only when a close exists.

### Wave 5 — analytics, dashboard, sharing and distribution

- New `/reports` index plus `/reports/trends`, `/reports/cash-flow`, `/reports/net-worth-drivers`,
  `/reports/contributions`, `/reports/investment-projection`, `/accounts/portfolios`, `/subscriptions`,
  `/trash`, `/reconciliation`, `/settings/aggregators`, `/settings/devices` and `/settings/pip`.
- Cash flow has a Sankey view; QIF/MS Money files import through the same workbench; pivot has an
  amount/percent view; portfolios support read-only price alerts (migration `104`).
- Trends shows year-over-year and a running total; `/accounts/portfolios` lists holdings, allocation and
  unrealised gain from connected and manual assets.
- Home can reorder tiles and pick normal/wide/full width, saved per profile; the Customize panel
  uses explicit up/down moves instead of free resize.
- Data export adds SpreadsheetML (`?format=xls`) and transaction JSON (`?format=json`).
- The manifest adds shortcuts, categories, display-override and screenshot metadata; the website
  bank-sync pages publish the Beta / Coming soon / Not supported matrix.
- Documentation, version and release packaging are updated for 1.0.0.

## [0.8.0] - 2026-11-30

Autopilot: a zero-effort month, a proactive coach and a business mode, with Telegram as a
second surface.

- **Document Inbox** (`/inbox`) reads CSV/XLSX statements and pension JSON/CSV locally, extracts
  PDF text locally and offers AI only with per-file consent. Review shows field confidence,
  evidence and warnings; nothing is written before approval. Approval is idempotent, files are
  deduplicated by SHA-256 and removing a pending proposal removes its local file.
- **Financial calendar** (`/calendar`) merges bills, renewals, goals, planned items, tax/VAT
  deadlines and custom reminders, each with its source and as-of date.
- **Today** (`/today`) is an opt-in landing surface (`PENNY_AUTOPILOT=1`): one evidence-backed
  action, inbox count, the next 30 days, coverage gaps and business tasks. The existing dashboard
  remains the default at `/`.
- **Coach** records planned/done/outcome decisions and sends one daily action plus a weekly
  review, with quiet hours, user-selected times and database-backed sent state.
- **Business mode**: profile, VAT estimate (inclusive or exclusive), reserve, VAT/tax deadlines
  and an accountant CSV/JSON with rows, summary, reserve and document manifest.
- **Telegram**: owner-only file intake (the chat copy is deleted after local storage), document
  approve/reject with the same apply service, `/today`, `/inbox`, `/agenda`, `/coverage`,
  insight actions, `/ask`, `/find`, `/vat`, `/deadlines`, `/business` and `/accountant`.
- New migrations `092_document_inbox`, `093_calendar_reminders`, `094_decision_log` and
  `095_document_inbox_ai`; inbox files are included in backup, restore and wipe coverage.

## [0.7.0] - 2026-11-27

Eight database migrations since 0.5.0: `081_import_v2` (accounts, import batches/rows, pending
folder files and mapping profiles), `082_backend_jobs` (durable jobs, locks, audit, metrics,
idempotency and sync post-processing status), `083_pip` (threads, memory, consent, briefings and
approvals), `084_pension_sync_logs` (pension sync history), `085_pension_multi_connections`
(multiple labelled connections per investment house), `087_asset_snapshots_details` (native value,
currency and ILS cost basis on snapshots), `088_import_dedup_account_identity` (account-identity
dedupe, replay status, post-commit file cleanup) and `089_account_balance_identity` (one linked
balance per account; one-way, roll back by restoring the pre-migration database backup). See
[docs/backend-operations.md](docs/backend-operations.md) and
[docs/importing.md](docs/importing.md).

### Security

- The container image upgrades Debian security packages before installing Chromium, clearing the
  fixable `libpam` HIGH finding (`CVE-2025-6020`) instead of suppressing it, and pins the base
  manifest it was built from.
- The AI setup endpoint validates its body with a strict schema; empty keys, unknown providers and
  extra fields are rejected before any setting is written.
- Both AI providers share one defensive response parser: linear first/last-bracket slicing,
  malformed JSON returns no suggestions, and confidence is range-checked.

### Correctness

- **Import directions:** a zero debit no longer hides a credit, debit/credit columns keep their
  direction through normalization, mixed-sign card files keep refunds positive, and short header
  aliases no longer match inside unrelated words.
- **Import safety:** request bodies are read under an actual byte cap, duplicate row indexes,
  non-finite/contradictory signs and mismatched row accounts are rejected, and the batch marker,
  rows and counts commit together.
- **Replay and undo:** a client token is resolved before the file-hash gate; interrupted
  post-processing is persisted and rerun; receipt records are removed in the undo transaction and
  files only after commit, with a retry queue.
- **Account identity:** dedupe hashes include the account provider/id while keeping the legacy hash
  readable; account resolution respects currency and never borrows another provider's number;
  linked balances key on the account.
- **Hapoalim securities:** stale holdings reconcile only within the synced credential/account scope,
  stale history gets a zero snapshot, fallback capture shares the deadline, and an incomplete
  capture returns no result instead of an empty portfolio.
- **Classification and UI:** preset exact headers win over loose ones, header-only bank presets are
  not trusted for all-positive files, foreign purchases are not bank fees, mortgage insurance is
  property insurance, sidebar provider groups are investment-only, and the import grid keeps
  per-row accounts, tags and dropped-row errors.

### Testing

- Ledger in [docs/reviews/quality-findings-ledger.md](docs/reviews/quality-findings-ledger.md);
  regression tests for each workstream, a migration-upgrade fixture, and coverage floors kept at
  their ratcheted values (the full suite is 1,887 tests).

### New

- **Durable job worker** behind `backend_v2` (off/shadow/on): critical and maintenance lanes, idempotent enqueue, leases/heartbeats, retry backoff, dead letters, admin retry/cancel, startup recovery and graceful shutdown.
- **Sync post-processing** is enqueued atomically with the save, checkpoints each step, tracks `pending/running/completed/failed`, and runs inline under the manual SSE lease. The scheduler fans out one `sync.run` per credential in durable mode.
- **Provider health** with transient retries and 24h cooldowns for auth, 2FA and site-change failures.
- **Idempotent money writes** via `Idempotency-Key` replay/conflict handling and a boundary-exact money contract (two decimals only).
- **Integrity and repair**: safe fixes with audit, duplicate/split/kind/account checks, hourly local snapshots (24 kept) and a restore drill (`npm run restore:drill`).
- **Observability**: request IDs, JSON event log with redaction, daily metrics, admin `/api/ops/status` and `/api/ops/metrics`, public `/api/health/ready`, diagnostics operations summary.
- **Explainable categorization**: V2 merchant keys with dual-read, confidence/reasons persisted, AI moved to its own maintenance job, and labeled accuracy/pairing/recurring/anomaly gates (`npm run test:intelligence`).
- **Performance**: report indexes and `npm run bench:backend` (100k rows, query plan + p95).

### Safety

- Shadow mode audits intended post-processing without applying child jobs; rollback is a workspace setting or env change.
- The hourly snapshot and metric writer never reopen a database that a wipe/restore just closed.

### Pip v2 and remote access

One additive migration (`083_pip`): threads, messages, tool calls, explicit memory, provider consent, feedback, briefings, agent runs, approvals and evaluation runs.

- **Pip is an evidence-first household agent** behind `pip_v2` (off by default). A global dock and `/ask` answer questions from a versioned read-only tool registry; every answer carries evidence and an as-of timestamp.
- **Deterministic fallback** runs without a model. A configured provider receives minimized facts only after consent, and a numeric verifier rejects any amount or percentage that is not in the tool results.
- **Knowledge and calculators** are seeded, versioned and cited. Gross-net, emergency fund, compound growth, loan payoff, mortgage payment, retirement gap and savings-goal calculators are whitelisted.
- **Proactive briefing** runs daily per enabled workspace, stores an in-app card and sends Telegram when linked. It ranks cash, budget, recurring, fee, anomaly, sync, categorization, pension, insurance and planned facts, and records helpful/not-helpful feedback.
- **Operations**: agent runs and tool calls are recorded, `/api/ops/status` shows seven-day runs and fallbacks, `/api/pip/eval` runs the planner and red-team suite, and `PENNY_PIP_KILL=1` disables chat and briefings without deleting data.
- **Remote access** is opt-in: named Cloudflare tunnel with Access JWT verification, or a development-only quick tunnel. Both require the app lock; remote requests fail closed without a valid token.
- **Docs and guardrails**: strategy docs, ADRs, Pip and remote-access runbooks, an anonymity check (`npm run check:anonymity`) and a bilingual test suite (`npm run test:pip`).

## [0.6.0] - 2026-11-26

> **Release note:** 0.6.0 was not tagged or released separately; its changes and `081_import_v2` ship in 0.7.0.

One database migration (`081_import_v2`): accounts, import batches and rows, pending folder files, workspace mapping profiles, and the account/origin/source columns on transactions, categories and balances. Existing `sync_runs` and sheet imports are preserved and backfilled idempotently.

### New

- **Import v2 workbench** behind the `import_v2` workspace flag (new workspaces start with it): CSV/XLSX/HTML/paste/PDF, header detection, full column remapping, editable grid, deterministic preview, per-row duplicate reasons, saved mappings, import history and undo.
- **Accounts are entities.** A statement, a folder file and a sync now land on the same account by number, alias or label; an ambiguous fuzzy match asks before merging.
- **Stable category keys.** The merchant dictionary, import patterns and rename-safe category resolution share keys; the built-in leaf coverage is tested (or documented as manual-only).
- **Folder pending inbox** and review-inbox memo/transfer actions.

### Safety

- Card bills become transfers only when a card explains them; loan deposits are transfers; refunds keep the expense category; generic descriptions are never guessed; a wrong-kind category is rejected.
- Undo keeps adopted bank rows and cleans receipts, expense shares and flow matches; the same file hash is rejected with the previous batch id.

## [0.5.0] - 2026-11-24

No database migrations.

### New

- **Three more investment houses.** Altshuler Shaham, Phoenix savings and pension, and Excellence Trade sync on
  their own, each product as its own asset, with username and password sign-in where the house uses it and live
  progress while it runs (thanks @IsraelShok).
- **MCP** keeps read-only access with the app lock on, and has seven more tools.
- **Telegram** reminds you when a bank connection stays down.
- **One Zero** shows the account balance; **open banking** reads long histories page by page.
- **Folder import** runs per workspace.

### Sync

- Missed runs catch up after sleep or a restart, without a surprise sync after an upgrade or a double sync on a
  daylight-saving change.
- Short outages retry after 15 minutes, 1 hour and 4 hours; a bank that hangs gives up after 10 minutes, and a
  sync interrupted by a crash no longer stays "running".
- A connection that needs you (One Zero without a saved token, or a code you type) is skipped by the scheduler
  instead of failing every day.
- Never syncs in demo mode.

### Backups and data

- Restore swaps the database in one step and rolls back on any failure, works over a damaged database, and keeps
  the key that opens your saved logins next to the pre-restore copy.
- Backups use a stronger key derivation (v2 format; v1 files still restore). The command-line backup matches the
  app's format and includes policies and receipts.
- Migrations stop loudly on a missing, unknown or damaged migration file instead of starting half-upgraded.
- Delete everything also removes logs, imports, receipts, the MCP token and phone-access settings.
- Backup, restore, delete-everything and auto-backup changes ask for the app-lock passphrase.

### Privacy and security

- Cloud AI no longer sees IBANs, phone numbers, long numbers, standing-order names or transfer memos.
- The encryption key file is closed to every other user of a Windows computer.
- A desktop update is installed only from a plain `x.y.z` release tag.
- HTML statement files are decoded safely.
- **New update-signing key.** Desktop installs of 0.4.0 or older cannot verify updates signed with it, so they
  need one manual download of this version. Later updates install automatically again.

### Fixes

- Sums are rounded to agorot in the database, and deleting a budget is scoped to its workspace.
- "Today" is Israel's calendar day everywhere.
- Duplicate detection can no longer merge two rows because of a `|` in a description.
- Open banking explains an expired consent and retries when the bank is busy; its errors show in Hebrew.
- Every route, background job and outside call reports errors the same way, without leaking details.
- Local AI (Ollama) gets 10 minutes instead of 2 on slow computers.

### Install

- **Docker:** to update, run the install command again. The launch scripts moved to `scripts/docker/`; the
  one-line installers keep working for old and new releases.
- The README is short; the details live on the website and in `docs/`.

## [0.4.0] - 2026-11-22

### Changed

- **Docker keeps your data in a `penny-data` volume.** The start and update scripts move an existing install's data
  into it once: they stop the app, copy everything, start the new container, and remove the old volume only after
  the app comes up healthy. If the copy fails, nothing changes.
- **A public live demo.** On Vercel, Penny always runs as the demo with a made-up household, resets itself, reaches
  no bank, AI provider or Telegram, and refuses anything that would lock, wipe or take it over.
- Compatibility paths for installs older than 0.1.0 are removed.

### Website

- Explains what Penny does and how deep it goes, compares it with the money apps available in Israel (checked
  facts with sources), lists what isn't good enough yet, and uses the app's own colours and type. WCAG 2.2 AA.

## [0.3.0] - 2026-11-22

Three database migrations (078–080). Your data is upgraded in place on first start, with a backup first.

### New

- **Statements from PDF and images.** Read a bank or card statement from a PDF (text is extracted on your
  computer) or a photo, through your AI provider, into the same preview you know: account, duplicates, categories,
  undo.
- **Import remembers your columns.** A file layout you mapped once is recognised next time, and an import history
  lists every import with undo.
- **Quick add from the phone.** Give each phone its own revocable key and add an expense from an iPhone Shortcut
  or an Android automation over the home network.
- **Card texts through Telegram.** Paste a card-charge text message from your bank into the bot and save it; the
  next bank sync merges it with the bank's own row, so it counts once and keeps your category, tags and split.
- **Phone access QR code.**
- **Clean up.** A screen for likely duplicates (merge, not a duplicate, hide), pending charges that never
  settled, vague bank descriptions that should always wait for you, and recurring charges you build by hand.
  Everything can be undone.
- **Goals: what if.** Try another monthly amount or date and see the effect, and see which goals slip when they
  don't all fit what you save.
- **Budget carry-over** is shown on every line of the budget table.
- **Bill reminders** a few days before a recurring charge or obligation, in the bell and in Telegram.
- **Passkey unlock.** With the app lock on, unlock with a fingerprint, face or security key; the passkey itself
  opens the encryption key. A recovery code is shown once when you turn the lock on.
- **Docker network lock (optional).** The app reaches only bank sites, through an allowlist.

### Fixes

- A charge captured from a text could disappear when it matched an older bank row.
- A saved import layout was not reused for Hebrew files.
- Quick add accepts at most 20 adds a minute per device.

## [0.2.1] - 2026-11-22

Security, privacy and install fixes. No database migrations.

### Security

- **Desktop links.** The app compares a link's real origin before opening it inside the window, and hands only web
  and mail links to the system, so a crafted link can neither load another site in the app nor start a program.
- **Signed updates.** Windows installs an update only when the release's checksum list carries a valid signature
  from the release key, so a release published without that key is never installed.
- **Workspaces.** A transaction can only be given a category from its own workspace.
- **Exports.** Text that starts like a spreadsheet formula is neutralised in CSV exports.
- **Restore.** A restored backup no longer keeps the Telegram link or the import-folder path it came with.
- **Open banking** sends its access token over https only.
- **Logs.** An `Authorization: Bearer …` header in an error is now hidden completely (the token itself used to stay).
- **Encryption.** Decryption requires the full 16-byte authentication tag, and a key file readable by others stops
  the server at startup.

### Privacy

- Turning on a cloud AI provider asks for consent and lists exactly what is sent.
- Cloud AI no longer sees the names in bank transfers, only that it is a transfer.
- Exports warn that the file is not encrypted.
- A switch in Settings > Privacy stops the check for new versions.

### Fixes

- Household members can open the notifications and the pivot table.
- The pivot table and the dashboard include the last day of the month for synced transactions.
- The health check answers even when the database cannot be opened.
- Bank sync (the automatic connection) is marked **Beta**; file import and open banking are not.

### Install

- **Docker in one command** on Windows, macOS and Linux: checks that Docker is installed and running, downloads
  the newest release, starts it, and offers to update when a newer one is out (with a backup and automatic rollback).
- The Linux service works from a folder with spaces in its path, and the Windows and macOS service from one with `&`.
- Requires Node 22 or newer when running from source.

## [0.2.0] - 2026-11-21

Everything since 0.1.0 (14 Nov 2026), with 24 database migrations (054–077). Your data is upgraded in
place on first start, and a copy of the database is saved to `data/backups` before any migration runs.

### Highlights

- **A new look.** A calm palette in three themes (light, dark, or follow the device), a side menu that stays put
  while pages change, one top bar with search, a + menu, sync, notifications and settings, and soft motion for every
  open and close. Settings, transactions, budget and analytics were rebuilt around tables and section menus.
- **Money on the table.** One yearly figure for everything the checks found: bank and card fees, overdraft
  interest, foreign-currency fees and exchange-rate markup, small charges that keep coming back, cash sitting idle,
  a possible tax refund, pension and study-fund fees above the market, and overlapping insurance. Each item says
  what to do; marking it done counts it as saved, with undo. On Optimizations and as a Home tile.
- **A full dashboard.** A grid of tiles you can show or hide: balance trend, money on the table, latest
  transactions, cash flow, spending structure, financial-independence progress, watched categories, recurring
  payments, credit utilization and who spent what this month.
- **Every account in one place.** An accounts tree in the sidebar with group totals, an all-accounts screen, a page
  for every account, loan cards, holding cards with buys and sells, and private venture deals.
- **Splitting with people and envelope budgeting.** Mark who owes you part of an expense and settle per person;
  see how much of the month's income every budget already claims.
- **Credit score tracking.** Keep the score from your credit report, follow the trend, and get a yearly reminder
  to ask for the free report.
- **Windows updates itself.** The desktop app downloads a new release, checks it against the published checksum
  and asks to restart (or installs when you close it).
- **Smart without AI.** New transactions are categorized from what the household taught and a built-in dictionary
  of about 200 Israeli merchants; "why spending changed" explains each month merchant by merchant; donations are
  found and their tax credit shown.
- **Correct numbers.** Charges on the 1st of the month land in their month, Max card bills are no longer counted
  twice, installment plans and card forecasts are right, and a balance check flags missing transactions.

### Home and navigation

- The app's frame (side menu, top bar, side rail) stays in place between screens; only the page fades in.
- Dashboard has two views in one split control: Focus (the calm one-page home) and Detailed (the tile grid).
- Month arrows on the dashboard: budget, cash flow, spending structure and the watchlist follow the month.
- Budget, needs attention and goals are tiles in the one grid, packed so no cell is left empty.
- Top bar: search, a + menu (add a transaction, import money from a file, connect a bank, new account or asset;
  N adds a transaction directly), sync, notifications and settings, together at the end of the bar. The phone
  dock's + opens the same menu.
- The dashboard views carry no title on screen (still named for screen readers and the browser tab).
- Notifications (the bell) list what happened: syncs that brought transactions or failed, and goals reached,
  with unread marks and "mark all as read".
- Search is an icon in the top bar that widens in place into the live search (Ctrl K or / too).
- Pip comes alive: it waits while something saves or syncs, nods when it lands and droops when it fails, shows a
  text cursor while you type, looks surprised at news, gets bored when nothing happens, sends a heart when clicked
  and spins its eyes on a double click. Its eyes always follow the pointer (it no longer dozes off), it can be
  squeezed and its antenna pulled, and its head shape is a setting.
- A side rail with Pip and the alerts: Pip is the household's coach, with one alert count on every screen.
- Every page title is the name the side menu uses.
- Dashboard grid with nine tiles plus Money on the table; Customize shows or hides each tile, saved per profile.
- View the dashboard, budget and transactions as one household member, or "shared".
- "Who spent this month" tile per household member.
- Credit utilization tile: card balances against limits you enter once, with an inline editor (Escape or Cancel to close).
- Quick start beside the dashboard: setup tasks that tick themselves from your real data.
- New navigation: Dashboard (Focus and Detailed views), Accounts, Transactions, Planning, Analytics, a distinct icon
  per menu item, and on phones a tab strip per area with the active tab kept in view.
- Focus replaces Simple mode; duplicate screens removed.
- Sidebar: accounts tree with one row per group, a header with the profile menu (accessibility, settings, help,
  lock, sync) and Settings behind the gear.
- Pages use the full screen width (capped at 1920px).
- Search dims the whole screen and no longer swallows clicks.
- Simple mode's menu opens from the corner that holds its button.

### Smart without AI

- Categorizing runs on every sync without AI: merchant memory (which used to run only with AI connected), then a
  dictionary of about 200 unambiguous Israeli merchants and payees (supermarkets, fuel, utilities, municipalities,
  health funds, telecom, streaming, transport). AI, when connected, only sees what is left.
- "Why spending changed" on Overview: this month so far against the same days last month or last year, per
  merchant: price, more or fewer charges, new, gone, or a one-off charge.
- Electricity, water and gas bills (every two months) join the periodic set-aside suggestions.
- Donations are found in the transactions: last tax year's 35% credit (section 46) shows in Money on the table,
  and the credit-points tool fills the amount in.

### Budget

- The budget opens on one line (budget, spent, left, overspent) and a table of groups that open and close; each
  line's budget is edited in place and its bar marks how much of the month has passed. Phones keep the cards.
- Envelope view: "every shekel has a job" – income, what the budgets claim and what's left to assign.
- Period overview side panel: totals, pace against time, recent months against the budget, and what's over.
- Budget by household member.
- The household month can start on salary day; budgets carry over, moves between categories are part of the plan,
  and the recap has a period picker.
- Fixed: the budget line in the side-panel chart and the bars now share one scale.

### Transactions

- The list comes first: one summary line (month, view, income, expenses, net), then the table with every filter
  in its bar; denser rows on desktop.
- Split an expense with people: who owes how much, settle one or "paid it all back" per person, all with undo.
  Shares can't exceed the expense and survive a pending charge being replaced.
- "Who owes me" card on Groups.
- Receipts and invoices attached to a transaction (PDF or photo), carried in backups.
- Templates for entries you add again and again.
- Tag and assign many transactions at once.
- Saved views: keep a set of filters under a name.
- Upcoming charges pinned above the list (late or due in the next 3 days).
- Filter by household member; a Hidden filter for rows kept out of the totals, each restorable.
- Tags and owner in their own columns on wide screens; a row count above the table.
- Foreign-currency charges show their original amount.
- A colored mark for every merchant, drawn locally (no logos fetched).
- Need / want / saving badges on the latest transactions.
- Mark the business part of a transaction; a business report by category and merchant with CSV export.
- Paybacks and refunds are matched to the expense they belong to, lowering its cost instead of counting as income.
- Planned expenses that match themselves to the real charge.
- Optimizations hub: transfer matching, smart categorization, transactions to review and rules on past rows.
- Import from any text (a statement, a receipt, an email), read by your own AI provider.
- Smart sheet import: paste a table, fix cells in place, category suggestions, duplicate detection, undo.

### Accounts, investments and loans

- All-accounts screen with collapsible groups and a page for every account.
- Choose the sidebar's account groups; Account groups and Currencies settings screens.
- Loans screen: what's owed, the monthly cost, progress and end date per loan.
- Investments: a card per holding with value, gain and cost basis; buys and sells per holding.
- A foreign holding's gain is split into price and exchange rate.
- A study fund knows when its money becomes liquid (six years from its opening month).
- Private venture deals with principal, fee, date, status and return.
- Follow your own tickers under Future → Markets.
- Credit score card on Loans.
- Fixed: foreign stocks no longer drop out of net worth when a rate was missing; prices quoted in pence or cents are
  scaled to pounds and rand.

### Planning and analytics

- Analytics is one hub with its own section menu (reports, then tools).
- Pivot table: spending by group and month for 3, 6 or 12 months, with totals, averages and a link from every
  cell to its transactions.
- Net worth history: the line over 6 months, a year or all of it, and what it is made of today.
- Goals show what they need a month against what you actually save.
- Recurring payments: yearly total, count and share of income.
- Trackers: chosen categories over a date range against a limit (three examples in the demo).
- Cash-flow chart, money-flow (Sankey) chart, category donut and spending over time.
- What moved your net worth: saving versus market and value changes.
- Financial-independence variants: lean, today's life, fat and coast.
- A lifetime money model to age 90, and a coach that ranks advice from the month's numbers.
- Balance forecast per bank account.

### Insurance, pension and banking

- Insurance module: policies, documents, real payments matched from the statement, renewals and overlap checks.
- Pension report import from a file your agent sends.
- Open banking over the Israeli XS2A API.
- After every sync the balance change is checked against the transactions; a gap shows on the bank card.
- A bank connected twice shows as two rows, each with its own status, and the failure reason is visible text.

### Telegram

- A summary on Sunday, Tuesday and Thursday mornings (09:00 Israel time).
- After a scheduled sync, a message when a bank starts failing (with the reason) and when it recovers; a bank that
  stays down doesn't repeat the alert.
- Hebrew replies for month, subscriptions, forecast and status.

### Desktop and install

- Windows: the app downloads new releases, verifies them against `SHA256SUMS.txt` and asks to restart, or installs
  when you close it. Mac keeps the update banner until the app is signed.
- The release publishes `SHA256SUMS.txt` for every installer.
- Pip is the app and installer icon; profiles' avatars are Pips that grow.
- The installer file name is pinned so release links stay stable.
- Download-first README, website Mac download that leads with the visitor's operating system.
- Website: a security-first FAQ, privacy and terms pages, a 30-second video, live GitHub stars and downloads,
  a designed share image, and current screenshots throughout.
- A clickable demo on the website (`/demo`, Hebrew and English): the real screens of the demo household, with the
  app's own links clickable. `scripts/capture-demo-tour.mjs` refreshes it from `npm run demo`.

### Safety net and support

- Automatic encrypted backup into a folder you choose (daily or weekly, newest 7 kept): pick one that Google
  Drive, OneDrive, Dropbox or iCloud syncs and your data has an off-computer copy only your passphrase opens.
- A support file (Settings → Data) to attach to a bug report: setup, counts and redacted sync errors, never
  amounts, descriptions, account numbers, names or passwords.
- OFX export next to CSV, for other money apps.

### Settings and appearance

- Settings keep the side menu: /settings lists every section (Personal, Workspace, Help), and each section has
  that list as a card beside it (Back to settings on phones).
- Three themes only: light, dark and follow the device. The see-through look, accent colours and custom colour
  are retired; a saved choice of them opens as light.
- Profile pictures: upload a photo (squared and shrunk in the browser) or keep your initial on a colour.
- Categories as a compact tree: rename and recolour, add a subcategory from a group's menu, move and delete.
- Account groups and accounts use line icons instead of emoji.
- Tags and Payees screens; Language on its own page; Help at the foot of the settings menu.
- Default account for new manual transactions.
- Encrypted backup and restore in one `.pennybak` file (also `npm run backup`).
- A demo household to try every screen without a bank, now with fund fees and overlapping health policies for
  Money on the table to find. Its data lives in the system temp folder, which stops a reload loop in `npm run demo`.

### Fixed – money and data

- Charges dated the 1st of a month (sent by banks as the evening before in UTC) fell out of both months' totals.
  Dates are now stored as the Israeli day; migration 073 rewrites stored rows without re-importing anything.
- With Max connected, the bank's Max bill ("מקס םיט פיננסים", "לםומי קםרד") was counted as spending on top of the
  card's own charges. Migration 075 fixes stored rows.
- Installment plans were counted twice when the first payment differed by an agora (333.34 / 333.33).
- Card forecasts put a subscription on the bill its charge date fell in, not the one it is billed on.
- "Safe to spend" subtracted a card bill the bank had already debited that day.
- A second sync on the same day erased the balance-gap warning.
- Overlapping insurance was priced from another member's or another kind's policy.
- Cash-flow change compared this month so far with all of last month; it now compares the same days.
- A sync that crashed could stay "running" forever; it now closes as failed.
- An unreadable AI key or bank login fails only that part of the sync, not every workspace.
- Two sync runs in the same second could show the older status.
- Ask's subscriptions answer included unconfirmed series.
- Home, suggestions, net-worth snapshots and imports used the host's time zone (wrong in Docker after midnight).
- Only real card companies count as cards in forecasts.
- "Yesterday" in transactions is computed once instead of on every render.

### Fixed – found in QA

- Adding who owes part of an expense with Enter submitted the whole transaction form instead and nothing was saved
  (a form inside a form); the split is now its own field group.
- On phones the Groups page was wider than the screen and shifted sideways.
- Closing the add-transaction form left `?add=1` in the address, so a reload opened it again.
- Switching the language showed a "saved" message in the old language.
- The sidebar said "no accounts yet" while the accounts were still loading.
- Transaction row checkboxes have a 36px tap area; a checklist step reused another element's id.

### Security and privacy

- Turning the app lock off now turns phone access off too and moves the server back to this computer only; the
  launchers open the network only when the lock is on.
- Backups now carry the real encryption key and restore it, so saved bank logins stay readable after a restore;
  older backups still restore. With the lock on, a restore that brings a different key asks you to unlock first.

### Accessibility and language

- Confirmations and setup steps show their text, not only an icon.
- Dropdowns and the inline budget input have accessible names; repeated row buttons name the item they act on.
- Charts respect reduced motion; truncated names are readable; Hebrew month labels and chart tooltips.
- Bank, card and currency names in your language; the last hard-coded English strings moved to the message files.
- English arrows point the right way; the Money Center, tips, home grid and design studio take their text from
  `he.json` / `en.json`.
- Clear error states everywhere: real messages instead of blank screens, silent hangs or raw codes, and loading
  failures say so instead of showing an empty list.

### Performance

- An index for the statement-twin lookup: a first sync of five years of card history inserts in under a second
  instead of over twelve.
- Failed market-data fetches wait 15 minutes before trying again instead of re-waiting their timeout on every page.
- Grouping in recurring detection and asset history no longer copies arrays per row.

### Developers

- A fake bank and card company run through the real sync pipeline for a simulated week (`tests/fake-bank.test.ts`).
- A golden month with hand-worked totals pins the money facts (`tests/golden-month.test.ts`).
- Opt-in performance test with five years of data: `PENNY_PERF=1 npx vitest run tests/perf-large.test.ts`.
- Playwright covers Money on the table, credit score undo, splits, English titles and sideways scroll on 16 pages.
- Dependabot: weekly dependency updates, with the bank scrapers in their own group.
- CI on every pull request, route types generated before the typecheck, issue and PR templates, CONTRIBUTING.
- 23 new migrations (054–076); tests: 955 unit and integration, 20 end-to-end.

## [0.1.0] - 2026-11-14

First public release.

[1.1.0]: https://github.com/Sergey-Bar/Penny/releases/tag/v1.1.0
[0.2.0]: https://github.com/Sergey-Bar/Penny/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Sergey-Bar/Penny/releases/tag/v0.1.0
