# Gap register — v1.0

Status of the remaining work at this release. "Done" means code + a test or a build-verified screen.
No gap is closed by documentation alone.

| Area | Status | Evidence / next step |
|---|---|---|
| Home owner scope, snapshot reuse, trend/health queries | Done | `tests/home-*.test.ts`, `tests/home-cache.test.ts` |
| Home indexes, cache and p95 budget | Done | migrations 096/097-deferred, `qa/perf-baseline.json` |
| External account identity and Wise backfill | Done | migration 098, `tests/external-identity.test.ts` |
| Financy, Moneytor, Shavve, PayPal, IBKR, crypto | Done (beta) | clients + sync + tests |
| Browser-scraper beta badges | Done | `tests/provider-beta.test.ts` |
| Security: rehash, per-IP limit, session devices | Done | migration 103, security tests |
| OFX/QFX, QIF/MS Money, YNAB headers | Done | `tests/import-ofx.test.ts`, `tests/import-qif.test.ts` |
| Budget schedules, Ready to Assign, line goals | Schedule/Ready done; line-goal editing partial | `tests/budget-period-schedule.test.ts`; add goal editor next |
| Payees, merge, lazy backfill | Done | `tests/payees.test.ts` |
| Trash, restore, purge | Done | migration 101, `/trash`, `tests/wave4-migrations.test.ts` |
| Goal shares, progress, pace | Done | migration 102, `tests/goal-accounts.test.ts` |
| FX display and “no rate” | Done | `tests/fx-convert.test.ts` |
| Bank reconciliation | Done (drift + dismiss) | `/reconciliation`, `tests/reconciliation.test.ts` |
| Reports: trends, cash flow, drivers, contributions, projection | Done | report screens + `tests/investment-projection.test.ts`, `tests/sankey.test.ts` |
| Portfolios + price alerts | Done (balances only); broker import pending | migration 104, `tests/price-alerts.test.ts` |
| Dashboard reorder/width, hide/show | Done | `tests/home-board.test.ts` |
| Dashboard date range | Partial (month navigation; no multi-month range) | needs a range aggregate endpoint |
| Pivot percent; saved views | Percent done; saved views pending | `pivot-view.tsx` |
| FIRE real spend/save scenarios | Existing FI uses actual monthly expenses/income | extend scenarios screen if needed |
| Tags cap 20, manager, saved group views | Partial | enforce cap in tag API + UI |
| Transaction location + map | Not done | migration + optional UI |
| Rules payee/note/exclude + dry-run | Dry-run done; extra fields partial | `api/rules/preview` |
| Trackers tag/account/payee/pace | Category trackers done | extend Tracker kind |
| Subscription price history + reminder | Recurring detects price changes | add reminder setting |
| Notification per-channel | Quiet hours done | add channel toggles + delivery |
| PWA offline/install | Offline shell done, cache v3 | install prompt optional |
| Apple Shortcuts / SMS | SMS bot exists | document Shortcuts endpoint |
| Docs/QA | gap-register added; scorecard/ledger current | run full gate |
