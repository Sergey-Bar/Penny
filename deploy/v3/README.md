# Penny v3 Core Server database tier

This compose file describes the v3 stack: PostgreSQL 17, the one-shot `migrate` and `bootstrap`
services, and the Next application container. `bootstrap` applies the schema, creates the default
household and switches the app to the limited, non-superuser `penny_app` role (RLS is enforced on
every workspace table). The app container joins that tier; `/v3` is served from PostgreSQL only.

## Start

```bash
cd deploy/v3
cp .env.example .env
# Set POSTGRES_OWNER_PASSWORD and POSTGRES_APP_PASSWORD (openssl rand -hex 32).
docker compose up -d
# open http://127.0.0.1:41234
```

`postgres` is not published to the host. The app reaches it over the internal network and uses
`PENNY_DATABASE_APP_URL` for requests and `PENNY_DATABASE_URL` (owner) only for admin backup/restore
and maintenance.

Health and readiness:

- `/api/health/ready` is the healthcheck for `app` and the self-host installer. It returns `503`
  with a code (`postgres_not_configured`, `db_unavailable`, `migrations_pending`,
  `schema_version_mismatch`, `role_unsafe`, `worker_stale`, `backup_stale`) until PostgreSQL, schema
  version, limited role, indexes and optional worker/backup are ready.
- `/api/health` remains the light liveness probe (`ok`, `hasDb`, `version`).

Phone/LAN access is off by default because the port is published on `127.0.0.1`. Docker publishes
the host port explicitly, so the in-app LAN toggle does not widen it and container IPs are not
reachable from a phone. To allow LAN access deliberately, set `PENNY_BIND_IP=0.0.0.0` and change the
ports line in `docker-compose.yml` to `${PENNY_BIND_IP:-127.0.0.1}:41234:41234`; keep the app lock
on because LAN traffic is plain HTTP. For remote access use Tailscale Serve or Cloudflare Tunnel.

## Backups and recovery

- In the app, `/v3/data` (admin only) creates a passphrase-encrypted `.pennyv3` backup of the full
  PostgreSQL database, keeps a copy under `data/backups/v3` (owner-only), and restores an uploaded
  backup after taking a pre-restore safety dump via `pg_dump`. v2.2 `.pennybak` files are a
  different format and are rejected.
- Manual dump/restore:

```bash
docker compose exec -T postgres pg_dump -U penny_owner -Fc penny > penny-$(date +%F).dump
docker compose exec -T postgres pg_restore -U penny_owner -d penny --clean --if-exists < penny-2026-12-20.dump
```

- Keep the data volume on an encrypted disk (LUKS or an encrypted block device). PITR needs WAL
  archiving configured by the operator; this compose starts with a daily logical dump and does
  not claim PITR until `archive_mode` and a durable archive are configured.
- A pre-migration SQLite snapshot is the rollback for a cutover, not a substitute for Postgres
  backups. Keep `PENNY_BACKEND_V2` as the explicit v2.2 rollback flag for self-host installs.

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
