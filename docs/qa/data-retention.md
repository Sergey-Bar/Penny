# Data retention and subject requests

This is the plain-language retention policy behind `docs/security.md` and the Privacy & security
page. It describes what Penny keeps, where it lives, how long it stays and how a household gets it
back or deletes it. Everything is local unless the household turns on a cloud AI provider, Telegram
or remote access. The optional pseudonymous usage count is the one collector outside the computer;
it keeps only the daily pseudonymous rows in the table below.

## Retention table

| Data                                             | Where                                     | Kept                                                         | Removed by                                      |
| ------------------------------------------------ | ----------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------- |
| Transactions, balances, categories, budgets      | `data/penny.db`                           | Until the household deletes or wipes them                    | transaction delete, delete-everything, full wipe |
| Deleted transactions (trash)                     | `transactions.deleted_at`                 | 90 days, then purged                                         | trash purge, empty trash, full wipe             |
| Bank credentials and API keys                    | `data/penny.db`, AES-256-GCM              | Until the connection is removed or the app is wiped          | connection remove, full wipe                    |
| Access and action audit (`audit_log`)            | `data/penny.db`                           | 180 days by `maintenance.cleanup`                             | nightly maintenance, full wipe                  |
| Access audit (`access_audit`)                    | `data/penny.db`                           | Until the workspace is deleted or the app is wiped           | workspace delete, full wipe                     |
| Daily metrics (`metrics_daily`)                  | `data/penny.db`                           | 90 days                                                      | nightly maintenance                              |
| Finished jobs                                    | `data/penny.db`                           | 7 days                                                       | nightly maintenance                              |
| AI chat, memory, briefings and evaluations       | `data/penny.db`                           | The retention set in `prunePipRetention`                      | nightly maintenance, full wipe                  |
| Import drafts and parse store                    | `data/penny.db`                           | Raw mapping/header/row JSON 30 days; batch metadata kept      | nightly maintenance, import discard, full wipe  |
| Receipts, vault files, policies, statements      | `data/` folders                           | Until the household deletes the file or wipes                | file delete, full wipe                          |
| Hourly local snapshots                           | `data/backups/hourly`                     | Newest 24                                                    | hourly snapshot rotation, full wipe             |
| Automatic encrypted backups                      | the configured folder                     | Newest 7 of Penny's own files                                 | auto-backup rotation, owner deletes the folder  |
| Portable backups the household downloads         | the household's chosen location           | Until the household deletes the file                          | household                                       |
| Logs                                             | `data/logs` and `*.log`                   | Until rotation or full wipe                                  | log rotation, full wipe                         |
| Usage heartbeat (collector)                      | Cloudflare D1 `daily`                     | 400 days, then a scheduled delete                            | cron delete; "reset identifier" starts a new hash |

Deleting a workspace cascades to every workspace table. `access_audit` has no foreign key and is
deleted explicitly. A full wipe removes the database, the key files, logs, backups under `data/` and
the receipt/vault/inbox folders; backups saved elsewhere are the household's to delete.

## Subject requests

- **Access and portability:** Settings → Data exports CSV, XLSX, JSON, OFX, PIP data and a full
  readable workspace JSON (`?format=workspace`). The JSON includes the table name, the as-of date
  and the omitted classes (secrets, credentials, sessions, raw AI chats, binaries). The encrypted
  backup is the complete copy.
- **Deletion:** delete one transaction, empty the trash, remove one bank connection, delete a
  workspace, or use "delete everything" for the whole installation. Each is confirmed and audited
  where a database still exists.
- **Consent:** a cloud AI provider, Telegram, MCP writes and phone/LAN access are off by default.
  Turning one on requires the consent copy that names exactly what leaves the machine. Turning it
  off stops future sends; historical rows follow the retention table.
- **Correction:** transactions, categories, balances and profile data are editable; corrections are
  audited where the action is sensitive.
- **Policy:** this page plus `docs/security.md` and `SECURITY.md`. A request that cannot be met
  locally is escalated through the incident runbook, not answered with a promise the app cannot
  keep.

## Verification

- The retention values above match `src/server/jobs/handlers/maintenance.ts`,
  `src/server/lib/hourly-backup.ts` and `src/server/lib/auto-backup.ts`.
- `npm run check:export-wipe` proves that every workspace table is exported or explicitly omitted
  and that `deleteWorkspace` leaves no row behind.
- `npm run restore:drill` proves that the encrypted backup can be restored on a clean install.
