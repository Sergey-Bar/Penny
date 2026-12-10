<!-- roadmap-key: DOM-13 -->
# [DOM-13] National Insurance and tax-refund center

**Phase:** 4 (v2.4) · **Priority:** P1 · **Size:** L · **Baseline:** Partial
**Parent epic:** #430 · **Roadmap section:** 10.10 Israeli domain depth

## Context
The 2027 roadmap records gap **DOM-13** as **Partial**: National Insurance and tax-refund center. The required closure is: Employee/self-employed/reduced/ceiling, maternity, unemployment, disability, old age, survivors, child allowance, income supplement, LTC; Forms 135/867/1320/1325, section 46, credit points, refund estimate.

Israeli depth is the differentiator global apps cannot copy quickly.

## User job
A household can plan tax, pension, housing, insurance, car and debt without advice, from stored facts.

## Scope
**In scope:** Employee/self-employed/reduced/ceiling, maternity, unemployment, disability, old age, survivors, child allowance, income supplement, LTC; Forms 135/867/1320/1325, section 46, credit points, refund estimate.

**Out of scope:** money movement, custody, trading, tax filing, bookkeeping filing, legal advice, representation and any surface that needs a licence to be useful.

**Not being built:** a second API layer, a hosted multi-tenant service, native mobile before the PWA gate, or a new surface without a removal candidate.

## Data model
Every parameter has a publisher, URL, year, checked date and named annual reviewer. Every calculator has a formula, a golden test and a no-advice label.

## Security and privacy
No advice, no recommendation, no filing and no representation in copy or output.

## Data integrity
The change must not double count, drop a pending row, treat a refund as income, pair an unrelated transfer, overwrite a newer balance or lose the original currency amount.

## Failure modes
Empty, stale, missing, duplicate, provider down, timeout, rate limit, partial write, retry and idempotency. Every state has visible copy and a deterministic fallback; an ambiguous duplicate goes to review, never a silent drop.

## Implementation guide
1. Read the phase epic, the roadmap section and the owning module before editing.
2. Start in the domain engine, its calculator, its source register and the domain cockpit.
3. Write or extend the failing test or fixture first.
4. Keep the change atomic and behind a flag or additive gate when the blast radius is not trivial.
5. Update copy in `he.json`, `en.json` and `ru.json`, and the docs where behavior changes.
6. Run the gates listed below and attach evidence to the PR.

## Full prompt

```text
You are implementing DOM-13 in the Penny repository.

Repository: Sergey-Bar/Penny (local checkout root)
Read first: ROADMAP.md, docs/roadmap/PLAN-2027.md, the phase epic, the owning module and its tests
Goal: Employee/self-employed/reduced/ceiling, maternity, unemployment, disability, old age, survivors, child allowance, income supplement, LTC; Forms 135/867/1320/1325, section 46, credit points, refund estimate
User job: A household can plan tax, pension, housing, insurance, car and debt without advice, from stored facts.
Current behavior: National Insurance and tax-refund center (baseline: Partial).
Desired behavior: Employee/self-employed/reduced/ceiling, maternity, unemployment, disability, old age, survivors, child allowance, income supplement, LTC; Forms 135/867/1320/1325, section 46, credit points, refund estimate
Scope: Employee/self-employed/reduced/ceiling, maternity, unemployment, disability, old age, survivors, child allowance, income supplement, LTC; Forms 135/867/1320/1325, section 46, credit points, refund estimate
Non-goals: money movement, custody, advice, filing; no new unowned surface
Data model: Every parameter has a publisher, URL, year, checked date and named annual reviewer. Every calculator has a formula, a golden test and a no-advice label.
Data integrity: The change must not double count, drop a pending row, treat a refund as income, pair an unrelated transfer, overwrite a newer balance or lose the original currency amount.
Security and privacy: No advice, no recommendation, no filing and no representation in copy or output.
Failure modes: empty, stale, missing, duplicate, provider down, timeout, rate limit, partial write, retry and idempotency. Each state has visible copy and a deterministic fallback.
Implementation steps:
1. Reproduce the gap with a failing test, fixture or seed before changing behavior.
2. Start in the domain engine, its calculator, its source register and the domain cockpit.
3. Keep a non-trivial change behind a feature flag or an additive gate.
4. Update user copy in he/en/ru and the docs where behavior changes.
5. Attach evidence: command, output, row counts, duration and seed.
Acceptance criteria:
- Employee/self-employed/reduced/ceiling, maternity, unemployment, disability, old age, survivors, child allowance, income supplement, LTC; Forms 135/867/1320/1325, section 46, credit points, refund estimate is true on the release commit.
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
- [ ] Employee/self-employed/reduced/ceiling, maternity, unemployment, disability, old age, survivors, child allowance, income supplement, LTC; Forms 135/867/1320/1325, section 46, credit points, refund estimate is true on the release commit, proven by an automated check.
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
- **Migration and restore:** no schema change expected; if one appears, the migration, export, wipe and restore tests are mandatory.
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
Area: domain. Size: L. Priority: P1. Labels: roadmap, type:task, area:domain, priority:P1, phase:4, size:L, needs:source, israel. Mentor: the area owner. Reviewer: one reviewer, plus a second for money, security, migrations or release automation.

## No-gap check
Closes **DOM-13** and one household job. It does not create a new unowned gap. If it needs another issue, add `Blocked by #...` before starting.
