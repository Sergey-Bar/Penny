# Task panel - v1.2.0

Date: 2026-12-06
Mode: **automated task panel** (Playwright). This is not a human usability study and must not be
reported as one. It proves that each task has a working path and a regression test; it cannot prove
that a person understands the screen.

Run: `npm run e2e:p0`, `npm run e2e:full`, `PENNY_ROUTE_TIER=full playwright test e2e/routes.spec.ts`.

| #  | Task                                   | Evidence                                                                 |
| -- | -------------------------------------- | ------------------------------------------------------------------------ |
| 1  | Start first-run setup                  | `e2e/onboarding.spec.ts` first-run test                                  |
| 2  | Resume after leaving                    | `e2e/onboarding.spec.ts` saved-step test                                 |
| 3  | Connect a bank through the mock        | `e2e/onboarding.spec.ts` connect test                                    |
| 4  | Complete setup permanently             | `e2e/onboarding.spec.ts` permanent test                                  |
| 5  | Add a manual transaction               | `e2e/lan-http.spec.ts` manual-entry test                                 |
| 6  | Import pasted rows                     | `e2e/import-text.spec.ts`                                                |
| 7  | Reach Connections and import a file    | `/settings/connections?tab=import` route + `e2e/import-text.spec.ts`      |
| 8  | See every page from one index          | `tests/navigation-routes.test.ts`; `/more` search                         |
| 9  | Find a setting by search               | Settings search inputs and `tests/navigation-routes.test.ts`             |
| 10 | Change language                        | `tests/components/*` locale tests; `e2e/app.spec.ts` English titles      |
| 11 | Use the command palette                | `ALL_NAV_PAGES` + settings shortcuts; typecheck/e2e build                |
| 12 | Read cash-flow on an empty install     | night route `/reports/cash-flow` 200 test                               |
| 13 | Read net worth and investments         | night routes `/net-worth`, `/investments`                               |
| 14 | Open a calculator from Insights        | `e2e/app.spec.ts` calculators-hub test                                   |
| 15 | Lock and unlock the app                | `e2e/lock.spec.ts`, `tests/lock-unlock-*.test.ts`                        |
| 16 | Create and restore a backup            | `e2e/backup.spec.ts`, `tests/restore-drill.test.ts`                      |
| 17 | Invite a member and hit a boundary     | `e2e/auth.spec.ts`                                                       |
| 18 | Recover from a failed home request     | `e2e/errors.spec.ts`                                                     |
| 19 | Use the phone layout without sideways scroll | `e2e/app.spec.ts` no-sideways-scroll, desktop and mobile             |
| 20 | Get accessibility-clean pages          | `e2e/a11y.spec.ts` light+dark, 0 serious/critical                        |

## Human-only study still required

The plan's five-person first-run study and twenty-person panel need people who did not build the
app, a facilitator, consent and a recorded severity table. Those are not interchangeable with the
automated rows above; the release owner must decide whether to run them or accept the risk in
writing.
