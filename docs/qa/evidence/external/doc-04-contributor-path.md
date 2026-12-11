# DOC-04 · Contributor path and good-first issues

**Owner:** Community owner · **Status:** open · **Closure:** Verified by a new contributor per quarter

## What this must prove

A person outside the project can find a first issue, get a review and merge a small change without
private help. The path is verified by a real contributor each quarter.

## Repository side (already in place)

- `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `.github/labels.yml`, `CODEOWNERS`.
- Issue templates with the gap id, the household job, tests, docs and a removal candidate.
- A good-first label and at least three unassigned issues that do not need production data.
- `npm run qa:all` runs locally from a clean clone; the PR template names the gates.

## Contributor side (the evidence)

- One new contributor per quarter completes a good-first issue.
- The review finds no undocumented local knowledge; the contributor did not need a private call.
- The PR includes a test and a doc change, and `qa:all` is green on their machine.
- Feedback is recorded: what was unclear, what was fixed in the docs, and the time to first review.

## Artifacts in `artifacts/doc-04/`

- `good-first-issues.md` — the labelled list and what each teaches.
- `first-pr.md` — the contributor, the issue, the PR link, review rounds and merge date.
- `feedback.md` — the contributor's notes and the docs fixes made from them.
- `quarterly.csv` — `quarter,contributor,issue,pr,merged_at,needed_private_help`.

## Exit checklist

- [ ] One external contributor merged a good-first issue this quarter.
- [ ] No private help needed; docs fixed where it was.
- [ ] `qa:all` green for their PR.
- [ ] The next quarter's good-first list is ready.
