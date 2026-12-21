# Security findings register - v1.2.0

One row per finding, from every source. A finding may be fixed, mitigated or accepted, but never
silently suppressed in `.trivyignore`, `security/zap/rules.tsv`, an npm audit flag or a GitHub
alert. An accepted risk needs an owner, expiry, evidence that the path is not reachable in the
product, and a re-test command.

Last reviewed: 2026-12-20.

Trivy image/fs/config scans and ZAP are internal security evidence. They are not an adversarial
penetration test; that remains an external gate owned by the maintainer (see `MKT-03`).

## Export before the release gate

Exported on 2026-12-02 with the maintainer token (`gh auth status`: account `Sergey-Bar`). A fresh
export is still required on the release commit; the result is recorded below.

```bash
gh api repos/Sergey-Bar/Penny/dependabot/alerts?state=open
gh api repos/Sergey-Bar/Penny/code-scanning/alerts?state=open
gh api repos/Sergey-Bar/Penny/secret-scanning/alerts?state=open
npm audit --json
npm run security:outdated
npm run security:audit
npm run security:gate
```

Never commit a raw Secret Scanning or alert export that contains a secret. Store a filtered summary
in `qa/reports/` (ignored) or reference the GitHub URL.

## Register

| Source                    | Alert id                                                  | Severity | Package / path                                                                                                 | Reachable in product                                                                 | Evidence / re-test                                                                                                  | Decision           | Owner          | Expiry     |
| ------------------------- | --------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ------------------ | -------------- | ---------- |
| npm audit (prod)          | GHSA-jmr9-qjv8-65gv                                       | High     | `extract-zip@2.0.1` via `@puppeteer/browsers@2.13.2` -> `puppeteer@24.43.1` -> both scraper libraries            | No: Penny never downloads a browser (`PUPPETEER_SKIP_DOWNLOAD`, system Chromium)      | `npm audit --omit=dev`, `npm ls extract-zip --all`; remove when both scrapers accept Puppeteer 25                   | Accept (documented) | Security owner | 2027-03-01 |
| npm audit (prod)          | GHSA-7pqw-9j4j-h8q3                                       | High     | `extract-zip@2.0.1`, same path                                                                                 | No, same path                                                                        | Same as above                                                                                                       | Accept (documented) | Security owner | 2027-03-01 |
| Trivy image               | CVE-2026-19693                                            | High     | `extract-zip@2.0.1`, same path                                                                                 | No, same path                                                                        | `.trivyignore` entry names this file and the package; re-run `trivy-image` on the release commit                     | Accept (documented) | Security owner | 2027-03-01 |
| npm audit (prod)          | glob/rimraf advisory set                                  | Moderate | `glob@<=14.0.5` <- `rimraf@2.x/4-6` <- `puppeteer-extra-plugin-user-data-dir` <- stealth <- `israeli-pension-scrapers` | No: custom scraper temp-profile cleanup only; no attacker-controlled root/cwd or ignore pattern | `npm audit --omit=dev --json` (6 moderate, 0 High/Critical); `security:gate` exits 0; remove when the plugin updates rimraf/glob | Accept (documented) | Security owner | 2027-03-01 |
| GitHub Dependabot         | #30 `GHSA-c6wh-w8c3-cv3g` / `CVE-2026-144291`             | Moderate | `glob@7.2.3` <- `@electron/asar@3` (electron-builder), `temp` -> `rimraf@2` (electron-winstaller) and `rimraf@3` (puppeteer-extra-plugin-user-data-dir) | No: the advisory hits glob 14's `Ignore`/`slashRoot` code, which 7.2.3 does not contain; callers pass repo-owned roots and no ignore pattern | `npm ls glob --all` shows only 7.2.3; reviewed `glob/common.js` for the absent `slashRoot`; dismissed **not_used** on 2026-12-10 and again on 2026-12-15 after Trivy re-uploaded it as code scanning alert #21; revisit when a parent accepts glob `>= 14.0.6` | Accept (documented) | Build owner | 2027-03-01 |
| GitHub Code Scanning      | #22 (Trivy `DS-0026`)                                     | Note     | `docker/egress/Dockerfile` — long-running tinyproxy/socat egress container | No: container health only; a listening port is the correct liveness signal | **Fixed** by adding `HEALTHCHECK nc -z 127.0.0.1 8888`; re-run the Trivy config scan on the fix commit | Fixed | Ops owner | - |
| GitHub Code Scanning      | #25 (Trivy `DS-0026`)                                     | Note     | `deploy/v3/Dockerfile.migrate` — one-shot migration container | No: the container applies migrations and exits; there is no service to probe | `docker compose run --rm migrate` exit code is the health signal; a `HEALTHCHECK` would report unhealthy after the expected exit. Dismissed **won't fix** on 2026-12-15 | Accept (documented) | Ops owner | 2027-03-01 |
| Trivy image               | CVE-2026-56876                                            | High     | `extract-zip@2.0.1`, same path                                                                                 | No, same path                                                                        | Same as above                                                                                                       | Accept (documented) | Security owner | 2027-03-01 |
| npm audit (dev)           | minimatch advisory range `7.0.0 - 11.0.7`                 | Moderate | `minimatch@9.0.9/10.2.6` through `@electron/universal`, `app-builder-lib`, `@stryker-mutator/core` | No: build, packaging and mutation tools only; never shipped to a user                 | **Fixed** by `minimatch@11.0.10` overrides; `npm audit` has no minimatch finding, `desktop:build` and `qa:all` pass | Fixed              | Build owner    | -          |
| npm audit (dev)           | node-tar advisory set                                     | High     | `tar@7.5.23` via `electron-builder`/`app-builder-lib` and `@electron/rebuild` -> `node-gyp`                    | No: packaging and native rebuild only, on a maintainer machine or CI                  | **Fixed** by the `tar@8.0.5` override; `npm audit` has no tar finding, `desktop:build` and `qa:all` pass              | Fixed              | Build owner    | -          |
| Trivy image               | full scan: 139 HIGH/CRITICAL (135 High, 4 Critical) + 4 node High | High/Critical | Runtime image | No fix exists yet for the remaining findings | `trivy image --ignore-unfixed` returns **0** after the Dockerfile upgrades `libcups2` and `zlib1g`; all remaining are `will_not_fix`/`fix_deferred` | Accept (documented) | Ops owner | 2027-03-01 |
| ZAP baseline              | 10044, 10049, 10055, 90004, 2, 100001                    | Medium   | Local scan target                                                                                              | Expected behaviour, each documented in `docs/qa/scorecard.md`                        | 2026-12-02 Docker run: 0 FAIL / 0 WARN / 67 PASS, 10049 IGNORE; the `-c` misuse was fixed to `-configfile`         | Closed             | Security owner | 2027-03-01 |
| ZAP baseline              | 10019 `/welcome` Content-Type                             | Low      | 307 redirect on `/welcome`                                                                                      | No body exists on a redirect, so an absent Content-Type is correct                    | Reviewed 2026-12-06 on the built container; re-test `zap-baseline.py` against `/welcome`                                  | Accept (documented) | Security owner | 2027-03-01 |
| ZAP baseline              | 10031 query-param reflection                              | Medium   | `/settings/connections?tab=…`, `/setup?step=…`                                                                  | React escapes both values into attributes; ZAP cannot prove context                    | Reviewed 2026-12-06; targeted URL regex in `security/zap/rules.tsv`; re-test the two routes and inspect the rendered DOM | Accept (documented) | Security owner | 2027-03-01 |
| ZAP API (safe baseline)   | no findings                                               | -        | OpenAPI surface                                                                                                | -                                                                                    | 2026-12-02 Docker run with `-S`: 0 FAIL / 0 WARN / 120 PASS; active scan remains out of scope for v1.1.1             | Closed             | Security owner | -          |
| ZAP active scan | nightly active scan scheduled | Medium | Web surface | No active finding yet; the job fails on a real FAIL | security-dynamic.yml zap-active, nightly artifact | Closed | Security owner | - |
| GitHub Dependabot         | 18 alerts (all `tar`/`minimatch`), cleared by the overrides | High/Med | `package-lock.json`, dependency scope **development**                                                          | No: build/packaging tools only, never shipped to a user                              | `tar@8.0.5`, `minimatch@11.0.10`; GitHub closes after the dependency-graph rescan of the fixed lockfile              | Fixed              | Build owner    | -          |
| GitHub Code Scanning      | 0 open alerts                                            | -        | CodeQL                                                                                                         | -                                                                                    | `gh api --paginate repos/Sergey-Bar/Penny/code-scanning/alerts?state=open` returned `[[]]` on 2026-12-02              | Closed             | Maintainer     | -          |
| GitHub Secret Scanning    | 0 open alerts                                            | -        | Secrets                                                                                                        | -                                                                                    | `gh api --paginate repos/Sergey-Bar/Penny/secret-scanning/alerts?state=open` returned `[[]]` on 2026-12-02            | Closed             | Maintainer     | -          |
| ASVS L2                   | Plaintext SQLite database at rest                          | High     | `data/penny.db` (transactions, balances, settings); credentials stay AES-256-GCM encrypted in the same file | No: the database is SQLCipher-encrypted at rest (`SQLite format 3` is not the file header) and a copied database needs `data/.db-key` | **Fixed**: `src/server/db/encryption.ts` opens SQLite with SQLite3MultipleCiphers and a 32-byte key from the OS keychain or owner-only file; plaintext installs rekey in place and a missing key refuses to start. `tests/db-encryption.test.ts`, `tests/encryption-key.test.ts`, `tests/encryption-missing-key.test.ts` | Fixed | Security owner | - |
| ASVS L2                   | OS keychain for the secrets and database keys             | High     | `data/.encryption-key`, `data/.db-key`                                                                          | Yes on a desktop: a copied data folder used to carry the key                                             | Windows Credential Locker and macOS Keychain through `src/server/lib/key-store.ts`; an existing file key is adopted and removed after a verified OS write; `PENNY_KEYCHAIN=off` forces the file; Docker/Linux stay on the documented owner-only file. `tests/key-store.test.ts` | Closed             | Security owner | -          |
| ASVS L2                   | Scraper process isolation                                 | High     | `src/server/scrapers/*`, `src/server/pension/*`                                                                 | Yes: a compromised scraper package used to run in the server process                                     | `src/server/scrapers/isolate.ts` and `src/server/pension/isolate.ts` run bank and pension scrapers in separate Node processes with a minimal env, stdin credentials, 768 MB heap, wall clock, 32 MB output cap and a process-tree kill; pension OTP and session cookies cross a parent bridge and the child has no DB import. `tests/scraper-isolation.test.ts` and `tests/pension-isolation.test.ts` cover success/failure/crash/timeout/overflow and real worker probes. | Closed             | Security owner | -          |
| ASVS L2                   | external penetration test                                 | Medium   | Whole app                                                                                                      | Unknown until run                                                                    | `docs/qa/asvs-l2.md` gap list                                                                                       | Open               | Maintainer     | 2027-03-01 |
| Supply chain              | scrapers share the server process                         | High     | `src/server/scrapers/*`, `src/server/pension/*`                                                                | No: bank and pension scrapers run in isolated processes                                                                                   | See the row above; `src/server/pension/isolate.ts` uses the same minimal env, stdin protocol, limits and process-tree kill with an OTP/session bridge (`tests/pension-isolation.test.ts`). | Fixed              | Security owner | -          |
| GitHub settings           | `dependency-review` advisory, owner admin override while sole maintainer | Medium | `.github/workflows/*`, repository rulesets                                                      | No runtime impact                                                                    | `docs/qa/github-settings.md`; the ruleset requires a PR, code-owner review for sensitive paths, up-to-date required checks including `v3-db`, squash-only merges, linear history and no force push/deletion. The sole owner merges sensitive-path contributions with the admin override after every check passes because GitHub does not allow self-approval of the code-owner review; the release environment still requires owner approval and accepts only `v*` tags | Accept (documented) | Maintainer     | 2027-03-01 |
| Documentation             | Puppeteer 24 vs 25 contradiction                          | Low      | `SECURITY.md` vs `package.json`/lockfile                                                                       | No                                                                                   | Direct `puppeteer` is 26.0.0; both scraper libraries pin `puppeteer@^24`, so 24.43.1 stays nested. Wording corrected. | Fixed              | Docs owner     | -          |
| Documentation             | extract-zip "6 advisories" vs two CVEs                    | Low      | `SECURITY.md`, `.trivyignore`                                                                                  | No                                                                                   | npm reports two advisories that fan out to six package-level highs; Trivy names two CVEs. One table now explains both. | Fixed              | Docs owner     | -          |

## Trivy image export (2026-12-02)

`docker build` the `penny:1.1.1` image, then
`trivy image --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed penny:1.1.1`.

The unfiltered scan reports **139 findings (135 High, 4 Critical)** in the Debian runtime and
**4 High** in the production `node_modules`. The CI gate ignores unfixed findings; after the
Dockerfile's `apt-get upgrade` plus an explicit upgrade of `libcups2` and `zlib1g`, the
`--ignore-unfixed` scan is **0**. The four Critical findings are all unfixed upstream:

| CVE            | Package        | Status       | Why accepted                                                      |
| -------------- | -------------- | ------------ | ----------------------------------------------------------------- |
| CVE-2026-58016 | libglib2.0-0   | fix_deferred | No Debian fix; only reachable through Chromium's GTK/D-Bus stack  |
| CVE-2025-7458  | libsqlite3-0   | affected     | No fixed Debian 12 package; the app uses the bundled better-sqlite3 |
| CVE-2026-6653  | libxml2        | fix_deferred | No Debian fix; Chromium XML parsing only                           |
| CVE-2023-45853 | zlib1g         | will_not_fix | Upstream considers the zip path out of scope; no fixed package     |

Re-run the scan on the release commit; if a fixed version appears, remove the acceptance rather
than extending the expiry.

## GitHub Dependabot export and resolution (2026-12-02)

The export returned 18 open alerts (#9-#27), all in dependency scope **development**: 16 node-tar
advisories through `electron-builder`/`app-builder-lib` and `@electron/rebuild` ->
`node-gyp`, plus the minimatch escape advisory through `@electron/universal`,
`app-builder-lib` and `@stryker-mutator/core`.

Resolved in the lockfile with:

- `overrides.tar = 8.0.5` (covers the node-tar findings, including the one that needs `>= 8.0.2`).
- `overrides["minimatch@9.0.9"] = 11.0.10` and `overrides["minimatch@10.2.6"] = 11.0.10`. The
  3.x and 5.x copies are outside the advisory range and stay put.

Validation: `npm audit` now reports only the unreachable extract-zip production chain; `npm ls`
shows no invalid overrides; `qa:all` and a full Windows `desktop:build` pass with the new tree.
GitHub closes the 18 alerts after it rescans `package-lock.json` on `main`.

## GitHub Dependabot alert #30 (2026-12-10)

Alert #30 (`GHSA-c6wh-w8c3-cv3g`, CVE-2026-144291) flags the three `glob@7.2.3` copies in
`package-lock.json`. The vulnerable code is glob's `Ignore` class, which pastes a resolved
`root`/`cwd` into a glob string and re-parses it with `minimatch`; that implementation first
appears in glob 14 and is fixed in `glob@14.0.6`. The installed 7.2.3 release has no
`src/ignore.ts` and matches ignore patterns with `minimatch` only (`glob/common.js`), so this
CVE's path cannot be reached.

The chains are `@electron/asar` (electron-builder), `temp` -> `rimraf@2` (electron-winstaller) and
`rimraf@3` (puppeteer-extra-plugin-user-data-dir). None passes an attacker-controlled root or an
`ignore` pattern; the scraper plugin only deletes the temporary profile directory it created.
There is no patched 7.x, and forcing glob 14/15 would break these tools' glob 7 API
(`rimraf@2` calls `glob.sync`), so the alert is dismissed as **not_used** rather than overridden.
Re-test with `npm ls glob --all`, and remove the acceptance once the parents move to glob
`>= 14.0.6`.

## Cache-stale runtime image scan (2026-12-12)

Trivy scanned the cached local `penny-demo:test` image and reported 16 High in Debian base packages
and 28 High in the npm copy that the runtime image removes. The image was stale: the runtime layer
was reused from a build before the current `apt-get upgrade` and `rm -rf /usr/local/lib/node_modules/npm`
steps, so the scan did not describe the current Dockerfile.

Rebuilt the runtime stage with `docker build --no-cache-filter runtime -t penny:trivy2 .`. The log
installed `libc6 2.36-9+deb12u15`, `libdbus-1-3 1.14.10-1~deb12u2`, `libtiff6 4.5.0-6+deb12u5`,
`util-linux 2.38.1-5+deb12u4` and `chromium 156.0.8078.149-1~deb12u1`. A Trivy image scan of the
rebuilt `penny:trivy2` returned no High/Critical findings and no `CVE-` rows. A filesystem scan of
`package-lock.json` (production dependencies) and a Trivy config scan of the Dockerfile were also
clean.

Fix: `security:image` and `security:trivy:image` now pass `--no-cache` so a local or self-hosted
runner cannot reuse a runtime layer with stale Debian packages. The release workflow builds on a
clean hosted runner and scans the fresh `penny:release` image.

This is internal scanner evidence, not an external penetration test. The limitation is recorded in
`docs/qa/asvs-l2.md`.

## ZAP baseline (2026-12-12)

Ran the official `zaproxy/zap-stable` baseline against the production build with
`PENNY_ALLOWED_HOSTS=host.docker.internal`: 281 URLs, 0 FAIL, 0 WARN and 8 documented IGNORE rows
(307 redirects, React-escaped query reflections, intentional `no-store`, required
`style-src unsafe-inline`, static-asset timestamps, fingerprinting and COEP). Artifact:
`qa/reports/zap-baseline.json`. The API scan imported 230 URLs with 0 FAIL, 0 WARN and one
documented private-IP IGNORE; artifact `qa/reports/zap-api.json`. The active scan remains a CI
artifact from the disposable app.

## Gate rules

- Any reachable High/Critical without a fix blocks the release.
- An accepted High/Critical needs an owner, a reason, proof the path is not reachable and an expiry.
- A secret-scanning alert blocks the release even if the secret looks stale.
- Deleting an entry from `.trivyignore` requires the dependency to be gone or the CVE fixed, not a
  green build.
