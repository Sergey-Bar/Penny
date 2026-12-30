# GA thin installer / launcher v5 — QA ledger

- Scope: Penny v5.0.0 desktop thin installer, native launcher, updates and uninstall for
  Windows 10/11 x64 and Linux x64.
- Installer location: one canonical, fixed, non-latest release —
  `https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1` — built once by the manual
  protected-environment `installer-release.yml` workflow. Application releases publish components,
  `update-manifest.json`, signatures, checksums and SBOM only. The download count is the sum of the
  three `installer-v1` assets and is labeled "installer downloads (not installs)".
- Code signing: not provisioned; the installer remains unsigned (SmartScreen / apt verification
  caveat applies). Manifest and `SHA256SUMS.txt` signing protect downloaded components only.
- Release order (GA): publish the signed `v5.0.0` application release first (latest), confirm no
  installer assets are attached and the manifest/checksums smoke passes, then run
  `installer-release.yml` with the exact tag `v5.0.0` to freeze `installer-v1` with
  `--latest=false`, and verify `releases/latest` still points to `v5.0.0`.
- Work starts on a clean branch from `origin/main`; this branch's dirty planning-time edits are not
  part of the release commit. Nothing in the release flow rebuilds the installer after the freeze;
  a required break needs an owner redesign, not a silent per-release re-publish.

## Automated evidence (run in the implementation session)

| Area | Command | Result |
| --- | --- | --- |
| Release contract / canonical URL / workflow split | `node scripts/release/check.mjs` | passed: `v5.0.0`, canonical `installer-v1` page, 784 canonical site links, app workflow has no installer packaging, installer workflow is non-latest and refuses when `installer-v1` exists |
| Canonical installer contract, counts, README blocks, snapshot | `vitest run --project unit tests/installer-release.test.ts tests/site-github-snapshot.test.ts` | passed (15 tests): three official assets only, canonical download total excludes archives/checksums/SBOM, `installer-v1` never treated as latest, README count blocks refreshed |
| Site build + canonicalization + site checks | `npm.cmd run site:build`, then `check:site-sync`, `check:seo`, `check:claims`, `check:links`, `check:docs-parity`, `check:ru`, `check:fr`, `check:site-weight`, `check:docs`, `check:encoding` | all passed: 953 HTML pages, 784 indexable/sitemap pages, 0 broken links, 239 ru/fr pages, 19 Russian trust pages normalized, rebuild produces 0 canonicalization changes |
| Release/desktop/update/launcher/site tests | `vitest run --project unit` on release, desktop, update, launcher control/state, embedded-postgres, startup and site-docs tests | 13 files, 82 tests passed (one unrelated pre-existing `tests/recurring-actions.test.ts` failure remains from the dirty planning tree) |
| Rust type-check / tests | `cargo +stable-x86_64-pc-windows-gnu check/test --manifest-path launcher/Cargo.toml --offline` with the bundled MinGW linker | passed: 37 tests (34 library + 3 installer binary), GNU Windows host; the `unix`-only branches are compiled by CI alongside `cargo test` on Windows and Linux |
| Windows release build | `cargo +stable-x86_64-pc-windows-gnu build --release --manifest-path launcher/Cargo.toml --offline --bin penny-installer --bin penny-launcher` | passed: both release binaries built; `Penny-Installer-win32-x64.exe --version` exited 0 with `Penny installer 1.0.0` |
| Local thin-install launcher smoke | local layout in temp with built components, launched `penny-launcher.exe` (with `ELECTRON_RUN_AS_NODE=1` set in the shell) | passed: launcher sanitized the env, started Electron/PostgreSQL/server, `/` rendered the modern v5 Home (title Penny, h1 greeting), `/api/home` `/api/settings` `/api/activity` `/api/overview` returned 200, server log had no errors |
| Workflow YAML | YAML parse of `.github/workflows/release.yml`, `installer-release.yml`, `metrics.yml` | release/installer jobs present, no duplicate/missing job ids |
| Draft verifier | `node scripts/release/verify-release.mjs --installer --dir <empty>` | refuses missing installer assets; application-mode verifier refuses any installer asset present in an app release |

## Defect ledger (found in the planning review, fixed in code)

| ID | Severity | Area | Fix | Status |
| --- | --- | --- | --- | --- |
| D-01 | P1 | Canonical location / supply chain | App releases no longer build, package, upload, attest, checksum or SBOM-record the installer; fixed non-latest `installer-v1` workflow added; site/README/docs use one canonical page; counts/reporting use `installer-v1` assets only | fixed; verified by `check.mjs` and unit tests |
| D-02 | P1 | Installer blocks on `minLauncher` | Removed from `run_install`; installed launcher still enforces `minLauncher` and points to canonical `installer-v1` | fixed |
| D-03 | P1 | Repair conflated with `--force-run` and trusted corrupt files | `--repair` maps only to full component re-download/re-extract with hash/stamp verification; `--force-run` only launches; same-version repair swaps the active version dir aside before replacement | fixed |
| D-04 | P1 | No cooperative cancel during downloads/extraction | Cancel flag checked in download stream loop, retries, and between components/stages; cancel removes cache/staging/pending candidate only, never active version or data | fixed |
| D-05 | P1 | Custom `--install-dir` not persisted / wrong uninstall target | Ownership marker `.penny-install.json` with recorded root, persisted install.json, registry `InstallLocation`/`UninstallString` with `--install-dir`, launcher resolves exe/marker/arg, uninstall rejects recorded-root mismatch | fixed |
| D-06 | P1 | Install root / data path safety | Installer validates before creating/mutating (no root/home/symlink/unrelated non-empty/overlap); uninstall requires ownership marker, refuses symlink/root/home/overlap, validates canonical `.../Penny/data`; `--delete-data` requires explicit `--yes` (`--silent` alone never deletes) | fixed |
| D-07 | P1 | Process stop and deferred cleanup unreliable | Unix process ownership uses `/proc/<pid>/exe` + cmdline exact path prefixes (no substring `pgrep`), attempts `pg_ctl stop`, TERM → wait → KILL, fails without deleting if processes remain; Windows cleanup uses a native copied helper (`--finish-uninstall`) that waits for pid exit instead of a generated PowerShell deletion script with fixed sleeps | fixed; Windows helper verification pending VM (QA-01) |
| D-08 | P1 | Self-update helper used shell scripts and fixed sleeps | Native `--self-update-helper` mode copies current launcher to temp outside root, waits for pid, atomic swap with `.old` backup, starts new launcher, polls liveness/exit, rolls back with surfaced error; no fixed sleeps or shell scripts | fixed; behavior needs VM verification (QA-01/QA-02) |
| D-09 | P1 | Fresh install triggered pre-migration backup requirement | Backup fail-closed is required only when a previous version exists and `dbSchema.max` increases; fresh install never requires pre-migration backup; free space checked on both install and data volumes | fixed |
| D-10 | P2 | Linux `.desktop` referenced a missing icon; XDG ignored | Icon copied from staged desktop component when present, `Icon=` omitted if absent, `XDG_DATA_HOME` honored, Exec quoting escaped, uninstall entry targets actual launcher/root, icon cleanup on uninstall | fixed |
| D-11 | P2 | Manifest fetch/download lacked retry on 429/503 and manifest length limits | Manifest/signature fetch retries transient 408/429/5xx/network errors; component downloads already resume/retry; cancellation integrated | fixed |
| D-12 | P2 | `version_is_complete` existence-only reuse | Component reuse now requires a stamp matching the signed component SHA-256 plus expected files; missing/mismatched stamps redownload | fixed |
| D-13 | P2 | Site/README/AGENTS encoded old latest-download model and stale claims | READMEs rewritten (single canonical link, count blocks, full v5 desktop scope, unsigned caveat, current version); install docs/ADR updated; site builder canonicalizes every generated page; AGENTS contract updated | fixed |
| D-14 | P3 | Documentation/QA claimed green while manual rows pending | Ledger keeps manual rows pending and forbids 10/10 claim; release order documented | recorded |

## Manual VM and accessibility rows (still pending)

| ID | Severity | Area | Status |
| --- | --- | --- | --- |
| QA-01 | P1 (manual) | Windows 10/11 clean install, SmartScreen wording, NVDA/RTL/DPI, cancel at each phase, self-update swap/rollback, custom `--install-dir`, uninstall helper completion | pending clean VM session (record build commit, logs/screenshots) |
| QA-02 | P1 (manual) | Ubuntu 22.04/24.04 X11/Wayland `.deb` via APT, Orca, GTK4 window, `.desktop` entries and icon, uninstall, cancel | pending clean VM session |
| QA-03 | P2 (manual) | Network faults (429/503, disconnect/resume, full disk on install or data volume, read-only folder), fresh-install skip of backup, backup failure, schema rollback refusal, same-version repair failure | pending scripted VM scenarios |
| QA-04 | Residual risk | Unsigned installer / SmartScreen; no code-signing certificate | recorded residual risk; manifest signing is not Windows code signing |
| QA-05 | P3 | Final screenshots/evidence commit and tag hash; run `installer-release.yml` once and verify `releases/latest` unchanged | owner: release maintainer before tag |

Sign-off rule: only claim “green for the tested release scope” after the manual rows above are
recorded with measured evidence; do not claim a 10/10 release while QA-01..QA-03 are pending.
Automated evidence in this ledger is limited to what actually ran and succeeded in the session;
Unix-only Rust paths, the GTK wizard build and real Windows/Linux VM behavior remain CI/VM-gated.
