# Penny v3 Core Server

**Status:** Phase 1 database tier, 2026-12-13. The compose stack starts PostgreSQL 17, applies the
v3 migrations and provisions the application role. The Next/Core app joins it when the repository
port for each route is complete; this page does not claim that v2.2 already runs on Postgres.

## Profile

- One host (NAS, mini-PC or a small VPS), one PostgreSQL 17 instance, one Core app.
- Postgres is never published; only the app port is reachable.
- Remote access stays opt-in through Tailscale Serve or Cloudflare Access (ADR 0003) and the app
  lock remains mandatory.
- The host disk or volume must be encrypted (LUKS, BitLocker or FileVault); the database password is
  not disk encryption (ADR 0008).

## Start

```bash
cd deploy/v3
cp .env.example .env
# Set POSTGRES_OWNER_PASSWORD and POSTGRES_APP_PASSWORD to `openssl rand -hex 32`.
docker compose up -d postgres
docker compose run --rm migrate
docker compose run --rm bootstrap
```

The app service (`core`) and its health check are added when the SQLite-to-Postgres repository port
lands. The migration and bootstrap one-shots are already testable.

## Backups

```bash
docker compose exec -T postgres pg_dump -U penny_owner -Fc penny > "penny-$(date +%F).dump"
```

- Keep the dump encrypted and off the host.
- PITR needs `archive_mode`, a durable archive and a restore drill; the default compose only claims
  a daily logical dump.
- A logged restore drill on a scratch database is a Phase 1 completion gate.

## Operations

| Check        | Command                                                                      |
| ------------ | ---------------------------------------------------------------------------- |
| Version      | `SELECT version();`                                                          |
| RLS policies | see `npm run test:v3`                                                        |
| Slow queries | `pg_stat_statements` enabled in the compose image? add when the app is wired |
| Health       | app `/api/health`, Postgres `pg_isready`                                     |
| Logs         | container logs; no household values by policy                                |

## Boundaries

- The app role is `penny_app`, `NOBYPASSRLS`, DML only.
- Migrations and bootstrap run as `penny_owner`; they are one-shot and not exposed.
- No Redis, no second database and no managed control plane in v3.0.
