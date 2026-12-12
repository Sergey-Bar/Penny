# Migration path and rehearsal

Penny runs forward-only SQL migrations from `src/server/db/migrations`. There is no down script:
a failed or unwanted migration is recovered by restoring the copy that was taken before the run.
That is one documented path for every migration, not a per-file decision.

## Before a migration

1. The server records the applied migration names in `_migrations` and compares them with the files.
   A file is pending only when its name is not recorded.
2. When at least one file is pending and the install already has data, `backupBeforeMigration`
   writes a copy to `data/backups` before any rewrite. A fresh install has nothing to lose and
   skips the copy.
3. The database must pass `quick_check`. A corrupt file is not migrated, so a readable copy can
   still be exported or restored from Settings.
4. Each file runs inside `BEGIN IMMEDIATE`, which takes the write lock before the duplicate-name
   re-check. A second process waits and then sees the file already applied instead of running an
   `ALTER` twice.
5. A foreign-key violation inside the transaction throws before the migration is recorded, so the
   file rolls back and the next start retries it. The app never records a half-applied file.

## If a migration fails

- The transaction rolls back; the file stays pending. The previous copy in `data/backups` is the
  rollback point.
- Restore that copy from Settings → Data, or copy the database back while the server is stopped.
- A forward-fix is a new migration file. Never edit or renumber an applied file: the recorded name
  is the contract, and two files with one numeric prefix are rejected by `npm run check:migrations`.
- If the failure is data-destructive and the copy is not usable, the portable encrypted backup is
  the durable restore point; `npm run restore:drill` proves it on a clean scratch directory.

## Rehearsal

- `npm run restore:drill` restores a real backup, opens it, checks `/api/health` data, and reports
  the transaction count and migration count.
- `npm run test:upgrade-v2` rehearses the v1.4 → v2 upgrade on a copy.
- `tests/migration-prefixes.test.ts` and `npm run check:migrations` fail on a duplicate or malformed
  prefix.
- `tests/backup-data.test.ts` and the migration suites run under `npm run qa:all`.

## Rollback of a release

A bad release is rolled back by tag, as described in `docs/qa/release.md`. Keep the previous
installer and the pre-migration copy for at least one release cycle. A schema change must stay
backward compatible for one version, or the release notes must say the rollback needs a backup
restore.
