# Scraper process isolation design

**Status:** implemented in `main` by `origin/main` #708. This document is the design rationale.
**Code:** `src/server/scrapers/isolate.ts`, `src/server/scrapers/worker.mjs`,
`tests/scraper-isolation.test.ts` and `check:scraper-isolation`.
**Owners:** sync, security, release.
**Related:** `docs/security.md`, `docs/qa/asvs-l2.md`, `docs/qa/internal-security-validation.md`.

## Current state

Bank, pension and broker scrapers run inside the Next.js server process. A scraper can read the
database module, the process environment and the in-memory keys. A hang is bounded by
`PROVIDER_DEADLINE_MS`, but a native crash, an unbounded allocation or a compromised page script can
still take the server down or reach data it does not need.

## Goal

Each scrape runs in a child process with the narrowest possible surface:

- No database handle and no database path in the environment.
- No field key, no SQLCipher key and no app-lock material.
- Only the provider id, the credential fields that provider needs, the start date and the 2FA
  channel.
- A hard timeout and a kill switch for the process tree.
- Redacted logs and a typed result envelope.
- The parent owns every write, every audit event and every credential update.

## Process protocol

The parent forks `scripts/scrapers/host.mjs` (built entry in the image) with an allowlisted env:

```json
{
  "type": "scrape",
  "provider": "hapoalim",
  "startDate": "2026-01-01",
  "credentials": { "password": "..." }
}
```

The child may send:

```json
{ "type": "progress", "phase": "login" }
{ "type": "otp-request" }
{ "type": "otp-submitted" }
{ "type": "result", "result": { "success": true, "accounts": [] } }
{ "type": "error", "message": "redacted" }
```

The parent may send:

```json
{ "type": "otp", "code": "123456" }
{ "type": "cancel" }
```

The child imports only `src/server/scrapers/*` and shared pure parsers. It never imports
`server/db`, `server/lib/encryption`, `server/sync/orchestrator` or `process.env.PENNY_DATA_DIR`.

## Parent flow

1. Load the credential and decrypt it in the parent.
2. Pick the provider and its allowed credential fields.
3. Spawn the child with `execPath: process.execPath`, `env: { PATH, NODE_ENV, PUPPETEER_EXECUTABLE_PATH }`,
   `stdio: ["ignore", "pipe", "pipe", "ipc"]`, and a per-run temp cwd.
4. Enforce `PROVIDER_DEADLINE_MS` with `AbortSignal` and kill the child tree.
5. Bridge OTP requests through the existing `otp-bridge` and send the code to the child.
6. Validate the result envelope with zod before it reaches `storeScrapeResult`.
7. Redact stderr before logging; cap it by bytes.
8. Update the credential only in the parent after a successful result.
9. Always exit and remove the temp directory in `finally`.

## Isolation levels

| Level | Process | Filesystem | Network | Use |
|---|---|---|---|---|
| Current | Shared server | Full data dir | Full | Legacy |
| Process | Child, no DB/key | Temp cwd, no data dir | Provider allowlist if possible | SEC-03 baseline |
| Container | Separate container | No data volume | Egress proxy | Optional hardening |

The process level is the required SEC-03 fix. The container level is a future option for high-risk
brokers and is not required for the issue.

## Windows and Docker

- Use `child_process.fork` with an explicit `execPath`; do not rely on `.cmd` shims.
- Kill the tree with `taskkill /pid /T /F` on Windows and `process.kill(-pid, "SIGKILL")` on POSIX.
- In Docker the child runs as the same non-root user, with no `/data` mount in the child namespace if
  the container level is enabled.
- The child must find Chromium via `PUPPETEER_EXECUTABLE_PATH`; no shell evaluation.

## Failure semantics

| Case | Parent result |
|---|---|
| Child exits non-zero before a result | Failed run, `scraper_isolated_crash`, retryable |
| Deadline reached | Kill tree, `timeout`, retryable |
| OTP timeout | Kill tree, `provider_2fa_timeout`, retryable |
| Malformed result envelope | Failed run, `scraper_contract`, not retryable until fixed |
| Parent cannot spawn | Failed run with a clear install message; never fall back to in-process silently |
| Child writes stderr with a secret | Redact before log; test must fail |

A fallback to in-process is allowed only when `PENNY_SCRAPER_ISOLATION=off` is explicit and recorded
in diagnostics. It is never the default after SEC-03 closes.

## Test matrix

| Case | Test |
|---|---|
| Normal result | `tests/scraper-host.test.ts` with a fake provider |
| Crash before result | fake child exits 1; parent returns a typed failure |
| Hang and kill | fake child sleeps; parent kills the tree at the deadline |
| OTP request, submit, result | fake child sends `otp-request`; parent sends code |
| No DB or key in env | child prints `process.env` keys; test asserts the allowlist |
| No data-dir path | child receives a temp cwd; test asserts no `.db` or key file |
| Secret in stderr | redaction test |
| Malformed envelope | zod rejection |
| Windows tree kill | unit test with an injected platform runner |
| Docker no keychain | container smoke test |

## Rollout

1. Add the host and parent wrapper for one low-risk provider with
   `PENNY_SCRAPER_ISOLATION=process` off by default.
2. Add the tests above and a diagnostics field `scraperIsolation: "process"`.
3. Migrate bank scrapers, then pension and broker scrapers.
4. Flip the default to `process` and delete the in-process path.
5. Keep a documented emergency `off` switch for one release, then remove it.

## Not in this scope

- Rewriting the scrapers or their parsers.
- A new queue or a second database.
- Running untrusted third-party code; Penny only ships its own providers.
