# Penny v2.0.0 handoff

**Branch:** `release/v2.0.0` in `C:\Users\User\Downloads\Penny-main\Penny-main` (opened from tag `v1.4.0`).
**Source of truth:** `C:\Users\User\.local\share\kilo\plans\1796688094640-penny-v2-premium-comprehensive.md`.
Read the whole plan first. It wins over this note.

## Where the program stands (2026-12-08)

- **132 issues in scope. 71 closed with evidence comments; 61 open.**
- Phase 0 done: branch, CHANGELOG scope, `docs/qa/v2-release.md`, `v2-scorecard.md`,
  `v2-external-dependencies.md`, `v2-issue-ledger.json`, `npm run check:issues`.
- Phase 1 (all 50 issues) closed: money/FX normalization, normalized views, refunds, duplicates,
  pairing, rules with undo, VAT, price alerts, SQLCipher, TOTP 2FA, Telegram privacy, pension-debug
  cleanup, release gate, installer fixes.
- Phase 2 partial: `/` is the only Home (Today/Focus/Full), one navigation graph, `/more`,
  command-palette search for every setting, Russian core with English fallback, shared tokens,
  money/date formatters, state components, `/check:issues`, `/check:migrations`, upgrade test.
- Phase 3 partial: `/tax` (FIFO lots, sales, nominal/real gain, dividends, forms checklist) and
  `/pension` (funds, balances, inactive funds, liquidity, tracking/clearing guides).
- Phase 4 partial: encrypted `/vault`, `/household` with dated resource snapshots, external-payer
  ledger, child support with indexation/arrears, care-cost ledger, household structures +
  three checks, two-household dry run, shared-only roommate view, ownership share/origin on
  accounts and assets.
- Phase 5/6 partial: multi-currency ingestion, provider health/dead-letter, diagnostics, coverage
  and mutation gates, signed-tag release gate, ADRs/playbook; several epics still open.
- Last green run: `npm run test:unit` — **5,816 passed / 1 skipped**; typecheck, lint, format,
  encoding, tokens, release, knip, OpenAPI, security gate, server and component coverage green.

## Remaining issues (61)

- Phase 2 (11): #297 #298 #299 #391 #392 #398 #402 #404 #405 #395 #367
- Phase 3 (11): #162 #171 #173 #175 #176 #178 #206 #207 #209 #360 #364
- Phase 4 (14): #339 #342 #350 #354 #201 #202 #203 #204 #205 #208 #211 #213 #179 #177
- Phase 5 (15): #161 #166 #168 #169 #170 #174 #359 #366 #384 #385 #386 #389 #393 #394 #396
- Phase 6 (10): #159 #198 #229 #230 #231 #232 #233 #235 #238 #240

The ledger has the exact titles: `docs/qa/v2-issue-ledger.json`.

## Mandatory rules

1. Work on `release/v2.0.0`; do not open a parallel implementation of the same issues elsewhere.
2. Every change needs a test. Run at least the targeted tests and `npm run typecheck` + `npm run lint`
   + `npm run format:check` before a commit. Run `npm run qa:all` before calling a release milestone.
3. Commit with Conventional Commits. Never lower a gate or delete a test to get green. Never suppress
   a type/lint error; fix the root cause.
4. Every issue closes with a comment containing root cause, fix, tests/commands and evidence at the
   current commit, then update the ledger status and closure. `npm run check:issues` must end green.
5. Do not ask the user questions. Make safe product decisions, record them in the QA docs.
6. External dependencies that **block the tag** are recorded in
   `docs/qa/v2-external-dependencies.md`: native Russian review (#367), official tax/pension sources,
   a real Har HaBituach sample (#366), hands-on parity (#384), and the protected release environment.
   They do not block local code work.
7. Keep the untracked `docs/roadmap/ISSUES-2026-12.md` and `skills-lock.json` out of commits unless
   the user says otherwise.

## Suggested order (the plan's order)

1. Finish Phase 2: one-Home polish, nav/route pruning, state-component adoption, mobile first row,
   perceived speed, RU review readiness, and close the epics with evidence.
2. Phase 3: tax profile/lots/what-if/loss offset, pension first-class/annuity income/161d, debt and
   housing cockpits.
3. Phase 4: separation split/consent/POA/child-teen/payslip/benefits/estate.
4. Phase 5: multi-currency base, every AI provider, import presets, MCP write flag, portfolio
   analytics, card purchase-vs-billing month.
5. Phase 6: finish the engineering epics and docs, then Phase 7 release hardening and tag.

## Useful commands

```
npm run test:unit
npm run typecheck
npm run lint
npm run format:check
npm run check:migrations
npm run check:issues -- --coverage-only
npm run qa:all
npm run security:gate
npm run test:coverage
npm run test:coverage:components
npm run test:upgrade-v2
npm run test:db-encryption
npm run test:2fa
```

Evidence and scorecard: `docs/qa/v2-release.md`, `docs/qa/v2-scorecard.md`.
