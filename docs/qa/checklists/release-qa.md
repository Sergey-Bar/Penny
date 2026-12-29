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
      draft assets: signatures, checksums, manifest sizes/hashes, SBOM, x64 PE with the Windows GUI
      subsystem, amd64 `.deb` metadata and the installer size budget.
- [ ] Draft verification runs against the exact tag assets before publishing; the publish job
      returns the release to draft if the post-publish `releases/latest/download` smoke fails.
- [ ] Release assets are exactly the three stable installers
      (`Penny-Installer-win32-x64.exe`, `Penny-Installer-linux-x64.deb`,
      `Penny-Installer-linux-x64.tar.gz`), the five component archives per platform, the signed
      manifest, signed checksums and SBOM. No `Penny-Setup-*`, `.dmg` or macOS/arm64 asset.
- [ ] Website download links are direct stable URLs (no JavaScript URL construction, no version
      snapshot dependency, no macOS option) and `npm run check:release` passes.
- [ ] `cargo test --manifest-path launcher/Cargo.toml` (default native UI and
      `--no-default-features` console) passes: manifest/archive/state/control/download policy,
      atomic state staging, promotion only after `/api/health/ready` + window load + matching
      version, schema-aware rollback refusal, redirect host allowlist, uninstall safety.
- [ ] Windows: installer is a GUI-subsystem x64 PE; `/S /D=<dir>` and `--silent --no-launch`
      install silently, write shortcuts and the Apps entry, and keep
      `%APPDATA%\Penny\data` on uninstall unless `--delete-data`.
- [ ] Linux: `.deb` installs the bootstrap (`libgtk-4-1` dependency) and the archive runs with
      `./penny-installer`; native GTK4 window; desktop and uninstall entries appear; data kept on
      uninstall unless `--delete-data`.
- [ ] Upgrade from the previous version stages the new set, promotes after readiness, prunes
      old versions, keeps one previous version, and refuses an automatic rollback after a new
      database schema has started; the verified pre-migration backup message is shown instead.
- [ ] Launcher self-update swaps the verified launcher only after the app closes and restores
      the previous binary if the new one fails to start.
- [ ] `docs/qa/install-matrix.md` rows for the thin installer, launcher, upgrade and uninstall are
      ticked with evidence paths.
