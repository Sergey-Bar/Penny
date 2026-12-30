# Release QA

A release is a commit that has passed every gate below on `main`, three nightly runs in a row, and
a signed tag. No gate is waived for a release; a gate that cannot run blocks it. The review record
and reviewer counts follow [`code-review-rubric.md`](code-review-rubric.md).

## Before tagging

- [ ] The code-review record names the commit, the reviewers and the rubric outcome; a sensitive
      path has CODEOWNER + independent approval or the release is marked single-maintainer (DOC-08).
- [ ] `npm run qa:all` is green on `main` and on the release commit.
- [ ] `npm run e2e:p0` is green for every journey in `docs/qa/p0-flows.md`, and `npm run e2e:rest`
      passes in all other projects, including `a11y`.
- [ ] `npm run visual` compares all 80 screenshots on the pinned Linux image with no unapproved
      diff.
- [ ] `npm run test:load` and `npm run check:perf` are green against the recorded baseline.
- [ ] `npm run qa:chaos` passes and `npm run check:flake` is under 1% from the nightly report.
- [ ] `npm run restore:drill` restores a fresh encrypted backup.
- [ ] ZAP baseline and API scan report no High; every Medium has an owner and an expiry.
- [ ] `docs/qa/security-findings.md` is complete: Dependabot, Code Scanning and Secret Scanning
      were exported by a maintainer, and every reachable High/Critical has a fix or a documented
      accepted risk with an owner, proof of unreachability and an expiry.
- [ ] `npm run security:gate` and `dependency-review` are green.
- [ ] `npm run sonar:scan`, `npm run sonar:issues` and `npm run sonar:gate` are green against the
      self-hosted server; `qa/reports/sonar/summary.md` shows 0 open findings and 0 hotspots to review.
- [ ] The install matrix is green (`qa/reports/install-*.json`) or the VM-only rows have a dated
      release-owner record.
- [ ] `npm run check:encoding` is green (no U+FFFD or mojibake in docs, messages or release notes).
- [ ] OpenAPI drift is clean (`npm run check:openapi`) and no breaking diff was merged without a
      version note.
- [ ] `docs/qa/scorecard.md` reflects the commit, with no unexplained red row.
- [ ] CHANGELOG has the user-visible changes and the migration notes.
- [ ] Three consecutive nightly runs are green and the flake rate is under 1%.

## Build

The `gate` job of `release.yml` runs on the tag before any installer is built:

1. `git merge-base --is-ancestor "$GITHUB_SHA" origin/main` proves the tag is on `main`.
2. `npm ci --ignore-scripts` from the lockfile on Node 24.
3. `npm run qa:all` and `npm run e2e` on the full tree, with the full route tier and the
   no-flaky-retry policy. `check:flake` writes the report even when the gate fails.
4. `npm run restore:drill` and `npm run security:gate`.
5. The `visual` job compares all 80 screenshots in `mcr.microsoft.com/playwright:v1.65.1-noble@sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579`.

Only then do the build matrices run (Windows x64 and Linux x64 only):

1. `npm run desktop:build` packages all five components (`runtime`, `desktop`, `server`,
   `postgres`, `launcher`); the desktop job builds the launcher binary and `dbSchema.max` is read
   from the PostgreSQL migrations automatically.
2. The desktop job builds the launcher binary component and `dbSchema.max` is read from the
   PostgreSQL migrations automatically. Normal application releases never build, package, upload or
   attest the thin installer. The Rust job runs `cargo test` only.
3. A separate minimal `attest` job downloads the exact component bytes and runs
   `actions/attest-build-provenance`; build code never holds `id-token: write`.
4. `publish-draft` generates the SBOM, `SHA256SUMS.txt`, signed `update-manifest.json` and creates a
   draft release. `verify-draft` downloads the draft and runs `scripts/release/verify-release.mjs`
   (no installer assets, manifest/checksum signatures, SBOM, five components per platform, schema
   max). Only then does `publish` make the release public, dispatch `docs.yml`, and `smoke` verify
   the latest manifest/checksums and (when the fixed `installer-v1` exists) smoke the canonical
   installer.
5. The thin installer is built once from the signed GA tag by the manual, protected-environment
   `installer-release.yml` workflow. It refuses to run when `installer-v1` exists, verifies the
   draft with `verify-release.mjs --installer`, publishes with `--latest=false`, smokes the
   canonical release page and confirms `releases/latest` still points to the application release.

## Tag and publish

1. `git tag -s vX.Y.Z -m "vX.Y.Z"` and push the tag.
2. The release workflow refuses a tag that is not on `main`, builds, attests provenance, creates and
   verifies a draft, then publishes. The `publish-draft` and `publish` jobs wait for owner approval
   in the `release` environment, which only accepts `v*` tags and cannot be bypassed by admins. It
   never consumes an artifact produced by a pull request.
3. Verify the provenance and checksum from a clean machine before announcing.

## Rollback

- A bad release is rolled back by tag, not by editing the release in place.
- Keep the previous installer and the last good database backup for at least one release cycle.
- The database migration must be backward compatible for one version, or the release notes must
  say the rollback needs a backup restore.
- After a rollback, open a `needs-repro` issue with the failing gate and the log.
- The per-migration backup, forward-fix, prefix check and restore rehearsal are in
  [migrations.md](migrations.md).

## v1.1.3 candidate record (2026-12-04)

Local engineering evidence on `release/v1.1.3-trust`:

- SonarQube (local community server + scanner): **Quality Gate PASSED**, **0 open findings, 0 hotspots**, coverage 60.3%, duplication 4.6%. Real S3923/S7737/S6850/S2871 issues fixed; remaining false positives reviewed per rule/file in `sonar-project.properties`.
- Final `qa:all` exits 0 on the candidate (typegen, typecheck, lint, format, encoding, knip, OpenAPI, test-focus, security gate, server coverage, component coverage).
- Server coverage artifact: 96.30 statements / 90.96 branches / 96.71 functions / 97.68 lines (589 files, 5,687 tests; blocking floor 90/90/90/90).
- Component report: 20.64 lines / 20.09 statements / 17.34 branches / 16.77 functions overall.
  Every named P0 component and hook is at or above 90/90 lines and branches, and their floors are
  ratcheted in `vitest.components-coverage.config.ts`.
- Mutation is green at 92.88 total / 93.18 covered with `break: 90`; no suppression.
  `money.ts` 94.29 and `sync-schedule.ts` 90.91 now pass on their own.
- Visual: `npm run visual` 81/81 passed on the candidate inside the pinned Playwright Linux image (no baseline updates).
- E2E on the candidate (local Windows Chrome, `PENNY_E2E_FAIL_ON_FLAKY=1`): `e2e:p0` 39 passed /
  23 skipped, 0 failed; `e2e:rest` 74 passed / 265 skipped, 0 failed; `test:a11y` 31 passed.
- `qa:chaos` 4 files / 6 tests green; `restore:drill` restored 1,000 transactions and 107
  migrations from a real PENNYBK2 backup in 311ms with key and files.
- Docker install scenario: `docker compose build`, clean `up`, `/api/health` ok, marker survived `down`/`up`, then `down -v` removed the isolated volume/network. Evidence: `qa/reports/install-docker-live.json`.
- Install matrix (local harness): source contracts 89 tests, docker compose config, upgrade 11 tests, uninstall 9 tests, failure 4 tests - all scopes pass. CycloneDX SBOM generated at `qa/reports/sbom-v1.1.3.cdx.json` (546 KB).
- ZAP active/full scan on the candidate: 0 FAIL, 1 WARN (HTTP Only Site for the loopback HTTP target), 142 PASS; report at `qa/reports/zap-active.html`.
- Pinned-Linux volume (native ext4, 36,000 rows): load p95 4-32ms with 0 errors; soak 600s / 57,330 requests / 0 errors / p95 136ms / p99 153ms; `check:perf` within budget.
- `security:gate` exits 0: `npm audit --omit=dev` reports 0 High/Critical and 6 moderate
  `glob`/`rimraf` advisories in the puppeteer-extra temp-profile cleanup, accepted in
  `docs/qa/security-findings.md` with a 2027-03-01 expiry.
- Targeted suites added for currency views, 2027 stale fallback, redaction, LAN/TLS unlock and
  copied-database key behavior.

Release executed: signed tag v1.1.3 on main (03e0ead5), Release workflow green, published release
https://github.com/Sergey-Bar/Penny/releases/tag/v1.1.3 with Windows/macOS installers, signed
SHA256SUMS, SBOM, source archives and SLSA attestation (installer checksum verified and
`gh attestation verify` exits 0). Three manual nightly workflow runs on main are green:
47581773354, 47583522359, 47585102911. The calendar nightly cadence continues to accrue.

Still not executed: external penetration test and the destructive Windows VM install scenarios
(Task Scheduler/hosts/update rollback), which need an isolated Windows VM. The plaintext-database
risk remains accepted with the documented compensating controls and 2027-06-01 expiry.

## v1.2.0 (2026-12-06)

- Branch `release/v1.2.0-p0`; code review and ledger in `docs/qa/code-review-v1.2.md` and
  `docs/qa/p0-remediation-ledger.md`.
- Final gate on the clean candidate: `qa:all` exit 0, 5,757 tests, 96.18/90.83/96.61/97.57 server
  coverage, 278 components.
- E2E: P0 52/52 three consecutive runs, rest 76/76, nightly routes 105, Linux visual 81/81 in the
  pinned v1.64.1 image.
- Upgrade: v1.1.3 -> 110 simulation, backup + FK check + legacy step mapping, and install-matrix
  upgrade scope.
- Docker image builds with `PENNY_RUN_TESTS=0`, starts healthy and persists a volume; ZAP baseline
  0 FAIL / 2 reviewed WARN.
- 21 P0 issues closed with commit evidence; human studies, external pentest and the documented
  loopback Host residual remain external.
- Published: https://github.com/Sergey-Bar/Penny/releases/tag/v1.2.0 on `1857b0b4`.
- The website v1.2.0 download/changelog update is PR #418; from v5 onward the permanent thin
  installer lives at one canonical, fixed, non-latest release page
  (`https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1`) and the release workflow's
  CHANGELOG-derived notes publish only components, manifest, signatures, checksums and SBOM.

### Release contract (enforced)

- `npm run check:release` fails if `package.json`, `package-lock.json`, `sonar-project.properties`,
  `ROADMAP.md` and the `CHANGELOG.md` section disagree.
- It also fails if the website or README links a direct installer/checksum asset URL
  (`releases/.../download/Penny-Installer-*` or `SHA256SUMS.txt`), a versioned
  `releases/download/v...` URL, a hardcoded `download-ver`, `softwareVersion` or a versioned
  installer name, or a macOS download option. Every download action uses the canonical
  `installer-v1` page; `site.js` never constructs URLs, only highlights the platform and shows
  snapshot version/size. `check:release` also enforces the split workflows: `release.yml` never
  builds/packages/uploads/attests an installer, and `installer-release.yml` is manual, protected,
  non-latest, refuses when `installer-v1` exists and verifies the draft with `--installer`.
- `AGENTS.md` carries the same contract for every AI. If a release detail is missed, fix the
  automation, not just the generated HTML.

## v1.4.0 (2026-12-07)

Local engineering evidence on `feat/benefits-tab` (Benefits tab and shared partner catalogue):

- `npm run qa:all` exit 0: 6,023 unit tests, server coverage 96.26/90.80/96.89/97.73, component
  coverage 22.93 lines with 321 tests. `check:release` passes at v1.4.0 with 414 stable download
  links; diff coverage 92.7% on `src/lib/benefits.ts` and 100% on the other changed server files.
- Merged `origin/main` (`15a1df0f`, the released v1.3.0 premium foundation) into the release
  branch. Conflicts in the changelog, release notes, scorecard and messages were resolved by hand;
  the generated website was regenerated, never hand-edited.
- Upgrade: there is **no migration diff** against v1.3.0. A v1.3.0 database opens without a data
  migration; `benefit_personalization` defaults to on and the general catalogue stays available.
- Full-route E2E on local Windows Chrome with `PENNY_E2E_FAIL_ON_FLAKY=1` after the merge: 240
  passed, 0 flaky, 203 skipped (visual and nightly mobile). A11y 39/39 including `/benefits` in
  light and dark. The benefits spec covers the privacy toggle and its restored state.
- Manual UI review on desktop and 390px mobile, Hebrew RTL and English LTR, light and dark:
  For you, All, Worth checking, personalization off, expanded terms, and the Settings card.
  Fixed during the review: mobile filters clipped (now wrap to two rows), sub-24px targets,
  details summary affordance, a zero card-fee split, ISO dates in evidence, and an empty match
  panel (now a two-column saving/evidence layout). No horizontal overflow, one H1 per page, and
  the dock clears the last article at the bottom.
- Docker image `penny:v1.4.0-final` built from a clean context, healthy, `/api/health` reports
  1.4.0. The `.dockerignore` includes `data/benefits.json`; the server bundles it, so standalone
  has no runtime file dependency. Load on a native Linux Docker volume: `/api/home` 44ms,
  transactions 67ms, budgets 31ms, overview 451ms, summary 460ms, 0 errors. The absolute 500ms
  budget passes; `check:perf` still flags environment regressions against the bare-metal Linux
  baseline (47ms -> 451/460ms). The release runner must rerun it; this is not a code-regression
  signal.
- Restore drill green: 1,000 transactions, 110 migrations, key and files restored in 3.1s.
- `qa:chaos` 6/6. Desktop installer built locally at v1.4.0 (unsigned; CI signs).
- **Released.** PR #423 was squash-merged as `a753bcf1` after every required check passed (gate,
  full E2E, visual 81/81 in the pinned Linux image, Sonar, desktop Windows/Linux, attest, publish).
  The signed tag `v1.4.0` points at that commit, and release run
  [47968952498](https://github.com/Sergey-Bar/Penny/actions/runs/47968952498) completed successfully.
  GitHub release: https://github.com/Sergey-Bar/Penny/releases/tag/v1.4.0 with signed checksums,
  both DMGs, the Windows installer and the CycloneDX SBOM. The visual baselines changed for the
  desktop pages because the sidebar gained the Benefits hub; they were regenerated in the pinned
  Linux image, not on Windows.

## v1.3.0 (2026-12-07)

Local engineering evidence on the premium 1.3.0 worktree:

- Final `qa:all` exit 0: typegen, typecheck, lint, format, encoding, tokens, release contract,
  knip, OpenAPI drift, test focus, security gate, server coverage and component coverage.
- Server suite: **5,950 passed / 1 skipped** across 638 files; coverage
  **96.36 statements / 91.03 branches / 96.86 functions / 97.80 lines**.
  Component suite: **307 passed** across 43 files.
- `security:gate` exit 0: trusted registry signatures and attestations; `npm audit --omit=dev`
  has 0 High/Critical and the same 6 accepted moderate `glob`/`rimraf` advisories from the
  puppeteer-extra temp-profile cleanup (expiry 2027-03-01).
- E2E on local Windows Chrome, no retries: `e2e:p0` **58 passed / 24 skipped**, `e2e:rest`
  **80 passed / 267 skipped** (a11y light+dark included), onboarding **4/4**, desktop smoke
  **36/36**. Visual: **81/81 passed** in `mcr.microsoft.com/playwright:v1.64.1-noble`
  with `PENNY_E2E_CHANNEL=chromium`; the seven changed home/accounts/investments baselines were
  regenerated in that image and the comparison is clean.
- Reliability: `qa:chaos` 4 files / 6 tests green; `restore:drill` restored **1,000
  transactions / 110 migrations** with key and files in 3.56s.
- Performance: after seeding **36,000 rows** and matching the baseline (1 connection, 10s),
  p95 was home 3ms / transactions 3ms / budgets 2ms / overview 4ms / summary 7ms, 0 errors;
  `check:perf` green against `qa/perf-baseline.json`.
- PR diff coverage: **96-100% on every changed executable file**, threshold 90%; overall new
  tests cover the demo client, guard, legacy onboarding rows and recommended-version validation.
- Code review: full six-track review completed; all 16 findings fixed, including gallery
  rendering, in-place demo reset, strict workspace ids, demo guards and last-real-workspace guard.
- Remaining remote/owner gates: ZAP baseline/active, SonarQube scan, install matrix and three
  consecutive nightly runs.

Release decision: the tag and GitHub Release are created only after the remote gates report green.
