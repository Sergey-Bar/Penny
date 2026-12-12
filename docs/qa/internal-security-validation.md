# Internal security validation (SEC-04)

**Date:** 2026-12-12
**Scope:** the Penny server, its production container and the Docker build configuration.
**Owner:** security lane.
**Status:** Trivy evidence green; ZAP baseline and API scans green; ZAP active artifact still required from CI; external penetration test remains a separate gate.

This is internal scanner evidence. It is not an adversarial penetration test and must never be
labelled as one.

## Trivy evidence

Commands run with the official `aquasec/trivy:latest` container on Docker Desktop for Windows.

| Target | Command | Result |
|---|---|---|
| Production dependencies | `trivy fs --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 /src/package-lock.json` | 0 High, 0 Critical |
| Dockerfile | `trivy config --severity HIGH,CRITICAL --exit-code 1 --skip-version-check /src` | 0 misconfigurations |
| Runtime image | `trivy image --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 --quiet penny:trivy2` | 0 High, 0 Critical |

The first local image, `penny-demo:test`, was stale: a cached runtime layer still contained the
npm copy removed by the Dockerfile and older Debian packages. It reported 16 High in Debian and 28
High in the bundled npm copy. Rebuilding only the runtime stage with
`docker build --no-cache-filter runtime -t penny:trivy2 .` installed the fixed
`libc6 2.36-9+deb12u15`, `libdbus-1-3 1.14.10-1~deb12u2`, `libtiff6 4.5.0-6+deb12u5`,
`util-linux 2.38.1-5+deb12u4` and `chromium 156.0.8078.149-1~deb12u1`; the rebuilt image scanned
clean.

The gate scripts now force a fresh image with `--no-cache`:

```text
npm run security:image
npm run security:trivy:image
```

The release workflow builds `penny:release` on a clean hosted runner and runs the Trivy image gate
before the visual and package jobs.

## ZAP evidence

`.github/workflows/security-dynamic.yml` runs:

- ZAP baseline against a disposable local server, failing on a real issue.
- ZAP API scan against `docs/api/openapi.json`.
- ZAP active scan in the weekly job, with `-I` so warnings do not fail and real findings do.

A local baseline run on 2026-12-12 used the production build and
`PENNY_ALLOWED_HOSTS=host.docker.internal`:

```text
docker run --rm --add-host=host.docker.internal:host-gateway \
  -v "C:\Users\User\Downloads\Penny-main\Penny-main:/zap/wrk" zaproxy/zap-stable \
  zap-baseline.py -t http://host.docker.internal:3000 \
  -r qa/reports/zap-baseline.html -J qa/reports/zap-baseline.json \
  -c security/zap/rules.tsv -I
```

Result: 281 URLs, `FAIL-NEW: 0`, `WARN-NEW: 0`, 8 documented IGNORE findings (307 redirects,
React-escaped query reflections, intentional `no-store`, required `style-src unsafe-inline`,
static-asset timestamps, fingerprinting and COEP). The JSON artifact is
`qa/reports/zap-baseline.json`; `qa/reports/` is a local artifact directory, not source.

The API scan on the same build used the committed OpenAPI document with the container-host override:

```text
docker run --rm --add-host=host.docker.internal:host-gateway \
  -v "C:\Users\User\Downloads\Penny-main\Penny-main:/zap/wrk" zaproxy/zap-stable \
  zap-api-scan.py -t /zap/wrk/docs/api/openapi.json -f openapi \
  -O http://host.docker.internal:3000 -r qa/reports/zap-api.html \
  -J qa/reports/zap-api.json -c security/zap/rules.tsv -I -S
```

Result: 230 imported URLs, `FAIL-NEW: 0`, `WARN-NEW: 0`, 1 documented IGNORE (the private
`127.0.0.1` target in the local-only OpenAPI document). The JSON artifact is
`qa/reports/zap-api.json`.

The active scan still needs the workflow artifact from a disposable app on the release commit.
This record marks that row pending, not green.

## ASVS L2

`docs/qa/asvs-l2.md` maps every requirement to an automated test or a manual check with an owner.
The remaining gaps are:

- OS keychain instead of an owner-only key file (DB-02); design in
  `docs/architecture/key-management.md`.
- External penetration test (MKT-03).
- Scraper process/container isolation (SEC-03); design in
  `docs/architecture/scraper-isolation.md`.

## Findings and decisions

| Finding | Decision |
|---|---|
| Cached runtime image reported stale Debian and npm findings | Rebuilt fresh; gate builds with `--no-cache`; no accepted risk |
| Trivy filesystem scan of the whole repo timed out on this host because of the large generated and dependency trees | Scan the lockfile for dependencies, the Dockerfile for config, and the built image for the runtime |
| GitHub Actions workflow files are not a Trivy config target | Pinning and policy are covered by `tests/workflow-pins.test.ts` and the dependency/signature gates |
| Trivy is not a penetration test | External report remains MKT-03; no false claim |

## #475 closure checklist

- [x] Production dependency scan clean.
- [x] Dockerfile config scan clean.
- [x] Fresh runtime image scan clean.
- [x] ASVS L2 mapping reviewed.
- [x] ZAP baseline artifact recorded (281 URLs, 0 FAIL/WARN).
- [x] ZAP API artifact recorded (230 URLs, 0 FAIL/WARN).
- [ ] ZAP active artifact attached to the release evidence.
- [ ] Any accepted High/Critical has owner, reachability proof and expiry.
- [ ] Maintainer approves the merge and closes the issue with this record.
