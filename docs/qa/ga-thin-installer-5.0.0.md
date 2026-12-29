# GA thin installer / launcher v5 — QA ledger

- Scope: Penny v5.0.0 desktop thin installer, native launcher, updates and uninstall for
  Windows 10/11 x64 and Linux x64.
- Plan: `.kilo/plans/1798491110242-ga-thin-installer-main-v5-qa.md`.
- Code signing: not provisioned; the installer remains unsigned (SmartScreen / apt verification
  caveat applies). Manifest and `SHA256SUMS.txt` signing protect downloaded components only.

## Automated evidence (run on this branch)

| Area | Command | Result |
| --- | --- | --- |
| Contract / naming / website links | `npm run check:site-sync`, `npm run check:seo`, `npm run check:claims`, `npm run check:links` | passed (953 pages, 784 indexable pages, 0 broken links) |
| Release contract | `npm run check:release` | passed: `release contract ok: v5.0.0, 3156 stable download links` |
| Manifest, desktop env, update surface, launcher control | `vitest run --project unit` on release/desktop/update/site/docs tests (43 files) | 331 passed |
| Docs/site build drift | `npm run site:build`; docs/SEO/links/claims/parity checks | 953 pages, 953 sitemap entries, 0 broken links |
| Rust unit tests (default native UI) | `cargo test --manifest-path launcher/Cargo.toml` | 34 passed (lib 31, installer 3) |
| Rust unit tests (console only) | `cargo test --manifest-path launcher/Cargo.toml --no-default-features` | 32 passed (lib 29, installer 3) |
| Linux GTK UI type-check | `cargo check --target x86_64-unknown-linux-gnu` (GTK4/glib crates) | compiled |
| Workflow YAML | `js-yaml` parse of `.github/workflows/release.yml` | jobs present, no syntax error |

## Defect ledger

No open P0/P1/P2 defects in the automated scope. The following manual VM and accessibility rows
remain release-owner evidence, not automated claims:

| ID | Severity | Area | Status |
| --- | --- | --- | --- |
| QA-01 | P1 (manual) | Windows 10/11 clean install, SmartScreen wording, NVDA/RTL/DPI, cancel at each phase | pending clean VM session (record build commit, logs/screenshots) |
| QA-02 | P1 (manual) | Ubuntu 22.04/24.04 X11/Wayland `.deb` via APT, Orca, GTK4 window, `.desktop` entries, uninstall | pending clean VM session |
| QA-03 | P2 (manual) | Network faults (429/503, disconnect/resume, full disk, read-only folder), backup failure, schema rollback refusal | pending scripted VM scenarios |
| QA-04 | Residual risk | Unsigned installer / SmartScreen; no code-signing certificate | recorded residual risk; manifest signing is not Windows code signing |
| QA-05 | P3 | Final screenshots/evidence commit and tag hash | owner: release maintainer before tag |

Sign-off rule: only claim “green for the tested release scope” after the manual rows above are
recorded with measured evidence; do not claim a 10/10 release while QA-01..QA-03 are pending.
