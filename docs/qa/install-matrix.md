# Install matrix

The installer is product code. Every scenario below names a precondition, the command, the expected
result, the evidence to keep and how to clean up. `scripts/qa/install-matrix.mjs` automates the safe
subset (contracts, migration upgrade, Docker config) and writes `qa/reports/install-<scope>.json`.

Run the automated subset:

```bash
node scripts/qa/install-matrix.mjs --scope=source
node scripts/qa/install-matrix.mjs --scope=docker
node scripts/qa/install-matrix.mjs --scope=upgrade
node scripts/qa/install-matrix.mjs --scope=uninstall
node scripts/qa/install-matrix.mjs --scope=failure
# Add --dry-run to print the plan without executing a step.
```

Destructive scenarios (Task Scheduler, hosts file, Docker volumes, an update rollback) run only in an
isolated VM or a disposable CI job. On a real machine, back up `data/`, export the scheduled task XML,
copy `hosts`, and restore in `finally`.

## v3 runtime (PostgreSQL 17)

The v3 path is the current primary runtime. The v2.2 rows below stay as the rollback contract.

| #   | Scenario                | Command / precondition                                                                                                  | Expected                                                                                                       | Evidence / cleanup                                                            |
| --- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| V1  | Fresh v3 database       | `npm run v3:db:migrate -- "$PENNY_DATABASE_URL"`, then `v3:db:bootstrap` as the owner                                   | 129 base tables, 4 views, 8 triggers and 102 RLS policies; `penny_app` is `NOBYPASSRLS` and DML-only             | `npm run test:v3`; `qa/reports/v3-inventory.json`                              |
| V2  | Windows embedded PG     | Run the installer on a clean Windows VM; first run starts the embedded PostgreSQL 17 cluster on loopback                | `/v3` opens, a household and 63 categories are seeded, the cluster stops on quit                               | Installer smoke report; `tests/embedded-postgres.test.ts`; signed installer still external |
| V3  | Docker Core Server v3   | `deploy/v3`: `docker compose up -d postgres`, `run --rm migrate`, `run --rm bootstrap`                                  | Postgres is not published; migrations and bootstrap succeed; the app joins when the repository port lands       | `deploy/v3/docker-compose.yml`; `npm run test:v3`                              |
| V4  | v2.2 -> v3 ETL cutover  | Make a verified SQLite backup, run `npm run v3:db:etl -- <sqlite> <postgres-url>`, then `v3:db:verify`                  | Counts and canonical checksums equal; `penny.db` is unchanged and stays the rollback file                      | ETL report; `npm run restore:drill` for rollback                               |
| V5  | v3 restore              | `npm run restore:v3`                                                                                                    | `pg_dump -Fc` and `pg_restore` into a fresh database; counts, checksums and RLS verified                       | `qa/reports/v3-restore-drill.json`                                             |
| V6  | macOS                   | DMG with both `darwin-arm64` and `darwin-x64` PostgreSQL payloads; run on real Apple Silicon and Intel Macs             | App starts, embedded PG initializes, `/v3` serves; if the smoke fails, ship Windows-only and say so             | Real-Mac smoke is external; DMG payload presence is automated                  |

## Windows source install (v2.2 rollback runtime)

| #   | Scenario          | Precondition / command                                                                                               | Expected                                                                                 | Evidence / cleanup                                                    |
| --- | ----------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | Clean install     | `npm ci --ignore-scripts`, `require('better-sqlite3')`, `npm run build`, `npm run setup`                             | `/api/health` returns `ok:true`; `npm run service:status` shows loopback only            | `qa/reports/install-source.json`; `service:uninstall`                 |
| 2   | No Administrator  | Run setup in a normal PowerShell                                                                                      | Clear warning; `http://127.0.0.1:41234` works; `penny.localhost` is optional             | Console output; `service:uninstall`                                   |
| 3   | Administrator     | Elevated PowerShell, `npm run service:install`                                                                       | Managed hosts block is added once; `ipconfig /flushdns`; `penny.localhost` resolves       | `hosts` copy; `service:uninstall` removes the block                   |
| 4   | Re-run            | Run `npm run setup` twice                                                                                            | No duplicate hosts block or task; the server still answers                                | Task XML before/after                                                 |
| 5   | Port in use       | Occupy `41234`, run setup                                                                                            | Clear failure, no half-installed service                                                 | Console output; stop the occupying process                            |
| 6   | Lifecycle         | `service:stop`, `start`, `reload`, `uninstall`                                                                       | `data/` survives, hosts block is removed, task is deleted                                | `data/` checksum; task list                                           |
| 7   | Path with spaces  | `PENNY_DIR="C:\\Users\\Me\\Penny Test"` or a Hebrew path                                                             | Quoting holds; service starts                                                             | `service:status`; `service:uninstall`                                 |

## Docker (Windows + Linux)

| #   | Scenario            | Command / precondition                                                                           | Expected                                                                                       | Evidence / cleanup                                                   |
| --- | ------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 8   | Clean install       | `PENNY_DIR` temp, `COMPOSE_PROJECT_NAME=penny-qa`, `PENNY_VOLUME_NAME=penny-qa-data`             | Build succeeds; healthcheck passes; only `127.0.0.1:41234` is published                         | `qa/reports/install-docker.json`; `docker compose down -v`           |
| 9   | Data persistence    | Add a transaction, `docker compose down`, `up`                                                    | The transaction is still there                                                                  | Screenshot without real data; remove the test volume                 |
| 10  | Upgrade 1.1.3 -> 1.2.0 | `scripts/docker/update.sh` / `.ps1`                                                              | Backup first; tests run in the build; healthy switch                                           | Update log; rollback log                                             |
| 11  | Failed health       | Point the new image at a broken build                                                            | Roll back to `penny:previous`; data untouched                                                  | `qa/reports/install-failure.json`                                    |
| 12  | Docker absent       | Run without Docker or Compose v2                                                                 | Precise message; nothing existing is changed                                                   | Console output                                                       |
| 13  | Import mapping      | `./imports` must be `/data/import`; `defaultImportDir()` is `dataDir()/import`                    | Both paths resolve to the same folder                                                          | Static test; one scanned file                                        |

## Upgrade, uninstall and failure

| #   | Scenario           | Command / precondition                                                        | Expected                                                                                       | Evidence / cleanup                                                   |
| --- | ------------------ | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 14  | 001-109 -> 1.2.0    | Open a database from before 1.1.1; run the app                                | `/api/health`, `/api/diagnostics`, row counts and `checkIntegrity` are healthy; backup exists  | `tests/description-source-migration.test.ts`, `tests/migrate-core.test.ts` |
| 15  | Future version     | `_migrations` contains a file this build does not have                        | Startup refuses without touching the database                                                 | `tests/migrate-core.test.ts`                                          |
| 16  | Uninstall          | `npm run uninstall`                                                           | `data/` is kept; no task or hosts block remains                                                | `data/` checksum; hosts copy                                          |
| 17  | Destructive target | `PENNY_DIR=/`, a drive root, `$HOME`, the repo, or a non-Penny non-empty folder | The installer refuses before deleting anything                                                | `tests/install/installer-safety.test.ts`                              |
| 18  | Stray `$null`      | Run the `.sh`/`.bat` installers from an empty CWD                             | No `$null` file is created; PowerShell redirection stays inside a `-File` script               | `tests/install/cwd-artifacts.test.ts`                                 |

## Installed PWA (phone)

The browser automation checks the install prerequisites on Chromium: manifest
(`/manifest.webmanifest`), a registered active service worker scoped to `/`, offline.html (200),
shortcuts and the maskable icon. `scripts/parity/pwa-check.mjs` prints the result.

| # | Scenario | Steps | Expected | Evidence |
|---|---|---|---|---|
| 19 | Android install | Chrome -> Penny -> Install app | Standalone window, icon, shortcuts, offline.html after airplane mode | `pwa-check.mjs` output; no `/api` in the cache |
| 20 | iPhone install | Safari -> Share -> Add to Home Screen | Standalone window, safe-area padding, same data | Screenshot without real data |
| 21 | Offline read | Airplane mode after first load | Offline shell, clear "no connection" state, no stale financial data | Offline screenshot |
| 22 | Restore | Restore the encrypted backup on a second device | Same household data, sync log visible | Restore test plus screenshot |

Physical-device rows 20-22 are part of the release checklist; row 19 is automated in Chromium.
