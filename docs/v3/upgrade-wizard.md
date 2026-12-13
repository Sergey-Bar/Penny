# Penny v3.0 upgrade wizard: states, screens, copy and acceptance

**Status:** Phase 0 specification, 2026-12-13. **Owners:** database, web, desktop and design.
**Plan:** master plan sections 4.1-4.8. **Related:** ADR 0004, ADR 0005, ADR 0008.

The upgrade is a product, not a modal. It must stay alive while the app is down, show real progress,
allow rollback and return to the app without a white screen.

## 1. Principles

1. A real number, or no number. Counts, rows/sec and ETA come from the migration service; the UI
   never animates a fake percentage.
2. The wizard survives the app. On desktop it is an Electron window owned by the main process; on
   a server it is a lightweight upgrade service and maintenance page; on mobile it is a Core-status
   screen with offline cache.
3. Every destructive step is preceded by a backup and a confirmation that names what will happen.
4. Failure is a state with a next action: retry, resume, rollback or support bundle. "Try again" on a
   blank page is not a state.
5. Hebrew, English and Russian, RTL/LTR, keyboard, screen reader and reduced motion are acceptance
   criteria, not a later pass.
6. The wizard never logs a value from the household. Counts and versions only.

## 2. State machine

```text
idle
  -> preflight            checks version, disk, volume, Postgres, backup target, time estimate
  -> backup               writes and verifies the encrypted SQLite snapshot, offers download
  -> prepare              stops writers, starts Postgres, creates the schema
  -> copy                 table-by-table ETL with live counts and checkpoints
  -> verify               counts, checksums, balances, views, FK/orphan checks
  -> cutover              final delta, config switch, app restart
  -> wake                 health and smoke checks, app return
  -> done                 summary and entry

Any phase -> failed_<phase> (error code, retryable, resumable, rollback_available)
copy/verify -> resume    re-enters the checkpointed phase
failed_* -> rollback     restores the immutable SQLite backup and the previous config
rollback -> rolled_back  app returns on the old version, evidence preserved
```

| State       | Entry guard                     | Exit event                          | Persisted evidence                         |
| ----------- | ------------------------------- | ----------------------------------- | ------------------------------------------ |
| `preflight` | user confirmed start            | `preflight_ok` / `preflight_failed` | version, disk free, row estimate, plan     |
| `backup`    | preflight ok                    | `backup_verified`                   | path, size, sha256, key id                 |
| `prepare`   | backup verified, user confirmed | `schema_ready`                      | Postgres version, schema migration id      |
| `copy`      | schema ready                    | `copy_complete`                     | per-table rows, bytes, last checkpoint     |
| `verify`    | copy complete                   | `verify_ok` / `verify_failed`       | counts, checksums, balance deltas, orphans |
| `cutover`   | verify ok, maintenance on       | `cutover_ok` / `cutover_failed`     | old/new config ids, delta rows             |
| `wake`      | cutover ok                      | `health_ok`                         | health JSON, smoke route list              |
| `done`      | health ok                       | user enters app                     | summary receipt                            |
| `rollback`  | failed with a backup            | `rolled_back`                       | restore checksum, old version, reason      |

Resume rules: a crash leaves the run in `copy` or `verify` with its last checkpoint. On restart the
service reads `migration_runs` and `migration_checkpoints`, verifies the source and target
fingerprints, and resumes from the last committed table or batch. A changed source after a checkpoint
forces a new run and keeps the old one for support.

## 3. Screens

### 3.1 Preflight

```text
+--------------------------------------------------------------+
|  [Pip]  Penny v3 upgrade                                      |
|                                                              |
|  What will happen                                            |
|  1. A verified backup of your current data                   |
|  2. A local PostgreSQL 17 database                           |
|  3. A verified copy, then the new app                         |
|                                                              |
|  Current: 2.2.0 -> 3.0.0     Data: 184 MB     Rows: 42,118   |
|  Free disk: 2.1 GB (need 1.2 GB)     Postgres: ready         |
|  Estimated: 3-6 minutes                                      |
|                                                              |
|  [ Download backup first ]        [ Start upgrade ]          |
|  [ Cancel ]                                                  |
+--------------------------------------------------------------+
```

A blocked preflight (low disk, missing bundle, unreadable source) explains the exact check and
offers "Save diagnostic" and "Cancel". It never starts a partial run.

### 3.2 Backup

Shows the snapshot path, size, SHA-256 prefix and a download button. The start button is disabled
until the checksum is verified. Copy: "The backup is your way back. Keep it until the app opens."

### 3.3 Progress

```text
+--------------------------------------------------------------+
|  [Pip carries ledger pages]   Upgrading...                    |
|                                                              |
|  Phase 3 of 6: Copying transactions                          |
|  [############------------------]  41%                       |
|  transactions   18,402 / 42,118 rows   1,240 rows/s          |
|  about 19 seconds left                                       |
|                                                              |
|  [ Pause after this table ]   [ View details ]               |
+--------------------------------------------------------------+
```

- One progress ring, one phase list, live counts. The ring and the numeric percent use the same
  source. A stall over 2 seconds changes the subtitle to "still working", it does not freeze.
- Milestones: backup verified, 50% of rows, all tables copied, all verified, app returning.
- Reduced motion: no moving Pip, a calm bar and the same numeric progress. No sound by default; an
  optional completion chime is off until enabled.
- Screen reader: `aria-live="polite"` announces phase changes and every 10% or every checkpoint,
  not every row. A table view exposes the same data.

### 3.4 Verify

A receipt:

| Check                                                                    | Result                       |
| ------------------------------------------------------------------------ | ---------------------------- |
| Table row counts                                                         | 119 / 119 equal              |
| Table checksums                                                          | 119 / 119 equal              |
| Account balances                                                         | 12 / 12 equal, 0 differences |
| Net worth                                                                | equal at the as-of date      |
| Views (`v_spend_rows`, `v_cashflow`, `v_net_worth`, `v_account_balance`) | equal                        |
| Foreign keys / orphans                                                   | 0                            |
| Sequences                                                                | reset and in range           |

A failed check names the table and the delta class (count, checksum, balance) without exposing a
household value. The choices are "Resume verification", "Rollback" and "Save diagnostic".

### 3.5 Cutover and wake

The screen switches to "Penny is waking up", polls `/health` with backoff, and shows the last
successful step. If health fails, the primary action is rollback; the secondary is a redacted support
bundle. The user is never left on a blank page.

### 3.6 Done

A short summary, a soft confetti (skippable, reduced-motion aware), the backup path and a "Enter
Penny" button. Copy: "Everything is here. The backup stays until you delete it."

### 3.7 Rollback

The user sees what will be restored, the backup date and checksum, and a final confirmation. The app
returns on the old version with a receipt. The Postgres staging directory is kept for support until
the next successful upgrade.

## 4. Entry points

| Profile          | Entry                                                      | Owner           |
| ---------------- | ---------------------------------------------------------- | --------------- |
| Desktop          | Electron upgrade window started before the server          | Electron main   |
| Docker/self-host | `docker compose run --rm upgrade` + maintenance page       | Core Server     |
| Web              | Maintenance page served by the lightweight upgrade service | Upgrade service |
| Mobile           | "Core is upgrading" screen, retry, offline cache           | Mobile          |

## 5. Service contract

| Endpoint                  | Method    | Purpose                                                      |
| ------------------------- | --------- | ------------------------------------------------------------ |
| `/upgrade/state`          | GET       | State, phase, counts, ETA, error code, rollback availability |
| `/upgrade/start`          | POST      | One-time token + CSRF; starts preflight                      |
| `/upgrade/confirm-backup` | POST      | Records the verified backup and continues                    |
| `/upgrade/resume`         | POST      | Resumes from the last checkpoint                             |
| `/upgrade/rollback`       | POST      | Starts a guarded rollback                                    |
| `/upgrade/events`         | GET (SSE) | Progress events; polling fallback                            |
| `/health`                 | GET       | Liveness/readiness for the app and the wizard                |

The service binds only to `127.0.0.1` (desktop) or the internal upgrade network (server), requires a
one-time token printed by the launcher, rejects a missing/duplicate token and never accepts a remote
bind. The token is not put in a URL that lands in a log.

## 6. Copy keys

New keys live under `upgrade.*` in `src/i18n/messages/{he,en,ru}.json`. Required keys:

- `upgrade.title`, `upgrade.preflight.title`, `upgrade.preflight.what`,
  `upgrade.preflight.estimate`, `upgrade.preflight.blocked`, `upgrade.backup.title`,
  `upgrade.backup.checksum`, `upgrade.backup.download`, `upgrade.copy.phase`,
  `upgrade.copy.rows`, `upgrade.copy.stalled`, `upgrade.verify.title`, `upgrade.verify.counts`,
  `upgrade.verify.balances`, `upgrade.cutover.title`, `upgrade.wake.title`, `upgrade.done.title`,
  `upgrade.rollback.title`, `upgrade.rollback.confirm`, `upgrade.error.retry`,
  `upgrade.error.resume`, `upgrade.error.rollback`, `upgrade.error.support`.

Copy rules: no blame, no "oops", no fake certainty; name the next action; keep numbers as data, not
inside translated sentences; use the same tone in Hebrew, English and Russian.

## 7. Accessibility

- WCAG 2.2 AA; keyboard reachable in a logical order; focus is never lost on a state change.
- Progress has a text alternative and a live region that does not spam.
- 200% zoom and a 720x450 CSS viewport reflow without sideways scroll.
- RTL/LTR mirror correctly; icons with direction (arrows) are mirrored, numbers and checksums are
  not.
- Reduced motion removes Pip movement and confetti but keeps the phase and percent.
- Error text is programmatically associated with the action; a screen reader hears the error code
  and the next step.

## 8. Security and privacy

- Loopback bind, one-time token, CSRF, same-origin checks, no remote access.
- The service uses a migration role, not the app role and never a superuser. It can create the
  schema and write the target tables, nothing else.
- No household value in a log, metric, support bundle or error envelope. Sample rows are reduced to
  a hash or a shape.
- The backup is encrypted and owner-only; a download is explicit and time-limited.
- A rollback restores the backup and the previous config; the failed target is preserved for support
  and marked, not silently deleted.

## 9. Acceptance gate

| Gate                                  | Target                                                  |
| ------------------------------------- | ------------------------------------------------------- |
| White screens / 502 / blank retry     | 0                                                       |
| Progress interval                     | every phase < 2 s, heartbeat visible                    |
| Counts / checksums / balances / views | 100% equal, 0 orphans                                   |
| Rollback                              | proven from every failed state                          |
| Resume                                | proven after a kill/crash in copy and verify            |
| Fixtures                              | v2.0, v2.1 and v2.2 schemas                             |
| Volume                                | 100k and 1M rows                                        |
| Accessibility                         | axe 0 critical, keyboard, 200%, reduced motion, RTL     |
| Pilot satisfaction                    | CSAT >= 4.5 / 5                                         |
| Failure clarity                       | every state has a next action and a redacted diagnostic |
