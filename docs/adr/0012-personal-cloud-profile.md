# ADR 0012: Optional personal cloud profile (Vercel + Neon)

- Status: Accepted
- Date: 2026-12-27
- Owners: Penny maintainers
- Relates to: ADR 0003 (Tailscale), ADR 0004 (PostgreSQL 17 primary), ADR 0005 (distribution profiles), ADR 0008 (encryption and keys)

## Context

The desktop and Core Server profiles require a home host that controls files, subprocesses and a
long-lived worker. Some households want to reach Penny from anywhere with nothing running at home,
but Penny has no hosted service and must not become one: the household owns its data and its
infrastructure. A serverless host cannot run Chromium scrapers, `pg_dump`, the filesystem stores or
the long-lived worker, and it cannot be given schema-owner credentials.

## Decision

1. Add an optional third runtime profile, `PENNY_PROFILE=cloud`, for personal infrastructure owned
   by the user (Vercel + Neon or any Node host + managed PostgreSQL). The repository ships no hosted
   service and no data flows to the Penny project.
2. Cloud is deliberately limited:
   - Supported: authentication/memberships/2FA, PostgreSQL screens, manual entry, statement import,
     reports/planning/tax/household tools, chunked document/receipt upload to PostgreSQL, export and
     wipe, PWA/push with env keys, hosted AI with the user's key, read-only companion API.
   - Not supported and hidden with a stable code and Hebrew/English explanation: automatic bank and
     pension scraping, Telegram/email bots, local Ollama/CLI AI, embedded PostgreSQL, `pg_dump`
     backup/restore, LAN/Tailscale/Cloudflare tunnel settings, desktop updater, remote MCP OAuth.
3. The web runtime receives only the pooled `penny_app` URL (`PENNY_DATABASE_APP_URL`) with TLS
   `verify-full`; schema-owner credentials (`PENNY_DATABASE_URL`) are rejected by readiness
   (`cloud_owner_url_present`). Migrations, role creation and the first admin run in the one-time
   `npm run cloud:setup` CLI using a direct owner URL supplied in the local shell, never in argv.
4. Authentication is mandatory in cloud: data routes are blocked (`auth_not_configured`) and
   readiness fails until a first admin exists. There is no open registration endpoint.
5. Cloud storage is PostgreSQL: a `StoragePort` with `LocalFileStore` (desktop/server) and
   `PostgresFileStore` (`workspace_files` and `workspace_upload_sessions` under FORCE RLS), with
   resumable chunks of at most 3 MB so the existing 41 MB limits fit serverless request limits.
   Uploads never touch `/tmp` or the local filesystem in cloud.
6. Cloud runs a protected bounded cron endpoint (`/api/v3/cron`, `CRON_SECRET`, hourly Vercel cron)
   instead of a long-lived worker. `vercel.json` disables preview deployments and enables
   production only for `main`.
7. Backup/recovery in cloud is Neon branch/history restore plus Settings > Data JSON export; an
   encrypted local CLI backup may run against a direct URL locally and is never run inside Vercel.
8. The PolyForm Noncommercial notice for `@sergienko4/israeli-bank-scrapers` stays intact; cloud
   excludes bank scraping and adds no commercial-use claim.

## Consequences

- Local-first remains the default and the full-feature profile (`desktop`/`server`).
- The capability matrix is one typed module (`src/lib/runtime-profile.ts`);
  `npm run check:cloud` guards configuration, TLS/role rules, storage, guarded routes, migration
  manifest and the bilingual guide.
- Cloud is personal, user-owned infrastructure; the user is responsible for their Vercel/Neon
  accounts, provider limits and subprocessors. Vercel Hobby is personal/non-commercial.
