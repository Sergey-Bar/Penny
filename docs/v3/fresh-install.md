# Penny v3 fresh install (no in-place upgrade)

**Decision:** v3.0.0 is a **fresh PostgreSQL install**. The in-place upgrade wizard is not a release
gate. Existing households can keep v2.2, export/import their data, or use the optional ETL CLI; a new
household installs v3 cleanly.

**Client:** an installable **PWA** for iOS, Android and desktop. The native Expo/store path is not
required for v3.0.0; the same app uses a standalone display, safe-area insets, an offline shell and
web push where the platform supports it.

## Install a fresh v3

### Docker Compose (PostgreSQL + migrate + bootstrap + app)

```bash
cd deploy/v3
cp .env.example .env
# set POSTGRES_OWNER_PASSWORD and POSTGRES_APP_PASSWORD (openssl rand -hex 32)
docker compose up -d
# http://127.0.0.1:41234 — readiness: http://127.0.0.1:41234/api/health/ready
```

The compose file starts `postgres`, runs `migrate` and `bootstrap`, then starts the `app` container
with the limited `penny_app` role. The port is published on `127.0.0.1` only by default; set
`PENNY_BIND_IP=0.0.0.0` only for deliberate phone/LAN access (keep the app lock on), or use
Tailscale/Cloudflare for remote access. Docker healthchecks use `/api/health/ready`, not the light
`/api/health` liveness probe.

### Source checkout / native PostgreSQL

```bash
# 1. PostgreSQL 17 (Docker or native) on an encrypted disk
cd deploy/v3
cp .env.example .env
# set POSTGRES_OWNER_PASSWORD and POSTGRES_APP_PASSWORD
docker compose up -d postgres
docker compose run --rm migrate
docker compose run --rm bootstrap

# 2. Create the household, profile and default categories
npm run v3:db:seed -- "postgres://penny_app:...@127.0.0.1:5432/penny"

# 3. Run the v3 app
PENNY_DATABASE_URL="postgres://penny_app:...@127.0.0.1:5432/penny" \
PENNY_V3=1 \
PENNY_WORKSPACE_ID=1 \
npm run build
PENNY_DATABASE_URL="..." PENNY_V3=1 PENNY_WORKSPACE_ID=1 npm start
```

`PENNY_V3=1` makes `/` redirect to `/v3` and `/setup` redirect to `/v3`, and the runtime web manifest
starts at `/v3`, so "Add to Home Screen" opens the PostgreSQL app. Without it, the v2.2 SQLite app is
unchanged. If the database is missing, unreachable, or migrations/bootstrap are incomplete, `/v3`
shows a setup screen with the exact commands and a diagnostics download instead of a generic error.

### Settings, import and backups

- `/v3/settings` holds language, theme, accessibility, app lock, LAN/remote access, usage count and
  update checks; it never opens SQLite settings endpoints.
- `/v3/import` imports a CSV statement into a v3 account and documents the optional v2.2 SQLite ETL
  (`npm run v3:db:etl` / `v3:db:verify`) and that bank scraping remains a v2.2 feature.
- `/v3/data` (admin only) exports JSON, downloads diagnostics, creates an encrypted PostgreSQL backup
  (`.pennyv3`, passphrase-protected, stored under `data/backups/v3`) and restores it after a
  pre-restore safety dump. v2.2 `.pennybak` files are not accepted here.
- `/v3/pair` creates a one-time device token with a QR/link and saves it on the phone PWA.

### Known limits

- The v2.2 guide pages and the learning articles are authored in Hebrew and English; Russian falls
  back to English for those articles (the product UI, settings, errors and v3 screens are translated).
- Installing the PWA, offline mode and push notifications require HTTPS: use localhost, Tailscale
  Serve or Cloudflare Tunnel. Plain HTTP on the home network shows an explanation.
- Automatic desktop updates are Windows-only; macOS/Linux use manual downloads and the macOS DMG is
  unsigned until a real-Mac smoke passes.
- v3 backups (`.pennyv3`) and v2.2 backups (`.pennybak`) are not interchangeable.

### Verification

- `npm run test:v3` applies the migrations to PostgreSQL 17 and runs the ETL, RLS, backup and
  restore-drill checks. `npm run restore:v3` runs the real `pg_dump`/`pg_restore` drill alone.
- `npm run e2e:v3` runs `e2e-v3/` against a running server (default `http://127.0.0.1:3210`; override
  with `PENNY_E2E_V3_URL`): shell navigation, mobile sheet, zero legacy API requests from `/v3`,
  `/v3/settings` using `/api/v3/usage|update`, `/v3/data` backup UI and axe checks.
- `npx playwright test e2e/offline-shell.spec.ts --project=desktop` verifies the offline shell under
  a strict CSP, localized retry, contrast and the queued-change status from IndexedDB.

## What is on Postgres today

| Surface                                            | Status                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Schema, RLS, migrations                            | PostgreSQL 17, migrations 0001-0011, 129 base tables, 102 policies                    |
| Accounts, categories, transactions, budgets, goals | read/write repositories in `@penny/db`                                                |
| Today dashboard                                    | `/v3`, server-rendered from Postgres                                                  |
| Transaction grid                                   | `/v3/money`, the Control Tower with `source="v3"`                                     |
| Plan / Wealth / Obligations / Household / Pip      | `/v3/plan`, `/v3/wealth`, `/v3/obligations`, `/v3/household`, `/v3/pip` from Postgres |
| Categories and transaction mutations               | `/api/v3/categories`, `/api/v3/transactions`, category/exclude/approve                |
| Account creation + manual transaction entry        | `/api/v3/accounts` and `/v3/money` manual form with audit                             |
| PWA                                                | manifest, service worker, offline shell, install prompt (Chrome + iOS instructions)   |
| Legacy routes                                      | still the v2.2 SQLite layer; they are not part of the fresh v3 shell                  |

## Old data

- **Export/import** the existing CSV/Excel flow on a fresh v3 workspace, or
- run the optional one-time ETL against a copy of the SQLite file:

```bash
npm run v3:db:etl -- /path/to/penny.db "$PENNY_DATABASE_URL"
npm run v3:db:verify -- /path/to/penny.db "$PENNY_DATABASE_URL"
```

The ETL is not part of the fresh-install UI and is not required for a new household. It never runs
on the live v2.2 file.

## Why

- A clean install removes the riskiest part of the release: a live database cutover with rollback.
- PostgreSQL is the primary engine from day one; no dual-dialect runtime.
- The PWA ships to phones and desktops without App Store/Play review or signing identities.

The upgrade service remains in the tree as an optional tool for a future migration; it is not part
of the v3.0.0 gate.
