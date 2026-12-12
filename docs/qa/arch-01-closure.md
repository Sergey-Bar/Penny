# ARCH-01 closure evidence

**Gap:** ARCH-01, module boundaries and dependency direction.
**Milestone:** v2.1.
**Status:** implementation and evidence are in `main` after the `origin/main` #708 merge. The issue is
not closed until a maintainer attaches this evidence and closes it.

## What is in main

- `docs/architecture.md` records the domain map, the allowed dependency direction and the rule that
  type-only imports may cross a boundary while value imports may not. TypeScript erases the former,
  so it is not a runtime dependency.
- `scripts/qa/check-architecture.mjs` rejects a new runtime cycle or a value edge that points the
  wrong way. It is wired into `qa:all` and the CI `test` job; `check:complexity` and
  `check:duplication` sit beside it.
- `tests/import-graph.test.ts` and `tests/complexity.test.ts` cover the graph and the budget.
- The runtime cycles are gone:
  - `projectBalance` lives in `src/lib/project-balance.ts`; `kids` and `plan` no longer import each
    other.
  - `getNextRunAt` and `readSettings` live in `src/server/sync/next-run.ts`.
  - `CAPTURED_PREFIX` and `matchCapturedCharges` live in
    `src/server/db/queries/captured-charges.ts`.
  - `SEED_CATEGORIES` lives in `src/server/db/seed-categories.ts`.
  - `StoryCard` lives in `src/components/recap/story-card.ts`.
  - Tip vocabulary lives in `src/lib/tips-types.ts`.
  - `sendSpendFeedback` and `sendSyncAlerts` live in `src/server/bot/feedback-send.ts`, so the
    bot/sync edge no longer closes a cycle.
- The size ratchet is `scripts/qa/complexity-budget.json`; a new file over 1,000 lines or 500
  decision tokens fails, and the seven current offenders are a shrink-only budget.

## Evidence

```text
npm run check:architecture
architecture: 1252 files, 0 cycle(s), 0 layer violation(s)

npm run check:complexity
check:complexity: 1252 files, 32756 decisions, 7 over the hard cap

npm run check:duplication
check:duplication: 0.53% duplicated over 1246 files

npm run test:unit
Test Files  740 passed | 1 skipped (741)
Tests       6789 passed | 1 skipped (6790)

npm run test:components
Test Files  51 passed (51)
Tests       339 passed (339)

npm run test:coverage
Statements   : 95.93%
Branches     : 90.00%
Functions    : 97.05%
Lines        : 97.48%
```

`tests/captured-charges.test.ts`, `tests/scheduler-core.test.ts`, `tests/import-graph.test.ts`,
`tests/complexity.test.ts` and the migration/key tests cover the moved modules. The full
`npm run qa:all` is green on the merge commit.

## Rollback

The changes are pure moves plus gates. Revert the merge or the specific commits to restore the old
imports; no schema, data or API change. Do not widen `complexity-budget.json` or add a boundary
exception merely to make a new coupling pass.

## Not in this row

Splitting the remaining god components is UX-10/ARCH-02; this row only proves the dependency graph
and the size ratchet. The code-health report still lists the largest files.
