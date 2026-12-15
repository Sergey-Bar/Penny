# Penny v3 fresh install (no in-place upgrade)

**Decision:** v3.0.0 is a **fresh PostgreSQL install**. The in-place upgrade wizard is not a release
gate. Existing households can keep v2.2, export/import their data, or use the optional ETL CLI; a new
household installs v3 cleanly.

**Client:** an installable **PWA** for iOS, Android and desktop. The native Expo/store path is not
required for v3.0.0; the same app uses a standalone display, safe-area insets, an offline shell and
web push where the platform supports it.

## Install a fresh v3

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

`PENNY_V3=1` makes `/` redirect to `/v3`, and the web manifest starts at `/v3`, so "Add to Home
Screen" opens the PostgreSQL app. Without it, the v2.2 SQLite app is unchanged.

## What is on Postgres today

| Surface                                            | Status                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Schema, RLS, migrations                            | PostgreSQL 17, migrations 0001-0010, 129 base tables, 102 policies                     |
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
