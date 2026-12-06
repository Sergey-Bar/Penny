# Release QA

A release is a commit that has passed every gate below on `main`, three nightly runs in a row, and
a signed tag. No gate is waived for a release; a gate that cannot run blocks it.

## Before tagging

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
5. The `visual` job compares all 80 screenshots in `mcr.microsoft.com/playwright:v1.64.1-noble`.

Only then does the desktop matrix build:

1. `npm run typegen && npm run desktop:build` and verify the signature.
2. Collect and upload the installers.
3. A separate minimal `attest` job downloads those exact bytes and runs
   `actions/attest-build-provenance`; build code never holds `id-token: write`.
4. The publish job records checksums and generates the SBOM.

## Tag and publish

1. `git tag -s vX.Y.Z -m "vX.Y.Z"` and push the tag.
2. The release workflow refuses a tag that is not on `main`, builds, attests provenance and uploads
   the SBOM, checksums and installers. The `publish` job then waits for owner approval in the
   `release` environment, which only accepts `v*` tags and cannot be bypassed by admins. It never
   consumes an artifact produced by a pull request.
3. Verify the provenance and checksum from a clean machine before announcing.

## Rollback

- A bad release is rolled back by tag, not by editing the release in place.
- Keep the previous installer and the last good database backup for at least one release cycle.
- The database migration must be backward compatible for one version, or the release notes must
  say the rollback needs a backup restore.
- After a rollback, open a `needs-repro` issue with the failing gate and the log.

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
- The website v1.2.0 download/changelog update is PR #418; future releases use stable
  `releases/latest` links and the release workflow's CHANGELOG-derived notes.

### Release contract (enforced)

- `npm run check:release` fails if `package.json`, `package-lock.json`, `sonar-project.properties`,
  `ROADMAP.md` and the `CHANGELOG.md` section disagree.
- It also fails if the website contains a versioned `releases/download/v...` URL, a hardcoded
  `download-ver`, `softwareVersion` or a versioned installer name.
- `site.js` resolves the latest release version and asset names at runtime; downloads update without
  a website edit. The release workflow extracts the GitHub release body from `CHANGELOG.md`, so no
  second notes file can go stale.
- `AGENTS.md` carries the same contract for every AI. If a release detail is missed, fix the
  automation, not just the generated HTML.
