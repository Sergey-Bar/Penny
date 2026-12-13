# Penny v3 Core Server database tier

This compose file is the PostgreSQL 17 tier for the Core Server profile (ADR 0005). It creates the
database, applies the v3 migrations and a non-superuser application role. The Next/Core application
container joins this tier when the SQLite-to-Postgres repository port for the route in use is
complete; the compose file does not pretend that the v2.2 app already reads Postgres.

## Start

```bash
cd deploy/v3
cp .env.example .env
# Set two long random passwords in .env.
docker compose up -d postgres
docker compose run --rm migrate
docker compose run --rm bootstrap
```

`postgres` is not published to the host. The application reaches it over the internal network.

## Backups and recovery

```bash
docker compose exec -T postgres pg_dump -U penny_owner -Fc penny > penny-$(date +%F).dump
```

- Keep the data volume on an encrypted disk (LUKS or an encrypted block device).
- A restore is `pg_restore -d penny --clean --if-exists`.
- PITR needs WAL archiving configured by the operator; this compose starts with a daily logical
  dump and does not claim PITR until `archive_mode` and a durable archive are configured.
- A pre-migration SQLite snapshot is the rollback for the cutover, not a substitute for Postgres
  backups.

## Security

- The migrations and bootstrap run as the owner; the app role is `penny_app`, non-superuser,
  `NOBYPASSRLS`, with only DML on the public schema.
- RLS is enabled and forced on every table with `workspace_id`. The app must set
  `app.current_workspace` per transaction (`withWorkspace`).
- Do not put passwords in a committed file. The `.env` is local and ignored.
- Rotate the app password with `ALTER ROLE penny_app PASSWORD ...` and update the app secret.

## What is verified here

`npm run test:v3` applies these migrations to a real PostgreSQL 17 container, checks the RLS
policy count, the generated `personal_amount` column, the numeric money type and a SQLite fixture
ETL with counts and checksums.
