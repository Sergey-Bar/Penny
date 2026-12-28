# Penny personal cloud guide (Vercel + Neon)

עברית: [מדריך הענן בעברית](he/cloud.md)

Penny can run as a private personal cloud app in **your own** Vercel and Neon accounts. The repository ships no hosted service and sends no data to the Penny project. Local-first remains the default; the cloud profile is optional and deliberately limited.

## 1. What you get and the limits

- A private Penny app on your Vercel account with data in your Neon PostgreSQL database.
- Sign-in with mandatory authentication, workspace membership and 2FA.
- All PostgreSQL screens: manual entry, statement import, Home, Transactions, Budget, Reports, Planning, tax, household and Finance 360 tools, export and wipe.
- Document and receipt upload stored in PostgreSQL through bounded 3 MB chunks (files up to 41 MB).
- PWA install and push notifications configured with your own VAPID keys; hosted AI providers with your own key; read-only companion API.
- **Not supported in cloud, and hidden with an explanation:** automatic bank and pension scraping, Telegram/email bots, local Ollama/CLI AI, embedded PostgreSQL, `pg_dump` backup/restore, LAN/Tailscale/Cloudflare tunnel settings, the desktop updater and remote MCP OAuth. Import a statement file instead of scraping.
- The bundled `@sergienko4/israeli-bank-scrapers` component remains under its PolyForm Noncommercial notice; cloud excludes bank scraping and adds no commercial-use claim. See [NOTICE.md](../NOTICE.md).
- Cloud is personal, user-owned infrastructure: data lives in your accounts, not in a Penny-operated service.

## 2. Prerequisites

- GitHub, Vercel and Neon accounts (free personal plans are enough; check your provider's current limits).
- Node.js 22+ and Git locally.
- Vercel Hobby is for personal, non-commercial use; check Vercel's current terms.

## 3. Fork and clone

Fork the repository on GitHub, then clone your fork:

```bash
git clone https://github.com/<your-user>/Penny.git
cd Penny
npm ci
```

## 4. Create the Neon database

Create a Neon project and a database named `penny`. Copy two connection strings: the **direct (owner)** URL (no `-pooler` in the host) and the **pooled** URL. Never paste URLs into a chat, issue, commit or screenshot.

## 5. One-time setup

Set the direct owner URL only in your local shell and run the idempotent setup:

```bash
export PENNY_OWNER_DATABASE_URL="postgresql://owner:password@ep-example.region.aws.neon.tech/penny?sslmode=require"
npm run cloud:setup
```

The command prompts for a `penny_app` password and the first admin credentials. It applies all PostgreSQL migrations, creates the limited `penny_app` role (`NOBYPASSRLS`, DML only), seeds the default household, creates the first admin, verifies role safety and RLS, and prints only masked URLs and environment variable names. No secret is accepted on the command line. It is safe to run again.

Generate the encryption key and cron secret locally:

```bash
openssl rand -base64 32
openssl rand -hex 32
```

Use the first value for `PENNY_DATA_KEY` (or the compatibility alias `PENNY_V3_DATA_KEY`) and the second for `PENNY_CRON_SECRET`. Keep them out of Git.

## 6. Deploy on Vercel

Import your fork into Vercel with the repository root as the project root. Configure **Production environment variables only**:

| Variable                                             | Required | Value                                                          |
| ---------------------------------------------------- | -------- | -------------------------------------------------------------- |
| `PENNY_PROFILE`                                      | yes      | `cloud`                                                        |
| `PENNY_DATABASE_APP_URL`                             | yes      | Neon **pooled** URL for `penny_app` with `sslmode=verify-full` |
| `PENNY_DATA_KEY`                                     | yes      | 32 random bytes (generated above)                              |
| `PENNY_CRON_SECRET`                                  | yes      | random secret protecting `/api/v3/cron`                        |
| `PENNY_ALLOWED_HOSTS`                                | no       | extra comma-separated hostnames if you use a custom domain     |
| `PENNY_VAPID_PUBLIC_KEY` / `PENNY_VAPID_PRIVATE_KEY` | no       | push notification keys                                         |
| Hosted AI key                                        | no       | for example an Anthropic or OpenAI key                         |
| `PENNY_DB_POOL`                                      | no       | small pool; default is 2 in cloud                              |

Never add `PENNY_DATABASE_URL` or the owner URL to Vercel: cloud readiness rejects `cloud_owner_url_present` and the web runtime ignores owner credentials. `vercel.json` disables preview deployments and enables production only for `main`. The hourly cron entry calls `/api/v3/cron` with the secret; it runs bounded outbox work and never needs a long-lived worker.

## 7. Sign in and enable 2FA

Open your deployment at `/access`, sign in with the first admin created by `cloud:setup`, then enable 2FA in Settings and store the recovery codes offline. There is no open first-registration endpoint; until an admin exists, readiness reports `auth_not_configured` and data routes are blocked.

## 8. Add and view data

Use **Import statement** to upload a file, review transactions, then open Home, Transactions, Budget, Reports and Planning. Upload receipts or documents through the chunked upload flow; files are stored in PostgreSQL (`workspace_files`), never on the serverless filesystem. Install the PWA from the browser menu if you want it on your phone. LAN, Tailscale and Cloudflare tunnel settings do not apply to cloud; your Vercel deployment already serves HTTPS.

## 9. Backups and recovery

- Neon branch or history restore is the database backup for cloud. Create a branch before risky changes and restore from it when needed.
- Settings > Data offers a JSON export of your household data.
- `pg_dump` and `.pennyv3` dump/restore are desktop/server only and return the stable code `cloud_unsupported_pg_dump` in cloud. For a full encrypted local backup, run the CLI backup locally against the direct database URL; never run it in Vercel. The command refuses `VERCEL` and `PENNY_PROFILE=cloud` and never prints secrets:

```bash
export PENNY_OWNER_DATABASE_URL="postgresql://owner:password@ep-example.region.aws.neon.tech/penny?sslmode=require"
export PENNY_BACKUP_KEY="$(openssl rand -base64 32)"
npm run cloud:backup
```

Store `PENNY_BACKUP_KEY` offline; without it the encrypted `.dump.enc` file cannot be restored.

## 10. Troubleshooting

Readiness is available at `/api/v3/health/ready`. Stable codes and what to do:

- `cloud_owner_url_present`: remove `PENNY_DATABASE_URL` from Vercel; only the pooled `penny_app` URL belongs there.
- `cloud_database_tls_required`: use `sslmode=verify-full` (or `PENNY_DATABASE_SSL=verify-full`).
- `role_unsafe`: `PENNY_DATABASE_APP_URL` must connect as limited `penny_app` created by `cloud:setup`.
- `migrations_pending`: run `npm run cloud:setup` again with the direct owner URL.
- `auth_not_configured`: create the first admin with `cloud:setup`; cloud never opens registration.
- `db_unavailable`: check the database is awake and the URL is reachable. The first request after Neon auto-suspend may take a moment while the database wakes.
- Uploads: each chunk is at most 3 MB and a complete file at most 41 MB; a too-large chunk returns `storage_chunk_too_large` (413).
- Unsupported features return 501 with a code such as `cloud_unsupported_bank_scraping`, `cloud_unsupported_pg_dump` or `cloud_unsupported_local_ai` and explain where to run them: desktop or server. Cloud never enables demo mode automatically and never allows preview deployments.

## 11. Other hosts

Any Node.js 22+ host with persistent HTTPS and a managed PostgreSQL 15+ database can run the same env contract with `PENNY_PROFILE=server` (or `PENNY_PROFILE=cloud` when you want the limited capability surface). Use the `server` profile only where a persistent worker/container is available for local scraping and backups. Tested paths are Vercel + Neon (cloud) and Docker/Core Server (server); other hosts are not claimed.
