# Fix the app's fullstack UI/UX across every installation type

## Goal
Close the gaps found in the full app/UI/UX audit without regressing the v2.2 SQLite rollback path. v3 (PostgreSQL) stays the primary runtime, but each installation type must present one coherent shell, correct data store, honest settings/backup flows, localized copy, and deterministic install/health behavior.

## Scope
In scope: Windows/macOS desktop (Electron), source/dev (v2.2 and v3), Docker image/compose, self-host Tailscale/Cloudflare installer, installed PWA, phone/LAN and remote access, hosted read-only demo, v3 settings/roles/backup/sync UI, Russian/i18n, health/install scripts.
Out of scope: new financial features, redesigning v2.2 pages, signing certificates, physical-device release validation.

## Decisions and constraints
1. **Single runtime per process.** `PENNY_V3=1` means the user sees only v3 routes and v3 APIs. Legacy v2.2 pages remain reachable only in a non-v3 process; never link to them from v3.
2. **No mixed stores in v3.** A `/v3` request may not cause `/api/home`, `/api/settings`, `/api/backup`, `/api/device-tokens`, `/api/quick-add` (SQLite) to be called by shared shell components. All v3 settings/actions use `/api/v3/*` or file/env-based APIs that are store-independent (app lock, LAN/remote config, usage/update checks).
3. **v2.2 rollback stays intact.** Do not delete legacy routes/components until v3 parity is proven. Docker/self-host stay v2.2 by default until the v3 app service and migration smoke tests pass; document that explicitly in the same change (then switch the default only in the final phase).
4. **Backups are store-specific and explicit.** v3 backup/restore must never call the legacy `/api/backup` (SQLite). Use Postgres dump/restore primitives and the v3 data key; label v2 and v3 backups so a user cannot restore the wrong one.
5. **Accessibility and localization are acceptance criteria**, not follow-ups: every new/changed screen must pass axe A/AA and work in he/en/ru (ru may fall back to en only where documented, never to he).

## Implementation plan

### Phase 0 — Safety rails and baseline
- [ ] Branch from `main`; separate/rebase existing uncommitted site-review changes first so app commits are reviewable.
- [ ] Add a regression test helper that records network calls per page in v3 mode (Playwright `request`/route interception) and fails on legacy `/api/*` calls from `/v3/*`.
- [ ] Inventory all components rendered by `PersistentShell` (`src/components/layout/app-shell.tsx`) and classify each as v2-only, shared-safe, or needs its own query guard (`AppSidebar`, `TopBar`, `MobileDock`, `SideRail`, `BottomBar`, `CommandPalette`, `AlertNotifier`, `PipDock`, `UsageNoticeBanner`, `UpdateBanner`).
- [ ] Add Playwright/unit coverage stubs for each phase before changing behavior.

### Phase 1 — Isolate v3 and fix navigation/settings (P0)
Files: `src/components/layout/app-shell.tsx`, `src/app/v3/layout.tsx`, new `src/components/v3/v3-shell.tsx`, `src/app/page.tsx`, `src/app/setup/page.tsx`.

- [ ] Treat `/v3` and `/v3/*` as frameless in `PersistentShell` (`pathname === "/v3" || pathname.startsWith("/v3/")`) so the app providers still wrap the page but no legacy sidebar/topbar/dock/rail/command palette/Pip/legacy queries mount.
- [ ] Build a dedicated `V3Shell` used by `src/app/v3/layout.tsx`:
  - responsive desktop + mobile navigation (collapsible hamburger/sheet, not 14 wrapped links);
  - `aria-current="page"` on the active item;
  - language switch and theme toggle using shared providers;
  - links only to v3 routes: Today, Money, Recap, Planned, Rules, Categories, Plan/Planning, Wealth, Obligations, Household, Pip, Sync, Data, and a new `/v3/settings`;
  - remove the `Back to v2` link; if a rollback hint is needed, place it only in operator docs/diagnostics outside normal v3 navigation.
- [ ] Give `/v3/*` pages their own `metadata` titles (or a `V3Header`/page title map) and add `src/app/v3/loading.tsx`/`error.tsx` for consistent loading/error states.
- [ ] Add `src/app/v3/settings/page.tsx` (and subpages as needed) exposing only safe shared cards (`AppLockCard`, `LanAccessCard`/`RemoteAccessCard` when applicable, `UsageStatsCard`, `UpdateCheckCard`, privacy mode/accessibility/theme/language links) and link to `/v3/data`; do not render `DeviceTokensCard`/legacy connections/backup cards there.
- [ ] Ensure `/v3` fresh state never mounts components that call v2 endpoints; keep `/setup` v2-only and redirect or explain when `PENNY_V3=1`.

Acceptance: `/v3` renders one shell; no legacy nav links; no `/api/home|settings|suggestions|usage` requests from v3 pages; `/v3/settings` reachable; back-to-v2 no longer loops.

### Phase 2 — v3 data, backup/restore, import and role UX (P0/P1)
Files: `src/app/v3/data/page.tsx`, new `src/app/api/v3/backup/route.ts`, `src/app/api/v3/backup/restore/route.ts`, `src/server/v3/backup.ts` (or existing `packages/db` ops helpers), `src/app/v3/import/page.tsx` or documented import path, `src/server/v3/page-workspace.ts`, access helpers.

- [ ] Add admin-gated v3 backup API:
  - download an encrypted backup (or a clearly versioned archive containing `pg_dump -Fc` + key material/instructions) into `data/backups` using owner-only permissions; require app-lock reauth when lock is on; return a `.pennybak`-distinct v3 filename/version header.
  - restore endpoint: upload + passphrase/confirmation + lock reauth, validate format/version, dump pre-restore copy via `dumpPostgres("before-restore")`, then restore; return counts/summary and localized errors.
  - keep v2 `/api/backup` untouched; document backup incompatibility between v2 and v3.
- [ ] Add backup/restore UI to `/v3/data` with clear copy: what is included, where local copies live, passphrase requirement, no automatic cloud upload; show last backup time and failure states.
- [ ] Port or explicitly expose essential import/data-in flows for v3 fresh installs:
  - at minimum CSV/statement import into v3 accounts and a clear "connect bank" entry that either uses v3 implementation or explains with a link to v2 migration if unavailable; do not silently leave users in an empty v3 app.
  - if bank scraping remains v2-only, add a v3 migration/import screen that imports v2.2 SQLite via existing `v3:db:etl` flow, with preflight backup, progress/result, and verification summary.
- [ ] Make `/v3/data` role-aware server and client side: hide/disable export/wipe for non-admin, return localized 403 page instead of a redirect flash; require lock reauth for wipe; show a success message after wipe.
- [ ] Localize `SyncConflicts` entity/field names, format dates with the real locale (ru not `en-GB`), and add a proper device pairing flow:
  - QR/deep link or paste-token screen `/v3/pair` usable by the installed PWA/phone; clear copy that the token is shown once and expires; revoke confirmation.

Acceptance: fresh v3 can create, export, back up and restore data without touching SQLite; viewer cannot see admin actions; pairing/conflict screens are understandable in all supported locales.

### Phase 3 — Setup, health and installation safety
Files: `src/app/v3/page.tsx` + shared `src/components/v3/setup-state.tsx`, `src/app/api/health/route.ts`, `src/app/api/health/ready/route.ts`, `Dockerfile`, `docker-compose.yml`, `deploy/v3/docker-compose.yml`, `scripts/self-host/install.sh`, `docs/v3/fresh-install.md`, `docs/install.md`.

- [ ] Replace the CLI-only `Setup` on v3 pages with a dedicated operator screen that distinguishes:
  - not configured (shows copyable commands for source/Docker/Desktop + diagnostics download);
  - transient DB/network error (shows Retry, logs/diagnostics, no false "fresh install" claim);
  - migration/bootstrap incomplete (shows `v3:db:migrate`/`bootstrap` status).
  - Localize and add copy buttons; keep commands in `<pre dir="ltr">`.
- [ ] Make `/api/health` semantics explicit and fix installers:
  - keep liveness available, but use `/api/health/ready` for Docker/desktop readiness checks;
  - readiness must check `database.state`/migrations/bootstrap and v3 schema version; return 503 with a code when not ready;
  - update `Dockerfile` healthcheck and compose healthchecks, desktop `waitFor`, and scripts to call the right endpoint.
- [ ] Docker LAN/phone UX:
  - expose install mode in `/api/lan` (docker/source/desktop/env) and hide or rewrite `LanAccessCard` for Docker;
  - explain Docker publishes `127.0.0.1` by default; provide exact `PENNY_BIND_IP`/compose override or Tailscale/Cloudflare path instead of showing unreachable container IPs;
  - make restart state truthful (no "restart needed/manual" when the process already binds `0.0.0.0`).
- [ ] Add v3 app service to `deploy/v3/docker-compose.yml` (build image with `PENNY_V3=1`, app healthcheck on `/api/health/ready`, Postgres dependency, migrate/bootstrap one-shot services, volume, secrets via env), and document/wire self-host installer to a v3-backed mode while preserving a `PENNY_BACKEND_V2` rollback flag.
- [ ] Update install docs/README to state which flavor each install gives (desktop=v3, Docker/self-host default until switch, source flags) and the exact migration path.

Acceptance: a clean v3 install never shows CLI commands inside the product; Docker/desktop health reports only when data layer is actually ready; Docker phone access either works or is clearly directed to the supported remote path.

### Phase 4 — Desktop runtime and localization (P0/P1)
Files: `desktop/main.cjs`, `desktop/update.cjs`, `desktop/electron-builder.yml`, new `desktop/i18n.cjs`.

- [ ] Persist the desktop port/origin: prefer a stable default (41234) stored in `userData/port.json`; if unavailable pick next free and persist it; use the same origin on restart so localStorage/cookies/service-worker state survive. When LAN mode toggles, keep the chosen origin stable where possible or migrate preferences explicitly.
- [ ] Localize all Electron surfaces for he/en/ru: loading page, migration notice, startup failure, timeout, update dialog, error boxes; use a shared locale helper driven by app locale/saved setting.
- [ ] Replace the 10-minute static waiting screen with staged startup status, retry/cancel/quit, and log-path/diagnostics action; check readiness (not just liveness) before loading the app; handle embedded Postgres failure early.
- [ ] Fix update behavior:
  - treat a locked `/api/update` response as "retry later", not as "updates disabled";
  - surface shell/server version mismatch to the user (non-blocking banner/dialog) instead of console-only;
  - state clearly in UI that auto-update is Windows-only and Mac/Linux use manual downloads (and reflect signing/notarization limits in docs).
- [ ] On desktop, ensure `/` lands on v3 only after readiness; remove/avoid legacy shell queries; point help/docs links to desktop-appropriate instructions.

Acceptance: theme/sidebar/a11y prefs persist across restarts; non-Hebrew desktop users see their language in every dialog/loading state; startup failures offer actionable recovery.

### Phase 5 — PWA, offline, LAN and demo UX (P1)
Files: `src/app/manifest.ts` (or `src/app/manifest.webmanifest/route.ts`), `public/sw.js`, `public/offline.html`, new `public/offline.js`, `src/components/pwa/install-prompt.tsx`, `src/components/settings/push-settings.tsx`, `src/components/demo/demo-banner.tsx`, `src/components/layout/*`.

- [ ] Make manifest production-safe:
  - generate at runtime from request/env/cookie or ensure builds with `PENNY_V3`; shortcuts switch to v3 routes when v3 is active (and keep v2 routes otherwise);
  - localize `lang`/`dir` from locale cookie/header or neutral defaults; align `theme_color` with active theme tokens; add narrow/mobile screenshots and reasonable dimensions;
  - bump/derive manifest identity safely so changing start URL does not orphan installed apps.
- [ ] Fix offline shell:
  - move retry logic to `public/offline.js` (CSP-safe, no inline handler);
  - fix dark-mode button contrast; provide he/en/ru copy with correct `dir`/`lang` via small static script or server-selected page; keep fallback readable;
  - add an offline test that loads the page with CSP applied and clicks Retry.
- [ ] Service worker:
  - version caches per build or prune old `_next/static` entries; do not cache `manifest.webmanifest` forever; keep `/api` uncached;
  - notification default copy localized via payload, default click URL respects v3/v2 (`/v3` vs `/`); add tests.
- [ ] PWA install/phone/LAN:
  - only show install prompt in secure contexts or show an explicit "HTTPS required for install/offline/push" message on phone LAN HTTP;
  - explain LAN tradeoffs in the LAN card; route push settings from v3 settings to a v3-compatible path or mark as unsupported in fresh v3.
- [ ] Demo read-only UI:
  - pass demo/read-only state into `MobileDock`, `TopBar` shortcut handler, command palette, settings forms, and destructive buttons; hide/disable with explanatory copy;
  - hide "Exit demo" when no real profile exists (hosted read-only demo), keep Reset only where allowed;
  - add e2e tests for mobile dock, `N` shortcut and settings disabled states.

Acceptance: installed PWA opens the correct v3/v2 start route and shortcuts; offline retry works under CSP in dark/light and all locales; LAN users get honest guidance; demo exposes no dead write actions.

### Phase 6 — Remote access, roles, i18n and polish (P1/P2)
Files: `src/components/settings/remote-access-card.tsx`, `src/components/settings/lan-access-card.tsx`, `src/lib/api/core.ts`, `src/i18n/messages/ru.json`, `src/lib/money.ts`, `src/components/v3/*`, `docs/`.

- [ ] Map server error codes (`lock_required`, `lan_enabled`, `host_required`, `users_required`, `remote_proxy_conflict`, etc.) to localized, actionable messages in Remote/LAN cards; disable Save when lock is required; surface real DELETE failures; add a test for each code.
- [ ] Add Russian coverage for `v3Data`, `v3Sync`, `v3Categories`, `offlineQueue`, v3 error strings and generic API errors; fix `uiLang()` to return `he|en|ru` and use `ru` error text; audit `money.ts`/date/number formatters and `learn.ts` for locale `ru`.
- [ ] v3 PlanningLab: debounce or a "Calculate" action for Monte Carlo, show input validation/ranges, add reset/save behavior or clearly label as scratch calculator; localize units/labels.
- [ ] Reduce v3 visual/spacing inconsistencies and add role-aware banners where needed; verify keyboard/focus order and touch targets on mobile.
- [ ] Update documentation/changelog/known-limits docs for: v3 backup format, install-mode matrix, macOS unsigned status, Docker port behavior, LAN/PWA HTTPS requirement, and Windows-only auto-update.

## Validation plan
- Unit/integration: new tests for backup/restore endpoints (format validation, admin/lock guards), setup-state error classification, role-gated UI, error-code mapping, `uiLang` ru, manifest shortcut selection, SW cache manifest behavior, desktop port persistence/i18n helpers.
- Playwright: v3-only network assertion (no legacy API calls), v3 shell/nav/active state/mobile menu, v3 settings/data/backup flows, viewer role UI, demo disabled actions, offline retry under CSP (light/dark + he/en/ru), PWA manifest start/shortcuts.
- Install matrix smoke: clean Windows desktop launch (health/readiness, restart preference persistence), Docker v2.2 health/readiness + Docker v3 compose app up/migrate/bootstrap/backup, self-host v3/Tailscale, source v2→v3 migration with preflight and rollback; run existing `scripts/qa/install-matrix.mjs` and relevant `npm run check:*` / typecheck / build / e2e suites.
- Regression: v2.2 SQLite flow still works when `PENNY_V3` is unset (setup, backup/restore, phone LAN, remote access, demo).
- Accessibility: axe A/AA on new v3 settings/data/sync/setup screens, offline page, demo mobile nav; keyboard checks for menus/dialogs/forms.

## Risks and rollback
- Dual-runtime drift: isolate with feature flags and tests before enabling v3 defaults in Docker/self-host; keep v2.2 compose/image profile as rollback.
- Backup compatibility/data loss: never reuse `.pennybak` extension for v3 without explicit version header; always dump before wipe/restore; test restore on a throwaway Postgres.
- Origin/preferences on Desktop: migrating to a stable port may change origin once; provide a one-time preference migration or accept reset and document it.
- Manifest/SW changes can strand installed PWAs: preserve or migrate app identity carefully; bump cache names and test update path.
- Docker default switch can break existing deployments: keep v2.2 default until v3 compose is verified; make the switch an explicit env/profile and add upgrade notes.
