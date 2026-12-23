# ADR 0010: Thin installer with a native launcher and signed component manifest

- Status: Accepted
- Date: 2026-12-22
- Owners: Desktop and release maintainers

## Context

The current Windows installer (`Penny-Setup-<version>.exe`) bundles Electron, the Next.js standalone
server and PostgreSQL 17 into one ~240 MB NSIS package. Every release downloads the whole package
again, even when only the server bundle changed. The existing updater verifies `SHA256SUMS.txt` with
an Ed25519 release key, but the installer itself is unsigned and the download is all-or-nothing.

## Decision

Split the desktop distribution into a small native launcher (`launcher/`, Rust) and four signed,
independently versioned components per platform and architecture:

| Component | Content | Changes when |
| --- | --- | --- |
| `runtime` | Electron binaries | Electron is upgraded |
| `desktop` | `desktop/*.cjs`, i18n, icons, shell assets | shell changes |
| `server` | `.next/standalone`, `public`, migrations, runtime `node_modules` | almost every release |
| `postgres` | PostgreSQL 17 for the platform/architecture | rarely |

- `penny-installer` is a thin native installer (< 15 MB target). It installs the launcher under the
  per-user application directory, creates shortcuts and registers an uninstall entry. It never
  contains Electron, Node or PostgreSQL.
- `penny-launcher` is the stable entry point. It reads and verifies the signed manifest, downloads
  only missing or changed components with resume and retry, verifies size and SHA-256 before
  extraction, extracts into staging, and atomically swaps `state.json` (current + previous). It runs
  Electron with explicit `PENNY_*` paths and owns background update checks through a loopback control
  endpoint authenticated with a per-launch random token.
- Components are `tar.zst` on every platform (preserving modes and symlinks). The launcher links no ZIP parser.
- `update-manifest.json` and `update-manifest.json.sig` are published with the existing Ed25519
  release key (`PENNY_UPDATE_SIGNING_KEY`); `SHA256SUMS.txt` and its `.sig` stay for the old updater
  and Docker source archives. Download URLs are derived by the launcher from `tag` + a validated
  file name; the manifest carries no external URLs.
- `dbSchema.max` tells the launcher whether an automatic rollback after a failed start is safe. If
  the new set already applied a migration the previous set cannot read, automatic rollback is
  refused and recovery instructions are shown; the data directory is never deleted.
- The legacy `Penny-Setup-<version>.exe` alias and the old DMG/NSIS/launcher assets are no longer
  published. Each release ships exactly one thin installer per platform/architecture, and download
  counting reports only those thin installer assets.
- macOS stays officially unsupported until Developer ID signing and notarization exist. Windows and
  Linux are supported; the Windows and Linux installers are still unsigned, so SmartScreen keeps
  warning.

## Consequences

- Server-only releases download the `server` component only.
- A failed download, bad signature, hash mismatch, path traversal, escaping symlink or full disk
  leaves the previous working version untouched.
- The initial installer file is still unsigned; manifest signing protects everything it downloads
  afterwards, not the installer itself.

## Verification

- `scripts/release/manifest.mjs` builds, signs and verifies manifests; unit tests cover bad
  signatures, bad hashes, invalid names, path traversal and symlink escape.
- `launcher/` has `cargo test` coverage for manifest validation, path safety, state selection and
  rollback decisions.
- `.github/workflows/release.yml` builds the four components per platform, builds and tests the Rust
  installer/launcher, attests all assets, signs the manifest and checks every checksum before upload.
