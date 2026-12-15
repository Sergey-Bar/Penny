# GitHub settings for a trustworthy main

Settings are part of the QA system. These are the required values; a change needs a PR that
updates this file.

## Branch protection for `main`

Sole-maintainer mode, verified 2026-12-15. The repository has one maintainer, so a required
approval on every PR would deadlock the owner. The active ruleset `main-protection` (id 27269280)
enforces:

- Require a pull request before merging.
- No minimum approval count while there is one maintainer. **CODEOWNERS review is required** for
  the sensitive paths in `.github/CODEOWNERS` (money, security, migrations, release and container
  launch paths), with stale reviews dismissed on push.
- Require status checks (below) and require branches to be up to date before merging, so a green PR
  must also be conflict-free.
- Require linear history; squash-only merges; block force pushes and branch deletion.
- The owner merges a sensitive-path contribution with the repository **admin override** after every
  required check passes. GitHub does not let the sole owner approve their own code-owner review, and
  the ruleset bypass does not satisfy that review, so this is the honest sole-maintainer path. It
  cannot open a direct push to `main`.
- **Merge queue: off.** Branches-up-to-date and required checks are the control.

When a second maintainer is added, turn on one approval, approval of the last push, and
conversation resolution, and remove the owner admin override. Signed commits stay optional until the
contributor flow proves they are not a barrier. Until then, the override is recorded as an accepted
gap in `docs/qa/security-findings.md`.

## Required status checks

| Check (job name)    | Workflow                | Blocking on                                                                                                                |
| ------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `test`              | `ci.yml`                | typegen, typecheck, lint, format, knip, OpenAPI drift and break, test focus, security gate, coverage, restore drill, bench |
| `test-windows`      | `ci.yml`                | unit tests on Windows                                                                                                      |
| `e2e`               | `ci.yml`                | Playwright P0, the rest of the suite, desktop and a11y                                                                     |
| `visual`            | `ci.yml`                | 80 screenshots compared in the pinned Playwright Linux image                                                               |
| `v3-db`             | `ci.yml`                | PostgreSQL 17 schema, RLS, ETL, push, crash/resume and `restore:v3` against a real cluster; the release workflow gates `publish` on its own `v3-db` job too |
| `build`             | `ci.yml`                | production build                                                                                                           |
| `analyze`           | `codeql.yml`            | JavaScript/TypeScript analysis                                                                                             |
| `trivy`             | `ci.yml`                | filesystem, secret and misconfiguration scan                                                                               |
| `zizmor`            | `ci.yml`                | workflow linter                                                                                                            |
| `dependencies`      | `ci.yml`                | allowlist, signatures and audit gate                                                                                       |
| `dependency-review` | `dependency-review.yml` | Advisory; not required until a real fork PR proves it runs with the fork token                                               |

Do not require `trivy-image`; it runs on `main` only. `restore-drill` is a step inside `test`, not a
separate check. Nightly and weekly jobs (`qa-nightly`, `mutation`, `security-dynamic`) are release
gates, not required checks. The nightly `check:flake` report is evidence for the flaky issue, not a
required PR check.

`analyze` (CodeQL) is required and ran successfully on the first real fork PRs (2026-12-03).
`dependency-review` also ran successfully there but stays advisory to keep required checks small.
`visual` is required; its 80 Linux baselines are on `main`.

## CodeRabbit

`.coderabbit.yaml` was committed on 2026-12-10. It sets path-specific instructions for money,
security and privacy, migrations, UI and i18n, tests, scripts, dependencies and docs, and it ignores
generated output (`docs/roadmap/issues/**`, `coverage/**`, `.next/**`, `qa/reports/**`, `public/**`,
`test-results/**`).

- Review evidence is required on every PR. Resolve every critical or major finding before merge;
  a minor suggestion may be declined with a written reason.
- The config is not active until the owner installs the CodeRabbit GitHub App on
  `Sergey-Bar/Penny`. That installation is an owner action because an agent has no repository-admin
  access. Owner: repository owner. Expiry: 2026-12-31. Until then this row is an accepted gap, not a
  green gate.
- When installed, record the installation date in this file and make the CodeRabbit review a
  required check in the `main` ruleset. A silent install without a required check is drift.
- The CodeRabbit review never replaces SonarQube, `qa:all` or a human review of a sensitive path.

## Repository security

- Secret scanning and push protection: **on** (applied 2026-12-01). Non-provider patterns and
  validity checks are not available on this public repository through the API; both remain
  `disabled` and must be rechecked after a GitHub plan change.
- Private vulnerability reporting: **on** (confirmed 2026-12-01, see `SECURITY.md`).
- Dependabot security updates: **on**. Version updates: monthly, grouped, with the cooldown in
  `.github/dependabot.yml`.
- Actions: default `GITHUB_TOKEN` is read-only. **Applied 2026-12-01:** `allowed_actions=selected`
  with GitHub-owned, verified and four reviewed third-party patterns (`aquasecurity/trivy-action`,
  `zizmorcore/zizmor-action`, `zaproxy/action-baseline`, `zaproxy/action-api-scan`);
  `sha_pinning_required=true`. No self-hosted runners.
- Actions policy: **applied 2026-12-01**, fork PR workflows from all external contributors require
  approval; GitHub Actions cannot create or approve pull requests.
- Update branch: **on**, so a contributor or the owner can sync a behind PR from the GitHub UI.
- Environments: `release` requires owner approval, admins cannot bypass it, and it only accepts
  `v*` tags; the `publish` job uses it. `github-pages` is the only other environment.
- Code owners: `.github/CODEOWNERS`.
- Tag ruleset `release-tags` (id 28471611): creation, update, deletion and force-update of
  `v*.*.*` are limited to the bypassing owner. Signed tags are the policy; GitHub rulesets cannot
  require tag signatures alone.
- Auto-merge: **on**, squash only, delete the head branch. Merge commits and rebase merges are
  disabled at repository level; linear history and squash-only releases are the policy. A maintainer
  enables auto-merge after checking the diff; a contributor cannot.

## Auto-merge

Auto-merge is not a contributor feature and is never enabled by a bot. A maintainer enables it only
when all of these hold:

- every required check is green and no check passed only on a retry;
- the branch is up to date with `main`;
- the PR does not touch `/.github/`, `package.json`, `package-lock.json`, `security/`, `Dockerfile`,
  `docker-compose.yml`, `src/server/db/migrations/`, `src/proxy.ts`,
  `src/server/lib/{user-access,encryption,app-lock,portable-backup}.ts`,
  `src/server/remote-access/`, `scripts/service/`, `scripts/restore-drill.mjs`, or a test config;
- there is no new dependency and no lockfile change;
- no test was deleted, skipped or focused without a quarantine issue;
- the P0 E2E suite is green.

A sensitive path always needs a human review, even when every check is green. While there is one
maintainer, the owner reviews it directly; once a second maintainer exists, a CODEOWNER approval is
required. Dependabot may inherit auto-merge only for a non-sensitive dev dependency after CI; never
for the scraper stack, auth, crypto or database code.

## Labels

`area:*`, `type:test`, `good first test`, `security`, `flaky`, `needs-repro`, `breaking`,
`automerge`, `deps`, `documentation`. A `good first test` issue names the file to touch and the
assertion to add. A `flaky` issue names the owning spec, the first failing run and the quarantine
expiry.

## Quarterly review

Once a quarter a maintainer compares these settings with the live repository and records the date
and any difference in the QA scorecard. Settings drift is a finding, not a documentation edit.
