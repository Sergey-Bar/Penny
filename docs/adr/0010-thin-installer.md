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
- One canonical installer location: the installer is built once from a signed GA tag and frozen in
  the fixed, **non-latest** GitHub release `installer-v1`
  (`https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1`). Normal application releases
  never build, package, upload or attest an installer again; they publish components,
  `update-manifest.json`, signatures, checksums and SBOM only. The release page contains exactly
  `Penny-Installer-win32-x64.exe`, `Penny-Installer-linux-x64.deb`,
  `Penny-Installer-linux-x64.tar.gz`, `SHA256SUMS.txt`, `SHA256SUMS.txt.sig` and an SBOM, plus
  GitHub provenance. The Linux `.deb` is a bootstrap package that installs the installer; the
  archive contains the installer. Legacy NSIS/DMG/versioned installer assets are gone. The README,
  every website locale and the install guides link only that canonical page (never a direct
  release asset URL or a snapshot-resolved link). The installer download metric counts only the
  three assets in `installer-v1` and labels them downloads, not installs; historical per-release
  installer counts remain internal archive figures only.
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
  verified, staged outside the install root and swapped through a temporary native helper copy of
  the current launcher after the app closes; the helper waits for the parent pid (no shell scripts
  or fixed sleeps), swaps atomically, starts the new launcher, polls whether it stays alive and
  restores the previous binary with a surfaced error when it fails. `minLauncher` in the manifest
  stops an old launcher from applying an incompatible release; the installer itself never blocks on
  `minLauncher` and the installed launcher points back to the canonical `installer-v1` page when a
  newer launcher is required. `PENNY_MIN_LAUNCHER` overrides the check for release tooling.
- The installer is unsigned (no Authenticode, no signed `.deb`); manifest signing protects the
  components it downloads, not the installer binary. The site, README, FAQ, guides and docs list
  Windows 10/11 x64 and Linux x64 as supported desktop targets, tell macOS users to use Docker or
  source, and describe the SmartScreen/Linux unsigned verification steps.
- Data is never migrated, moved or deleted by the installer:   Windows `%APPDATA%\Penny\data`, Linux
  desktop `~/.local/share/Penny/data`. App files live in `%LOCALAPPDATA%\Programs\Penny` and
  `~/.local/lib/penny`; an earlier experimental Linux install under `~/.local/share/Penny` only has
  its app folders moved, never its `data/`. Install roots are validated before mutation: filesystem
  roots, home, symlinks, unrelated non-empty folders and any overlap with the data root are refused.
  The chosen install root is recorded in an ownership marker (`.penny-install.json`), `install.json`,
  Windows registry `InstallLocation`/`UninstallString` and Linux `.desktop` entries, so custom
  `--install-dir` locations work for updates and uninstall. Uninstall stops Penny and its embedded
  PostgreSQL gracefully first (owned processes only, exact path prefixes), removes shortcuts,
  registry entries and desktop entries, deletes owned app files, and keeps data unless
  `--delete-data` is passed with explicit `--yes` confirmation and a validated canonical path
  (`--silent` alone never implies deletion). Unknown files outside owned paths are preserved.
  Linux apps/icons follow `XDG_DATA_HOME`, and desktop entries reference an icon file that actually
  exists in the install root.
- Before any upgrade that may run a migration, the shell takes and verifies a PostgreSQL backup
  fail-closed (`PENNY_REQUIRE_PRE_MIGRATION_BACKUP=1`); if the backup fails, the app does not start
  and the previous version stays. This is required only for an installed previous version whose
  schema increases, never for a fresh install. Updates with a new schema always create a backup
  first, and the last seven are kept. Free space is checked on both the install volume and the data
  volume (where the backup is written).
- Downloads are cancellable cooperatively, including mid-stream; cancellation removes staging,
  cache and pending candidate files without touching the active version or user data. Manifest and
  download retries handle transient 429/5xx and disconnects.
- Same-version repair re-downloads and re-extracts components, verifies component stamps/hashes and
  swaps the active version directory aside before replacing it so a failed repair leaves the active
  version intact.
- `SHA256SUMS.txt` covers every published application asset (components, manifest, SBOM, source
  archives). The fixed `installer-v1` release has its own signed `SHA256SUMS.txt` covering the three
  installers and SBOM. The application release flow creates a draft, downloads and verifies it
  (`verify-release.mjs`: no installer assets, manifest signature, checksums signature with the
  embedded public key, SBOM, all five components per platform, schema max), publishes only after
  verification, checks the latest manifest/checksums and (when `installer-v1` exists) smokes the
  canonical installer, and dispatches the website refresh. The manual one-time
  `installer-release.yml` workflow builds the installer from a signed tag on main, refuses to run
  when `installer-v1` exists, verifies the draft with `verify-release.mjs --installer`, publishes
  with `--latest=false`, and verifies the application release remains `latest`.

## Consequences

- Server-only releases download the `server` component only.
- A failed download, bad signature, hash mismatch, path traversal, escaping symlink or full disk
  leaves the previous working version untouched.
- The initial installer file is still unsigned; manifest signing protects everything it downloads
  afterwards, not the installer itself. Users must download and run the thin installer manually once
  when upgrading from a pre-thin version, and can delete the installer file after installing.
- Late releases cannot add a new embedded-installer fallback: a frozen installer that needs a newer
  launcher points to the same canonical `installer-v1` page. Breaking installer changes require an
  explicit owner redesign, not a silent per-release re-publish.
- The website download markup is independent of JavaScript: the script only highlights the matching
  platform and fills version/size from the site snapshot.

## Verification

- `scripts/release/manifest.mjs` builds, signs and verifies manifests; `verify-release.mjs` verifies
  application drafts (`--dir`), the fixed installer release (`--installer`) and published latest
  releases (`--smoke`, `--smoke-installer`); `scripts/metrics/release-downloads.mjs` reports
  canonical `installer-v1` installer downloads by platform and type with history and refreshes the
  README count blocks.
- `launcher/` has `cargo test` coverage for manifest validation, path safety, uninstall path
  validation, state staging/ready promotion, rollback decisions, installer download planning and
  the wizard localization keys.
- `.github/workflows/release.yml` builds the five components (launcher binary included, never the
  installer), runs the Rust tests, attests components, signs the manifest, verifies the draft and
  every checksum, publishes, then verifies the latest manifest/checksums and smokes the canonical
  installer when it exists. `.github/workflows/installer-release.yml` is the one-time manual,
  protected-environment freeze of `installer-v1` (non-latest) with signed checksums and provenance.
- `tests/site-github-snapshot.test.ts`, `tests/release-manifest.test.ts`,
  `tests/update-check.test.ts`, `tests/desktop-update.test.ts`, `tests/launcher-control.test.ts`,
  `tests/desktop-shell-helpers.test.ts`, `tests/installer-release.test.ts` and
  `tests/embedded-postgres.test.ts` pin the canonical location, asset names, manifest schema,
  signed-manifest update check, launcher policy, i18n and fail-closed backup.
