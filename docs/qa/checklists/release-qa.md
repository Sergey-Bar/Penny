# Release QA checklist

The short form of `docs/qa/release.md`. Every box or no release.

- [ ] `npm run qa:all` on the release commit.
- [ ] `npm run e2e` including `a11y`.
- [ ] `npm run test:load` and `npm run check:perf`.
- [ ] `npm run restore:drill`.
- [ ] ZAP baseline and API scan: no High; Medium has an owner and an expiry.
- [ ] `npm run security:gate` and dependency review.
- [ ] OpenAPI drift clean; no unannounced breaking change.
- [ ] Scorecard has no unexplained red row.
- [ ] Three green nightly runs, flake under 1%.
- [ ] SBOM, checksums, provenance and signed tag.
- [ ] Rollback path documented and the previous installer kept.

## v5 thin installer and launcher (Windows 10/11 x64 + Linux x64)

- [ ] `scripts/release/manifest.mjs --verify` accepts the signed manifest: schema 1, both
      `win32-x64` and `linux-x64`, complete `runtime/desktop/server/postgres/launcher` sets,
      `dbSchema.max` derived from `packages/db/migrations-postgres`, plain `x.y.z` versions.
- [ ] `node scripts/release/verify-release.mjs --dir verify --tag vX.Y.Z` passes on the downloaded
      application draft assets: signatures, checksums, manifest sizes/hashes, SBOM, five component
      archives per platform, and refuses any installer asset.
- [ ] Draft verification runs against the exact tag assets before publishing; the publish job
      returns the application release to draft if the post-publish manifest/checksum smoke fails.
- [ ] Application release assets are exactly the five component archives per platform, the signed
      manifest, signed checksums and SBOM — never the installer. No `Penny-Setup-*`, `.dmg`,
      macOS/arm64 or `Penny-Installer-*` asset.
- [ ] The fixed `installer-v1` release (built once by `installer-release.yml` from the signed tag,
      published with `--latest=false`, refused when it already exists) contains exactly
      `Penny-Installer-win32-x64.exe`, `Penny-Installer-linux-x64.deb`,
      `Penny-Installer-linux-x64.tar.gz`, `SHA256SUMS.txt`, `SHA256SUMS.txt.sig` and the SBOM;
      `verify-release.mjs --installer` and `--smoke-installer` pass and `releases/latest` remains
      the application release.
- [ ] README (both languages), the README generated count block, the site badge and every website
      locale link the single canonical `installer-v1` page (no direct installer/checksum asset URL,
      no JavaScript URL construction, no versioned URL, no macOS option); the download count is the
      `installer-v1` sum labeled "installer downloads (not installs)"; `npm run check:release` and
      `npm run site:build` drift check pass.
- [ ] `cargo test --manifest-path launcher/Cargo.toml` (default native UI and
      `--no-default-features` console) passes: manifest/archive/state/control/download policy,
      cooperative cancellation, installer never blocks on `minLauncher`, repair re-downloads and
      verifies stamps/hashes, atomic state staging, promotion only after `/api/health/ready` +
      window load + matching version, schema-aware rollback refusal only for upgrades with a
      previous version, redirect host allowlist, install-root/uninstall-path validation.
- [ ] Windows: installer is a GUI-subsystem x64 PE; `/S /D=<dir>` and `--silent --no-launch`
      install silently, validate and persist a custom install root (marker, registry
      `InstallLocation`/`UninstallString`), write shortcuts and the Apps entry, stop owned processes
      gracefully, and keep `%APPDATA%\Penny\data` on uninstall unless `--delete-data --yes`.
- [ ] Linux: `.deb` installs the bootstrap (`libgtk-4-1` dependency) and the archive runs with
      `./penny-installer`; native GTK4 window; `.desktop` entries use `XDG_DATA_HOME` and reference
      an installed icon; uninstall verifies the ownership marker and removes only Penny entries;
      data kept unless `--delete-data --yes`.
- [ ] Upgrade from the previous version stages the new set, promotes after readiness, prunes
      old versions, keeps one previous version, and refuses an automatic rollback after a new
      database schema has started; the verified pre-migration backup message is shown instead.
      A fresh install skips the pre-migration backup requirement.
- [ ] Launcher self-update uses the native `--self-update-helper`: waits for the parent pid, swaps
      atomically with a `.old` backup only after the app closes, polls the new launcher and restores
      the previous binary with a surfaced error if it fails to start.
- [ ] `docs/qa/install-matrix.md` rows for the thin installer, launcher, upgrade and uninstall are
      ticked with evidence paths, and `docs/qa/ga-thin-installer-5.0.0.md` manual rows are filled
      before claiming a green release (unsigned installer remains a recorded residual risk).
