# ADR 0010: Thin installer with a native launcher and signed component manifest

- Status: Accepted
- Date: 2026-12-22
- Owners: Desktop and release maintainers

## Context

The old full installer (`Penny-Setup-<version>.exe`) bundled Electron, the Next.js standalone
server and PostgreSQL 17 into one ~240 MB NSIS package. Every release downloaded the whole package
again, even when only the server bundle changed. It was also shipped for platforms that were never
verified on real hardware, and the website depended on JavaScript and a release snapshot to resolve
versioned download links. The existing updater verifies `SHA256SUMS.txt` with an Ed25519 release
key, but the installer itself is unsigned and the download is all-or-nothing.

## Decision

Split the desktop distribution into a small native launcher/installer (`launcher/`, Rust) and five
signed, independently versioned components per published platform:

| Component | Content | Changes when |
| --- | --- | --- |
| `runtime` | Electron binaries | Electron is upgraded |
| `desktop` | `desktop/*.cjs`, i18n, icons, shell assets | shell changes |
| `server` | `.next/standalone`, `public`, migrations, runtime `node_modules` | almost every release |
| `postgres` | PostgreSQL 17 for the platform | rarely |
| `launcher` | the native `penny-launcher` binary | launcher changes |

Only `win32-x64` and `linux-x64` are published desktop targets. macOS and arm64 are not installer
targets; macOS users use Docker or the source install. The manifest carries five signed components
per platform; `dbSchema.max` is derived from the repository's PostgreSQL migrations (not an
environment variable).

- `penny-installer` is a thin native installer with a guided native window (Win32 common controls
  on Windows, GTK4 on Linux, default feature; `--silent` / `/S` keeps the scriptable console path).
  It always reads the latest signed
  manifest at run time, downloads, verifies and stages only what changed, installs the launcher and
  shortcuts, registers the Windows Apps entry (DisplayName, DisplayVersion, Publisher, DisplayIcon,
  EstimatedSize, UninstallString, QuietUninstallString), creates Linux `.desktop` entries, and never
  contains Electron, Node or PostgreSQL.
- Stable download names: `Penny-Installer-win32-x64.exe`, `Penny-Installer-linux-x64.deb` and
  `Penny-Installer-linux-x64.tar.gz`. The version lives in the tag, the signed manifest and the About
  screen, so downloads work through `releases/latest/download/<name>` without JavaScript, a
  redirect or a snapshot. The Linux `.deb` is a bootstrap package that installs the installer; the
  archive contains the installer. Legacy NSIS/DMG/versioned installer assets are gone, and the
  download metric counts installer assets only (`.exe`, `.deb`, `.tar.gz`, including historical
  versioned installer names) and labels them downloads, not installs.
- `penny-launcher` is the stable entry point. It reads and verifies the signed manifest from
  `releases/latest/download/update-manifest.json` + `.sig` (never the GitHub API), downloads only
  missing or changed components with resume (HTTP Range + If-Range), bounded retry, separate
  connect/read timeouts and byte progress, preflights free disk space, verifies size and SHA-256
  before extraction, extracts into staging, and records `pending` in `state.json` atomically without
  changing the active version. Only a ready signal from the shell promotes it. A failure before
  ready rolls back to the previous version; a failure after a schema change (`dbSchema.max`
  increased) is never rolled back automatically and points to the verified pre-migration backup.
  A single-instance lock prevents two launchers from modifying state, staging or the binary.
- Readiness is independent of the lock screen: the shell reports `migrationStarted` before
  spawning the server and `ready` after `/api/health/ready`, window load and the matching version
  (via the authenticated `/v1/lifecycle` event and `/v1/state`). `interactive`, `unlocked` and
  `updateEnabled` gate automatic update checks only; the Settings **Check for updates** button asks
  the launcher directly and works even when automatic checks are off. The shell never downloads an
  installer and Settings reads update status only from the launcher control endpoint.
- Components are `tar.zst` on every platform (preserving modes and symlinks); the launcher links no
  ZIP parser. The launcher itself is a signed component: when its `sha256` changes it is downloaded,
  verified, staged outside the install root and swapped by a temporary helper after the app closes;
  if the new launcher fails to start, the previous binary is restored. `minLauncher` in the manifest
  stops an old launcher from applying an incompatible release.
- The installer is unsigned (no Authenticode, no signed `.deb`); manifest signing protects the
  components it downloads, not the installer binary. The site, README, FAQ, guides and docs list
  Windows 10/11 x64 and Linux x64 as supported desktop targets, tell macOS users to use Docker or
  source, and describe the SmartScreen/Linux unsigned verification steps.
- Data is never migrated, moved or deleted by the installer: Windows `%APPDATA%\Penny\data`, Linux
  desktop `~/.local/share/Penny/data`. App files live in `%LOCALAPPDATA%\Programs\Penny` and
  `~/.local/lib/penny`; an earlier experimental Linux install under `~/.local/share/Penny` only has
  its app folders moved, never its `data/`. Uninstall stops Penny and its embedded PostgreSQL first,
  removes shortcuts/registry/desktop entries and the app folder, and keeps data unless
  `--delete-data` is passed with explicit confirmation.
- Before any upgrade that may run a migration, the shell takes and verifies a PostgreSQL backup
  fail-closed (`PENNY_REQUIRE_PRE_MIGRATION_BACKUP=1`); if the backup fails, the app does not start
  and the previous version stays. Updates with a new schema always create a backup first, and the
  last seven are kept.
- `SHA256SUMS.txt` covers every published asset, including the manifest, components, launcher and
  SBOM, plus the source archives. The release flow creates a draft, downloads and verifies it
  (`verify-release.mjs`: stable names, no legacy assets, manifest signature, checksums signature with
  the embedded public key, SBOM, all five components per platform, schema max), publishes only after
  verification, runs a Windows/Linux silent-install smoke, and dispatches the website refresh.

## Consequences

- Server-only releases download the `server` component only.
- A failed download, bad signature, hash mismatch, path traversal, escaping symlink or full disk
  leaves the previous working version untouched.
- The initial installer file is still unsigned; manifest signing protects everything it downloads
  afterwards, not the installer itself. Users must download and run the thin installer manually once
  when upgrading from a pre-thin version.
- The website download markup is independent of JavaScript: the script only highlights the matching
  platform and fills version/size from the site snapshot.

## Verification

- `scripts/release/manifest.mjs` builds, signs and verifies manifests; `verify-release.mjs` verifies
  downloaded release assets; `scripts/metrics/release-downloads.mjs` reports installer downloads by
  release, platform and file type with history.
- `launcher/` has `cargo test` coverage for manifest validation, path safety, state staging/ready
  promotion, rollback decisions, installer download planning and the wizard localization keys.
- `.github/workflows/release.yml` builds the five components and stable installers for Windows and
  Linux, builds and tests the Rust installer/launcher (including the `.deb`), attests all assets,
  signs the manifest, verifies the draft and every checksum, publishes, then smokes the stable
  installers on Windows and Linux.
- `tests/site-github-snapshot.test.ts`, `tests/release-manifest.test.ts`,
  `tests/update-check.test.ts`, `tests/desktop-update.test.ts`, `tests/launcher-control.test.ts`,
  `tests/desktop-shell-helpers.test.ts` and `tests/embedded-postgres.test.ts` pin the asset names,
  manifest schema, signed-manifest update check, launcher policy, i18n and fail-closed backup.
