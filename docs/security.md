# Penny security and privacy review (2026-12)

**v5 cloud profile (2026-12-27):** `PENNY_PROFILE=cloud` is personal infrastructure owned by the
user (Vercel + Neon). The web runtime receives only the pooled `penny_app` URL with TLS
`verify-full` (`cloud_database_tls_required`, `cloud_database_role_required`); owner credentials
are rejected (`cloud_owner_url_present`). Authentication is mandatory and readiness returns
`auth_not_configured` until the first admin exists; there is no open registration. Cloud files are
stored in PostgreSQL under FORCE RLS (`workspace_files`, `workspace_upload_sessions`, 3 MB chunks),
never on the filesystem or `/tmp`, and `pg_dump`/restore is refused with
`cloud_unsupported_pg_dump`. Vercel preview deployments are disabled. See `docs/cloud.md` and
ADR 0012.

Scope: a single-user, local-first app with two runtimes. The v3 runtime is Next.js 16 on
127.0.0.1 or an operator host, PostgreSQL 17 as the primary database, `@penny/db` with workspace
RLS, credentials encrypted as application-level envelopes, and the key in the OS keychain or an
owner-only file. The v2.2 runtime is the synchronous SQLite/SQLCipher layer that still serves the
legacy files registered in `docs/v3/legacy-port.md` (245 after the phase 1 data-safety additions) and stays
the rollback path. Bank scraping through Puppeteer, optional
Telegram, AI and phone access are shared. Attackers considered: a hostile website open in the same
browser, another device on the LAN, malware or a person with read access to the disk or a backup, a
cloud provider seeing prompts, someone looking at the screen. Out of scope: an attacker running
code as the same OS user (game over for any local app without an OS-level secret store).

Legend: **Fixed** = changed in this commit. **OK** = already in place. **Open** = documented, not built.

## 0. Runtime and data stores (v3 primary, v2.2 rollback)

| Runtime | Surface                                                                     | Database                                                                                                   | At rest                                                                                                                                                                                                                   |
| ------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| v3      | `/v3` hubs and `/api/v3/*`; fresh installs and the Windows embedded cluster | PostgreSQL 17, `penny_app` with `NOBYPASSRLS`, every `workspace_id` table under `FORCE ROW LEVEL SECURITY` | Penny does not encrypt the PostgreSQL files; the host disk or volume **must** be encrypted. Credential fields are AES-256-GCM envelopes and the key stays in the OS keychain or `<data>/.encryption-key` (0600/owner ACL) |
| v2.2    | Legacy routes that still import `@/server/db`; rollback only                | SQLite through `better-sqlite3-multiple-ciphers` (SQLCipher), separate `.db-key`                           | Sections 4, 9 and 10 below describe the SQLCipher, portable-backup and wipe behavior                                                                                                                                      |

The v3 ETL copies the SQLite household into a fresh PostgreSQL database in FK order with per-table
checkpoints, row counts and a canonical checksum; it never writes back to the rollback file. The
`device_token_lookup` table is the one reviewed pre-workspace table without RLS; it holds a
SHA-256 token hash, never a token or household value. The PostgreSQL password is a credential, not
disk encryption (ADR 0008, `docs/v3/core-server.md`); PITR is operator-owned and not claimed. Backup
and restore evidence is `npm run restore:v3` (real `pg_dump -Fc` / `pg_restore`). Details:
`docs/v3/postgres.md`, `docs/v3/threat-model.md`.

## 1. Network exposure

| Item                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Status                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Bind address: `next dev/start -H 127.0.0.1`; Docker publishes to `127.0.0.1`                                                                                                                                                                                                                                                                                                                                                                                  | OK                                                  |
| Phone access (off by default): binds `0.0.0.0`, requires the app lock, plain HTTP on the home network                                                                                                                                                                                                                                                                                                                                                         | **Built**, documented in SECURITY.md                |
| DNS rebinding: `src/proxy.ts` rejects any `Host` not in the localhost list (`src/lib/host-guard.ts`, `PENNY_ALLOWED_HOSTS` to extend)                                                                                                                                                                                                                                                                                                                         | OK                                                  |
| CSRF: every POST/PUT/PATCH/DELETE under `/api` needs an `Origin` (or `Referer`) equal to the host; `Origin: null` is rejected                                                                                                                                                                                                                                                                                                                                 | OK, now tested (`tests/proxy.test.ts`)              |
| Cross-site reads and side-effect GETs (`<img src=/api/...>`): any `/api` request with `Sec-Fetch-Site: cross-site` or `same-site` is rejected                                                                                                                                                                                                                                                                                                                 | **Fixed**                                           |
| Host + Origin checks are the boundary when the app lock is off                                                                                                                                                                                                                                                                                                                                                                                                | OK                                                  |
| Phone quick-add `POST /api/quick-add`: the one path that skips the session cookie, lock gate and Origin check; needs `Authorization: Bearer` with a per-device token (32 random bytes, stored as SHA-256, shown once, revocable). Host allowlist and cross-site rejection still apply; cookies and `x-workspace-id` are stripped, the token names the workspace. A browser cannot attach the header cross-origin without a preflight, which is never answered | **Built**, tested (`tests/quick-add-route.test.ts`) |
| App lock (optional, off by default)                                                                                                                                                                                                                                                                                                                                                                                                                           | **Built**                                           |

**App lock** (`src/server/lib/app-lock.ts`, Settings, Privacy & security). Passphrase of 8+ characters
or a PIN of 8+ digits, hashed with `crypto.scrypt` (r=8, p=1, N=2^17 for new locks, N=2^15 for lock
files written before that change, random 16-byte salt) and compared with
`timingSafeEqual`. When on, `src/proxy.ts` lets through only `/lock`, `/api/lock/unlock` and static
assets; pages redirect to `/lock`, `/api` answers 401. The session is a random 32-byte token in an
HttpOnly, SameSite=Strict, Path=/ cookie (Secure over https), kept only in server memory with an idle
expiry of 5, 15 (default) or 60 minutes that each request refreshes. A restart ends every session.
Failed unlocks back off exponentially (1s, 2s, 4s ... up to 15 min, in memory). Changing or turning off
the lock needs the current passphrase. "נעילה עכשיו" in the sidebar footer ends the session at once.

**Recovery code.** Turning the lock on shows a 25-character recovery code once (Crockford base32, 125
bits). It is another wrap of the data key (AES-256-GCM under HKDF-SHA256 of the code, fresh salt); only
the wrap is stored, never the code. It works wherever the passphrase does (lock screen, change, turn off),
so a forgotten passphrase is reset with it. "New recovery code" (needs the current passphrase) replaces
the wrap, which cancels the old code. Wrong codes count toward the same back-off.

**Passkey unlock (WebAuthn + PRF).** With the lock on, Settings can register one or more passkeys after
the current passphrase is checked. The RP id is the host in use (`localhost`, `penny.localhost`); a
passkey works only on the host it was made on. WebAuthn needs a secure context and a domain name, so the
option is hidden, with the reason, on `127.0.0.1` and on plain-http LAN addresses. Each passkey must
support the PRF extension: its PRF output on a random per-passkey input is the HKDF input for a
key-encryption key, and the data key wrapped under it is stored in `.app-lock.json` beside the
passphrase wrap (public key, counter, RP id, PRF input, wrap; no key in the clear). Browsers that report
no PRF support are not offered registration; an authenticator without PRF is refused at registration and
nothing is saved. Registration verifies the attestation (none) and a follow-up assertion that yields the
PRF output. Unlock: the server issues a single-use challenge (5 min), verifies the assertion with
`@simplewebauthn/server` (challenge, origin, RP id, user verification, signature, counter must not go
back), then unwraps with the PRF output; a wrong output fails the GCM tag, so the browser cannot invent
one. Failures share the passphrase back-off. Changing the passphrase keeps passkey and recovery wraps
(same data key); removing a passkey drops its wrap; turning the lock off shreds the whole file with
every wrap in it. The PRF output passes through the browser and the server's memory, like the passphrase.
Trade-offs: the lock is per server, not
per browser; an in-page fetch after idle expiry gets 401 until the next navigation shows the lock screen.
A LAN self-hoster who adds a host to `PENNY_ALLOWED_HOSTS` should turn the lock on. Phone access
(Settings -> Privacy & security) needs the lock by design; a phone that opens Penny over plain
HTTP on the LAN cannot unlock: the unlock route returns `403 insecure_unlock`, so the passphrase
never crosses the Wi-Fi. Unlock on the machine itself over loopback, then use the phone only through
one of the TLS edges below.
For remote use, terminate TLS at **Tailscale Serve or Cloudflare Access** instead of exposing port
41234 directly. Those two edges send both `X-Forwarded-Proto: https` and their own marker
(`tailscale-headers-info` or `cf-access-jwt-assertion`); only that combination is trusted for
unlock and for the `Secure` session cookie. A generic certificate reverse proxy or Cloudflare
quick tunnel has no marker and is deliberately refused for unlock; use it only after unlocking
locally, or move the edge to Tailscale/Cloudflare named. The proxy is the only component allowed
to set the Tailscale identity headers. Loopback is trusted by host; bind Penny to `127.0.0.1`
when LAN access is off so a LAN client cannot forge that host.

## 2. XSS and browser hardening (`next.config.ts`)

| Item                                                                                                                                                                                                                                                      | Status          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| CSP `default-src 'self'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`                                                                                                                                                               | OK              |
| `object-src 'none'`; dropped `fonts.googleapis.com`/`gstatic` (next/font self-hosts) and `api.anthropic.com`/`:11434` from `connect-src` (only the server calls them)                                                                                     | **Fixed**       |
| `'unsafe-eval'` only in development                                                                                                                                                                                                                       | **Fixed**       |
| `script-src 'unsafe-inline'` remains. Next 16 supports per-request nonces via the proxy, but that makes every page dynamic. Inline-script XSS still needs an injection point; React escapes output and the app uses no `dangerouslySetInnerHTML` on data. | Open (accepted) |
| `Referrer-Policy: no-referrer` (was `strict-origin-when-cross-origin`)                                                                                                                                                                                    | **Fixed**       |
| `Permissions-Policy` extended (usb, serial, hid, bluetooth, midi, display-capture, topics)                                                                                                                                                                | **Fixed**       |
| `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-DNS-Prefetch-Control: off`                                                                                                                                     | **Fixed**       |
| `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`                                                                                                                                                                                                | OK              |

## 3. Secrets at rest (`src/server/lib/encryption.ts`)

Bank credentials, the AI API key and the Telegram token are AES-256-GCM encrypted with a random 32-byte
key. The key is stored in the OS keychain where one is available (Windows Credential Locker, macOS
Keychain, `src/server/lib/key-store.ts`); Docker, Linux and restricted environments keep it in
`<data>/.encryption-key` (mode 600 enforced on POSIX, current-user ACL on Windows) so the key travels
with the data volume. `PENNY_KEYCHAIN=off` forces the owner-only file on a desktop.
A copy of the data folder on a desktop no longer carries the key; on Docker/Linux it still does,
which is why the data directory and its backups stay owner-only and full-disk encryption is required.
Status: **Built.**

**Key wrapping: Built.** With the app lock on, the data key is wrapped with AES-256-GCM under a key
derived from the passphrase (scrypt, N=2^15, its own salt, separate from the hash salt) and stored in
`<data>/.app-lock.json`; the plaintext `.encryption-key` (and a legacy `./data` copy) is overwritten
with random bytes and deleted. Unlocking unwraps the key into process memory only. Changing the
passphrase re-wraps with fresh salts; turning the lock off writes the plaintext key file back, so the
app behaves exactly as before. Users who never turn the lock on see no change.
Trade-off: **scheduled sync and the bot need one unlock after every restart.** Until then nothing
decrypts: the scheduler skips the slot and tries the next one, a sync reports
"האפליקציה נעולה — פתחו אותה כדי לסנכרן", AI with a cloud key is skipped, a bot token saved in settings
cannot be read so the bot starts on unlock (a bot from `TELEGRAM_BOT_TOKEN` answers that the app is
locked). "Lock now" keeps the key in memory so scheduled sync keeps working; only a restart forgets it.
Overwriting before unlink is best effort on SSDs and copy-on-write file systems; disk encryption still
matters. Older backups of the data folder still hold the old plaintext key.

**Key storage and migration.** Windows and macOS use the OS keychain by default; an existing
`.encryption-key` or `.db-key` is adopted into the keychain on first start, the OS write is checked,
and only then is the file removed. Docker, Linux and any environment where the keychain probe fails
use the owner-only file in the data volume. `PENNY_KEYCHAIN=off` forces the file backend. A read
error is not silently treated as a missing key: the server refuses to start rather than generate a
new key and lose the saved credentials. Wipe removes both the OS entries and the files.

## 4. Database at rest (v2.2 SQLite rollback, `src/server/db/encryption.ts`)

This section describes the SQLite rollback runtime. The v3 PostgreSQL files are protected by
disk/volume encryption and workspace RLS, not SQLCipher (see section 0).

Transactions, balances, merchants and notes are encrypted with SQLCipher through
`better-sqlite3-multiple-ciphers` (installed as the `better-sqlite3` alias). The key is a random
32-byte value, stored in the same OS keychain or, as the Docker/Linux fallback, in
`<data>/.db-key` (0600 on POSIX, current-user ACL on Windows). It is deliberately separate
from `.encryption-key`: the server must open the database before it can show the app-lock screen.
A fresh install creates the key and encrypts from the first write. An older plaintext install is
rekeyed in place on the first start; a plaintext copy exists only until the encrypted file passes
`quick_check`, then it is deleted. A missing or wrong key refuses to start with an actionable message
and never falls back to plaintext. Portable backups include the database key so they restore on
another install. **Built.** (The OS keychain is the desktop default; the owner-only file is the
Docker/Linux fallback, and `PENNY_KEYCHAIN=off` forces it.)
Before this, `/api/health` and `/api/health/ready` probe the file read-only with the same key, and
hourly snapshots (`VACUUM INTO`) stay encrypted with that key.

Rollback: v2 → v1.4 is restore-the-pre-upgrade-backup. A code-only downgrade cannot read the
encrypted file; the plaintext `.pre-cipher` copy is a crash fallback, not a supported rollback.

**Rotation and backup re-wrap: Built.** `POST /api/ops/rotate-key` with `{"confirm":"rotate"}`
(admin only) writes an owner-only journal holding the old and new database keys, rekeys the live
SQLCipher file, persists the new key to the keychain or owner-only file, re-wraps the local
pre-migration and hourly snapshots, then removes the journal. If the process stops mid-rotation, the
next start reads the journal and completes it; a backup that cannot be rekeyed keeps the old key
beside it as `.dbkey`. Old portable backups carry their own key copy and restore unchanged.

On an always-on self-host server, full-disk LUKS is **required**:
[`self-host-remote.md`](self-host-remote.md) documents the recovery key, TPM2 auto-unlock and the boot
test. The app lock wraps the data key, but it is not a substitute for disk encryption: a copied disk
still contains the wrapped key and an offline guessing target. `scripts/self-host/verify.sh` fails when
the root filesystem is not encrypted.

## 5. Logs

New `src/server/lib/redact.ts` scrubs API keys, Telegram tokens, bearer values, `password/otp/id/...`
pairs, emails, card-number groups and any 5+ digit run (IDs, accounts, cards). Dates and short amounts stay; an amount of 5+ digits written inside a description is hidden too (the transaction's own amount field is not touched).
Applied to scraper errors (replaces the older narrower `sanitizeError` rules), sync route and
orchestrator errors, AI batch failures (previously logged the raw error object, which can include
the provider response), the scheduler, and the bot. **Fixed** (`tests/redact.test.ts`).
Errors are logged as `name: message` only, no stacks.

## 6. Telegram bot (`src/server/bot`)

| Item                                                                                                                                           | Status    |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Linking: one-time 48-bit random code, compared with `timingSafeEqual`, deleted after use                                                       | OK        |
| Only the linked chat gets answers (`handleCommand` returns null for others)                                                                    | OK        |
| Token encrypted in settings                                                                                                                    | OK        |
| Rate limit: Telegram itself rate-limits; non-owner chats get no reply, so there is nothing to brute force once linked                          | OK        |
| "הסתרת סכומים בטלגרם" (Settings, Telegram, off by default) replaces every amount in bot replies with "•••"; messages sit on Telegram's servers | **Built** |
| While the app is locked after a restart, the bot answers only that the app is locked                                                           | **Built** |

## 7. AI providers (`src/server/ai`)

Local Ollama is the default. With a cloud provider, the categorisation prompt sends, per transaction,
the merchant description, currency, absolute amount and memo, plus category names. Now the description
and memo pass through `redact()`, so account, card and ID digits and emails never leave (they do not
help categorisation). **Fixed.** Names in transfer descriptions (for example a person's name in a bank
transfer) no longer go out: a cloud prompt keeps only the transfer's kind ("העברה", "bit") and drops the name. Turning on a
cloud provider needs a consent checkbox that lists exactly what is sent. **Fixed.** The "ask" feature sends aggregates; review it in the same pass.

## 7a. MCP server (read-only by default, drafts for writes)

The MCP server (scripts/mcp.mjs) is a local stdio server. It reads only the GET paths in MCP_READ_PATHS (the proxy allows its local token on exactly those paths and nowhere else). Its token is 32 random bytes in the data folder, readable only by the owner.

Writes are a global opt-in (mcp_write, off by default, Settings > AI > MCP write). When on, the server advertises one extra tool, penny_suggest_write, with five allowed tools: set a category, add a manual cash transaction, create a rule, add a note, add tags. Every call creates a pending row in mcp_drafts; **nothing is applied until a person approves it in the Inbox**. Approval calls the same query the screen uses and writes one `audit_log` row with `actor: mcp` plus an undo payload. Rejecting writes nothing.

There is no delete, no money movement, no settings change and no credential access. The proxy allows the token on GET /api/mcp/drafts, POST /api/mcp/drafts and PATCH /api/mcp/drafts/:id only; the routes themselves refuse everything with the flag off. Tests: ests/mcp.test.ts, ests/mcp-drafts.test.ts.

## 8. Screen privacy

New privacy mode: an eye button in the sidebar footer and a switch on Settings, Privacy & security
blur every tabular number, figure and chart label. State is in a cookie so the server renders it and
numbers never flash on load. Screen readers still read the values (blur is visual only). **Fixed.**

## 8a. Household privacy

With access control on, a bank credential belongs to the household member who added it and carries
an explicit share: private to the owner and admins, or shared with every member. Legacy credentials
stay workspace-owned and shared, so the migration never changes visibility; the Connections screen
asks the household to assign an owner. Another member's private credential is absent from the list
and a direct id returns 404, so it cannot be probed. Only the owner or an admin can change the owner
or the share. Account-level sharing (private / totals-only / shared) uses the same member link.
Evidence: `src/server/lib/credential-access.ts`, `tests/credential-ownership.test.ts` and
`tests/account-privacy.test.ts`.

## 8b. Scraper process isolation

Each bank scrape runs in a separate Node process (`src/server/scrapers/isolate.ts` and
`worker.mjs`), started with `--experimental-transform-types` and a resolve-only loader
(`scripts/scrapers/ts-resolve.mjs`); no bundler or new dependency is involved. The child:

- receives the job and credentials on **stdin**, never argv or the environment;
- gets a minimal environment (no AI keys, bot token or session salt) and no database access; the
  scraper module no longer imports the settings query, and the caller passes `scraper_show_browser`;
- runs with a 768 MB heap cap, a wall clock (5 min, 10 min for manual 2FA), a 32 MB stdout cap and
  a process-tree kill on timeout or overflow, so a hung or runaway Chromium cannot hold the server;
- writes one marked JSON line; other library stdout is ignored.

`PENNY_SCRAPER_ISOLATION=on` (bank) and `PENNY_PENSION_ISOLATION=on` (pension, falling back to the
shared setting) are the defaults and fall back in-process with a one-time warning if the runtime
cannot start the worker; `required` fails closed; `off` runs in-process. Pension OTP codes and
session cookies cross a parent bridge and the child never imports the database module. Node 22.7
or newer is required for transform-types. The container/OS sandbox is still the outer boundary: a
compromised scraper can read the provider response and the data volume path, but not the app's
other secrets.
Evidence: `tests/scraper-isolation.test.ts` and `tests/pension-isolation.test.ts` (success,
failure, crash, timeout, output cap, bridge and real worker probes).

## 8c. Email ingestion

Optional local IMAP reading, off until configured on the Data settings page. The app password is
stored in the same encrypted envelope as the bot token and is never returned by the API or the
status endpoint. Only an exact address or `@domain` on the sender allowlist is parsed; a display name
never grants access. The poll never sends, moves or deletes mail, reads at most 50 messages per run,
starts at seven days and accepts PDF/CSV/XLSX/OFX/QIF attachments under 10 MB (five per message) into
the documents inbox. A bank alert becomes a pending captured charge through the same parser as a
pasted text; bodies and credentials are never logged. Failures are recorded by step/code only.
Evidence: `tests/email-ingest.test.ts`, `src/server/email/*`, `src/lib/email-ingest.ts`.

## 9. Backups and exports

**v3:** the database backup is a `pg_dump -Fc` file (`restore:v3` restores it into a fresh
database and verifies counts, checksums and RLS). Keep the dump encrypted and off the host; the
PostgreSQL password is not encryption. PITR is operator-owned.

**v2.2:** CSV/XLSX exports and copies of the data folder are plaintext and the folder copy includes
the key. **Built:** password-protected backup (AES-GCM with an scrypt-derived key, `.pennybak` file, Settings → Data).
The export card warns that CSV/OFX files are plaintext and points to the encrypted backup. **Fixed.** The privacy page already warns that a folder backup contains the key.

## 10. Deletion (v2.2 until the v3 export/wipe port lands)

The v3 read path has no separate wipe surface yet; the v2.2 wipe and portable backup remain the
supported export/wipe path while the legacy port is open. Do not delete the only SQLite rollback
copy before a verified v3 restore.

Settings, Data has "delete everything" for transactions, sync history and category memory; bank
connections are removed per bank. The new Privacy & security page links to it.
**Full wipe: Built.** "מחיקת כל הנתונים" on Privacy & security (type "מחיקה", plus the passphrase when
locked) stops the bot, closes and deletes the database files (`penny.db`, `-wal`, `-shm`: every table,
including credentials, settings, AI keys and Telegram), the key file or wrapped key, and `*.log` /
`logs/` in the data folder, then returns to first run (migrations recreate an empty database).
Files are overwritten before unlink, best effort as above.

Retention windows, subject-access/export paths, deletion paths and the consent boundary are in
[docs/qa/data-retention.md](qa/data-retention.md).

## 11. Dependencies (`npm audit --omit=dev`, 2026-12-26)

`npm audit --omit=dev` reports **0 known vulnerabilities** in production dependencies for the
current lockfile (379 prod dependencies). The 2026-11-22 audit had 12 high-severity transitive
findings under the `puppeteer` tree (`extract-zip`, `basic-ftp`, `get-uri`, `proxy-agent`,
`pac-proxy-agent`, and `zod` inside `chromium-bidi`); those packages are now pinned to patched
versions through the lockfile and `overrides`. `@sergienko4/israeli-bank-scrapers` is on 10.1.1
(browserless), and the download-and-unpack path remains unreachable in Penny because no browser is
downloaded (`PUPPETEER_SKIP_DOWNLOAD`, system Chromium).

CI fails on any new **high or critical** advisory: `security:audit:gate` runs
`npm audit --omit=dev --audit-level=high`. The supply-chain gate also enforces the reviewed
dependency allowlist and the license policy; the one documented non-OSI exception is
`@sergienko4/israeli-bank-scrapers` under PolyForm Noncommercial 1.0.0 (see `NOTICE.md` and
`licenses/PolyForm-Noncommercial-1.0.0.txt`).

## 12. Update check

`src/server/update/check.ts` calls `api.github.com` for the latest commit on the branch. It sends no
user data; GitHub sees the IP and a request per check. Settings > Privacy has a switch that turns it off (banner,
bot notice and the Windows self-update). **Fixed.**

## 12a. Docker egress allowlist (optional, off by default)

`docker/egress/compose.yml` puts the app container on an internal-only network: it has no route and no
DNS to the internet. Its only way out is the `egress` container (tinyproxy, `docker/egress/`), which
allows CONNECT to port 443 only for the domains in `docker/egress/allowlist.txt` (a domain admits its
subdomains): the banks, card companies and pension funds the scrapers use, plus `api.github.com` for the
update check. Everything else gets 403 from the proxy, and anything that ignores the proxy fails closed.
The egress container also publishes the app's port on `127.0.0.1` (an internal network cannot).
Node's `fetch`/`http(s)` use the proxy via `HTTP(S)_PROXY` + `NODE_USE_ENV_PROXY=1`; the bank scraper's
Chromium gets `--proxy-server`, and Chromium launched by the pension scraper reads the same variables.

    docker compose -f docker-compose.yml -f docker/egress/compose.yml up -d --build

**Adding a domain:** add a line to `docker/egress/allowlist.txt` (for example your AI provider's API
host, or the optional market-data hosts listed there commented out), then
`docker compose -f docker-compose.yml -f docker/egress/compose.yml restart egress`. Or set
`PENNY_EGRESS_EXTRA=host1,host2` in `.env` and run the `up -d` command again. Refused hosts show in
`docker compose ... logs egress` as "Proxying refused on filtered domain". Features whose host is not
listed (market prices, public datasets, an AI provider) fail until it is added.
Verified with `docker compose`: an allowed host (api.github.com, a bank) answers through the proxy; a
host not listed (example.com, a look-alike `evil<bank>.co.il`) is refused; a direct connection has no DNS.

## 12b. Public market data

Two default paths read public data with no account or key. When a foreign-currency transaction needs
the exchange rate, `src/server/insights/fx-rates.ts` asks Yahoo Finance for that day's close. Market
screens read public instrument and index data from data.gov.il and the CBS. Only the currency pair or
instrument is requested; a transaction, account, balance or description is never sent. Responses are
cached per day, fetched on demand, and can be blocked by turning off egress (the Docker allowlist lists
these hosts commented out). This is why the README says the update check is not the only default
network call.

## 12c. Pseudonymous usage count

`src/server/usage/stats.ts` sends at most one heartbeat per install per UTC day, and only after a
one-time notice in the app. The first heartbeat waits until `usage_notice_seen` is set; the switch in
Settings → Privacy writes `usage_stats=off`, and `PENNY_USAGE_STATS=0` kills the feature in the build.

The payload has exactly five fields: `schema`, a random 128-bit `installId` made locally, the version,
`install` (`desktop`/`docker`/`source`) and `firstRun`. It never contains an IP address, OS, locale,
timezone, architecture, workspace, profile, household, accounts, transactions, amounts, names or free
text, and the install ID is never derived from hardware, account or workspace data. The deadline is
10 s; a failure retries no sooner than the next UTC day and keeps a one-hour in-memory guard. A failed
send does not advance the day marker or the first-run marker.

The collector is a separate self-owned Cloudflare Worker with D1 (Workers Logs and observability off,
no `console.log` of the body, IP or headers, and edge rate limiting). It stores one pseudonymous row per
install per UTC day as `HMAC-SHA256(installId, PEPPER)`, plus the version, install kind and first-run
flag; no raw install ID, IP, User-Agent or request body. Rows older than 400 days are deleted by a cron
trigger. "Reset identifier" in Settings generates a new random ID and clears the markers, breaking the
link to past rows. The public `/v1/public` endpoint returns only rounded aggregates (floor to the nearest
5; below 10 returns `null`) with `Cache-Control: public, max-age=300` and no hashes, versions or
per-install rows.

The collector host is not in `docker/egress/allowlist.txt`, so the strict-egress Docker profile blocks it
by design. Offer values are unrelated to this count and are never affected by it.

## 13. Desktop self-update

The Windows app installs an update only when the installer's SHA-256 is in the release's `SHA256SUMS.txt`
**and** that list carries a valid Ed25519 signature (`SHA256SUMS.txt.sig`) by the release key. The private key
lives only in the `PENNY_UPDATE_SIGNING_KEY` GitHub secret (and the maintainer's offline copy); the public key is
built into `desktop/update.cjs`. A release published without the key (a stolen token, a hijacked workflow) is
never installed silently. The release workflow fails when the secret is missing. **Fixed.**

## 13. Thin installer and companion phone (2026-12)

- Release components are fetched only after `update-manifest.json` passes Ed25519 verification with the
  release key; the manifest contains file names, sizes and SHA-256 values only, never URLs. The launcher
  builds GitHub URLs from the signed tag and validated file name, rejects path traversal/escaping
  symlinks during extraction, verifies every component before reuse/extraction, and swaps `state.json`
  atomically. A failed start rolls back only when the database schema still allows it; otherwise the
  pre-update backup is required.
- Automatic rollback after a schema migration is intentionally disabled; data is never deleted by
  rollback or by the installer. The Windows and Linux thin installers remain unsigned (SmartScreen
  warning); the signed manifest protects downloaded components, not the initial installer. Old full
  installers/DMGs were removed from published releases; pre-thin installs require a manual upgrade
  to the thin installer.
- The companion phone uses native Ed25519 device authentication over Tailscale Serve `proxy` only,
  read-only `companion:read` scope, one-time nonces, locked Core `423 core_locked` without data reads,
  and snapshot responses limited to the closed aggregate contract (no names, ids, merchants,
  descriptions or categories). Refresh tokens rotate; device revocation immediately invalidates
  access and refresh tokens. Phone cache deletion after offline revocation is best-effort until the
  phone reconnects; on-device SecureStore/secured SQLCipher protects the local cache.
- Household 360 facts never accept national ID numbers, medical records or bank credentials. Sensitive
  fact categories are encrypted with the v3 data key, hidden from logs, push notifications, partner
  views and exports, and versioned in `member_facts` with workspace RLS.
- The website and app French locale are machine-translated drafts with review records checked by
  `npm run check:fr`; a native French speaker should still review legal, tax and benefits wording
  before treating the translation as a professional review.
