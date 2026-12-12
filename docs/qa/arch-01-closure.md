# ARCH-01 closure evidence

**Gap:** ARCH-01, module boundaries and dependency direction.
**Milestone:** v2.1.
**Status:** implementation complete; the issue is not closed until a maintainer approves the merge
and attaches this evidence to the issue.

## What changed

- Added `docs/architecture/domains.md`: the domain map, allowed dependency direction and the rule
  that type-only imports may cross a boundary while value imports may not.
- Added `scripts/qa/check-architecture.mjs` and the `check:architecture` and `check:cycles` scripts.
  The gate fails on a new runtime cycle or a new value-import boundary violation. It reads
  `docs/qa/architecture-baseline.json`, which is now empty.
- Added `tests/architecture.test.ts`: import classification, runtime cycle detection, type-only
  crossing, domain mapping and a boundary violation.
- Removed all runtime cycles:
  - `projectBalance` lives in `src/lib/projection.ts`; `kids` and `plan` no longer import each
    other.
  - `getNextRunAt` and `readSettings` live in `src/server/sync/next-run.ts`.
  - `CAPTURED_PREFIX` and `matchCapturedCharges` live in
    `src/server/db/queries/captured-charges.ts`.
  - `SEED_CATEGORIES` lives in `src/server/db/seed-categories.ts`.
  - `StoryCard` lives in `src/components/recap/story-card.ts`.
  - Tip vocabulary lives in `src/lib/tips-types.ts`.
  - `sendSpendFeedback` and `sendSyncAlerts` live in `src/server/bot/feedback-send.ts`, so the
    bot/sync dynamic edge no longer closes a cycle.
- Wired the gate into `qa:all` and the CI `test` job.

## Evidence

```text
npm run check:architecture
check:architecture: 1215 files in app, components, hooks, i18n, lib, root, server domains
check:architecture: ok, 0 new runtime cycles and 0 new boundary violations (0 known cycles allowed)

npm run check:cycles
check:cycles: ok, 0 new runtime cycles across 1215 files (0 known)

npm run health:report
code health: 1215 files, 179210 lines
cycles: 0
```

Targeted regression tests:

```text
npm run test:unit -- tests/architecture.test.ts tests/captured-charges.test.ts tests/scheduler-core.test.ts tests/plan.test.ts
Test Files  4 passed (4)
Tests       34 passed (34)

npm run test:unit
Test Files  709 passed | 1 skipped (710)
Tests       6587 passed | 1 skipped (6588)

npm run test:components
Test Files  49 passed (49)
Tests       333 passed (333)

npm run test:coverage
Statements   : 96.05%
Branches     : 90.14%
Functions    : 97.18%
Lines        : 97.62%
```

The architecture test fails before the change (the old graph had a runtime cycle) and passes after.
The scheduler branch test was extended because moving `readSettings` and `getNextRunAt` changed its
branch denominator; the new cases cover a malformed last attempt, a lock held before a workspace,
shadow mode, a second exit-handler registration and an idempotent stop.

## Rollback

The changes are pure moves plus gates. Revert the PR to restore the old imports; no schema, data or
API change. The baseline file can be regenerated with
`npm run check:architecture -- --update-baseline`, but doing so only to admit a new cycle is not an
acceptable rollback.

## Not in this row

Complexity budgets and god-file splits are ARCH-02 and UX-10. The code-health report still lists
the largest files; this row does not claim those are fixed.
