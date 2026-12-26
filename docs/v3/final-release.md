# Penny v3 final engineering release

**Status:** 2026-12-15. v3.0.0 was published as the final self-hosted/PWA engineering release;
3.0.1-3.0.5 are published bug-fix patches. It is not a market GA: external signing, penetration
testing, legal/privacy review, native Russian review and real-device/beta evidence remain open in
`docs/qa/v3.0-release.md`. The release workflow is the only publisher; this document is the operator
handoff.

**Patches 3.0.1-3.0.5:** add Coinbase accounts pagination and held funds, exchange rate-limit
retries, YTD-at-new-year and website download accuracy, plus the release-image,
full-route H1 and macOS payload fixes. No schema or migration changes. The contract below applies to
the patch tags too.

## What is in scope

- PostgreSQL 17 schema, RLS, ETL, sync API, embedded cluster and restore drill.
- `/v3` hubs, `/v3/planning` finance engines, `/share` and browser push subscriptions.
- v2.2 SQLite remains the rollback runtime for the legacy route surface.
- Windows installer with embedded PostgreSQL; macOS is source/Docker unless its binaries are
  verified and documented otherwise.

Out of scope: the legacy repository port (tracked in `docs/v3/legacy-port.md`), planning engines on
real household data, the offline mutation queue, live upgrade hooks, Open Banking contracts, store
submission, Russian native review and a market GA claim.

## Gates

Run these before creating a tag. A gate that did not run is not green.

```bash
npm run qa:all
npm run test:v3
npm run restore:drill
npm run restore:v3
npm run e2e
npm run test:a11y
npm run visual
npm run qa:install
npm run security:gate
npm run check:release
npm run release:notes
```

`test:v3` needs Docker (`postgres:17-alpine`) or `PENNY_TEST_PG_URL`. CI and the release workflow
provide one. The release workflow's `v3-db` job runs the suite at 100k and 1M ETL rows and runs
`restore:v3`; `publish` depends on that job.

`npm run visual` must run in the pinned `mcr.microsoft.com/playwright:v1.65.1-noble` image (same
version as `@playwright/test`; the tag and digest are enforced by `check:repo`). Do not update baselines
from Windows. The 40x3 visual matrix remains a known limit; the existing Playwright gate is the
release gate.

## Upgrade path

1. Fresh v3 install: apply `npm run v3:db:migrate`, bootstrap the app role, then seed. v3 is not an
   in-place upgrade of the SQLite file.
2. Existing v2.2 household: keep `penny.db`, run the ETL into a fresh PostgreSQL database, verify
   counts and checksums, then switch `PENNY_DATABASE_URL`. The SQLite file is not modified.
3. Embedded Windows: the installer owns a PostgreSQL cluster under the per-user data folder, runs
   the first-run ETL from `penny.db`, verifies counts and opens `/v3`.
4. Rollback: stop the v3 process and run the v2.2 build against the unchanged `penny.db`. The
   `restore:drill` (v2.2 portable backup) is mandatory before the tag because it is the rollback
   path.

## Recovery

- `npm run restore:drill` restores a v2.2 PENNYBK2 backup and verifies the database, key and files.
- `npm run restore:v3` runs a real `pg_dump -Fc` and `pg_restore` into a fresh PostgreSQL database
  and verifies counts, checksums and RLS.
- PITR is operator-owned. Penny does not configure WAL archiving and does not claim point-in-time
  recovery. An operator who needs it must run and test their own archive/restore procedure.

## Publishing a release

1. Bump `package.json` and add a matching `## [x.y.z] - YYYY-MM-DD` CHANGELOG section.
2. Run `npm run check:release`; it enforces the lockfile, Sonar version, ROADMAP version and the
   stable website download links.
3. Create a signed tag on `main`: `git tag -s v3.0.0 -m "Penny v3.0.0"`, verify with `git tag -v`
   and push both `main` and the tag.
4. Run the release workflow and approve the `release` environment. The workflow requires a verified
   signed tag, `PENNY_UPDATE_SIGNING_KEY`, a green `qa:all`, E2E, visual, the v3 database job, the
   installers and the signed checksum list.
5. Verify `gh release view v3.0.0`, the installers, `SHA256SUMS.txt`, `SHA256SUMS.txt.sig`, the SBOM
   and the `releases/latest` links. Record the run ID in `docs/qa/v3.0-release.md`.

If a tag or release fails after publication, do not reuse the tag. Document the failure and plan a
patch version as a separate decision. The release workflow is the only publisher; never hand-edit
release notes or download URLs.

## Patch releases

A patch (`3.0.5`) is a separate decision from this plan. It follows the same contract: bump all
version markers in one change, add a CHANGELOG section, run `check:release`, and use a new signed
tag. Do not move `v3.0.0`.

## Open external packages

| Package | Why it is open | What closes it |
|---|---|---|
| Windows code signing and macOS notarization | Certificates and an Apple/Windows identity cost money | Owner supplies certificates and the signing environment |
| External penetration test and legal/privacy review | Paid vendor and a lawyer | Owner contracts the review and files the evidence |
| Native Russian review | Needs a native speaker | A native reviewer signs off the machine translation |
| Real-device matrix | No physical devices on this machine | Device lab or beta households |
| 20-50 beta households and three nightly cycles | Requires people and calendar time | Owner recruits the cohort |
| Open Banking provider contracts | Commercial contracts, credentials and bank approvals | Provider agreements and credentials |
| App Store / Play submission | Account, reviewer access and signing identity | Owner accounts and a signed build |
| macOS PostgreSQL binaries | Not verified on macOS ARM64/x64 here | Verify `fetch-postgres.mjs` and the DMG, or ship Windows-only |

## Evidence

- `docs/qa/v3.0-release.md`: gate matrix, measured commands and the skip register.
- `docs/v3/status.md`: what is delivered and what remains.
- `docs/v3/postgres.md`: schema, RLS, ETL, restore and PITR restriction.
- `docs/v3/inventory.md`: generated route/page/migration inventory.
- `qa/reports/`: generated inventory, ETL stress and restore drill reports. Reports are local QA
  artifacts; the commands that produce them are tracked.
