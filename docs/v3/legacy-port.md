# Legacy port register

**Status:** live · **Re-baselined:** 2026-12-20 · **Baseline:** 241 files · **Register:** `docs/v3/legacy-port.json` · **Gate:** `npm run check:legacy-port`

The v2.2 SQLite layer (`@/server/db` and its submodules) is the rollback runtime, not a v3
dependency. This register is the one allowlist of source files that may still import it. It is
checked into the tree so every port starts by shrinking a known list instead of a remembered count.

## Rules

1. Every `src/**/*.{ts,tsx}` file that imports `@/server/db...` must be listed under exactly one
   domain. A new import fails the gate until it is ported or deliberately registered.
2. The register may only shrink. `check:legacy-port` requires the current file count to equal
   `baselineFiles`; run the gate with `--write` only after a port removes legacy files, and review
   the diff. Growth is refused.
3. Nothing under `src/app/api/v3/` or `src/app/v3/` may import the legacy layer.
4. A domain marked `ported` must name its v3 surfaces (route, page and package files). Those files
   must exist and must not import the legacy layer.
5. A ported domain keeps its legacy files until the v2.2 rollback release is retired. At that point
   the files are deleted, the register is regenerated, and the baseline drops.
6. The v2.2 runtime is frozen: security and data-safety fixes only, no new features or schema
   changes. Exit criterion: retire it and delete this register after one stable v3 release cycle
   (at least 30 days after 4.0.0 GA with no rollback-to-v2.2 incident and a passing `restore:v3`
   drill) or at 4.1, whichever comes first (ADR 0004).

## Recording a port

1. Ship the domain repository (`withWorkspace`/RLS), the `/api/v3/<domain>` route, the `/v3` surface,
   audit/undo for mutations, and the SQLite-vs-Postgres parity test.
2. Set the domain's `status` to `ported` in `docs/v3/legacy-port.json` and list the route, page and
   package files under `surfaces`.
3. Only when legacy files are actually deleted, run `node scripts/v3/check-legacy-port.mjs --write`
   and commit the smaller baseline with the port. `npm run check:legacy-port` must pass.

## Domain order

The plan ports the domains in this order: Recap (read-first), Planned (first write), Rules,
Categories, Category detail, Settings/Preferences, Setup/Onboarding, Summary/Reports, Reports, Connections,
Import, Documents, Pension/Insurance/Investments, Household, Tax/Rights, AI/MCP.`platform-support` carries the shared auth, backup, diagnostics, jobs and legacy data-layer modules
that are retired with the runtime rather than ported screen by screen.

| Domain                        | Legacy files | Status  |
| ----------------------------- | -----------: | ------- |
| recap                         |            1 | ported  |
| planned                       |           16 | ported  |
| rules                         |            6 | ported  |
| categories                    |            3 | ported  |
| category-detail               |            1 | ported  |
| settings-preferences          |            1 | ported  |
| preferences                   |            1 | ported  |
| payees                        |            2 | ported  |
| currencies                    |            1 | ported  |
| setup-onboarding              |           10 | ported  |
| summary-reports               |           40 | ported  |
| reports                       |            3 | ported  |
| summary-widgets               |            2 | ported  |
| transaction-reads             |            2 | ported  |
| connections                   |           23 | ported  |
| import                        |           27 | ported  |
| documents                     |            4 | ported  |
| pension-insurance-investments |           21 | ported  |
| household                     |           11 | ported  |
| tax-rights                    |            4 | ported  |
| ai-mcp                        |           17 | ported  |
| platform-support              |           48 | pending |
| **Total**                     |      **245** |         |

The register grew from 243 to 245 for two v2.2-only data-safety files added by the phase 1 fix (`src/server/lib/encryption.ts` and `src/server/pip/tools.ts`); they are not v3 imports and retire with the v2.2 runtime. The earlier 179 and 210 counts were stale pre-baseline numbers. The gate re-counts the tree on every
run, so the register, not the prose, is authoritative.

## Ported domains

### Recap

- Repository: `packages/db/src/repositories/recap.ts` (`getRecap`, workspace transaction/RLS,
  read-only so no audit entry is written).
- API: `/api/v3/recap` (`src/app/api/v3/recap/route.ts`), route policy and OpenAPI entry included.
- Surface: `/v3/recap` (`src/app/v3/recap/page.tsx`) for month and year modes, linked from the v3
  navigation.
- Shared engine: `@penny/core/recap` and `@penny/core/period`; the legacy route re-exports the same
  engine and month arithmetic, so the v2.2 and v3 numbers cannot diverge.
- Parity evidence: `tests/v3/recap.test.ts` replays the SQLite fixture through the ETL and compares
  `getRecap` on PostgreSQL with the pure engine fed by the legacy SQLite query, for both month and
  year mode.

### Planned (first write domain)

- Repository: `packages/db/src/repositories/planned.ts` (`getPlannedPayload`, `savePlannedItem`,
  `setPlannedStatus`, `deletePlannedItem`, `linkPlannedItem`, `unlinkPlannedItem`,
  `rejectPlannedCandidate`, `matchPlanned`, `listHouseholdMembers`) inside workspace transactions.
  Every mutation writes one `audit_log` row; link/unlink, status restore and candidate rejection
  provide the inverse path.
- API: `/api/v3/planned` (GET/POST), `/api/v3/planned/[id]` (PATCH/DELETE) and
  `/api/v3/planned/act` (match/link/reject/unlink), all in the route policy and OpenAPI.
- Surface: `/v3/planned` (`src/app/v3/planned/page.tsx` and `src/components/v3/planned-page.tsx`),
  linked from the v3 navigation.
- Shared engine: `@penny/core/planned` (payments, card timing, candidates, spend),
  `@penny/core/providers` (bank vs card) and the legacy `src/lib/planned.ts` re-export; the v2.2
  parser uses the `@penny/db` input type.
- Allowlist shrink: `src/server/lib/planned-input.ts` no longer imports the legacy layer, so the
  register dropped from 244 to 243 files.
- Parity evidence: `tests/v3/planned.test.ts` ETLs a seeded SQLite workspace and compares
  `plannedPayload` with `getPlannedPayload`, then covers create/update/status/delete, link/unlink,
  candidate rejection, automatic matching, audit rows, validation and workspace isolation.

### Rules

- Repository: `packages/db/src/repositories/rules.ts` (`listRules`, `createRule`, `deleteRule`,
  `previewRule`, `applyRuleToPastWithUndo`, `undoRuleApplication`, `listExcludedMerchants`,
  `deleteExcludedMerchant`) inside workspace transactions. Every mutation writes one `audit_log`
  row; a retroactive apply stores a one-day `reconcile_undo` snapshot and is undoable.
- Shared engine: `@penny/core/rules` and `@penny/core/merchant-normalize`; `src/server/rules/*` and
  `src/lib/merchant-normalize.ts` re-export them, so the v2.2 and v3 engines cannot diverge.
- API: `/api/v3/rules`, `/api/v3/rules/[id]`, `/api/v3/rules/preview`, `/api/v3/rules/undo`,
  `/api/v3/excluded-merchants` and `/api/v3/excluded-merchants/[id]`, all in the route policy and
  OpenAPI.
- Surface: `/v3/rules` reuses the shared rules UI in v3 mode and adds the excluded-merchant list.
- Parity evidence: `tests/v3/rules.test.ts` compares the rule list and preview, applies and undoes
  the same past rows on SQLite and PostgreSQL, and checks audit, validation and excluded-merchant
  deletion; `tests/v3-rules-api.test.ts` covers the v3 client.

### Categories

- Repository: `packages/db/src/repositories/categories.ts` (`listCategoriesV3`, `createCategory`,
  `updateCategory`, `deleteCategory`, `setBudgetModesBulk`) inside workspace transactions. Every
  mutation writes one `audit_log` row; delete unassigns transactions and removes budgets and
  merchant mappings exactly like v2.2.
- API: `/api/v3/categories` (GET/POST, with kind/leavesOnly), `/api/v3/categories/[id]`
  (PATCH/DELETE) and `/api/v3/categories/budget-modes` (PUT), all in the route policy and OpenAPI.
- Surface: `/v3/categories` (`src/components/v3/categories-manager.tsx`) creates groups and leaves,
  renames/moves, deletes and toggles budgeted/tracking.
- Shared helper: category colors now live in `@penny/core/category-colors`; the app re-exports.
- Parity evidence: `tests/v3/categories.test.ts` compares list/create/update/delete/budget-mode
  results and audit with the v2.2 queries; `tests/v3-categories-api.test.ts` covers the client.
- The settings/payees/setup flows are tracked as their own domains so the core tree is not blocked
  by them.

### Category detail

- Repository: `packages/db/src/repositories/category-detail.ts` (`getCategoryDetail`) reads the
  category, children, budgets, three-month auto budget average, daily spend, top merchants and the
  first 50 matching transactions inside one workspace transaction (RLS). Parent categories roll up
  child spend, budgets and typicals; the transaction row select and mapping are shared with the
  transaction summary in `packages/db/src/repositories/transaction-row.ts`.
- API: `/api/v3/categories/[id]/detail` (GET, optional `from`/`to` defaulting to the current
  month) is in the route policy and OpenAPI; the v3 client is `getCategoryDetail` in
  `src/lib/api/v3-categories.ts`.
- Parity evidence: `tests/v3/category-detail.test.ts` calls the real v2.2 route and compares the
  rollup parent, own-budget parent, leaf, tracking, allocated and income detail payloads;
  `tests/v3-routes.test.ts` and `tests/v3-categories-api.test.ts` cover the route and client.

### Preferences

- Repository: `packages/db/src/repositories/preferences.ts` (`getPreference`, `setPreference`,
  `preferenceProfile`) reads and writes `synced_preferences` inside a workspace transaction with the
  same optimistic revision lock; a conflict is a 409 and the write is audited as `preference.set`.
- API: `/api/v3/preferences` (GET/PUT) is in the route policy and OpenAPI; the household key is
  shared, other keys bind to `x-profile-id` and fall back to `local`.
- Client: `src/lib/api/v3-preferences.ts`.
- Parity evidence: `tests/v3/preferences.test.ts` compares the legacy and v3 GET/PUT, revision
  conflict, household resolution and oversized-value rejection; `tests/v3-preferences-api.test.ts`
  covers the client.

### Payees

- Repository: `packages/db/src/repositories/payees.ts` (`listPayees`, `createPayee`,
  `addPayeeAlias`, `assignPayee`, `previewPayeeMerge`, `mergePayees`, `backfillPayees`,
  `payeeReport`) inside workspace transactions. Create/alias/assign/merge/backfill write one audit
  row each.
- API: `/api/v3/payees` (GET/POST with backfill/create/alias/assign/merge-preview/merge) is in the
  route policy and OpenAPI; the v3 client is `src/lib/api/v3-payees.ts`.
- Parity evidence: `tests/v3/payees.test.ts` compares list/report/preview, then covers create,
  alias, assign, backfill, merge and audit; `tests/v3-payees-api.test.ts` and the route tests cover
  the client and API.

### Currencies

- Repository: `packages/db/src/repositories/currencies.ts` (`getCurrencyUsage`, `getBaseCurrency`)
  reads transaction/asset currencies and the global base inside a workspace transaction.
- API: `/api/v3/currencies` prices the used currencies from the existing daily-rate fetcher and
  nests them under the selected base; route policy and OpenAPI included. The v3 client is
  `src/lib/api/v3-currencies.ts`.
- Parity evidence: `tests/v3/currencies.test.ts` compares usage and base with v2.2;
  `tests/v3-currencies-api.test.ts` and the route tests cover the client and endpoint.

### Settings

- Repository: `packages/db/src/repositories/settings.ts` (`getAppSettings`, `updateAppSettings`,
  `getProfileName`) reads and writes the global `settings`, per-workspace `workspace_settings`, the
  active profile/workspace display name and the household JSON. Updates run in one transaction and
  write a `settings.update` audit row; field rules mirror v2.2 (1-36 months, 0-14 reminder days,
  1-28 payday, HH:MM, loopback Ollama, 3-letter base currency, en/he language).
- API: `/api/v3/settings` (GET/PUT) is in the route policy and OpenAPI; the language cookie and MCP
  write switch are set here. The v3 client is `src/lib/api/v3-settings.ts`.
- Parity evidence: `tests/v3/settings.test.ts` compares default GET, a full patch, validation and
  audit with v2.2; `tests/v3-settings-api.test.ts` and the route tests cover the client and API.

### Reports (pivot, net-worth drivers, overdraft)

- Repository: `packages/db/src/repositories/reports.ts` (`getPivot`, `getNetWorthReport`,
  `getOverdraft`) reads the PostgreSQL report views and tables inside workspace transactions.
- Shared helpers: `@penny/core/pivot`, `@penny/core/overdraft` and `@penny/core/net-worth-drivers`
  own the pure aggregation, with `src/lib/*` re-exporting them.
- API: `/api/v3/pivot`, `/api/v3/reports/net-worth-drivers` and `/api/v3/overdraft` are in the via
  route policy and OpenAPI; `src/lib/api/v3-reports.ts` is the client.
- Parity evidence: `tests/v3/reports.test.ts` compares pivot, net-worth drivers and overdraft (cost
  and balance) with v2.2 and checks workspace isolation; `tests/v3-reports-api.test.ts` and the
  route tests cover the client and API.

### Summary widgets (wellbeing, tracker spend)

- Repository: `packages/db/src/repositories/wellbeing.ts` reads/records the wellbeing history in
  `workspace_settings` (replacing today's entry, with a `wellbeing.update` audit row), and
  `packages/db/src/repositories/trackers.ts` sums spend by tag/account/payee inside workspace
  transactions.
- Shared helper: the wellbeing scale lives in `@penny/core/wellbeing`; `src/lib/wellbeing.ts`
  re-exports it.
- API: `/api/v3/wellbeing` (GET/POST) and `/api/v3/trackers/spend` (GET) are in the route policy
  and OpenAPI; the v3 clients are `src/lib/api/v3-wellbeing.ts` and `src/lib/api/v3-trackers.ts`.
- Parity evidence: `tests/v3/summary-widgets.test.ts` compares tracker spend per dimension and the
  wellbeing GET/POST with v2.2; `tests/v3-wellbeing-api.test.ts` and the route tests cover the
  clients and API.

### Transaction reads (summary, merchants)

- Repository: `packages/db/src/repositories/transaction-summary.ts` (`getTransactionsSummary`,
  `getMerchantRows`) reads the PostgreSQL income/spend views and the transaction list mapping
  inside workspace transactions, including allocations, tags, credentials and review flags.
- API: `/api/v3/transactions/summary` (GET with from/to and credentialIds) and
  `/api/v3/transactions/merchants` (GET) are in the route policy and OpenAPI; the v3 client is
  `src/lib/api/v3-transaction-summary.ts`.
- Parity evidence: `tests/v3/transaction-summary.test.ts` compares the summary (totals, largest
  rows, top merchants, pending review) and merchant rows with v2.2; `tests/v3-transaction-summary-api.test.ts`
  and the route tests cover the client and API.

## v3 backend hardening status

- V3 route surfaces (`src/app/api/v3/**`, `src/server/v3/**`) import no SQLite module: the
  hygiene gate (`npm run check:backend-hygiene`) keeps a shrink-only baseline that is now empty for
  SQLite imports, stray `pg`/`pg-boss` imports, ad-hoc pools and unrouted v3 route files. The
  SQLite ETL source key is loaded lazily from `src/server/legacy/upgrade-source.ts` by the one-time
  upgrade only.
- All `/api/v3/*` route files run through the shared route kit (`src/server/v3/http/define-route.ts`):
  principal/workspace resolution, route-policy roles, Zod/manual input validation, transaction
  scope, error mapping, no-store headers, sanitized metrics and `Idempotency-Key` handling on
  mutations. The legacy route wrapper was removed; every v3 handler uses `defineRoute`.
- PostgreSQL platform authentication (`packages/db/src/auth/platform.ts`) provides users, scrypt
  sessions, memberships, login lockout, rate limiting and encrypted TOTP two-factor flows. With
  `PENNY_V3=1` the proxy authenticates cookies against PostgreSQL sessions (`src/server/v3/auth/proxy-auth.ts`)
  and enforces the shared member route policy, `/api/access` serves the PostgreSQL bootstrap/login/
  2FA/membership admin API, and the legacy SQLite auth module refuses calls.
- The job queue is pg-boss on the same database with typed definitions, retries/backoff,
  dead-letter, worker-only schedules and heartbeats; the HTTP process never runs the scheduler.
- Metrics are in-process (the v2.2 SQLite connection is never touched by HTTP metrics) and the
  protected v3 metrics route + readiness probe report sanitized counters only.
