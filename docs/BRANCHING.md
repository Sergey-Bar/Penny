# Branches, tags, labels and Project sync

## Branches

- One short-lived branch per change: `feat/<issue>-slug`, `fix/<issue>-slug`, `chore/<slug>`,
  `docs/<slug>` or `release/<version>`.
- The default branch is `main`; only a green PR is squash-merged. Delete the branch after merge.
- Never rewrite `main`, a release tag or a published branch.

## Tags

- A release tag is `vX.Y.Z`, annotated, signed and created on a reviewed `main` commit.
- Tags are immutable. A mistake gets a new patch tag; it is never moved or force-pushed.
- `npm run check:repo` fails a tag that is not `vX.Y.Z`.

## Labels

`.github/labels.yml` is the source of truth: `priority: p0..p3`, `phase: 0..6`,
`status: blocked`, `needs-repro`, `good first issue`, `enhancement` and `feedback`.
A new issue uses one priority and one phase; the roadmap generator uses the same vocabulary.

## Project sync

The GitHub Project mirrors the issue fields, not a second backlog:

| Issue field    | Project field  |
| -------------- | -------------- |
| priority label | Priority       |
| phase label    | Phase          |
| status label   | Status         |
| milestone      | Target release |
| assignee       | Owner          |

The release owner runs `npm run check:repo` and checks the mirror before tagging. A stale Project
row is fixed from the issue, never by editing the Project alone.

## Cleanup

`npm run check:repo` validates semver tags, the required labels and the CODEOWNERS coverage. Merged
branches are deleted after the release; the release record names the branch and the merge commit so
a cleanup is auditable.
