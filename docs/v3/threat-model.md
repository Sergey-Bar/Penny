# Penny v3.0 threat model

**Status:** Phase 0 baseline, 2026-12-13. **Owners:** security and database maintainers.
**Inputs:** `SECURITY.md`, `docs/security.md`, `docs/adr/0001-pip-architecture.md`,
`docs/adr/0002-cloudflare-remote-access.md`, `docs/adr/0003-tailscale-proxy.md`,
`docs/adr/0004`-`0008`, `docs/v3/inventory.md`.

This model covers the v3.0 change: PostgreSQL 17, two distribution profiles, multi-device sync, an
upgrade service, native clients and a wider Pip surface. It does not replace the product security
policy; it names the new assets, boundaries and abuse cases that the release must test.

## 1. Assets

| Asset                     | Why it matters                                          | Where it lives                                       |
| ------------------------- | ------------------------------------------------------- | ---------------------------------------------------- |
| Household financial facts | Balances, transactions, accounts, income, debts         | PostgreSQL data directory/volume                     |
| Credentials and tokens    | Bank logins, scrapers, AI keys, Telegram, MCP tokens    | Encrypted fields; OS keychain or owner-only key file |
| Documents and evidence    | Statements, receipts, policies, tax and pension reports | Encrypted data directory; document store             |
| Database and backup keys  | Decrypt the data at rest                                | OS keychain, owner-only files, wrapped backup key    |
| Pairing and device keys   | Authorize a phone/tablet to a Core                      | Device secure storage; Core device table             |
| Sync change log           | Reconstructs state across devices                       | PostgreSQL `sync_changes`                            |
| Upgrade state             | Backup, progress, cutover and rollback decisions        | Upgrade service journal and logs                     |
| Audit and evidence logs   | Prove who changed what and when                         | PostgreSQL audit tables and exports                  |
| Release artifacts         | Installers, images, SBOM, checksums, signatures         | GitHub release and registry                          |

## 2. Actors and trust levels

| Actor                              | Trust                                            | Capabilities                                                                         |
| ---------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Household owner                    | High, but must still be authorized per workspace | Full workspace control, export, wipe, key rotation                                   |
| Household member                   | Medium                                           | Scoped to shared or own data; private data is excluded at the query layer            |
| Accountant/professional            | Low by default                                   | Read-only or comment scope, explicit grant, revocable                                |
| Paired device                      | Medium                                           | Device key, short-lived token, server-authoritative writes                           |
| Local OS user                      | Medium                                           | Can read the data directory if the disk is not encrypted; app lock is a second gate  |
| LAN peer                           | Untrusted                                        | No database port, API auth required, host guard                                      |
| Remote access identity             | Untrusted until verified                         | Tailscale/Cloudflare identity plus allowlist and app lock                            |
| MCP client                         | Untrusted                                        | OAuth scope, read-only default, audit and revoke                                     |
| AI provider                        | Untrusted processor                              | Receives only the redacted context the user enabled                                  |
| Supply-chain attacker              | Untrusted                                        | Dependency, installer, binary or CI artifact                                         |
| Local malware with user privileges | Out of scope for secrecy                         | Can read memory and files; disk encryption and OS account isolation are the boundary |

## 3. Trust boundaries

1. **Browser/PWA to Next API.** Cookie/session, CSRF, host guard, app lock. No database access.
2. **Next API to PostgreSQL.** Non-superuser role, connection pool, RLS by workspace, parameterized
   SQL. The app role cannot `COPY` to an arbitrary file or create extensions.
3. **Desktop Electron to embedded PostgreSQL.** Loopback only, random port, random password in the
   OS keychain, child-process lifecycle, no shell interpolation of the password.
4. **Core Server to the network.** Only the app port is published; Postgres stays on the internal
   network. TLS termination and remote identity are explicit.
5. **Mobile to Core.** Pairing QR, device key in Secure Enclave/Keystore, short-lived token, revoke
   and remote wipe. The mobile cache is a copy, not a second source of truth.
6. **Upgrade service.** Loopback only, one-time token, CSRF, no remote bind, no secret in a URL.
7. **Pip and MCP.** Tool allowlist, scopes, approval for writes, evidence for every number, audit.
8. **Backup and export.** Encrypted at rest, redacted manifest, restore verified on a scratch target.

## 4. STRIDE review

| Threat                 | Example                                          | Control                                                   | Test                           |
| ---------------------- | ------------------------------------------------ | --------------------------------------------------------- | ------------------------------ |
| Spoofing               | A LAN peer pretends to be a paired device        | Device key + short token + host guard                     | Pairing and token replay tests |
| Spoofing               | A remote header claims a Tailscale identity      | Exact Serve marker, `.ts.net` host, allowlist             | Remote-access tests            |
| Tampering              | A client writes a money field directly           | Server-authoritative money; conflict review; audit        | Sync conflict suite            |
| Tampering              | A migration writes a half table                  | Transactional ETL, checkpoints, checksums                 | Crash/resume suite             |
| Repudiation            | A member changes a shared budget without a trace | Audit log and evidence per mutation                       | Audit tests                    |
| Information disclosure | RLS missing on a new table                       | RLS policy required by the schema gate                    | RLS matrix per table           |
| Information disclosure | Secrets in an upgrade log or support bundle      | Redaction and a secret-pattern test                       | Redaction tests                |
| Information disclosure | A Postgres dump on an unencrypted disk           | Mandatory disk/volume encryption, warning                 | Install checks                 |
| Denial of service      | A huge import or job starves the API             | Bounded concurrency, queue leases, timeouts, backpressure | Load/soak/chaos tests          |
| Denial of service      | A malicious file/OFX/PDF explodes memory         | Size limits, streaming parsers, worker isolation          | Import fuzz tests              |
| Elevation of privilege | The app connects as Postgres superuser           | Dedicated role, no superuser, no `BYPASSRLS`              | Role/RLS test                  |
| Elevation of privilege | An MCP write bypasses approval                   | Scope check + approval + undo                             | MCP tests                      |
| Elevation of privilege | The upgrade service is reachable from the LAN    | Bind `127.0.0.1`, one-time token                          | Network test                   |

## 5. Migration-specific threats

| Threat                      | Impact                                    | Control                                                                            |
| --------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------- |
| Wrong or missing key        | Unreadable data or a false empty database | Fail closed; never create a new key over an encrypted source; restore from backup  |
| Partial copy                | Missing money or duplicate rows           | Table checkpoints, row counts, checksums, FK/orphan checks, balance reconciliation |
| Rounding drift              | A cent lost per row                       | `numeric(18,2)`, one rounding policy, per-account balance equality                 |
| Date/time drift             | A transaction lands in the wrong day      | UTC + profile timezone, leap-year and DST fixtures                                 |
| Plaintext leak during ETL   | Credentials exposed on disk/log           | In-memory decrypt, re-encrypt before write, no temp files, redaction               |
| Rollback failure            | No way back after a bad cutover           | Immutable SQLite backup, tested restore, versioned config, documented drill        |
| Upgrade screen outage       | White screen or 502 during cutover        | Separate lightweight upgrade service, health polling, static fallback              |
| Resumed run duplicates rows | Double counting                           | Idempotency keys, `ON CONFLICT`, checkpoint resume                                 |
| Malicious dump/restore      | Code or file write through SQL            | Restore only own dumps, no untrusted SQL, no superuser                             |

## 6. Sync and multi-device threats

- Money is server-authoritative. A client proposal that conflicts is held for review, not merged
  silently. Metadata uses last-write-wins with an audit record.
- `sync_changes` has a sequence, a `base_version` and an idempotency key. A replay must not create a
  second transaction.
- A revoked device loses its token immediately; a remote wipe marks the device and invalidates the
  refresh path. The next connection cannot bootstrap the workspace.
- A stolen phone with a valid device key is bounded by the app lock, biometrics and a short token
  lifetime. The owner can revoke from another device.
- Offline queue conflicts are visible in a conflict UI; the app never silently chooses a financial
  value.

## 7. Pip and MCP threats

- Prompt injection through a document, merchant name or imported file cannot expand the tool
  allowlist, read another workspace or write without approval.
- Every answer carries evidence and an as-of date. A missing number is "unknown", never invented.
- MCP is remote OAuth with scopes, revoke and audit. External clients are read-only by default.
- Pip memory and briefing retention are bounded and disclosed. A user can delete memory and see what
  was used.
- A model provider receives redacted context only when the user configured it; the deterministic
  path works without a provider.

## 8. Privacy and data lifecycle

- No sale of data, no mandatory cloud, no hidden analytics. The optional pseudonymous usage
  count is disclosed on first run, is opt-out, sends only the five documented fields, and carries
  no IP, OS, content, profile or household data. Opt-in feedback is local-first.
- Export, wipe and account deletion cover PostgreSQL, documents, caches and backups in scope. A
  deletion receipt is produced.
- Backups have a retention window and an owner. A restored backup is a new copy and follows the same
  access rules.
- Support bundles and migration reports contain counts and versions, not household values.
- The product remains information management: no advice, no custody, no money movement, no filing.

## 9. Supply chain and release

- Dependencies are pinned and verified (`security:deps`, signatures, audit). New Postgres, pg-boss
  and mobile dependencies go through the same allowlist.
- Installers and containers are built in CI, signed, attested and published only by the release
  workflow. The SBOM and checksums are part of the release.
- A bundled Postgres binary is verified by version and checksum before it runs.
- The release gate runs the migration matrix, security suite, load/soak/chaos and a restore drill.

## 10. Residual risks and owners

| Risk                               | Residual                                    | Owner            | Review                  |
| ---------------------------------- | ------------------------------------------- | ---------------- | ----------------------- |
| Local malware with user privileges | Cannot be prevented by the app              | Security         | Each release            |
| Unencrypted disk on a desktop      | Detected and warned, not blocked            | Product/security | Phase 1                 |
| Postgres zero-day                  | Patch cadence and pinned images             | Ops              | Monthly                 |
| AI provider data handling          | Redaction and opt-in only                   | Pip/security     | Each release            |
| Mobile store policy change         | Compliance work and a fallback PWA          | Mobile           | Before store submission |
| Third-party bank scraper change    | Source health and fallback import           | Sync             | Continuous              |
| Upgrade service compromise         | Loopback + one-time token + minimal surface | DB/security      | Phase 1                 |

This file is reviewed at every phase gate. A new table, route, device path or external connector
adds its threat and test here before it ships.

## Hardened v3 controls

- **TLS and secrets**: no key or connection string is logged, returned in errors, or put in metric
  labels. Logs and metrics redact tokens, passwords, emails, card/ID numbers and bank secrets
  (`src/server/lib/redact.ts`); readiness and error envelopes pass through the same allowlist.
- **Platform sessions in PostgreSQL**: users, sessions (`sha256(token)`), memberships, audit rows,
  two-factor challenges and encrypted TOTP secrets live in PostgreSQL (`packages/db/src/auth/platform.ts`),
  and the proxy/access route use them when `PENNY_V3=1` instead of opening SQLite. Passwords use
  scrypt with per-user salt, constant-time comparison and cost upgrade; failed logins are blocked
  per username (5/15 min) and per IP (10/15 min) and are also token-bucket limited in PostgreSQL
  (`auth:user` 20/15 min, `auth:ip` 60/15 min). Session revocation on password/role change is
  explicit (`revokeAllPlatformSessions`). With `PENNY_V3=1` the legacy SQLite auth module refuses
  to open `penny.db`.
- **Authorization matrix**: every v3 route resolves the principal and workspace before the handler.
  `x-workspace-id` is a candidate validated against `workspace_members`; a body/query
  `workspaceId` is ignored or rejected when it disagrees. Roles are admin/editor/viewer; viewer is
  read-only, editor writes, admin owns settings/data export/wipe/devices/metrics/diagnostics. Device
  bearer tokens are refused on household routes unless a route opts in; signed device requests are
  short-lived and scoped.
- **Device pairing and tokens**: Ed25519 keys. Pairing consumes a single-use 5-minute challenge and
  verifies the signature over the challenge; only public keys and token hashes are stored. Access
  tokens (`pna_`, 15 min) are bound to request method/path/body-hash/timestamp (5 min clock skew)
  and verified against the key. Refresh tokens (`pnr_`, 30 days) rotate; replaying a rotated token
  revokes the entire family (access + refresh) and fails closed.
- **RLS and role**: every table with `workspace_id` has ENABLE + FORCE ROW LEVEL SECURITY and a
  policy reading `app.current_workspace`; child tables follow their parents. Reviewed global lookup
  tables (`device_token_lookup`, `device_access_lookup`, `device_refresh_lookup`) store hashes and
  ids only and are allowlisted by the introspection test. Views are `security_invoker`. `penny_app`
  has DML only: no superuser, BYPASSRLS, CREATEDB, CREATEROLE, schema CREATE or TRUNCATE.
- **Rate limiting**: atomic token buckets in `rate_limit_buckets` keyed by SHA-256 of the identifier
  (no plaintext IP/username), used by auth and available to routes.
- **Audit**: `audit_log` is append-only by trigger (UPDATE always refused; DELETE only for an
  explicit wipe or system retention). Actor columns are filled from the transaction context by a
  trigger so no repository can omit them.
- **Backups**: AES-256-GCM authenticated encryption with a required key outside the cluster; the
  manifest checksum, authenticated decrypt, `pg_restore --list` and a restore drill into a
  throwaway database are separate checks. Wrong key or any modified byte fails closed.
- **Databases**: validated inputs are bound as $n; request values are never interpolated into SQL;
  money stays `numeric`/bigint. The hygiene gate blocks SQLite imports and ad-hoc pools in v3.

## 11. Companion mobile app (2026-12-22)

- The companion is read-only over Tailscale Serve (`proxy` mode). There is no Penny relay, cloud
  account, push service, SSE/WebSocket or write queue.
- Snapshot responses are closed-schema aggregates: amounts as decimal strings per currency with no
  cross-currency addition, month totals, goals and alert counts. Free text and identifiers are
  forbidden by contract tests.
- Signed companion requests bind method, canonical path+query, body hash, timestamp and a one-time
  nonce (`device_request_nonces`) to defeat replay. Scope is `companion:read` only; there is no
  `sync:write` or admin scope for companion tokens.
- The app-lock is never bypassed: a locked Core returns `423 core_locked` for pairing, token refresh
  and snapshot. There is no remote unlock and the device key never decrypts Core data.
- Refresh tokens rotate on every use; reuse revokes the family. Revocation from desktop blocks the
  next request immediately, but deleting cached data on a stolen offline phone is best-effort until
  it connects.
- On-device: access token in memory, refresh token and Ed25519 private key in OS secure storage,
  encrypted SQLCipher cache with a SecureStore key, biometric/passcode lock after a background
  timeout, blurred app-switcher screen, best-effort screen capture protection, strict ATS and no
  cleartext traffic, no analytics/crash SDK, no location/contacts/notification permissions.
- A rooted/jailbroken device is out of scope for secrecy; the Ed25519 key is not guaranteed to be
  hardware-bound on every device.
