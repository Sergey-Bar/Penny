# Runbooks and debugging

Start here when something is wrong. Each runbook is short enough to follow under pressure and
names the command that proves the state.

## First checks

| Question                   | Command / surface                                                          |
| -------------------------- | -------------------------------------------------------------------------- |
| Is the server alive?       | `GET /api/health`, `GET /api/health/ready`                                 |
| Is the database readable?  | Settings → Data, or `npm run restore:drill` on a copy                      |
| Are jobs stuck?            | Settings → System / `queueStats`, dead-letter list                         |
| Is a provider stale?       | `npm run check:source-freshness`, sync status screen                       |
| Are totals wrong?          | `npm run check:data-integrity`, [reconciliation report](reconciliation.md) |
| Did the app fail to start? | `data/logs`, `PENNY_DATA_DIR`, key file presence                           |
| Is a release bad?          | roll back by tag, keep the previous installer and copy                     |

## Runbooks

- **Security incident, data loss, failed release:** [incident-response.md](incident-response.md).
- **Migration failed or needs rollback:** [migrations.md](migrations.md).
- **Backup and restore:** [release.md](release.md) and `npm run restore:drill`.
- **Rotate the database key:** send `POST /api/ops/rotate-key` with `{"confirm":"rotate"}` as an
  admin, or call `rotateDatabaseKey()`. The endpoint rekeys the live SQLCipher file, persists the new
  key to the OS keychain or owner-only file, and re-wraps the local backups. A crash mid-rotation is
  completed on the next start from `.db-key-rotation`; if the journal is unreadable, restore the
  pre-rotation backup from `backups/`. `tests/rotate-db-key.test.ts` is the drill.
- **Install, update and service control:** [../install.md](../install.md).
- **Provider down, changed site or bad credentials:** [../backend-operations.md](../backend-operations.md)
  and the source-freshness gate.
- **AI/PIP data and retention:** [../pip-operations.md](../pip-operations.md) and
  [data-retention.md](data-retention.md).
- **Remote access (LAN, tunnel, phone):** [../remote-access.md](../remote-access.md).

## Debugging a wrong number

1. Reproduce with a fixture or a copy of the database, never the only copy.
2. Check the normalized view or facts module the screen reads. A screen that sums
   `transactions.charged_amount` directly is a bug (MC-02).
3. Check the row shape: refund sign, transfer pair, foreign currency, business share, deleted or
   excluded row, split sum, pending status.
4. Run `npm run check:data-integrity`; it covers the 30 DI-01 scenarios.
5. Fix the one path, add the failing test, and run `npm run qa:all`.

## Debugging a failed backup

- The file is `PENNYBK2` (current) or `PENNYBK1` (older cost). A wrong passphrase is `badPassphrase`;
  a truncated file is `corruptRestore`.
- Restore into a scratch data directory first: `PENNY_DATA_DIR=/tmp/penny-restore npm run restore:drill`.
- The backup holds the database and keys under the passphrase. A copied data folder without the
  passphrase is not a backup; it is a copy of the encrypted database.

## Debugging the job queue

- `queueStats` shows queued/running/dead by lane.
- `releaseJobLease` returns a held job on shutdown; `reconcileOrphanAttempts` marks an attempt left
  by a restart as failed.
- A dead job keeps its attempt history and can be retried from the dead-letter list.

## Debugging the frontend

- Check the loading, empty, error and stale states before the happy path.
- The API client is `src/lib/api.ts`; the one error envelope is `src/server/lib/api-error.ts`.
- A new route needs a manifest entry in `tests/fixtures/route-policy.json`; a new screen needs the
  three locales and the accessibility states.
- `npm run test:coverage:components` and `npm run visual` are the UI gates.
