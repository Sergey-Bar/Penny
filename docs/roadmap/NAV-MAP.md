# NAV-MAP - v1.2.0

Owner sign-off: @Sergey-Bar (required before navigation code).

Every src/app/**/page.tsx is mapped to keep/merge/delete, its target hub, and any redirect.

| Route | Action | Target | Redirect |
| --- | --- | --- | --- |
| / | keep | Home | - |
| /access | keep | Utility / direct link | - |
| /accessibility | keep | Utility / direct link | - |
| /accounts | keep | Wealth | - |
| /accounts/[id] | keep | Dynamic detail under its parent | - |
| /accounts/portfolios | keep | Detail under Wealth | - |
| /ask | keep | Insights | - |
| /budget | keep | Budget | - |
| /budget/goals | keep | Detail under Budget | - |
| /business | keep | Wealth | - |
| /calculators | keep | More / generated index | - |
| /calculators/[slug] | keep | Dynamic detail under its parent | - |
| /calculators/annuity | keep | Calculator detail | - |
| /calculators/bank-fees | keep | Calculator detail | - |
| /calculators/clearing-house | keep | Calculator detail | - |
| /calculators/credit-points | keep | Calculator detail | - |
| /calculators/debt | keep | Calculator detail | - |
| /calculators/deposits | keep | Calculator detail | - |
| /calculators/growth | keep | Calculator detail | - |
| /calculators/lossOffset | keep | Calculator detail | - |
| /calculators/lost-money | keep | Calculator detail | - |
| /calculators/mortgage | keep | Calculator detail | - |
| /calculators/renovation | keep | Calculator detail | - |
| /calculators/rights | keep | Calculator detail | - |
| /calculators/severance | keep | Calculator detail | - |
| /calculators/track | keep | Calculator detail | - |
| /calendar | keep | Budget | - |
| /car | keep | Wealth | - |
| /control | keep | Utility / direct link | - |
| /discounted-home | keep | Utility / direct link | - |
| /fi | keep | Plan | - |
| /focus | keep | Home | - |
| /groups | keep | Transactions | - |
| /help | keep | More / generated index | - |
| /inbox | keep | Plan | - |
| /insights | merge | /overview?tab=ahead | redirect |
| /insurance | keep | Wealth | - |
| /investments | keep | Wealth | - |
| /journey | keep | Plan | - |
| /learn | keep | More / generated index | - |
| /learn/[slug] | keep | Dynamic detail under its parent | - |
| /life | keep | Plan | - |
| /loans | keep | Wealth | - |
| /loans/schedule | keep | Detail under Wealth | - |
| /lock | keep | Utility / direct link | - |
| /markets | keep | Insights | - |
| /more | keep | More index | - |
| /net-worth | keep | Insights | - |
| /optimizations | keep | Transactions | - |
| /overview | keep | Insights | - |
| /pivot | keep | Insights | - |
| /planned | keep | Budget | - |
| /profiles | keep | Utility / direct link | - |
| /recap | keep | Insights | - |
| /reconciliation | keep | More / generated index | - |
| /recurring | keep | Transactions | - |
| /reports | keep | Insights | - |
| /reports/cash-flow | keep | Detail under Insights | - |
| /reports/contributions | keep | Detail under Insights | - |
| /reports/investment-projection | keep | Detail under Insights | - |
| /reports/net-worth-drivers | keep | Detail under Insights | - |
| /reports/trends | keep | Detail under Insights | - |
| /reviews | keep | Transactions | - |
| /rules | merge | /settings/rules | redirect |
| /settings | keep | Settings index | - |
| /settings/accessibility | keep | Settings | - |
| /settings/account-groups | keep | Settings | - |
| /settings/aggregators | merge | /settings/connections?tab=add | redirect |
| /settings/ai | keep | Settings | - |
| /settings/appearance | keep | Settings | - |
| /settings/bank | merge | /settings/connections | redirect |
| /settings/categories | keep | Settings | - |
| /settings/connections | keep | Settings | - |
| /settings/currencies | keep | Settings | - |
| /settings/data | keep | Settings | - |
| /settings/devices | keep | Settings | - |
| /settings/general | keep | Settings | - |
| /settings/household | keep | Settings | - |
| /settings/language | keep | Settings | - |
| /settings/legacy | keep | Settings | - |
| /settings/payees | keep | Settings | - |
| /settings/pip | keep | Settings | - |
| /settings/privacy | keep | Settings | - |
| /settings/rules | keep | Settings | - |
| /settings/sync-logs | keep | Settings | - |
| /settings/tags | keep | Settings | - |
| /settings/telegram | keep | Settings | - |
| /setup | merge | Onboarding household step | redirect (W4) |
| /subscriptions | merge | /recurring | redirect |
| /tips | keep | Utility / direct link | - |
| /today | keep | Home | - |
| /trackers | keep | Budget | - |
| /transactions | keep | Transactions | - |
| /trash | keep | More / generated index | - |
| /ventures | keep | Wealth | - |
| /welcome | merge | Onboarding household step | redirect (W4) |
| /wellbeing | keep | Insights | - |
