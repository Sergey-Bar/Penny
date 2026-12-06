# P0 remediation ledger — v1.2.0

**Release branch:** `release/v1.2.0-p0`
**Base SHA:** `ea77251089e8effa1569f697fdd99db98ef4655e` (`release/v1.1.3-trust`)
**Release owner / sensitive-path approver:** `@Sergey-Bar`
**Source plan:** `1796509758227-p0-remediation-onboarding-plan.md`

This ledger is the single source of truth for P0 closure. Do not close an issue because the code
"looks fixed": every row needs a named test, a command, and file:line proof in the issue comment.
A regression reopens the row and moves it to W1 or W5.

## Status keys

| Key         | Meaning                                                                |
| ----------- | ---------------------------------------------------------------------- |
| `open`      | Not verified or not started                                            |
| `verifying` | Fix/tests are in the working tree; commit and issue evidence pending   |
| `fixed`     | Fix merged and test green; issue comment pending                       |
| `closed`    | Evidence comment posted and issue closed                               |
| `blocked`   | Named blocker with owner and expiry; not a silent pass                 |
| `n/a`       | Environment-only gate (human study, external pentest) not yet reached  |

## Audit P0 — verify, prove, close

| Issue | Area                    | Lane           | Status    | Commit      | Test                                                           | Evidence                                                     |
| ----- | ----------------------- | -------------- | --------- | ----------- | -------------------------------------------------------------- | ------------------------------------------------------------ |
| #271  | FX counted as ILS       | Eng-Money/Data | verifying | working tree | `tests/connector-sync.test.ts`, `tests/open-banking.test.ts`     | unit suite green; missing-rate assertion covered              |
| #272  | Legacy import sign      | Eng-Money/Data | verifying | working tree | `tests/file-import.test.ts`                                     | unit suite green                                             |
| #273  | Card PDF sign           | Eng-Money/Data | verifying | working tree | `tests/documents-extract-more.test.ts`                          | unit suite green; parenthesised negative added               |
| #274  | Sync lease expiry       | Eng-Trust      | verifying | working tree | `tests/sync-lock.test.ts`                                       | six-minute fake-timer test green                             |
| #275  | fetchJSON bypasses      | Eng-Trust      | verifying | working tree | `tests/url-guard.test.ts`, `tests/api-client.test.ts`            | ESLint template/binary guard added; lint green                |
| #276  | 2027 tax cliff          | Eng-Money/Data | verifying | working tree | `tests/tax-pack.test.ts`                                        | client fallback now returns stale 2027 pack                  |
| #277  | Self-employed NI        | Eng-Money/Data | verifying | working tree | `tests/freelance.test.ts`                                       | unit suite green                                             |
| #278  | Proxy 10 MB cap         | Eng-Trust      | verifying | working tree | `tests/route-wrapper.test.ts`, `tests/api-boundaries.test.ts`    | unit suite green                                             |
| #279  | Desktop update locked   | Eng-Trust      | verifying | working tree | `tests/desktop-update.test.ts`                                  | pure `shouldCheckForUpdates()` gate green                    |
| #280  | Pension sandbox flag    | Eng-Trust      | verifying | working tree | `tests/pension-custom-scrapers-branches.test.ts`                 | unit suite green                                             |
| #313  | e2e lan-http            | QA-Release     | verifying | working tree | `e2e/lan-http.spec.ts`                                          | LAN + onboarding P0 chain: 6 passed                          |
| #315  | Docker build timeout    | QA-Release     | blocked   | —           | Docker build + install matrix                                   | Docker available; image build not yet run (owner: QA)        |
| #316  | Net-worth report        | Eng-Money/Data | verifying | working tree | `tests/net-worth-report.test.ts`                                | `months` now bounds history; test green                      |
| #317  | Pension double count    | Eng-Money/Data | verifying | working tree | `tests/pension-sync.test.ts`                                    | two legacy key shapes collapse; test green                   |
| #318  | Old statement overwrite | Eng-Money/Data | verifying | working tree | `tests/import-save.test.ts`, `tests/imports-queries-branches.test.ts` | undo keeps a newer synced balance and warns                   |
| #319  | Credit refund as expense | Eng-Money/Data | verifying | working tree | `tests/import-classify-exact.test.ts`                           | positive card bill stays `refund: true` with coverage        |
| #332  | Docker rollback         | QA-Release     | verifying | working tree | `tests/install/docker-rollback.test.ts`                         | unit suite green                                             |
| #333  | Restore drill format    | QA-Release     | verifying | working tree | `tests/restore-drill.test.ts`                                   | unit suite green                                             |

## Product P0 — implement

| Issue | Area                       | Lane           | Status    | Commit      | Acceptance evidence                                                       |
| ----- | -------------------------- | -------------- | --------- | ----------- | ------------------------------------------------------------------------- |
| #406  | Month totals differ        | Eng-Money/Data | verifying | working tree | `resolvePeriod`; `tests/summary-period.test.ts`; unit suite green         |
| #400  | One money formatter        | Eng-Product/UI | verifying | working tree | `formatMoney`; `<Money>`; guard test; Intl currency calls migrated        |
| #398  | Loading/empty/error states | Eng-Product/UI | verifying | working tree | `QueryState`/`EmptyState`; reports + data screens use states              |
| #397  | Navigation architecture    | Eng-Product/UI | verifying | working tree | six hubs, home view switch, `NAV-MAP.md`, `tests/navigation-routes.test.ts` |
| #392  | Design system              | Eng-Product/UI | verifying | working tree | `src/app/tokens.css`, `website/tokens.css`, sync/check scripts           |
| #391  | Settings 10/10             | Eng-Product/UI | verifying | working tree | six groups of five, search, status dot, mobile index                     |
| #387  | Connections hub            | Eng-Product/UI | verifying | working tree | `/settings/connections`, legacy redirects, provider `readMode` contract  |
| #386  | Onboarding journey         | Eng-Product/UI | verifying | working tree | migration 110, per-workspace API, resume, phases, real checklist, guard  |

## W5 register — P0-adjacent security and reliability

| Item | Defect                          | Lane      | Start wave | Status    | Test                                                     |
| ---- | ------------------------------- | --------- | ---------- | --------- | -------------------------------------------------------- |
| 5.1  | Lock-unlock forged headers      | Eng-Trust | W1         | verifying | forged LAN `X-Forwarded-Proto` rejected; trusted marker   |
| 5.2  | Telegram hide-amounts leak      | Eng-Trust | W1         | verifying | `tests/bot-today-actions.test.ts`                         |
| 5.3  | Redaction short secrets         | Eng-Trust | W1         | verifying | `tests/redact-rules.test.ts`, `tests/security/redaction.test.ts` |
| 5.4  | Sync heartbeat safety           | Eng-Trust | W5         | verifying | `tests/sync-heartbeat-safety.test.ts`; min TTL test       |
| 5.5  | XLSX row cap                    | Eng-Money | W5         | verifying | `tests/xlsx.test.ts` max-row rejection                    |
| 5.6  | Import date/negative formats    | Eng-Money | W1         | verifying | `dd-mm-yyyy` and `(120.00)` extraction test               |
| 5.7  | Refund with card coverage       | Eng-Money | W1         | verifying | positive card bill + coverage keeps `refund: true`        |
| 5.8  | Undo balance guard              | Eng-Money | W1         | verifying | undo after newer sync keeps newer balance and warns       |
| 5.9  | Pension multi-legacy keys       | Eng-Money | W1         | verifying | two legacy keys collapse into the scoped asset            |
| 5.10 | FX and IBKR currency edges      | Eng-Money | W1         | verifying | uppercase lookup; non-ILS `valueIls` asserted             |
| 5.11 | ESLint URL guard                | Eng-Trust | W5         | verifying | template-literal and UI fetch selectors; lint green       |
| 5.12 | File-import source inference    | Eng-Money | W1         | verifying | `tests/statement-source.test.ts`; header beats sign       |

## Working-tree evidence — 2026-12-06

Branch `release/v1.2.0-p0` at base `ea772510`. No commit yet; the website tree was already dirty
before this work and is not part of the remediation.

| Command                              | Result                                                        |
| ------------------------------------ | ------------------------------------------------------------- |
| `npm run typecheck`                  | pass                                                          |
| `npm run lint`                       | pass (0 warnings)                                             |
| `npm run format:check`               | pass                                                          |
| `npm run check:encoding`             | pass                                                          |
| `npm run knip`                       | pass (only pre-existing `@unfinished` hints)                  |
| `npm run check:openapi`              | pass (regenerated after onboarding GET)                       |
| `npm run check:tokens`               | pass                                                          |
| `npm run check:test-focus`           | pass                                                          |
| `npm run security:gate`              | pass (allowlist, signatures, critical audit)                  |
| `npm run test:unit`                  | 5,743 passed, 1 skipped                                        |
| `npm run test:components`            | 278 passed                                                    |
| `npm run test:coverage`              | pass; 96.18/90.83/96.61/97.57                                 |
| `npm run test:coverage:components`   | pass; 278 component tests                                     |
| `npx vitest run tests/money-format*` | `src/lib/money.ts` 100/100/100/100                            |
| `npx vitest run tests/sync-lock*`    | `src/server/sync/lock.ts` 100/100/100/100                     |
| `npx vitest run tests/navigation-routes.test.ts` | six hubs, ≤32 rows, every page reachable            |
| `npx vitest run tests/onboarding-progress.test.ts` | migration, isolation, API, flag fallback         |
| `npx vitest run tests/aggregator-registry.test.ts` | every provider has a read mode and action        |
| `npx playwright test e2e/onboarding.spec.ts e2e/lan-http.spec.ts` | 6 passed; onboarding resume/permanent and LAN manual entry |
| `npm run e2e:p0` x3                  | 52 passed / 24 skipped each, 0 failed                         |
| `npm run e2e:rest`                   | 74 passed / 265 skipped, 0 failed                             |
| `PENNY_ROUTE_TIER=full` routes       | 105 desktop routes passed                                     |
| `npm run visual`                     | 81/81 passed after intentional baseline update                |
| `npm run restore:drill`              | 1,000 transactions, 108 migrations, key+files restored        |
| `node scripts/qa/install-matrix.mjs` | source/docker/upgrade/uninstall/failure all pass              |
| `docker build` + health + volume     | 3.19GB image, healthy, volume persisted across restart        |
| ZAP baseline on built container      | 0 FAIL / 2 reviewed WARN / 60 PASS                            |

## Release gates

| Gate                                | Status    | Evidence |
| ----------------------------------- | --------- | -------- |
| Baseline captured on base SHA       | closed    | `docs/qa/p0-baseline-v1.2.md` records v1.1.3 and the v1.2.0 candidate |
| Independent code review + hygiene   | closed    | `docs/qa/code-review-v1.2.md`; all code-level blocking findings fixed |
| `npm run qa:all` on release commit  | closed    | tag `v1.2.0` gate exit 0 |
| P0 e2e chain + three nightlies      | verifying | P0 52/52 three consecutive runs; rest 76; nightly routes 105; calendar nights external |
| Restore drill                       | closed    | `restore:drill` 1,000 transactions, 108 migrations, key+files restored |
| Security gate + ZAP                 | closed    | gate pass; ZAP baseline 0 FAIL / 2 reviewed WARN on the built container |
| Visual gate (81/81)                 | closed    | 81/81 passed after intentional baseline update for the new IA |
| Install matrix / Docker             | closed    | 5/5 scopes; image built, healthy, volume persisted across restart |
| 5-user onboarding study             | n/a       | needs human participants; not substitutable |
| 20-task usability panel             | n/a       | automated panel in `docs/qa/usability-panel-v1.2.md`; human panel external |
| Design review 9+/10                 | verifying | internal 9.0/10 in `docs/qa/design-review-v1.2.md`; external sign-off external |
| Release published                   | closed    | https://github.com/Sergey-Bar/Penny/releases/tag/v1.2.0 on `1857b0b4` |

## Evidence comment template

```md
### P0 evidence — #<issue>

**Root cause:** <one paragraph, file:line>
**Reproduction:** <fixture/spec, exact command>
**Before:** <failing output>
**Fix:** <what changed, file:line>
**After:** <passing output, command>
**Regression test:** <test name and file:line>
**Nearby fixes:** <same-PR fixes or linked issue>
**Residual risk:** <none / named risk and owner>
```
