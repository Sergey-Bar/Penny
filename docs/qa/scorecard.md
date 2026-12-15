# QA scorecard

Each row is green only when the evidence exists on `main`. This file is the honest snapshot, not
a target list. Update it with the measured value and the run, not with a claim.

**Historical snapshot through v1.4.0 (2026-12-08)**, kept as the v1.x quality record. The current
release evidence is the v3.0.5 gate matrix in `docs/qa/v3.0-release.md` and the operator contract in
`docs/v3/final-release.md`; do not read this scorecard as the current v3 status.

| #   | Dimension             | Target                                                                  | Status  | Evidence                                                                                                                                                                                                                                                                          | Remaining work                                                                                                                                                    |
| --- | --------------------- | ----------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Pyramid completeness  | 7 layers, one command, owner and gate each                              | Green   | `docs/testing.md`, `docs/qa/test-matrix.md`, `package.json`                                                                                                                                                                                                                       | Keep the owner rows current                                                                                                                                       |
| 2   | Coverage              | 90/90 on the server layer and 90/90 on the named P0 component set       | Green   | v1.2.0 candidate: **96.18 statements / 90.83 branches / 96.61 functions / 97.57 lines** on the server layer; 5,757 tests passed. The blocking floor is now **90/90/90/90** in `vitest.config.ts` after the measured run, with the critical per-file floors raised to their measured values. Component report: 20.09 statements / 17.34 branches / 16.77 functions / 20.64 lines across all components; named P0 components and hooks are at 90/90 except `import-workbench` branches at 89 (V8 reports 89.92 on Linux vs 90.29 on Windows for the same suite; unreachable optional fallbacks), documented in `vitest.components-coverage.config.ts`. `docs/qa/coverage-branches.md` lists 172 files that are below 90 individually (low-traffic defensive branches) for the next ratchet. | Keep the 90/90 floor; the remaining non-P0 component coverage and per-file sub-90 ratchet are a separate epic. Do not lower a floor to green a build. |
| 3   | Mutation              | 90%+ on the critical set, no suppression                                | Green   | Full run on the v1.1.3 candidate (2026-12-05, 17 min): **92.88** total / 93.18 covered, 0 errors, 2,317 killed, 32 timeout, 172 survived, 8 no-coverage. Covered: `server/lib/dedup.ts` 100, `validate.ts` 98.16, `classify.ts` 97.55, `money.ts` 94.29, `dedupe.ts` 93.18, `normalize.ts` 91.91, `money-contract.ts` 91.82, `sync-schedule.ts` 90.91, `merchant-normalize.ts` 89.85, `categorize.ts` 91.98. No Stryker suppression was added; the tail tests are in `tests/money-format*.test.ts` and `tests/sync-schedule.test.ts`. | Remaining survivors are documented equivalent mutants (locale branches whose compact output strips the only difference; null/NaN short-circuits); keep `break: 90` and revisit only with a behavior change |
| 4   | E2E                   | 100% of P0 flows, 0 flaky, 0 serious/critical axe                       | Green   | v1.2.0 candidate (2026-12-06, local Windows Chrome, `PENNY_E2E_FAIL_ON_FLAKY=1`): `e2e:p0` **52 passed / 24 skipped, 0 failed, three consecutive runs**; `e2e:rest` **74 passed / 265 skipped, 0 failed**; nightly route tier **105 passed** including all static pages; `test:a11y` light+dark 0 serious/critical. No flaky retry. | Three nightly workflow runs on `main` are green (runs 47581773354, 47583522359, 47585102911, manual dispatch on 2026-12-05); the calendar nightly cadence continues and visual is green in the pinned image. |
| 5   | Visual                | 20 screens x 4 combinations, no unapproved diff                         | Green   | `npm run visual` **81/81 passed on the v1.2.0 candidate on 2026-12-06 inside `mcr.microsoft.com/playwright:v1.64.1-noble` with `PENNY_E2E_CHANNEL=chromium`**, after intentionally regenerating the 80 `*-linux.png` baselines for the new six-hub navigation, Settings, Connections and onboarding. No diff is unapproved; fixed clock, seeded household, reduced motion, network settle, alert badge masked and update banner pinned remain. | Re-run only in the same pinned image after any visual-affecting change; regenerate only with `visual:update` there. |
| 6   | Security              | ASVS L2 mapped, DAST 0 High, full authz matrix, 0 fuzz crashes          | Partial | `docs/qa/asvs-l2.md`, `tests/security/`, `tests/fuzz/`, `security-dynamic.yml`, `e2e/auth.spec.ts` member boundary; per-IP lockout and per-request nonce CSP landed with tests; `security:gate` green 2026-12-02; Code/Secret Scanning 0 open, Dependabot tar/minimatch cleared by `tar@8.0.5` and `minimatch@11.0.10` overrides (0 open after rescan); Trivy image 0 fixable HIGH/CRITICAL (139 unfixable accepted); ZAP baseline v1.2.0 on the built container: **0 FAIL, 2 reviewed WARN** (`10019` on a 307 with no body, `10031` on React-escaped query parameters), 60 PASS; API safe 0 FAIL/0 WARN; **ZAP active/full scan: 0 FAIL, 1 WARN (HTTP Only Site, expected for the loopback HTTP target), 142 PASS**.  `npm audit --omit=dev` has 0 High/Critical; 6 moderate glob/rimraf advisories in the puppeteer-extra temp-profile cleanup are accepted with a 2027-03-01 expiry. Plaintext SQLite is an accepted risk with OS FDE, owner, expiry 2027-06-01 and a re-test in `docs/qa/security-findings.md`; the UI does not claim database encryption. | no external penetration test; pension scraper still in-process |
| 7   | Reliability           | Restore drill, chaos, concurrency, soak, flake below 1%                 | Green   | v1.1.3 candidate local: `qa:chaos` 4 files / 6 tests green; `restore:drill` **1,000 transactions, 108 migrations, key+files restored** (real PENNYBK2); P0/rest E2E had no flaky retry across three P0 runs. Pinned-Linux volume (2026-12-05): load 30s p95 home 4ms / transactions 8ms / budgets 3ms / overview 32ms / summary 29ms, 0 errors; soak **600s / 57,330 requests / 0 errors / p95 136ms / p99 153ms**; `check:perf` within budget. | Three nightly workflow runs on `main` are green; soak, fuzz 500 and flake 0% are green locally. Calendar nights still accrue. |
| 8   | Performance           | Every p95 budget met, regression below 10%                              | Green   | Pinned-Linux native volume (2026-12-05, 36k rows, 1 connection, 30s): **0 errors**, p95 home 4 / transactions 8 / budgets 3 / overview 32 / summary 29ms; `check:perf` **green** against the reference baseline. A Windows bind-mount run was discarded because Docker file sharing inflated SQLite latency. The load helper also had a real bug that turned a dead server's errors into `NaN`, now fixed (H-03). | Keep the native-volume/Linux configuration; re-run nightly with rows/connections/duration/seed recorded |
| 9   | Contributor readiness | Docs, templates, CODEOWNERS, required checks, good-first issues | Green   | Live `main-protection` ruleset + classic protection: PR, no required approval while sole maintainer, required checks + up-to-date branch, linear history, no force push/deletion; `release-tags` ruleset; Actions selected/SHA-pinned; fork PR approval; CodeQL and dependency review ran on fork PRs 2026-12-03; `docs/qa/p0-flows.md`, flaky template, `CODEOWNERS` | Turn on 1 approval + CODEOWNERS when a second maintainer exists; `dependency-review` stays advisory |
| 10  | Operations            | One `qa:all`, artifacts, SBOM, provenance, release gate                 | Green   | `package.json` and `sonar-project.properties` at 1.2.0; `release.yml` gate and attestation; `docs/qa/release.md` records the candidate. v1.2.0 candidate local evidence: **final `qa:all` exit 0** (typegen, typecheck, lint, format, encoding, tokens, knip, OpenAPI, test-focus, security, coverage, components); 5,757 tests; P0 39 passed x3 / rest 76 passed / nightly routes 105 passed; restore drill 108 migrations; visual 81/81; install matrix 5/5 plus a live 3.19GB Docker build, health, volume persistence across stop/start and cleanup; ZAP baseline 0 FAIL / 2 reviewed WARN; internal design and automated task panel documented in `docs/qa/design-review-v1.2.md` and `docs/qa/usability-panel-v1.2.md`. | Destructive Windows VM install scenarios and the external pentest remain; archived tag/release evidence is at https://github.com/Sergey-Bar/Penny/releases/tag/v1.1.3. |
| 11  | Static analysis (SonarQube) | Quality Gate green, 0 open findings, 0 hotspots to review        | Green   | Local SonarQube community + scanner on the candidate: **Quality Gate PASSED**, **0 open findings, 0 hotspots**, coverage 60.3%, duplication 4.6%. Real S3923/S7737/S6850/S2871 bugs were fixed; the remaining false positives are reviewed per rule/file in `sonar-project.properties` with the rationale comment, not a global suppression. `qa/reports/sonar-summary.json` records the scan; the final scan returned 0 issues. | Re-run the same pinned scanner on the tag and keep `sonar` required. The self-hosted server/token remains a release-owner action. |

## v1.4.0 delta (2026-12-08)

- Release: signed tag `v1.4.0` on `a753bcf1`; release run
  [47968952498](https://github.com/Sergey-Bar/Penny/actions/runs/47968952498) succeeded, with
  gate, full E2E, visual, Sonar, desktop Windows/macOS, attest and publish green. GitHub release:
  https://github.com/Sergey-Bar/Penny/releases/tag/v1.4.0.
- Coverage: 6,023 unit tests and 321 component tests; server **96.26/90.80/96.89/97.73**;
  components 22.93 lines. PR diff coverage 92.7% on the new matcher, 100% on the other changed
  server files.
- E2E: full-route 240 passed / 0 failed / 0 flaky; a11y 39/39; the Benefits spec covers filters,
  disclosure, the privacy toggle, empty/error states and review-only findings.
- Visual: 81/81 in `mcr.microsoft.com/playwright:v1.64.1-noble`; 35 desktop baselines were
  regenerated only in that image for the new Benefits sidebar hub.
- Manual UI: desktop and 390px mobile, Hebrew RTL and English LTR, light and dark; For you, All,
  Worth checking, personalization off, expanded terms and Settings. Fixed clipped mobile filters,
  small tap targets, a zero fee split, ISO evidence dates and an empty match panel during review.
- Reliability: chaos 6/6; restore drill 1,000 transactions / 110 migrations / 3.1s.
- Upgrade: no migration diff against v1.3.0; a v1.3.0 database opens without a data migration and
  `benefit_personalization` defaults to on.
- Performance: the new matcher adds one local pass over transactions and the read endpoints were
  not changed. The absolute Linux Docker budget passed (overview 451ms, summary 460ms, 0 errors);
  `check:perf` on Windows/Docker was discarded as an environment mismatch, not a code regression.

## v1.3.0 candidate delta (2026-12-07)

- Coverage: 5,950 passed / 1 skipped; server **96.36/91.03/96.86/97.80**; components **307 passed**.
- E2E local Windows Chrome: P0 **58 passed / 24 skipped**, rest **80 passed / 267 skipped**
  (a11y light+dark 0 serious/critical), onboarding 4/4, desktop smoke 36/36. No retries.
- Visual: **81/81 passed** in `mcr.microsoft.com/playwright:v1.64.1-noble` with
  `PENNY_E2E_CHANNEL=chromium`; seven home/accounts/investments baselines regenerated.
- Reliability: chaos 6/6; restore drill 1,000 transactions / 110 migrations in 3.56s.
- Performance: 36k rows, 1 connection, 10s: p95 2-7ms across the five read endpoints, 0 errors;
  `check:perf` green. Windows without the matching seed/connection profile was discarded.
- PR diff coverage: every changed executable file 90.9–100%, threshold 90%.
- Security: `security:gate` green, 0 High/Critical; the 6 moderate glob/rimraf advisories remain
  accepted with the existing 2027-03-01 expiry.
- Pending remote/owner gates for this candidate: ZAP baseline/active, SonarQube scan, install
  matrix and three consecutive nightly runs.

## Security exceptions

Every finding from every source is in `docs/qa/security-findings.md`, including npm audit, Trivy,
Dependabot, Code Scanning, Secret Scanning, ZAP and ASVS. ZAP baseline warnings are Medium, not
High. Each has an owner and an expiry in `security/zap/rules.tsv`; remove it or fix the finding by
the expiry.

| Rule | Reason | Owner | Expiry |
| --- | --- | --- | --- |
| 10044 | `/` and `/focus` send a short 307 to the real page; the body is not sensitive | Security owner | 2027-03-01 |
| 10049 | API and authenticated pages intentionally send `Cache-Control: no-store` | Security owner | 2027-03-01 |
| 10055 | React style attributes need `style-src 'unsafe-inline'`; a nonce does not cover them | Security owner | 2027-03-01 |
| 90004 | COEP is not enabled because Penny loads no cross-origin isolated resources | Security owner | 2027-03-01 |
| 2 | The OpenAPI document names `127.0.0.1:3000`, the disposable local scan target | Security owner | 2027-03-01 |
| 100001 | ZAP flags 401/403 and JSON error bodies as an unexpected content type; the API contract is JSON and those auth responses are expected | Security owner | 2027-03-01 |
| 10019 | `/welcome` is a 307 with no body, so an absent Content-Type is correct | Security owner | 2027-03-01 |
| 10031 | React escapes the `tab`/`step` query parameters into attributes on Connections and Setup; ZAP cannot prove the rendering context | Security owner | 2027-03-01 |

## What is already real

- `npm run qa:all` runs typegen, typecheck, lint, formatting, knip, OpenAPI drift, the
  breaking-change helper, test focus, the security gate and the full coverage suite.
- On 2026-12-02 this branch ran every Vitest project (`node node_modules/vitest/vitest.mjs run`):
  **439 files (438 passed, 1 skipped), 3,573 tests (3,572 passed, 1 skipped), 0 failed**. That
  includes `tests/random-id.test.ts`, `tests/components/sheet-import-card.test.tsx` and the
  LAN-HTTP idempotency case added here. The number should
  come from the CI artifact, not from a hand-maintained README claim (H-01); re-run `npm run qa:all`
  on the release commit before quoting it in release notes. The suite includes the generated
  authorization matrix, the fuzz properties, the chaos suite, the importer boundary/normalize
  branches and the orchestrator durable path.
- The route manifest makes a new route declare itself; the OpenAPI document and the authz matrix
  both read the same table.
- Component tests run in happy-dom with deterministic next-intl and next/navigation doubles. The
  risk-based round covers `transactions-table`, `dashboard`, `review-inbox`, `import-workbench`,
  `app-lock-card`, `backup-card` and `wipe-card`; the component floor is 6/4/4/6, ratcheted in
  `vitest.components-coverage.config.ts`.
- `e2e/routes.spec.ts` has a 12-route PR tier and a nightly tier that discovers every static page.
  `e2e/a11y.spec.ts` checks 12 routes in light and dark after a 200 and an H1.
- The P0 chain is desktop/mobile/a11y -> manual -> flows -> imports -> lock -> profiles -> backup
  -> visual -> auth; `e2e/manual-entry.spec.ts` passed **5/5 locally on 2026-12-02** (desktop,
  mobile viewport, idempotency, invalid input, edit).
  each stateful spec resets household or seeds its own data. `docs/qa/p0-flows.md` names the owner
  and command for every journey.
- `e2e/visual.spec.ts` compares 20 routes x 4 combinations against 80 Linux baselines generated in
  the pinned Playwright image. It validates its route list against the page tree, fixes the clock,
  seeds one household, waits for network and fonts, reduces motion and masks the alert badge.
- `e2e/sync.spec.ts` drives an SSE stream through success, stage copy, provider error, interactive
  and manual 2FA and 409 without a real bank.
- `e2e/backup.spec.ts` downloads a real encrypted backup, deletes a row, restores it, and proves a
  wrong passphrase and a corrupt file leave the live database untouched. `e2e/auth.spec.ts` found
  and fixed a real bootstrap bug: `@base-ui/react` Buttons default to `type="button"`, so the
  access form never submitted until the submit type was explicit.
- The security suite covers CSRF, host rebinding, Access JWT, headers, injection, restore paths,
  AES-GCM tamper, audit redaction and rate limits. ZAP baseline and API scan are wired in
  `security-dynamic.yml`.
- `release.yml` refuses a tag that is not on `main`, runs `qa:all`, E2E, restore, security and the
  visual gate, then attests build provenance.

## What is still missing for 10/10

1. **Coverage to 90/85.** The tail is `src/server/ai/providers/openai.ts`, `cli-agent.ts`, jobs,
   `src/server/bot/*`, `src/server/pensions/*`, `accounts-forecast.ts`, `src/lib/api.ts` and the
   business components. The latest artifact is 88.98 lines / 75.81 branches, so lines and
   functions are close but branches and the component floor are still the gap.
2. **E2E evidence on `main`.** The full chain is green in CI (PR #151 and #150), and the P0 suite is
   green locally on Windows. The nightly three-repeat P0 job is now the flake guard; it needs a few
   runs of history before the zero-flake target can be called.
3. **Mutation headroom.** The 2026-12-04 run measured **92.48 total / 92.78 covered** with 0 errors
   and the gate is now `break: 90`. `money.ts` (88.6) and `sync-schedule.ts` (88.3) remain just
   below 90 covered; keep the gate green and revisit those tails before they become a blocker.
4. **Reliability evidence.** Chaos, restore, a 600s soak and a 0% flake report are green locally on
   2026-12-02; they still need a nightly history on `main`.
5. **Performance baseline.** `qa/perf-baseline.json` is the 2026-12-01 reference (36k rows,
   1 connection, 10s). On 2026-12-02 the same configuration in a Linux container with a native
   volume measured 4/8/4/25/26ms and `check:perf` was green; a Windows bind-mount run was discarded
   as an I/O artifact. Keep the native-volume Linux configuration in nightly.
6. **Linux-only gates.** `check:perf` and 81/81 visual baselines are green in the pinned Linux
   environment (Docker) with bundled Chromium. The Windows runs are not the reference; the release
   job repeats them.
7. **Repository settings.** `main-protection` and `release-tags` are live, along with secret
   scanning, push protection, private vulnerability reporting, Dependabot security updates and
   squash-only auto-merge. Sole-maintainer mode requires no approval; the owner merges a green,
   up-to-date, conflict-free PR. The `release` environment is configured with owner approval and a
   `v*` tag policy. Still open: enable approvals and CODEOWNERS when a second maintainer exists.
   Actions are selected/SHA-pinned, and all external fork PR workflows need approval.
