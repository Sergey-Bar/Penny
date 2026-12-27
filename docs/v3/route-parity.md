# v3/v5 route parity map

**Generated:** 2026-12-27 · **Source:** file walk of `src/app/**/page.tsx` and `src/app/**/route.ts`

## Canonical decision

- Canonical UI is the root route tree. Every `src/app/v3/**` page becomes a permanent redirect to the matching root route.
- `/api/v3/*` is the single API prefix. Legacy `/api/*` routes are ported to `/api/v3/*` then deleted.
- A v3-only screen with no root page is folded into a root route before `/v3` redirects ship.

## Summary

- Pages: 144 (121 root keep, 23 v3-only redirect/port)
- API routes: 403 (167 canonical `/api/v3` keep, 236 legacy to port then delete)
- Navigation hrefs checked: 52

## Pages

| File | URL | Disposition |
| --- | --- | --- |
| `src/app/access/page.tsx` | `/access` | keep (canonical root UI) |
| `src/app/accessibility/page.tsx` | `/accessibility` | keep (canonical root UI) |
| `src/app/accounts/[id]/page.tsx` | `/accounts/[id]` | keep (canonical root UI) |
| `src/app/accounts/page.tsx` | `/accounts` | keep (canonical root UI) |
| `src/app/accounts/portfolios/page.tsx` | `/accounts/portfolios` | keep (canonical root UI) |
| `src/app/ask/page.tsx` | `/ask` | keep (canonical root UI) |
| `src/app/beneficiaries/page.tsx` | `/beneficiaries` | keep (canonical root UI) |
| `src/app/benefits/page.tsx` | `/benefits` | keep (canonical root UI) |
| `src/app/budget/goals/page.tsx` | `/budget/goals` | keep (canonical root UI) |
| `src/app/budget/page.tsx` | `/budget` | keep (canonical root UI) |
| `src/app/business/page.tsx` | `/business` | keep (canonical root UI) |
| `src/app/calculators/[slug]/page.tsx` | `/calculators/[slug]` | keep (canonical root UI) |
| `src/app/calculators/annuity/page.tsx` | `/calculators/annuity` | keep (canonical root UI) |
| `src/app/calculators/bank-fees/page.tsx` | `/calculators/bank-fees` | keep (canonical root UI) |
| `src/app/calculators/clearing-house/page.tsx` | `/calculators/clearing-house` | keep (canonical root UI) |
| `src/app/calculators/credit-points/page.tsx` | `/calculators/credit-points` | keep (canonical root UI) |
| `src/app/calculators/debt/page.tsx` | `/calculators/debt` | keep (canonical root UI) |
| `src/app/calculators/deposits/page.tsx` | `/calculators/deposits` | keep (canonical root UI) |
| `src/app/calculators/growth/page.tsx` | `/calculators/growth` | keep (canonical root UI) |
| `src/app/calculators/lossOffset/page.tsx` | `/calculators/lossOffset` | keep (canonical root UI) |
| `src/app/calculators/lost-money/page.tsx` | `/calculators/lost-money` | keep (canonical root UI) |
| `src/app/calculators/mortgage/page.tsx` | `/calculators/mortgage` | keep (canonical root UI) |
| `src/app/calculators/page.tsx` | `/calculators` | keep (canonical root UI) |
| `src/app/calculators/renovation/page.tsx` | `/calculators/renovation` | keep (canonical root UI) |
| `src/app/calculators/reserve/page.tsx` | `/calculators/reserve` | keep (canonical root UI) |
| `src/app/calculators/rights/page.tsx` | `/calculators/rights` | keep (canonical root UI) |
| `src/app/calculators/severance/page.tsx` | `/calculators/severance` | keep (canonical root UI) |
| `src/app/calculators/track/page.tsx` | `/calculators/track` | keep (canonical root UI) |
| `src/app/calendar/page.tsx` | `/calendar` | keep (canonical root UI) |
| `src/app/car/page.tsx` | `/car` | keep (canonical root UI) |
| `src/app/connections/page.tsx` | `/connections` | keep (canonical root UI) |
| `src/app/control/page.tsx` | `/control` | keep (canonical root UI) |
| `src/app/control/tower/page.tsx` | `/control/tower` | keep (canonical root UI) |
| `src/app/debt/page.tsx` | `/debt` | keep (canonical root UI) |
| `src/app/discounted-home/page.tsx` | `/discounted-home` | keep (canonical root UI) |
| `src/app/fi/page.tsx` | `/fi` | keep (canonical root UI) |
| `src/app/fi/planning/page.tsx` | `/fi/planning` | keep (canonical root UI) |
| `src/app/focus/page.tsx` | `/focus` | keep (canonical root UI) |
| `src/app/groups/page.tsx` | `/groups` | keep (canonical root UI) |
| `src/app/help/page.tsx` | `/help` | keep (canonical root UI) |
| `src/app/household/page.tsx` | `/household` | keep (canonical root UI) |
| `src/app/household/roommates/page.tsx` | `/household/roommates` | keep (canonical root UI) |
| `src/app/housing/page.tsx` | `/housing` | keep (canonical root UI) |
| `src/app/inbox/page.tsx` | `/inbox` | keep (canonical root UI) |
| `src/app/insights/page.tsx` | `/insights` | keep (canonical root UI) |
| `src/app/insurance/page.tsx` | `/insurance` | keep (canonical root UI) |
| `src/app/investments/page.tsx` | `/investments` | keep (canonical root UI) |
| `src/app/journal/page.tsx` | `/journal` | keep (canonical root UI) |
| `src/app/journey/page.tsx` | `/journey` | keep (canonical root UI) |
| `src/app/learn/[slug]/page.tsx` | `/learn/[slug]` | keep (canonical root UI) |
| `src/app/learn/page.tsx` | `/learn` | keep (canonical root UI) |
| `src/app/life/page.tsx` | `/life` | keep (canonical root UI) |
| `src/app/loans/page.tsx` | `/loans` | keep (canonical root UI) |
| `src/app/loans/schedule/page.tsx` | `/loans/schedule` | keep (canonical root UI) |
| `src/app/lock/page.tsx` | `/lock` | keep (canonical root UI) |
| `src/app/markets/page.tsx` | `/markets` | keep (canonical root UI) |
| `src/app/more/page.tsx` | `/more` | keep (canonical root UI) |
| `src/app/net-worth/page.tsx` | `/net-worth` | keep (canonical root UI) |
| `src/app/optimizations/page.tsx` | `/optimizations` | keep (canonical root UI) |
| `src/app/overview/page.tsx` | `/overview` | keep (canonical root UI) |
| `src/app/page.tsx` | `/` | keep (canonical root UI) |
| `src/app/payslip/page.tsx` | `/payslip` | keep (canonical root UI) |
| `src/app/pension/compare/page.tsx` | `/pension/compare` | keep (canonical root UI) |
| `src/app/pension/page.tsx` | `/pension` | keep (canonical root UI) |
| `src/app/pivot/page.tsx` | `/pivot` | keep (canonical root UI) |
| `src/app/planned/page.tsx` | `/planned` | keep (canonical root UI) |
| `src/app/profiles/page.tsx` | `/profiles` | keep (canonical root UI) |
| `src/app/recap/page.tsx` | `/recap` | keep (canonical root UI) |
| `src/app/reconciliation/page.tsx` | `/reconciliation` | keep (canonical root UI) |
| `src/app/recurring/page.tsx` | `/recurring` | keep (canonical root UI) |
| `src/app/reports/cash-flow/page.tsx` | `/reports/cash-flow` | keep (canonical root UI) |
| `src/app/reports/contributions/page.tsx` | `/reports/contributions` | keep (canonical root UI) |
| `src/app/reports/investment-projection/page.tsx` | `/reports/investment-projection` | keep (canonical root UI) |
| `src/app/reports/net-worth-drivers/page.tsx` | `/reports/net-worth-drivers` | keep (canonical root UI) |
| `src/app/reports/pack/page.tsx` | `/reports/pack` | keep (canonical root UI) |
| `src/app/reports/page.tsx` | `/reports` | keep (canonical root UI) |
| `src/app/reports/trends/page.tsx` | `/reports/trends` | keep (canonical root UI) |
| `src/app/reviews/page.tsx` | `/reviews` | keep (canonical root UI) |
| `src/app/rights/page.tsx` | `/rights` | keep (canonical root UI) |
| `src/app/rules/page.tsx` | `/rules` | keep (canonical root UI) |
| `src/app/settings/accessibility/page.tsx` | `/settings/accessibility` | keep (canonical root UI) |
| `src/app/settings/account-groups/page.tsx` | `/settings/account-groups` | keep (canonical root UI) |
| `src/app/settings/aggregators/page.tsx` | `/settings/aggregators` | keep (canonical root UI) |
| `src/app/settings/ai/page.tsx` | `/settings/ai` | keep (canonical root UI) |
| `src/app/settings/appearance/page.tsx` | `/settings/appearance` | keep (canonical root UI) |
| `src/app/settings/bank/page.tsx` | `/settings/bank` | keep (canonical root UI) |
| `src/app/settings/categories/page.tsx` | `/settings/categories` | keep (canonical root UI) |
| `src/app/settings/connections/page.tsx` | `/settings/connections` | keep (canonical root UI) |
| `src/app/settings/currencies/page.tsx` | `/settings/currencies` | keep (canonical root UI) |
| `src/app/settings/data/page.tsx` | `/settings/data` | keep (canonical root UI) |
| `src/app/settings/devices/page.tsx` | `/settings/devices` | keep (canonical root UI) |
| `src/app/settings/general/page.tsx` | `/settings/general` | keep (canonical root UI) |
| `src/app/settings/household/page.tsx` | `/settings/household` | keep (canonical root UI) |
| `src/app/settings/language/page.tsx` | `/settings/language` | keep (canonical root UI) |
| `src/app/settings/legacy/page.tsx` | `/settings/legacy` | keep (canonical root UI) |
| `src/app/settings/notifications/page.tsx` | `/settings/notifications` | keep (canonical root UI) |
| `src/app/settings/page.tsx` | `/settings` | keep (canonical root UI) |
| `src/app/settings/payees/page.tsx` | `/settings/payees` | keep (canonical root UI) |
| `src/app/settings/pip/page.tsx` | `/settings/pip` | keep (canonical root UI) |
| `src/app/settings/privacy/page.tsx` | `/settings/privacy` | keep (canonical root UI) |
| `src/app/settings/releases/page.tsx` | `/settings/releases` | keep (canonical root UI) |
| `src/app/settings/remote/page.tsx` | `/settings/remote` | keep (canonical root UI) |
| `src/app/settings/rules/page.tsx` | `/settings/rules` | keep (canonical root UI) |
| `src/app/settings/sync-logs/page.tsx` | `/settings/sync-logs` | keep (canonical root UI) |
| `src/app/settings/tags/page.tsx` | `/settings/tags` | keep (canonical root UI) |
| `src/app/settings/telegram/page.tsx` | `/settings/telegram` | keep (canonical root UI) |
| `src/app/setup/page.tsx` | `/setup` | keep (canonical root UI) |
| `src/app/share/page.tsx` | `/share` | keep (canonical root UI) |
| `src/app/status/page.tsx` | `/status` | keep (canonical root UI) |
| `src/app/subscriptions/page.tsx` | `/subscriptions` | keep (canonical root UI) |
| `src/app/tax/page.tsx` | `/tax` | keep (canonical root UI) |
| `src/app/tips/page.tsx` | `/tips` | keep (canonical root UI) |
| `src/app/today/page.tsx` | `/today` | keep (canonical root UI) |
| `src/app/trackers/page.tsx` | `/trackers` | keep (canonical root UI) |
| `src/app/transactions/page.tsx` | `/transactions` | keep (canonical root UI) |
| `src/app/trash/page.tsx` | `/trash` | keep (canonical root UI) |
| `src/app/trust/page.tsx` | `/trust` | keep (canonical root UI) |
| `src/app/vault/page.tsx` | `/vault` | keep (canonical root UI) |
| `src/app/ventures/page.tsx` | `/ventures` | keep (canonical root UI) |
| `src/app/welcome/page.tsx` | `/welcome` | keep (canonical root UI) |
| `src/app/wellbeing/page.tsx` | `/wellbeing` | keep (canonical root UI) |
| `src/app/v3/audit/page.tsx` | `/v3/audit` | redirect to `/audit` (fold into root route first) |
| `src/app/v3/business/page.tsx` | `/v3/business` | redirect to `/business` (root exists) |
| `src/app/v3/categories/page.tsx` | `/v3/categories` | redirect to `/categories` (fold into root route first) |
| `src/app/v3/data/page.tsx` | `/v3/data` | redirect to `/data` (fold into root route first) |
| `src/app/v3/household/legacy/page.tsx` | `/v3/household/legacy` | redirect to `/household/legacy` (fold into root route first) |
| `src/app/v3/household/page.tsx` | `/v3/household` | redirect to `/household` (root exists) |
| `src/app/v3/import/page.tsx` | `/v3/import` | redirect to `/import` (fold into root route first) |
| `src/app/v3/money/page.tsx` | `/v3/money` | redirect to `/money` (fold into root route first) |
| `src/app/v3/obligations/page.tsx` | `/v3/obligations` | redirect to `/obligations` (fold into root route first) |
| `src/app/v3/page.tsx` | `/v3/` | redirect to `/` (root exists) |
| `src/app/v3/pair/page.tsx` | `/v3/pair` | redirect to `/pair` (fold into root route first) |
| `src/app/v3/pip/page.tsx` | `/v3/pip` | redirect to `/pip` (fold into root route first) |
| `src/app/v3/plan/page.tsx` | `/v3/plan` | redirect to `/plan` (fold into root route first) |
| `src/app/v3/planned/page.tsx` | `/v3/planned` | redirect to `/planned` (root exists) |
| `src/app/v3/planning/page.tsx` | `/v3/planning` | redirect to `/planning` (fold into root route first) |
| `src/app/v3/recap/page.tsx` | `/v3/recap` | redirect to `/recap` (root exists) |
| `src/app/v3/rules/page.tsx` | `/v3/rules` | redirect to `/rules` (root exists) |
| `src/app/v3/settings/page.tsx` | `/v3/settings` | redirect to `/settings` (root exists) |
| `src/app/v3/settings/shared-config/page.tsx` | `/v3/settings/shared-config` | redirect to `/settings/shared-config` (fold into root route first) |
| `src/app/v3/setup/page.tsx` | `/v3/setup` | redirect to `/setup` (root exists) |
| `src/app/v3/sync/page.tsx` | `/v3/sync` | redirect to `/sync` (fold into root route first) |
| `src/app/v3/tax/page.tsx` | `/v3/tax` | redirect to `/tax` (root exists) |
| `src/app/v3/wealth/page.tsx` | `/v3/wealth` | redirect to `/wealth` (fold into root route first) |

## API routes

| File | URL | Disposition |
| --- | --- | --- |
| `src/app/api/v3/accounts/route.ts` | `/api/v3/accounts` | keep (canonical API prefix) |
| `src/app/api/v3/alerts/route.ts` | `/api/v3/alerts` | keep (canonical API prefix) |
| `src/app/api/v3/assets/route.ts` | `/api/v3/assets` | keep (canonical API prefix) |
| `src/app/api/v3/audit/route.ts` | `/api/v3/audit` | keep (canonical API prefix) |
| `src/app/api/v3/backup/restore/route.ts` | `/api/v3/backup/restore` | keep (canonical API prefix) |
| `src/app/api/v3/backup/route.ts` | `/api/v3/backup` | keep (canonical API prefix) |
| `src/app/api/v3/business/export/route.ts` | `/api/v3/business/export` | keep (canonical API prefix) |
| `src/app/api/v3/business/profile/route.ts` | `/api/v3/business/profile` | keep (canonical API prefix) |
| `src/app/api/v3/business/route.ts` | `/api/v3/business` | keep (canonical API prefix) |
| `src/app/api/v3/business/vat/route.ts` | `/api/v3/business/vat` | keep (canonical API prefix) |
| `src/app/api/v3/categories/[id]/detail/route.ts` | `/api/v3/categories/[id]/detail` | keep (canonical API prefix) |
| `src/app/api/v3/categories/[id]/route.ts` | `/api/v3/categories/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/categories/budget-modes/route.ts` | `/api/v3/categories/budget-modes` | keep (canonical API prefix) |
| `src/app/api/v3/categories/route.ts` | `/api/v3/categories` | keep (canonical API prefix) |
| `src/app/api/v3/companion/challenges/route.ts` | `/api/v3/companion/challenges` | keep (canonical API prefix) |
| `src/app/api/v3/companion/pair/route.ts` | `/api/v3/companion/pair` | keep (canonical API prefix) |
| `src/app/api/v3/companion/snapshot/route.ts` | `/api/v3/companion/snapshot` | keep (canonical API prefix) |
| `src/app/api/v3/companion/token/route.ts` | `/api/v3/companion/token` | keep (canonical API prefix) |
| `src/app/api/v3/credit-scores/[id]/route.ts` | `/api/v3/credit-scores/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/credit-scores/route.ts` | `/api/v3/credit-scores` | keep (canonical API prefix) |
| `src/app/api/v3/currencies/route.ts` | `/api/v3/currencies` | keep (canonical API prefix) |
| `src/app/api/v3/data/export/jobs/[id]/download/route.ts` | `/api/v3/data/export/jobs/[id]/download` | keep (canonical API prefix) |
| `src/app/api/v3/data/export/jobs/[id]/route.ts` | `/api/v3/data/export/jobs/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/data/export/jobs/route.ts` | `/api/v3/data/export/jobs` | keep (canonical API prefix) |
| `src/app/api/v3/data/export/preview/route.ts` | `/api/v3/data/export/preview` | keep (canonical API prefix) |
| `src/app/api/v3/data/export/route.ts` | `/api/v3/data/export` | keep (canonical API prefix) |
| `src/app/api/v3/data/transactions/route.ts` | `/api/v3/data/transactions` | keep (canonical API prefix) |
| `src/app/api/v3/data/wipe/route.ts` | `/api/v3/data/wipe` | keep (canonical API prefix) |
| `src/app/api/v3/devices/[id]/route.ts` | `/api/v3/devices/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/devices/route.ts` | `/api/v3/devices` | keep (canonical API prefix) |
| `src/app/api/v3/diagnostics/route.ts` | `/api/v3/diagnostics` | keep (canonical API prefix) |
| `src/app/api/v3/documents/[id]/apply/route.ts` | `/api/v3/documents/[id]/apply` | keep (canonical API prefix) |
| `src/app/api/v3/documents/[id]/match/route.ts` | `/api/v3/documents/[id]/match` | keep (canonical API prefix) |
| `src/app/api/v3/documents/status/route.ts` | `/api/v3/documents/status` | keep (canonical API prefix) |
| `src/app/api/v3/excluded-merchants/[id]/route.ts` | `/api/v3/excluded-merchants/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/excluded-merchants/route.ts` | `/api/v3/excluded-merchants` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/applications/[id]/route.ts` | `/api/v3/finance360/applications/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/applications/route.ts` | `/api/v3/finance360/applications` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/claims/route.ts` | `/api/v3/finance360/claims` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/connections/[id]/preview/route.ts` | `/api/v3/finance360/connections/[id]/preview` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/connections/[id]/route.ts` | `/api/v3/finance360/connections/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/connections/[id]/sync/route.ts` | `/api/v3/finance360/connections/[id]/sync` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/connections/route.ts` | `/api/v3/finance360/connections` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/engine-preferences/route.ts` | `/api/v3/finance360/engine-preferences` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/exports/route.ts` | `/api/v3/finance360/exports` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/facts/route.ts` | `/api/v3/finance360/facts` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/insurance/[policyId]/terms/route.ts` | `/api/v3/finance360/insurance/[policyId]/terms` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/insurance/route.ts` | `/api/v3/finance360/insurance` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/members/[id]/route.ts` | `/api/v3/finance360/members/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/members/route.ts` | `/api/v3/finance360/members` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/pension/compare/route.ts` | `/api/v3/finance360/pension/compare` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/pension/fee-impact/route.ts` | `/api/v3/finance360/pension/fee-impact` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/pension/fit/route.ts` | `/api/v3/finance360/pension/fit` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/recommendations/[id]/route.ts` | `/api/v3/finance360/recommendations/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/recommendations/route.ts` | `/api/v3/finance360/recommendations` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/review/route.ts` | `/api/v3/finance360/review` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/rights/[id]/route.ts` | `/api/v3/finance360/rights/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/rights/route.ts` | `/api/v3/finance360/rights` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/source-bindings/route.ts` | `/api/v3/finance360/source-bindings` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/sync-conflicts/route.ts` | `/api/v3/finance360/sync-conflicts` | keep (canonical API prefix) |
| `src/app/api/v3/finance360/visibility/route.ts` | `/api/v3/finance360/visibility` | keep (canonical API prefix) |
| `src/app/api/v3/goals/route.ts` | `/api/v3/goals` | keep (canonical API prefix) |
| `src/app/api/v3/health/ready/route.ts` | `/api/v3/health/ready` | keep (canonical API prefix) |
| `src/app/api/v3/health/route.ts` | `/api/v3/health` | keep (canonical API prefix) |
| `src/app/api/v3/household/care-costs/[id]/route.ts` | `/api/v3/household/care-costs/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/household/care-costs/route.ts` | `/api/v3/household/care-costs` | keep (canonical API prefix) |
| `src/app/api/v3/household/child-support/[id]/payments/route.ts` | `/api/v3/household/child-support/[id]/payments` | keep (canonical API prefix) |
| `src/app/api/v3/household/child-support/[id]/route.ts` | `/api/v3/household/child-support/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/household/child-support/route.ts` | `/api/v3/household/child-support` | keep (canonical API prefix) |
| `src/app/api/v3/household/external-payments/[id]/route.ts` | `/api/v3/household/external-payments/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/household/external-payments/route.ts` | `/api/v3/household/external-payments` | keep (canonical API prefix) |
| `src/app/api/v3/household/roommates/route.ts` | `/api/v3/household/roommates` | keep (canonical API prefix) |
| `src/app/api/v3/household/route.ts` | `/api/v3/household` | keep (canonical API prefix) |
| `src/app/api/v3/household/shares/route.ts` | `/api/v3/household/shares` | keep (canonical API prefix) |
| `src/app/api/v3/household/snapshots/route.ts` | `/api/v3/household/snapshots` | keep (canonical API prefix) |
| `src/app/api/v3/import/accounts/route.ts` | `/api/v3/import/accounts` | keep (canonical API prefix) |
| `src/app/api/v3/import/batch/[id]/route.ts` | `/api/v3/import/batch/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/import/batches/route.ts` | `/api/v3/import/batches` | keep (canonical API prefix) |
| `src/app/api/v3/import/pending/[id]/route.ts` | `/api/v3/import/pending/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/import/pending/route.ts` | `/api/v3/import/pending` | keep (canonical API prefix) |
| `src/app/api/v3/import/profiles/route.ts` | `/api/v3/import/profiles` | keep (canonical API prefix) |
| `src/app/api/v3/inbox/[id]/route.ts` | `/api/v3/inbox/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/inbox/route.ts` | `/api/v3/inbox` | keep (canonical API prefix) |
| `src/app/api/v3/insurance/route.ts` | `/api/v3/insurance` | keep (canonical API prefix) |
| `src/app/api/v3/legacy/route.ts` | `/api/v3/legacy` | keep (canonical API prefix) |
| `src/app/api/v3/life/route.ts` | `/api/v3/life` | keep (canonical API prefix) |
| `src/app/api/v3/managed/[id]/report/route.ts` | `/api/v3/managed/[id]/report` | keep (canonical API prefix) |
| `src/app/api/v3/managed/[id]/route.ts` | `/api/v3/managed/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/managed/route.ts` | `/api/v3/managed` | keep (canonical API prefix) |
| `src/app/api/v3/markets/watchlist/route.ts` | `/api/v3/markets/watchlist` | keep (canonical API prefix) |
| `src/app/api/v3/mcp/drafts/[id]/route.ts` | `/api/v3/mcp/drafts/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/mcp/drafts/route.ts` | `/api/v3/mcp/drafts` | keep (canonical API prefix) |
| `src/app/api/v3/metrics/route.ts` | `/api/v3/metrics` | keep (canonical API prefix) |
| `src/app/api/v3/obligations/route.ts` | `/api/v3/obligations` | keep (canonical API prefix) |
| `src/app/api/v3/overdraft/route.ts` | `/api/v3/overdraft` | keep (canonical API prefix) |
| `src/app/api/v3/payees/route.ts` | `/api/v3/payees` | keep (canonical API prefix) |
| `src/app/api/v3/person-loans/route.ts` | `/api/v3/person-loans` | keep (canonical API prefix) |
| `src/app/api/v3/pip/memory/route.ts` | `/api/v3/pip/memory` | keep (canonical API prefix) |
| `src/app/api/v3/pip/route.ts` | `/api/v3/pip` | keep (canonical API prefix) |
| `src/app/api/v3/pip/status/route.ts` | `/api/v3/pip/status` | keep (canonical API prefix) |
| `src/app/api/v3/pip/threads/[id]/feedback/route.ts` | `/api/v3/pip/threads/[id]/feedback` | keep (canonical API prefix) |
| `src/app/api/v3/pip/threads/[id]/messages/route.ts` | `/api/v3/pip/threads/[id]/messages` | keep (canonical API prefix) |
| `src/app/api/v3/pip/threads/[id]/route.ts` | `/api/v3/pip/threads/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/pip/threads/route.ts` | `/api/v3/pip/threads` | keep (canonical API prefix) |
| `src/app/api/v3/pivot/route.ts` | `/api/v3/pivot` | keep (canonical API prefix) |
| `src/app/api/v3/plan/budget/route.ts` | `/api/v3/plan/budget` | keep (canonical API prefix) |
| `src/app/api/v3/plan/route.ts` | `/api/v3/plan` | keep (canonical API prefix) |
| `src/app/api/v3/planned/[id]/route.ts` | `/api/v3/planned/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/planned/act/route.ts` | `/api/v3/planned/act` | keep (canonical API prefix) |
| `src/app/api/v3/planned/route.ts` | `/api/v3/planned` | keep (canonical API prefix) |
| `src/app/api/v3/planning/inputs/route.ts` | `/api/v3/planning/inputs` | keep (canonical API prefix) |
| `src/app/api/v3/planning/overrides/route.ts` | `/api/v3/planning/overrides` | keep (canonical API prefix) |
| `src/app/api/v3/preferences/route.ts` | `/api/v3/preferences` | keep (canonical API prefix) |
| `src/app/api/v3/profiles/[id]/route.ts` | `/api/v3/profiles/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/profiles/route.ts` | `/api/v3/profiles` | keep (canonical API prefix) |
| `src/app/api/v3/push/config/route.ts` | `/api/v3/push/config` | keep (canonical API prefix) |
| `src/app/api/v3/push/subscribe/route.ts` | `/api/v3/push/subscribe` | keep (canonical API prefix) |
| `src/app/api/v3/push/test/route.ts` | `/api/v3/push/test` | keep (canonical API prefix) |
| `src/app/api/v3/recap/route.ts` | `/api/v3/recap` | keep (canonical API prefix) |
| `src/app/api/v3/receipts/[id]/route.ts` | `/api/v3/receipts/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/reports/net-worth-drivers/route.ts` | `/api/v3/reports/net-worth-drivers` | keep (canonical API prefix) |
| `src/app/api/v3/rules/[id]/route.ts` | `/api/v3/rules/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/rules/preview/route.ts` | `/api/v3/rules/preview` | keep (canonical API prefix) |
| `src/app/api/v3/rules/route.ts` | `/api/v3/rules` | keep (canonical API prefix) |
| `src/app/api/v3/rules/undo/route.ts` | `/api/v3/rules/undo` | keep (canonical API prefix) |
| `src/app/api/v3/settings/route.ts` | `/api/v3/settings` | keep (canonical API prefix) |
| `src/app/api/v3/setup/ai/route.ts` | `/api/v3/setup/ai` | keep (canonical API prefix) |
| `src/app/api/v3/setup/bank/route.ts` | `/api/v3/setup/bank` | keep (canonical API prefix) |
| `src/app/api/v3/setup/bank/test/route.ts` | `/api/v3/setup/bank/test` | keep (canonical API prefix) |
| `src/app/api/v3/setup/onboarding/route.ts` | `/api/v3/setup/onboarding` | keep (canonical API prefix) |
| `src/app/api/v3/setup/recommended/route.ts` | `/api/v3/setup/recommended` | keep (canonical API prefix) |
| `src/app/api/v3/setup/status/route.ts` | `/api/v3/setup/status` | keep (canonical API prefix) |
| `src/app/api/v3/shared-config/apply/route.ts` | `/api/v3/shared-config/apply` | keep (canonical API prefix) |
| `src/app/api/v3/shared-config/preview/route.ts` | `/api/v3/shared-config/preview` | keep (canonical API prefix) |
| `src/app/api/v3/shared-config/route.ts` | `/api/v3/shared-config` | keep (canonical API prefix) |
| `src/app/api/v3/shares/route.ts` | `/api/v3/shares` | keep (canonical API prefix) |
| `src/app/api/v3/sync/conflicts/[id]/resolve/route.ts` | `/api/v3/sync/conflicts/[id]/resolve` | keep (canonical API prefix) |
| `src/app/api/v3/sync/conflicts/route.ts` | `/api/v3/sync/conflicts` | keep (canonical API prefix) |
| `src/app/api/v3/tax/dividends/route.ts` | `/api/v3/tax/dividends` | keep (canonical API prefix) |
| `src/app/api/v3/tax/lots/route.ts` | `/api/v3/tax/lots` | keep (canonical API prefix) |
| `src/app/api/v3/tax/sales/route.ts` | `/api/v3/tax/sales` | keep (canonical API prefix) |
| `src/app/api/v3/tax/summary/route.ts` | `/api/v3/tax/summary` | keep (canonical API prefix) |
| `src/app/api/v3/today/route.ts` | `/api/v3/today` | keep (canonical API prefix) |
| `src/app/api/v3/trackers/spend/route.ts` | `/api/v3/trackers/spend` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/[id]/approve/route.ts` | `/api/v3/transactions/[id]/approve` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/[id]/category/route.ts` | `/api/v3/transactions/[id]/category` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/[id]/exclude/route.ts` | `/api/v3/transactions/[id]/exclude` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/[id]/receipts/route.ts` | `/api/v3/transactions/[id]/receipts` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/[id]/route.ts` | `/api/v3/transactions/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/cash/route.ts` | `/api/v3/transactions/cash` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/edit/route.ts` | `/api/v3/transactions/edit` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/kids/route.ts` | `/api/v3/transactions/kids` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/manual/route.ts` | `/api/v3/transactions/manual` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/merchants/route.ts` | `/api/v3/transactions/merchants` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/owners/route.ts` | `/api/v3/transactions/owners` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/route.ts` | `/api/v3/transactions` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/summary/route.ts` | `/api/v3/transactions/summary` | keep (canonical API prefix) |
| `src/app/api/v3/transactions/tags/route.ts` | `/api/v3/transactions/tags` | keep (canonical API prefix) |
| `src/app/api/v3/trash/route.ts` | `/api/v3/trash` | keep (canonical API prefix) |
| `src/app/api/v3/update/route.ts` | `/api/v3/update` | keep (canonical API prefix) |
| `src/app/api/v3/usage/route.ts` | `/api/v3/usage` | keep (canonical API prefix) |
| `src/app/api/v3/vault/documents/route.ts` | `/api/v3/vault/documents` | keep (canonical API prefix) |
| `src/app/api/v3/wealth/route.ts` | `/api/v3/wealth` | keep (canonical API prefix) |
| `src/app/api/v3/wellbeing/route.ts` | `/api/v3/wellbeing` | keep (canonical API prefix) |
| `src/app/api/v3/workspaces/[id]/route.ts` | `/api/v3/workspaces/[id]` | keep (canonical API prefix) |
| `src/app/api/v3/workspaces/route.ts` | `/api/v3/workspaces` | keep (canonical API prefix) |
| `src/app/api/v3/workspaces/split/route.ts` | `/api/v3/workspaces/split` | keep (canonical API prefix) |
| `src/app/api/access/route.ts` | `/api/access` | port to `/api/v3/access` then delete |
| `src/app/api/access/sessions/route.ts` | `/api/access/sessions` | port to `/api/v3/access/sessions` then delete |
| `src/app/api/accounts/[id]/route.ts` | `/api/accounts/[id]` | port to `/api/v3/accounts/[id]` then delete |
| `src/app/api/activity/route.ts` | `/api/activity` | port to `/api/v3/activity` then delete |
| `src/app/api/aggregators/route.ts` | `/api/aggregators` | port to `/api/v3/aggregators` then delete |
| `src/app/api/ai/agents/route.ts` | `/api/ai/agents` | port to `/api/v3/ai/agents` then delete |
| `src/app/api/ai/ollama/models/route.ts` | `/api/ai/ollama/models` | port to `/api/v3/ai/ollama/models` then delete |
| `src/app/api/ai/ollama/pull/route.ts` | `/api/ai/ollama/pull` | port to `/api/v3/ai/ollama/pull` then delete |
| `src/app/api/alerts/route.ts` | `/api/alerts` | port to `/api/v3/alerts` then delete |
| `src/app/api/ask/route.ts` | `/api/ask` | port to `/api/v3/ask` then delete |
| `src/app/api/assets/[id]/route.ts` | `/api/assets/[id]` | port to `/api/v3/assets/[id]` then delete |
| `src/app/api/assets/[id]/trades/route.ts` | `/api/assets/[id]/trades` | port to `/api/v3/assets/[id]/trades` then delete |
| `src/app/api/assets/history/route.ts` | `/api/assets/history` | port to `/api/v3/assets/history` then delete |
| `src/app/api/assets/route.ts` | `/api/assets` | port to `/api/v3/assets` then delete |
| `src/app/api/assets/trades/[tradeId]/route.ts` | `/api/assets/trades/[tradeId]` | port to `/api/v3/assets/trades/[tradeId]` then delete |
| `src/app/api/backup/auto/route.ts` | `/api/backup/auto` | port to `/api/v3/backup/auto` then delete |
| `src/app/api/backup/restore/route.ts` | `/api/backup/restore` | port to `/api/v3/backup/restore` then delete |
| `src/app/api/backup/route.ts` | `/api/backup` | port to `/api/v3/backup` then delete |
| `src/app/api/balance-forecast/route.ts` | `/api/balance-forecast` | port to `/api/v3/balance-forecast` then delete |
| `src/app/api/budgets/members/route.ts` | `/api/budgets/members` | port to `/api/v3/budgets/members` then delete |
| `src/app/api/budgets/moves/route.ts` | `/api/budgets/moves` | port to `/api/v3/budgets/moves` then delete |
| `src/app/api/budgets/period/route.ts` | `/api/budgets/period` | port to `/api/v3/budgets/period` then delete |
| `src/app/api/budgets/route.ts` | `/api/budgets` | port to `/api/v3/budgets` then delete |
| `src/app/api/budgets/smoothing/route.ts` | `/api/budgets/smoothing` | port to `/api/v3/budgets/smoothing` then delete |
| `src/app/api/budgets/suggest/route.ts` | `/api/budgets/suggest` | port to `/api/v3/budgets/suggest` then delete |
| `src/app/api/business/export/route.ts` | `/api/business/export` | port to `/api/v3/business/export` then delete |
| `src/app/api/business/profile/route.ts` | `/api/business/profile` | port to `/api/v3/business/profile` then delete |
| `src/app/api/business/route.ts` | `/api/business` | port to `/api/v3/business` then delete |
| `src/app/api/business/vat/route.ts` | `/api/business/vat` | port to `/api/v3/business/vat` then delete |
| `src/app/api/calendar/route.ts` | `/api/calendar` | port to `/api/v3/calendar` then delete |
| `src/app/api/cash-ahead/route.ts` | `/api/cash-ahead` | port to `/api/v3/cash-ahead` then delete |
| `src/app/api/cashflow-health/route.ts` | `/api/cashflow-health` | port to `/api/v3/cashflow-health` then delete |
| `src/app/api/categories/[id]/detail/route.ts` | `/api/categories/[id]/detail` | port to `/api/v3/categories/[id]/detail` then delete |
| `src/app/api/categories/[id]/route.ts` | `/api/categories/[id]` | port to `/api/v3/categories/[id]` then delete |
| `src/app/api/categories/budget-modes/route.ts` | `/api/categories/budget-modes` | port to `/api/v3/categories/budget-modes` then delete |
| `src/app/api/categories/route.ts` | `/api/categories` | port to `/api/v3/categories` then delete |
| `src/app/api/categorize/apply/route.ts` | `/api/categorize/apply` | port to `/api/v3/categorize/apply` then delete |
| `src/app/api/categorize/preview/route.ts` | `/api/categorize/preview` | port to `/api/v3/categorize/preview` then delete |
| `src/app/api/control/route.ts` | `/api/control` | port to `/api/v3/control` then delete |
| `src/app/api/credit-scores/[id]/route.ts` | `/api/credit-scores/[id]` | port to `/api/v3/credit-scores/[id]` then delete |
| `src/app/api/credit-scores/route.ts` | `/api/credit-scores` | port to `/api/v3/credit-scores` then delete |
| `src/app/api/crypto/watch-only/route.ts` | `/api/crypto/watch-only` | port to `/api/v3/crypto/watch-only` then delete |
| `src/app/api/crypto/watch-only/sync/route.ts` | `/api/crypto/watch-only/sync` | port to `/api/v3/crypto/watch-only/sync` then delete |
| `src/app/api/currencies/route.ts` | `/api/currencies` | port to `/api/v3/currencies` then delete |
| `src/app/api/data/export/route.ts` | `/api/data/export` | port to `/api/v3/data/export` then delete |
| `src/app/api/data/transactions/route.ts` | `/api/data/transactions` | port to `/api/v3/data/transactions` then delete |
| `src/app/api/data/wipe/route.ts` | `/api/data/wipe` | port to `/api/v3/data/wipe` then delete |
| `src/app/api/demo/reset/route.ts` | `/api/demo/reset` | port to `/api/v3/demo/reset` then delete |
| `src/app/api/demo/route.ts` | `/api/demo` | port to `/api/v3/demo` then delete |
| `src/app/api/device-tokens/route.ts` | `/api/device-tokens` | port to `/api/v3/device-tokens` then delete |
| `src/app/api/diagnostics/route.ts` | `/api/diagnostics` | port to `/api/v3/diagnostics` then delete |
| `src/app/api/e2e/reset/route.ts` | `/api/e2e/reset` | port to `/api/v3/e2e/reset` then delete |
| `src/app/api/excluded-merchants/[id]/route.ts` | `/api/excluded-merchants/[id]` | port to `/api/v3/excluded-merchants/[id]` then delete |
| `src/app/api/excluded-merchants/route.ts` | `/api/excluded-merchants` | port to `/api/v3/excluded-merchants` then delete |
| `src/app/api/fi/route.ts` | `/api/fi` | port to `/api/v3/fi` then delete |
| `src/app/api/flow-matches/[id]/route.ts` | `/api/flow-matches/[id]` | port to `/api/v3/flow-matches/[id]` then delete |
| `src/app/api/flow-matches/route.ts` | `/api/flow-matches` | port to `/api/v3/flow-matches` then delete |
| `src/app/api/funds/route.ts` | `/api/funds` | port to `/api/v3/funds` then delete |
| `src/app/api/health/ready/route.ts` | `/api/health/ready` | port to `/api/v3/health/ready` then delete |
| `src/app/api/health/route.ts` | `/api/health` | port to `/api/v3/health` then delete |
| `src/app/api/home/route.ts` | `/api/home` | port to `/api/v3/home` then delete |
| `src/app/api/household/care-costs/[id]/route.ts` | `/api/household/care-costs/[id]` | port to `/api/v3/household/care-costs/[id]` then delete |
| `src/app/api/household/care-costs/route.ts` | `/api/household/care-costs` | port to `/api/v3/household/care-costs` then delete |
| `src/app/api/household/child-support/[id]/payments/route.ts` | `/api/household/child-support/[id]/payments` | port to `/api/v3/household/child-support/[id]/payments` then delete |
| `src/app/api/household/child-support/[id]/route.ts` | `/api/household/child-support/[id]` | port to `/api/v3/household/child-support/[id]` then delete |
| `src/app/api/household/child-support/route.ts` | `/api/household/child-support` | port to `/api/v3/household/child-support` then delete |
| `src/app/api/household/external-payments/[id]/route.ts` | `/api/household/external-payments/[id]` | port to `/api/v3/household/external-payments/[id]` then delete |
| `src/app/api/household/external-payments/route.ts` | `/api/household/external-payments` | port to `/api/v3/household/external-payments` then delete |
| `src/app/api/household/shares/route.ts` | `/api/household/shares` | port to `/api/v3/household/shares` then delete |
| `src/app/api/household/snapshots/route.ts` | `/api/household/snapshots` | port to `/api/v3/household/snapshots` then delete |
| `src/app/api/import/accounts/route.ts` | `/api/import/accounts` | port to `/api/v3/import/accounts` then delete |
| `src/app/api/import/batch/[id]/reclassify/route.ts` | `/api/import/batch/[id]/reclassify` | port to `/api/v3/import/batch/[id]/reclassify` then delete |
| `src/app/api/import/batch/[id]/route.ts` | `/api/import/batch/[id]` | port to `/api/v3/import/batch/[id]` then delete |
| `src/app/api/import/batches/route.ts` | `/api/import/batches` | port to `/api/v3/import/batches` then delete |
| `src/app/api/import/document/route.ts` | `/api/import/document` | port to `/api/v3/import/document` then delete |
| `src/app/api/import/flag/route.ts` | `/api/import/flag` | port to `/api/v3/import/flag` then delete |
| `src/app/api/import/folder/route.ts` | `/api/import/folder` | port to `/api/v3/import/folder` then delete |
| `src/app/api/import/forget/route.ts` | `/api/import/forget` | port to `/api/v3/import/forget` then delete |
| `src/app/api/import/group/[groupId]/route.ts` | `/api/import/group/[groupId]` | port to `/api/v3/import/group/[groupId]` then delete |
| `src/app/api/import/inbox/route.ts` | `/api/import/inbox` | port to `/api/v3/import/inbox` then delete |
| `src/app/api/import/parse/[parseId]/route.ts` | `/api/import/parse/[parseId]` | port to `/api/v3/import/parse/[parseId]` then delete |
| `src/app/api/import/parse/route.ts` | `/api/import/parse` | port to `/api/v3/import/parse` then delete |
| `src/app/api/import/pending/[id]/route.ts` | `/api/import/pending/[id]` | port to `/api/v3/import/pending/[id]` then delete |
| `src/app/api/import/pending/route.ts` | `/api/import/pending` | port to `/api/v3/import/pending` then delete |
| `src/app/api/import/preview/route.ts` | `/api/import/preview` | port to `/api/v3/import/preview` then delete |
| `src/app/api/import/profiles/route.ts` | `/api/import/profiles` | port to `/api/v3/import/profiles` then delete |
| `src/app/api/import/route.ts` | `/api/import` | port to `/api/v3/import` then delete |
| `src/app/api/import/save/route.ts` | `/api/import/save` | port to `/api/v3/import/save` then delete |
| `src/app/api/import/sheet/route.ts` | `/api/import/sheet` | port to `/api/v3/import/sheet` then delete |
| `src/app/api/import/sheet/suggest/route.ts` | `/api/import/sheet/suggest` | port to `/api/v3/import/sheet/suggest` then delete |
| `src/app/api/import/suggest/route.ts` | `/api/import/suggest` | port to `/api/v3/import/suggest` then delete |
| `src/app/api/import/text/route.ts` | `/api/import/text` | port to `/api/v3/import/text` then delete |
| `src/app/api/inbox/[id]/route.ts` | `/api/inbox/[id]` | port to `/api/v3/inbox/[id]` then delete |
| `src/app/api/inbox/route.ts` | `/api/inbox` | port to `/api/v3/inbox` then delete |
| `src/app/api/insights/recurring/review/route.ts` | `/api/insights/recurring/review` | port to `/api/v3/insights/recurring/review` then delete |
| `src/app/api/insights/route.ts` | `/api/insights` | port to `/api/v3/insights` then delete |
| `src/app/api/insurance/[id]/documents/route.ts` | `/api/insurance/[id]/documents` | port to `/api/v3/insurance/[id]/documents` then delete |
| `src/app/api/insurance/[id]/route.ts` | `/api/insurance/[id]` | port to `/api/v3/insurance/[id]` then delete |
| `src/app/api/insurance/documents/[docId]/route.ts` | `/api/insurance/documents/[docId]` | port to `/api/v3/insurance/documents/[docId]` then delete |
| `src/app/api/insurance/route.ts` | `/api/insurance` | port to `/api/v3/insurance` then delete |
| `src/app/api/integrations/[id]/route.ts` | `/api/integrations/[id]` | port to `/api/v3/integrations/[id]` then delete |
| `src/app/api/integrations/[id]/wise-statement/route.ts` | `/api/integrations/[id]/wise-statement` | port to `/api/v3/integrations/[id]/wise-statement` then delete |
| `src/app/api/integrations/email/poll/route.ts` | `/api/integrations/email/poll` | port to `/api/v3/integrations/email/poll` then delete |
| `src/app/api/integrations/email/route.ts` | `/api/integrations/email` | port to `/api/v3/integrations/email` then delete |
| `src/app/api/integrations/route.ts` | `/api/integrations` | port to `/api/v3/integrations` then delete |
| `src/app/api/lan/route.ts` | `/api/lan` | port to `/api/v3/lan` then delete |
| `src/app/api/legacy/export/route.ts` | `/api/legacy/export` | port to `/api/v3/legacy/export` then delete |
| `src/app/api/legacy/route.ts` | `/api/legacy` | port to `/api/v3/legacy` then delete |
| `src/app/api/life/route.ts` | `/api/life` | port to `/api/v3/life` then delete |
| `src/app/api/lock/route.ts` | `/api/lock` | port to `/api/v3/lock` then delete |
| `src/app/api/lock/unlock/route.ts` | `/api/lock/unlock` | port to `/api/v3/lock/unlock` then delete |
| `src/app/api/managed/[id]/report/route.ts` | `/api/managed/[id]/report` | port to `/api/v3/managed/[id]/report` then delete |
| `src/app/api/managed/[id]/route.ts` | `/api/managed/[id]` | port to `/api/v3/managed/[id]` then delete |
| `src/app/api/managed/route.ts` | `/api/managed` | port to `/api/v3/managed` then delete |
| `src/app/api/markets/route.ts` | `/api/markets` | port to `/api/v3/markets` then delete |
| `src/app/api/markets/watchlist/route.ts` | `/api/markets/watchlist` | port to `/api/v3/markets/watchlist` then delete |
| `src/app/api/mcp/drafts/[id]/route.ts` | `/api/mcp/drafts/[id]` | port to `/api/v3/mcp/drafts/[id]` then delete |
| `src/app/api/mcp/drafts/route.ts` | `/api/mcp/drafts` | port to `/api/v3/mcp/drafts` then delete |
| `src/app/api/mcp/finance360/connections/route.ts` | `/api/mcp/finance360/connections` | port to `/api/v3/mcp/finance360/connections` then delete |
| `src/app/api/mcp/finance360/pension-fit/route.ts` | `/api/mcp/finance360/pension-fit` | port to `/api/v3/mcp/finance360/pension-fit` then delete |
| `src/app/api/mcp/finance360/protection/route.ts` | `/api/mcp/finance360/protection` | port to `/api/v3/mcp/finance360/protection` then delete |
| `src/app/api/mcp/finance360/rights/route.ts` | `/api/mcp/finance360/rights` | port to `/api/v3/mcp/finance360/rights` then delete |
| `src/app/api/mcp/finance360/summary/route.ts` | `/api/mcp/finance360/summary` | port to `/api/v3/mcp/finance360/summary` then delete |
| `src/app/api/notifications/route.ts` | `/api/notifications` | port to `/api/v3/notifications` then delete |
| `src/app/api/ops/jobs/[id]/cancel/route.ts` | `/api/ops/jobs/[id]/cancel` | port to `/api/v3/ops/jobs/[id]/cancel` then delete |
| `src/app/api/ops/jobs/[id]/retry/route.ts` | `/api/ops/jobs/[id]/retry` | port to `/api/v3/ops/jobs/[id]/retry` then delete |
| `src/app/api/ops/metrics/route.ts` | `/api/ops/metrics` | port to `/api/v3/ops/metrics` then delete |
| `src/app/api/ops/rotate-key/route.ts` | `/api/ops/rotate-key` | port to `/api/v3/ops/rotate-key` then delete |
| `src/app/api/ops/status/route.ts` | `/api/ops/status` | port to `/api/v3/ops/status` then delete |
| `src/app/api/overdraft/route.ts` | `/api/overdraft` | port to `/api/v3/overdraft` then delete |
| `src/app/api/overview/route.ts` | `/api/overview` | port to `/api/v3/overview` then delete |
| `src/app/api/payees/route.ts` | `/api/payees` | port to `/api/v3/payees` then delete |
| `src/app/api/pension/report/route.ts` | `/api/pension/report` | port to `/api/v3/pension/report` then delete |
| `src/app/api/pension/route.ts` | `/api/pension` | port to `/api/v3/pension` then delete |
| `src/app/api/performance/route.ts` | `/api/performance` | port to `/api/v3/performance` then delete |
| `src/app/api/periodic/route.ts` | `/api/periodic` | port to `/api/v3/periodic` then delete |
| `src/app/api/person-loans/route.ts` | `/api/person-loans` | port to `/api/v3/person-loans` then delete |
| `src/app/api/pip/briefing/route.ts` | `/api/pip/briefing` | port to `/api/v3/pip/briefing` then delete |
| `src/app/api/pip/chat/route.ts` | `/api/pip/chat` | port to `/api/v3/pip/chat` then delete |
| `src/app/api/pip/consent/route.ts` | `/api/pip/consent` | port to `/api/v3/pip/consent` then delete |
| `src/app/api/pip/data/route.ts` | `/api/pip/data` | port to `/api/v3/pip/data` then delete |
| `src/app/api/pip/eval/route.ts` | `/api/pip/eval` | port to `/api/v3/pip/eval` then delete |
| `src/app/api/pip/kill/route.ts` | `/api/pip/kill` | port to `/api/v3/pip/kill` then delete |
| `src/app/api/pip/memory/route.ts` | `/api/pip/memory` | port to `/api/v3/pip/memory` then delete |
| `src/app/api/pip/status/route.ts` | `/api/pip/status` | port to `/api/v3/pip/status` then delete |
| `src/app/api/pip/threads/[id]/feedback/route.ts` | `/api/pip/threads/[id]/feedback` | port to `/api/v3/pip/threads/[id]/feedback` then delete |
| `src/app/api/pip/threads/[id]/route.ts` | `/api/pip/threads/[id]` | port to `/api/v3/pip/threads/[id]` then delete |
| `src/app/api/pip/threads/route.ts` | `/api/pip/threads` | port to `/api/v3/pip/threads` then delete |
| `src/app/api/pip/what-sees/route.ts` | `/api/pip/what-sees` | port to `/api/v3/pip/what-sees` then delete |
| `src/app/api/pivot/route.ts` | `/api/pivot` | port to `/api/v3/pivot` then delete |
| `src/app/api/plan/route.ts` | `/api/plan` | port to `/api/v3/plan` then delete |
| `src/app/api/planned/[id]/route.ts` | `/api/planned/[id]` | port to `/api/v3/planned/[id]` then delete |
| `src/app/api/planned/act/route.ts` | `/api/planned/act` | port to `/api/v3/planned/act` then delete |
| `src/app/api/planned/route.ts` | `/api/planned` | port to `/api/v3/planned` then delete |
| `src/app/api/preferences/route.ts` | `/api/preferences` | port to `/api/v3/preferences` then delete |
| `src/app/api/profiles/[id]/route.ts` | `/api/profiles/[id]` | port to `/api/v3/profiles/[id]` then delete |
| `src/app/api/profiles/route.ts` | `/api/profiles` | port to `/api/v3/profiles` then delete |
| `src/app/api/property-comparables/route.ts` | `/api/property-comparables` | port to `/api/v3/property-comparables` then delete |
| `src/app/api/quick-add/route.ts` | `/api/quick-add` | port to `/api/v3/quick-add` then delete |
| `src/app/api/recap/route.ts` | `/api/recap` | port to `/api/v3/recap` then delete |
| `src/app/api/receipts/[id]/route.ts` | `/api/receipts/[id]` | port to `/api/v3/receipts/[id]` then delete |
| `src/app/api/reconciliation/route.ts` | `/api/reconciliation` | port to `/api/v3/reconciliation` then delete |
| `src/app/api/recurring/manual/[id]/route.ts` | `/api/recurring/manual/[id]` | port to `/api/v3/recurring/manual/[id]` then delete |
| `src/app/api/recurring/manual/route.ts` | `/api/recurring/manual` | port to `/api/v3/recurring/manual` then delete |
| `src/app/api/remote-access/route.ts` | `/api/remote-access` | port to `/api/v3/remote-access` then delete |
| `src/app/api/reports/net-worth-drivers/route.ts` | `/api/reports/net-worth-drivers` | port to `/api/v3/reports/net-worth-drivers` then delete |
| `src/app/api/reports/pack/route.ts` | `/api/reports/pack` | port to `/api/v3/reports/pack` then delete |
| `src/app/api/reports/pack/views/route.ts` | `/api/reports/pack/views` | port to `/api/v3/reports/pack/views` then delete |
| `src/app/api/reports/performance/route.ts` | `/api/reports/performance` | port to `/api/v3/reports/performance` then delete |
| `src/app/api/resilience/route.ts` | `/api/resilience` | port to `/api/v3/resilience` then delete |
| `src/app/api/rules/[id]/route.ts` | `/api/rules/[id]` | port to `/api/v3/rules/[id]` then delete |
| `src/app/api/rules/preview/route.ts` | `/api/rules/preview` | port to `/api/v3/rules/preview` then delete |
| `src/app/api/rules/route.ts` | `/api/rules` | port to `/api/v3/rules` then delete |
| `src/app/api/rules/undo/route.ts` | `/api/rules/undo` | port to `/api/v3/rules/undo` then delete |
| `src/app/api/savings-done/route.ts` | `/api/savings-done` | port to `/api/v3/savings-done` then delete |
| `src/app/api/settings/route.ts` | `/api/settings` | port to `/api/v3/settings` then delete |
| `src/app/api/setup/ai/route.ts` | `/api/setup/ai` | port to `/api/v3/setup/ai` then delete |
| `src/app/api/setup/ai/test/route.ts` | `/api/setup/ai/test` | port to `/api/v3/setup/ai/test` then delete |
| `src/app/api/setup/bank/route.ts` | `/api/setup/bank` | port to `/api/v3/setup/bank` then delete |
| `src/app/api/setup/bank/test/route.ts` | `/api/setup/bank/test` | port to `/api/v3/setup/bank/test` then delete |
| `src/app/api/setup/onboarding/route.ts` | `/api/setup/onboarding` | port to `/api/v3/setup/onboarding` then delete |
| `src/app/api/setup/recommended/route.ts` | `/api/setup/recommended` | port to `/api/v3/setup/recommended` then delete |
| `src/app/api/setup/status/route.ts` | `/api/setup/status` | port to `/api/v3/setup/status` then delete |
| `src/app/api/shares/[id]/route.ts` | `/api/shares/[id]` | port to `/api/v3/shares/[id]` then delete |
| `src/app/api/shares/route.ts` | `/api/shares` | port to `/api/v3/shares` then delete |
| `src/app/api/spend-change/route.ts` | `/api/spend-change` | port to `/api/v3/spend-change` then delete |
| `src/app/api/suggestions/route.ts` | `/api/suggestions` | port to `/api/v3/suggestions` then delete |
| `src/app/api/summary/route.ts` | `/api/summary` | port to `/api/v3/summary` then delete |
| `src/app/api/sync/logs/route.ts` | `/api/sync/logs` | port to `/api/v3/sync/logs` then delete |
| `src/app/api/sync/otp/route.ts` | `/api/sync/otp` | port to `/api/v3/sync/otp` then delete |
| `src/app/api/sync/route.ts` | `/api/sync` | port to `/api/v3/sync` then delete |
| `src/app/api/tax/dividends/route.ts` | `/api/tax/dividends` | port to `/api/v3/tax/dividends` then delete |
| `src/app/api/tax/lots/route.ts` | `/api/tax/lots` | port to `/api/v3/tax/lots` then delete |
| `src/app/api/tax/sales/route.ts` | `/api/tax/sales` | port to `/api/v3/tax/sales` then delete |
| `src/app/api/tax/summary/route.ts` | `/api/tax/summary` | port to `/api/v3/tax/summary` then delete |
| `src/app/api/tax/withholding/route.ts` | `/api/tax/withholding` | port to `/api/v3/tax/withholding` then delete |
| `src/app/api/telegram/route.ts` | `/api/telegram` | port to `/api/v3/telegram` then delete |
| `src/app/api/today/route.ts` | `/api/today` | port to `/api/v3/today` then delete |
| `src/app/api/tokens/route.ts` | `/api/tokens` | port to `/api/v3/tokens` then delete |
| `src/app/api/trackers/spend/route.ts` | `/api/trackers/spend` | port to `/api/v3/trackers/spend` then delete |
| `src/app/api/transactions/[id]/destination/route.ts` | `/api/transactions/[id]/destination` | port to `/api/v3/transactions/[id]/destination` then delete |
| `src/app/api/transactions/[id]/exclude/route.ts` | `/api/transactions/[id]/exclude` | port to `/api/v3/transactions/[id]/exclude` then delete |
| `src/app/api/transactions/[id]/payback/route.ts` | `/api/transactions/[id]/payback` | port to `/api/v3/transactions/[id]/payback` then delete |
| `src/app/api/transactions/[id]/receipts/route.ts` | `/api/transactions/[id]/receipts` | port to `/api/v3/transactions/[id]/receipts` then delete |
| `src/app/api/transactions/[id]/route.ts` | `/api/transactions/[id]` | port to `/api/v3/transactions/[id]` then delete |
| `src/app/api/transactions/[id]/shares/route.ts` | `/api/transactions/[id]/shares` | port to `/api/v3/transactions/[id]/shares` then delete |
| `src/app/api/transactions/cash/route.ts` | `/api/transactions/cash` | port to `/api/v3/transactions/cash` then delete |
| `src/app/api/transactions/edit/route.ts` | `/api/transactions/edit` | port to `/api/v3/transactions/edit` then delete |
| `src/app/api/transactions/generic/route.ts` | `/api/transactions/generic` | port to `/api/v3/transactions/generic` then delete |
| `src/app/api/transactions/kids/route.ts` | `/api/transactions/kids` | port to `/api/v3/transactions/kids` then delete |
| `src/app/api/transactions/manual/route.ts` | `/api/transactions/manual` | port to `/api/v3/transactions/manual` then delete |
| `src/app/api/transactions/merchants/route.ts` | `/api/transactions/merchants` | port to `/api/v3/transactions/merchants` then delete |
| `src/app/api/transactions/owners/route.ts` | `/api/transactions/owners` | port to `/api/v3/transactions/owners` then delete |
| `src/app/api/transactions/reconcile/route.ts` | `/api/transactions/reconcile` | port to `/api/v3/transactions/reconcile` then delete |
| `src/app/api/transactions/route.ts` | `/api/transactions` | port to `/api/v3/transactions` then delete |
| `src/app/api/transactions/settle/route.ts` | `/api/transactions/settle` | port to `/api/v3/transactions/settle` then delete |
| `src/app/api/transactions/summary/route.ts` | `/api/transactions/summary` | port to `/api/v3/transactions/summary` then delete |
| `src/app/api/transactions/tags/route.ts` | `/api/transactions/tags` | port to `/api/v3/transactions/tags` then delete |
| `src/app/api/transfer-destinations/[id]/route.ts` | `/api/transfer-destinations/[id]` | port to `/api/v3/transfer-destinations/[id]` then delete |
| `src/app/api/transfer-destinations/route.ts` | `/api/transfer-destinations` | port to `/api/v3/transfer-destinations` then delete |
| `src/app/api/transfer-destinations/undo/route.ts` | `/api/transfer-destinations/undo` | port to `/api/v3/transfer-destinations/undo` then delete |
| `src/app/api/trash/route.ts` | `/api/trash` | port to `/api/v3/trash` then delete |
| `src/app/api/update/route.ts` | `/api/update` | port to `/api/v3/update` then delete |
| `src/app/api/usage/ping/route.ts` | `/api/usage/ping` | port to `/api/v3/usage/ping` then delete |
| `src/app/api/usage/route.ts` | `/api/usage` | port to `/api/v3/usage` then delete |
| `src/app/api/v1/networth/route.ts` | `/api/v1/networth` | port to `/api/v3/v1/networth` then delete |
| `src/app/api/v1/pension/route.ts` | `/api/v1/pension` | port to `/api/v3/v1/pension` then delete |
| `src/app/api/v1/reports/pack/route.ts` | `/api/v1/reports/pack` | port to `/api/v3/v1/reports/pack` then delete |
| `src/app/api/v1/transactions/route.ts` | `/api/v1/transactions` | port to `/api/v3/v1/transactions` then delete |
| `src/app/api/vault/[id]/route.ts` | `/api/vault/[id]` | port to `/api/v3/vault/[id]` then delete |
| `src/app/api/vault/route.ts` | `/api/vault` | port to `/api/v3/vault` then delete |
| `src/app/api/webhooks/route.ts` | `/api/webhooks` | port to `/api/v3/webhooks` then delete |
| `src/app/api/wellbeing/route.ts` | `/api/wellbeing` | port to `/api/v3/wellbeing` then delete |
| `src/app/api/workspaces/[id]/route.ts` | `/api/workspaces/[id]` | port to `/api/v3/workspaces/[id]` then delete |
| `src/app/api/workspaces/route.ts` | `/api/workspaces` | port to `/api/v3/workspaces` then delete |
| `src/app/api/workspaces/split/route.ts` | `/api/workspaces/split` | port to `/api/v3/workspaces/split` then delete |

## Navigation entries (`src/lib/navigation.ts`)

| Href | Resolves to | Disposition |
| --- | --- | --- |
| `/` | `src/app/page.tsx` | keep (root navigation) |
| `/accounts` | `src/app/accounts/page.tsx` | keep (root navigation) |
| `/accounts/portfolios` | `src/app/accounts/portfolios/page.tsx` | keep (root navigation) |
| `/ask` | `src/app/ask/page.tsx` | keep (root navigation) |
| `/beneficiaries` | `src/app/beneficiaries/page.tsx` | keep (root navigation) |
| `/benefits` | `src/app/benefits/page.tsx` | keep (root navigation) |
| `/budget` | `src/app/budget/page.tsx` | keep (root navigation) |
| `/business` | `src/app/business/page.tsx` | keep (root navigation) |
| `/calculators` | `src/app/calculators/page.tsx` | keep (root navigation) |
| `/calendar` | `src/app/calendar/page.tsx` | keep (root navigation) |
| `/car` | `src/app/car/page.tsx` | keep (root navigation) |
| `/connections` | `src/app/connections/page.tsx` | keep (root navigation) |
| `/control/tower` | `src/app/control/tower/page.tsx` | keep (root navigation) |
| `/debt` | `src/app/debt/page.tsx` | keep (root navigation) |
| `/fi` | `src/app/fi/page.tsx` | keep (root navigation) |
| `/groups` | `src/app/groups/page.tsx` | keep (root navigation) |
| `/help` | `src/app/help/page.tsx` | keep (root navigation) |
| `/household` | `src/app/household/page.tsx` | keep (root navigation) |
| `/housing` | `src/app/housing/page.tsx` | keep (root navigation) |
| `/inbox` | `src/app/inbox/page.tsx` | keep (root navigation) |
| `/insurance` | `src/app/insurance/page.tsx` | keep (root navigation) |
| `/investments` | `src/app/investments/page.tsx` | keep (root navigation) |
| `/journal` | `src/app/journal/page.tsx` | keep (root navigation) |
| `/journey` | `src/app/journey/page.tsx` | keep (root navigation) |
| `/learn` | `src/app/learn/page.tsx` | keep (root navigation) |
| `/life` | `src/app/life/page.tsx` | keep (root navigation) |
| `/loans` | `src/app/loans/page.tsx` | keep (root navigation) |
| `/more` | `src/app/more/page.tsx` | keep (root navigation) |
| `/net-worth` | `src/app/net-worth/page.tsx` | keep (root navigation) |
| `/optimizations` | `src/app/optimizations/page.tsx` | keep (root navigation) |
| `/overview` | `src/app/overview/page.tsx` | keep (root navigation) |
| `/payslip` | `src/app/payslip/page.tsx` | keep (root navigation) |
| `/pension` | `src/app/pension/page.tsx` | keep (root navigation) |
| `/pivot` | `src/app/pivot/page.tsx` | keep (root navigation) |
| `/planned` | `src/app/planned/page.tsx` | keep (root navigation) |
| `/recap` | `src/app/recap/page.tsx` | keep (root navigation) |
| `/reconciliation` | `src/app/reconciliation/page.tsx` | keep (root navigation) |
| `/recurring` | `src/app/recurring/page.tsx` | keep (root navigation) |
| `/reports` | `src/app/reports/page.tsx` | keep (root navigation) |
| `/reviews` | `src/app/reviews/page.tsx` | keep (root navigation) |
| `/rights` | `src/app/rights/page.tsx` | keep (root navigation) |
| `/settings` | `src/app/settings/page.tsx` | keep (root navigation) |
| `/settings/connections?tab=import` | `src/app/settings/connections/page.tsx` | keep (root navigation) |
| `/status` | `src/app/status/page.tsx` | keep (root navigation) |
| `/tax` | `src/app/tax/page.tsx` | keep (root navigation) |
| `/trackers` | `src/app/trackers/page.tsx` | keep (root navigation) |
| `/transactions` | `src/app/transactions/page.tsx` | keep (root navigation) |
| `/trash` | `src/app/trash/page.tsx` | keep (root navigation) |
| `/trust` | `src/app/trust/page.tsx` | keep (root navigation) |
| `/vault` | `src/app/vault/page.tsx` | keep (root navigation) |
| `/ventures` | `src/app/ventures/page.tsx` | keep (root navigation) |
| `/wellbeing` | `src/app/wellbeing/page.tsx` | keep (root navigation) |
