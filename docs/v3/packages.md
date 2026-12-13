# Penny v3 shared packages

**Status:** Phase 1 foundation, 2026-12-13. `@penny/core` and `@penny/contracts` exist, are linked
by npm workspaces and are covered by unit tests. The v2.2 app still uses its original helpers until
the repository/UI port adopts the package APIs; the packages are the v3 contract, not a second
source of truth for the old code.

## `@penny/core`

Pure TypeScript, no React, no server, no database.

| Module          | Contract                                                                                                                                                        |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `money`         | `Money { currency, minor: bigint }`, exact parse/print, add/sub, one-round half-even rate scaling, `divideMoney`, largest-remainder `allocateMoney`, `sumMoney` |
| `dates`         | ISO business dates, UTC calendar arithmetic, month-end clamp, named-zone "today", Israel helpers                                                                |
| `fx`            | ILS-per-unit rates, missing rate throws `MissingFxRateError`, one final rounding                                                                                |
| `safe-to-spend` | protects commitments, buffer and goals; negative becomes zero and is flagged                                                                                    |

Covered by `tests/core-money.test.ts`: precision rejection, currency mismatch, half-even ties,
allocation sums, leap-year/month-end, DST-safe zone day, missing FX and overspend.

## `@penny/contracts`

Zod 4 schemas shared by the API, web, mobile and tests.

| Module   | Contract                                                     |
| -------- | ------------------------------------------------------------ |
| `errors` | stable `API_ERROR_CODES`, `apiErrorSchema`, envelope helpers |
| `money`  | major-unit and minor-unit wire schemas, FX rate schema       |
| `sync`   | device, push/pull, change result and conflict schemas        |

Covered by `tests/contracts.test.ts`: stable codes, error/success envelopes, bounded push, invalid
op, required pull cursor.

## Boundaries

- `contracts` and `core` may not import `src/`, `@penny/db`, React or Next.
- `db` may import `core`/`contracts`; `design` may not import `db`.
- The Next app transpiles `@penny/core` (`next.config.ts`); `pg`/`pg-boss` are server-external.
- `npm run check:architecture` walks `src` and `packages` and fails a forbidden edge.

## Adoption

1. Replace each `src/lib` money/date call site with the corresponding `@penny/core` function and
   delete the duplicate when the test suite is green.
2. Return `contracts` envelopes from the v3 API and parse them in the web/mobile clients.
3. Keep one money rule: the database `numeric(18,2)`, `@penny/core` minor units and the API
   decimal string are the same value, never a second rounding.
