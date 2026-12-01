# Gap register - v1.0

Status of the release work. "Done" means code plus a test or a build-verified screen.

| Area | Status | Evidence / next step |
|---|---|---|
| Home scope, snapshot, queries, cache, indexes | Done | `tests/home-*.test.ts`, migration 096, baseline |
| External identity, Wise backfill | Done | migration 098, `tests/external-identity.test.ts` |
| Financy, Moneytor, Shavve, PayPal, IBKR, crypto | Done (beta) | clients/sync/tests |
| Beta badges and provider registry | Done | `tests/provider-beta.test.ts` |
| Rehash, per-IP limit, session devices | Done | migration 103, security tests |
| OFX/QFX, QIF/MS Money, YNAB headers | Done | `tests/import-ofx.test.ts`, `tests/import-qif.test.ts` |
| Budget schedules, Ready to Assign, line goals | Done | `tests/budget-period-schedule.test.ts`, `/budget/goals` |
| Payees, merge, lazy backfill | Done | `tests/payees.test.ts` |
| Trash, restore, purge | Done | migration 101, `/trash` |
| Goal shares, progress, pace | Done | migration 102, `tests/goal-accounts.test.ts`, plan API |
| FX display and -no rate- | Done | `tests/fx-convert.test.ts` |
| Bank reconciliation | Done | `/reconciliation`, `tests/reconciliation.test.ts` |
| Reports: trends, cash flow, drivers, contributions, projection | Done | report pages, `tests/sankey.test.ts`, `tests/investment-projection.test.ts` |
| Portfolios, price alerts (migration 104) | Done (balances); broker import pending | `tests/price-alerts.test.ts` |
| Dashboard hide/show, reorder, width | Done | `tests/home-board.test.ts` |
| Dashboard free date range | Partial: month strip only | range aggregate endpoint |
| Pivot percent + saved views | Done | `pivot-view.tsx` |
| FIRE real spend/save scenarios | Done in existing FI view | `tests/fi.test.ts`, `tests/fire-variants.test.ts` |
| Tags cap 20, manager | Done in transaction edit | `tests/tag-admin.test.ts` |
| Saved group views | Pending | local view presets |
| Transaction location + map | Pending | migration + optional map UI |
| Rules payee/note/exclude | Pending (preview exists) | extend rule engine |
| Trackers tag/account/payee/pace | Pending | extend Tracker dimension |
| Loan payment schedule | Done | `/loans/schedule` |
| Car estimated value | Done | car calculator result |
| Subscription price history | Done in recurring insights | `tests/recurring.test.ts` |
| Subscription reminder | Pending | bill-reminder surface |
| Notification channels | Done: Telegram/digest/desktop | general settings; email needs SMTP |
| PWA offline + install | Done: cache v3, install card | `public/sw.js`, general settings |
| Apple Shortcuts / SMS | SMS bot done; Shortcuts docs pending | add docs |
| Docs/QA and release gates | Updated through this release | run the gate below |
