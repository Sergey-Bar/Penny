# Penny v3 finance depth

**Status:** planning inputs connected · **Date:** 2026-12-20 · **UI:** `/v3/planning`

This slice adds the missing planning engines as pure `@penny/core` modules, one registry for
feature flags, Penny Glass tokens, and a user-facing planning page. It is an estimate engine, not a
tax return or investment advice.

## What runs today

| Area             | Module                                 | Rules and tests                                                                                                                                                                                                                          |
| ---------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Israeli tax 2026 | `packages/core/src/tax.ts`             | Monthly brackets, credit point, §45A pension credit, employee and self-employed National Insurance, capital gains + 3% surtax, dividends, 10% rental track, one annual `taxCenter` total. Constants come from `packages/core/src/il.ts`. |
| Pension layer    | `packages/core/src/pension.ts`         | Monthly-compounded pension projection with balance fee, annuity factor and monthly annuity, §9(7a) severance caps, six-year study-fund liquidity, retirement-income gap.                                                                 |
| Monte Carlo      | `packages/core/src/monte-carlo.ts`     | Seeded Mulberry32 + Box-Muller, monthly normal returns, p10/p25/p50/p75/p90, mean, goal probability and real median. The same seed and inputs always return the same result.                                                             |
| Daily analytics  | `packages/core/src/daily-analytics.ts` | Filled daily series, spend/income split, 30-day burn rate, month-end projection, runway days, category/payee ranking and >2σ spend anomalies. The v3 Today page feeds it real Postgres transactions.                                     |
| Safe to spend    | `packages/core/src/safe-to-spend.ts`   | Existing rule kept as the only spendable-cash calculation; tax and projections do not create a second number.                                                                                                                            |
| Penny Glass      | `packages/design/src/glass.ts`         | Light/dark translucent surfaces, a solid fallback that is always painted first, CSS variables and a contrast-tested text color.                                                                                                          |
| Feature flags    | `src/lib/feature-flag-registry.ts`     | 15 named gates with env names, defaults, owner and gate description; the server resolves workspace → env → default.                                                                                                                      |

The UI at `/v3/planning` loads the workspace inputs from `GET /api/v3/planning/inputs`
(`packages/db/src/repositories/planning-inputs.ts`). Values come from the Postgres ledger, assets,
tax ledger and business report when present, and each section shows its source and as-of date.
Manual edits are saved with `POST /api/v3/planning/overrides` as explicit overrides with an as-of
date and one audit row (`planning.overrides.update`); missing data is listed instead of being
filled with a silent household-free default. The pure `@penny/core` engines still run in the
browser on those inputs. Russian copy is included for the new planning, daily and share surfaces,
but it is not natively reviewed; the rest of the Russian locale still falls back to English until
the review line in `docs/qa/v3.0-release.md` clears.

## Sources

The 2026 figures are the ones already dated in `packages/core/src/il.ts` (moved from
`src/lib/il-defaults.ts`, so there is one copy): Israel Tax Authority brackets and credit point,
National Insurance Institute reduced band/ceiling and self-employed rates, the 2026 deposit
ceilings, §9(7a) severance ceiling, pension age and the 10% rental track. Each block keeps its
source comment and checked date. The surtax threshold and rental rate are marked as planning
figures; verify them against the Tax Authority before a tax filing.

## Commands

```bash
npx vitest run --project v3 tests/v3/finance-depth.test.ts
npx vitest run --project components tests/components/planning-lab.test.tsx
npm run typecheck
npm run build
```

## Deliberately not claimed

- No tax-return generation or filing; withholding reconciliation and tax-document import are
  separate gaps.
- No pension-provider import in this slice; balances and deposits come from assets or overrides.
- No stochastic guarantee, no "expected return" promise and no individualized advice.
- No Open Banking provider, native shell, signed installer or external audit in this slice.
