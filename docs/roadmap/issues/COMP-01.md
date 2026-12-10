<!-- roadmap-key: COMP-01 -->
# [COMP-01] Competitive parity is not a maintained register

**Phase:** 0 (v2.0) · **Priority:** P1 · **Size:** S · **Baseline:** Partial
**Parent epic:** #426 · **Roadmap section:** 10.14 Cross-cutting product programs

## Context
The 2027 roadmap records gap **COMP-01** as **Partial**: Competitive parity is not a maintained register. The required closure is: Neutral register, table stakes, differentiators, quarterly refresh.

Parity without copying and without a second truth.

## User job
The team knows which table-stakes jobs are shipped or deferred, without naming a competitor in the product.

## Scope
**In scope:** Neutral register, table stakes, differentiators, quarterly refresh.

**Out of scope:** money movement, custody, trading, tax filing, bookkeeping filing, legal advice, representation and any surface that needs a licence to be useful.

**Not being built:** a second API layer, a hosted multi-tenant service, native mobile before the PWA gate, or a new surface without a removal candidate.

## Data model
Reuse the existing tables and views. If a new table or column is required, it ships with a migration test, foreign-key coverage, export, wipe, restore and retention notes.

## Security and privacy
Every new route needs an authz entry and a test. Credentials never leave the local secret store and are redacted from logs, AI payloads and support bundles.

## Data integrity
The change must not double count, drop a pending row, treat a refund as income, pair an unrelated transfer, overwrite a newer balance or lose the original currency amount.

## Failure modes
Empty, stale, missing, duplicate, provider down, timeout, rate limit, partial write, retry and idempotency. Every state has visible copy and a deterministic fallback; an ambiguous duplicate goes to review, never a silent drop.

## Implementation guide
1. Read the phase epic, the roadmap section and the owning module before editing.
2. Start in the neutral internal parity register; never add a competitor name to the plan, product, UI, docs or marketing.
3. Write or extend the failing test or fixture first.
4. Keep the change atomic and behind a flag or additive gate when the blast radius is not trivial.
5. Update copy in `he.json`, `en.json` and `ru.json`, and the docs where behavior changes.
6. Run the gates listed below and attach evidence to the PR.

## Full prompt

```text
You are implementing COMP-01 in the Penny repository.

Repository: Sergey-Bar/Penny (local checkout root)
Read first: ROADMAP.md, docs/roadmap/PLAN-2027.md, the phase epic, the owning module and its tests
Goal: Neutral register, table stakes, differentiators, quarterly refresh
User job: The team knows which table-stakes jobs are shipped or deferred, without naming a competitor in the product.
Current behavior: Competitive parity is not a maintained register (baseline: Partial).
Desired behavior: Neutral register, table stakes, differentiators, quarterly refresh
Scope: Neutral register, table stakes, differentiators, quarterly refresh
Non-goals: money movement, custody, advice, filing; no new unowned surface
Data model: Reuse the existing tables and views. If a new table or column is required, it ships with a migration test, foreign-key coverage, export, wipe, restore and retention notes.
Data integrity: The change must not double count, drop a pending row, treat a refund as income, pair an unrelated transfer, overwrite a newer balance or lose the original currency amount.
Security and privacy: Every new route needs an authz entry and a test. Credentials never leave the local secret store and are redacted from logs, AI payloads and support bundles.
Failure modes: empty, stale, missing, duplicate, provider down, timeout, rate limit, partial write, retry and idempotency. Each state has visible copy and a deterministic fallback.
Implementation steps:
1. Reproduce the gap with a failing test, fixture or seed before changing behavior.
2. Start in the neutral internal parity register; never add a competitor name to the plan, product, UI, docs or marketing.
3. Keep a non-trivial change behind a feature flag or an additive gate.
4. Update user copy in he/en/ru and the docs where behavior changes.
5. Attach evidence: command, output, row counts, duration and seed.
Acceptance criteria:
- Neutral register, table stakes, differentiators, quarterly refresh is true on the release commit.
- The regression test fails before the change and passes after.
- npm run qa:all passes and no existing gate or test is weakened.
Tests:
- Unit, integration, E2E, visual and accessibility where applicable.
- Data integrity: duplicate sync, re-import, pending plus actual, refund, deleted row, restored backup.
- Migration and restore if the schema changes.
Commands:
- npm run qa:all
- npm run test
Do not:
- Add a dependency without approval.
- Weaken an existing test or gate.
- Add a new surface without a removal candidate.
- Use real bank data, secrets, competitor names or advice language.
Output:
- A focused PR with tests, docs and evidence.
- A short summary of changed files, risks and rollback.
```

## Acceptance criteria
- [ ] Neutral register, table stakes, differentiators, quarterly refresh is true on the release commit, proven by an automated check.
- [ ] A regression test fails before the change and passes after.
- [ ] `npm run qa:all` passes and no existing gate or test is weakened.
- [ ] The relevant integration, E2E, accessibility and performance layers pass, or the PR states why a layer does not apply.
- [ ] Evidence is attached: command, output, fixture or seed, row counts and duration.
- [ ] Junk gate answered: household job, gap ID, test, owner and removal candidate.
- [ ] No secret, real bank data, competitor name or advice language.

## Test plan
- **Unit:** pure logic named in the closure, with empty, zero, negative, boundary-date and multi-currency cases where applicable.
- **Integration:** the DB or job boundary this change touches, or an explanation why none applies.
- **E2E:** the household job above, including the empty, stale and error states.
- **Visual:** not applicable unless the change alters a rendered surface; state why in the PR.
- **Accessibility:** not applicable unless the change adds or edits a control; state why in the PR.
- **Performance:** the route or import budget at 36k rows, and the 100k-row limit where data volume changes; bundle delta when UI changes.
- **Data integrity:** duplicate sync, re-import, pending plus actual, refund, deleted row, restored backup.
- **Migration and restore:** backup, migration, foreign-key check, rollback or forward-fix, and the same totals after restore.
- **i18n:** every key, plural, date, currency, RTL and fallback in he/en/ru.
- **Security:** authz and redaction on any touched route; otherwise state why none applies.
- **Manual:** the exact reviewer steps with expected result and one negative case.

## Evidence
- Command and full output.
- Fixture, seed or synthetic statement used.
- Row counts before and after, and the expected-versus-actual total where money is involved.
- Screenshot or recording for a UI change, in Hebrew and English, light and dark.

## Docs and changelog
Update the owning guide under `docs/`, the user copy in he/en/ru, and `CHANGELOG.md` when the change ships. The reviewer is the area owner named on the phase epic.

## Rollback
Prefer a feature flag or an additive gate that can be removed without a data change. If the change touches schema or imported data, document the forward-fix or restore path and prove it in the migration test.

## Community
Area: competitive. Size: S. Priority: P1. Labels: roadmap, type:task, area:competitive, priority:P1, phase:0, size:S, help wanted. Mentor: the area owner. Reviewer: one reviewer, plus a second for money, security, migrations or release automation.

## No-gap check
Closes **COMP-01** and one household job. It does not create a new unowned gap. If it needs another issue, add `Blocked by #...` before starting.
