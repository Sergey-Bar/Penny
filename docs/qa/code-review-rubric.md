# Code review rubric

Every release candidate needs a review record before it is tagged. The record names the commit, the
reviewers and the outcome; a release without it is not releasable.

## Reviewers

| Change                                                                           | Required approvals                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------- |
| Auth, crypto, migrations, money math, import/export, CI/release, install scripts | CODEOWNER + one independent reviewer              |
| Product UI, docs, tests, non-sensitive refactors                                 | One reviewer (the CODEOWNER for a sensitive path) |

The author never approves their own change. If only one maintainer is available, the release is
marked **single-maintainer** in `docs/qa/release.md` and the independent-review gap is tracked by
DOC-08; it is not hidden.

## Rubric

1. **Correctness** - the change does what the issue says, and the issue's required closure is met.
2. **Money and dates** - one formatter (`money.ts`), one date path, no float-cent drift, no
   timezone drift; a new total reads a normalized view, not raw transactions.
3. **Data and privacy** - workspace/profile scoping, private/totals-only accounts, export/wipe and
   retention for any new table or column.
4. **Tests** - a regression test fails on the old behavior and passes on the new one; coverage and
   mutation floors stay green.
5. **Security** - no secret in logs, exports, prompts or URLs; a new route has a route policy,
   authz entry and OpenAPI contract.
6. **Accessibility** - keyboard path, visible focus, one H1, labelled controls, 200% reflow, RTL.
7. **Performance** - no N+1 on a list, no unbounded query, p95/LCP/bundle budgets stay green.
8. **Docs** - the runbook, schema, API or release note is updated when behavior changes.

## Record and rollback

- The review outcome and the two reviewer names go into the release section of
  `docs/qa/release.md`, next to the signed tag and gate evidence.
- A failed gate or a rollback opens a `needs-repro` issue with the failing command and log.
- Post-release checks use the same rubric on the published artifact; a regression is a new issue,
  not a silent edit to the release notes.
