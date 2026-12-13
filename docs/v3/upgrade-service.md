# Penny v3 upgrade service

**Status:** Phase 1 implementation, 2026-12-13. The state machine, runner, HTTP service, progress UI
and rollback path are implemented and tested end-to-end in dry-run mode. Live app hooks are the
remaining wiring for the desktop and Core profiles.

## Run

```bash
PENNY_SQLITE_PATH=/path/to/penny.db \
PENNY_DATABASE_URL=postgres://penny_app:...@127.0.0.1:5432/penny \
PENNY_BACKUP_DIR=/path/to/backups \
PENNY_UPGRADE_STATE_DIR=/path/to/state \
npm run v3:upgrade
```

The command prints a loopback URL with a one-time token. Opening it exchanges the token for an
HttpOnly, `SameSite=Strict` cookie and redirects to `/`. The token is never used by the browser API
after the exchange. Bind is loopback only; a non-loopback host is rejected.

## State machine

`packages/db/src/upgrade/state.ts` is pure and tested:

```text
idle -> preflight -> backup -> prepare -> copy -> verify -> cutover -> wake -> done
                                  \-> failed_copy -> resume
                                              \-> rollback -> rolled_back
```

- `preflight` checks the source, target and row estimate.
- `backup` writes `VACUUM INTO` snapshot, SHA-256 and size.
- `prepare` stops writers (hook) and applies migrations.
- `copy` is the real ETL with per-table counts, rows/sec and ETA.
- `verify` compares counts and canonical checksums; any mismatch is a failure with resume/rollback.
- `cutover` and `wake` call the live hooks; dry-run still verifies the target.
- `rollback` restores the previous config and starts writers; the backup stays on disk.
- Every transition is written to `upgrade-state.json`; a crash is resumed from the last checkpoint.

Money fields are review-first on sync, but the upgrade's rollback is explicit and never silently
leaves a half-written target.

## UI

The inline page has a real progress bar (`role="progressbar"`, `aria-valuenow`), phase list, live
counts, rate, ETA, current table, a visible error code and one next action. It is localized in
Hebrew, English and Russian, flips RTL correctly, keeps keyboard focus, supports 200% zoom and
honors `prefers-reduced-motion`. It never displays a household value, only counts and versions.

## Security

- Loopback bind, one-time token, HttpOnly cookie, `SameSite=Strict`, CSP, no framing, no cache.
- POST requires `x-penny-upgrade: 1`, so a cross-origin simple form cannot trigger it.
- No household value in logs, JSON state or the page; the backup path and checksum are metadata.
- The service uses the migration/owner connection for ETL; the app role remains non-superuser.
- A live cutover must provide a cutover hook; the runner refuses a live upgrade without it.

## Tests

`tests/v3/upgrade-state.test.ts` covers the transitions, ETA, resume and rollback.
`tests/v3/upgrade-service.test.ts` starts a real PostgreSQL 17 container, serves the page, enforces
the token and CSRF header, runs the ETL to `done`, checks the backup and rolls back to
`rolled_back`.

## Remaining

- Desktop hooks: stop the Electron server, switch `PENNY_DATABASE_URL`, start the embedded cluster
  and app, wait for `/health`, and roll back the config.
- Core hooks: stop the app container, switch compose target, start it and poll `/health`.
- v2.0/v2.1 fixtures, 1M rows, crash injection and PITR/restore evidence.
