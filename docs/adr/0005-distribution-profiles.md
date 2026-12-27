# ADR 0005: Two distribution profiles, Embedded Postgres and Core Server

- Status: Accepted; extended by ADR 0012 (optional third `cloud` profile with explicit capability limits)
- Date: 2026-12-13
- Owners: Penny maintainers
- Depends on: ADR 0004 (PostgreSQL 17), ADR 0008 (encryption and keys)
- Supersede note (2026-12-27): The "hosted managed database is out of scope" premise is replaced
  by the optional personal cloud profile (`PENNY_PROFILE=cloud`) in ADR 0012. Desktop and server
  remain full-feature; cloud supports only PostgreSQL screens, chunked PostgreSQL storage,
  hosted AI, mandatory auth and a protected cron tick, and excludes scraping, bots, local AI,
  `pg_dump`, tunnels and the desktop updater.

## Context

Penny is local-first. Households use it in two shapes:

1. A single computer or phone-only household that expects a desktop app and no Docker.
2. A household with several devices, a NAS or a small always-on host that wants one Core, backups
   and remote access.

A hosted managed database is not required by the product and is out of scope for v3.0. The
distribution must therefore carry, start and protect Postgres in both shapes without turning the
desktop install into a server administration course.

## Decision

### Desktop Embedded

- The Electron main process owns a PostgreSQL 17 cluster under the per-user data directory.
- Publishing uses a signed bundle that includes the Postgres binaries for the target platform. The
  app runs `initdb` once, then `pg_ctl start`/`stop`, on an ephemeral loopback port.
- The initial database password is random, generated locally and stored in the OS keychain
  (Windows Credential Locker, macOS Keychain, or an owner-only file where no keychain exists).
- The cluster listens only on `127.0.0.1`. It is never exposed to the LAN by the desktop profile.
- A `pg_dump` snapshot is written before every schema migration. Logs rotate and redact secrets.
- The app lifecycle stops the cluster cleanly on quit and recovers a crashed cluster on the next
  start. A failed bundle or signature check does not silently fall back to plaintext SQLite.
- If bundling is rejected by installer size, signing or store policy, the supported fallback is the
  Core Server profile, not an unmanaged second database.

### Core Server

- `docker compose` (or a native service install) runs PostgreSQL 17 and the Penny Core app on a
  single host. The Postgres data directory is a named volume on an encrypted disk.
- The API is the only published surface. Postgres is not published. Remote access remains opt-in
  (Tailscale Serve or Cloudflare Access, ADR 0003) and the app lock stays mandatory.
- The compose file includes health checks, a migration one-shot, `pg-boss` workers and a backup
  job. PITR is documented; a managed off-host copy is an operator choice.
- Multi-device clients pair to this Core; mobile is a client, not a second data node (ADR 0009).

### Deferred

A managed Core is an option for a later business decision. v3.0 does not depend on it and does not
ship a cloud control plane.

## Consequences

- Installers grow: Postgres binaries add tens of megabytes and must be signed and notarized with the
  app. The release pipeline must verify the bundled version and checksum.
- The desktop app now has a real database lifecycle: port allocation, crash recovery, log rotation,
  disk-space checks, backup before migration and a clean shutdown. These are test targets, not
  afterthoughts.
- Core Server is the only profile that supports several writing devices at once. The embedded
  profile still serves mobile clients on the home network through its loopback-to-LAN proxy, but
  the household should move to Core Server when it needs always-on access.
- Antivirus, corporate policy and Windows service permissions can block a bundled cluster. The
  installer detects this and offers the Core Server path with a clear message.

## Rejected alternatives

- **Keep SQLite on desktop, Postgres only on servers.** Rejected: two data engines means two
  correctness models and two migration paths; v3.0 has one primary engine.
- **Require Docker on desktop.** Rejected: it violates the local-first, no-Docker-outside-server
  expectation and excludes non-technical households.
- **PGlite as the desktop default.** Rejected for v3.0: it is a different engine with its own
  compatibility and crash-recovery questions. It can be evaluated in v3.1 behind a stability gate.
- **Expose Postgres to the LAN.** Rejected: the app API is the only network boundary.
- **Store the cluster password in a plain configuration file.** Rejected: the keychain or an
  owner-only file with the same protection as the existing key store is required.

## Verification

- Desktop lifecycle tests: first init, second start, crash recovery, port conflict, log rotation,
  backup before migration, clean stop.
- Core Server tests: compose health, migration one-shot, worker restart, backup/restore and PITR
  drill on a clean volume.
- Installer tests: signature, bundled version, no Docker dependency, uninstall leaves no cluster.
