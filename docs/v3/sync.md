# Penny v3 sync and device authentication

**Status:** Phase 1 foundation, 2026-12-13. Schema, token lifecycle, conflict policy, RLS and a
loopback sync API are implemented and tested. The mobile client and conflict-resolution UI are
Phase 3 work.

## Model

- **Server-authoritative money.** A client sends a change with `base_version`; the server decides.
- **Metadata last-write-wins.** Theme, layout and filter preferences may overwrite silently.
- **Money review-first.** If a money entity changed on the server, the client change is written to
  `sync_conflicts` with `status = 'open'` and a reason, never merged over the new value.

## Tables

| Table                 | Purpose                                                          | RLS            |
| --------------------- | ---------------------------------------------------------------- | -------------- |
| `devices`             | Public key, platform, name, last seen, revoke                    | yes            |
| `device_tokens`       | Token hash, scopes, expiry, revoke; existing v2.2 table extended | yes            |
| `device_token_lookup` | Auth lookup before workspace context: hash, ids, scopes, times   | no (by design) |
| `sync_changes`        | Append-only change log with idempotency key and version          | yes            |
| `sync_cursors`        | Per-device last sequence                                         | yes            |
| `sync_conflicts`      | Open/resolved/rejected money conflicts                           | yes            |

`device_token_lookup` contains no token and no household value. It exists because a device presents
a token before a workspace is known; a future security review can replace it with a
`SECURITY DEFINER` resolver. This residual risk is in the threat model.

## Token lifecycle

1. The owner pairs a device inside a workspace transaction.
2. `createDeviceSession` writes `devices`, `device_tokens` and the lookup row, returns a `pnd_...`
   token once. Only the SHA-256 hash is stored.
3. `authorizeDevice` verifies shape, hash, expiry and revoke, stamps `last_used_at` and returns the
   device, workspace and scopes.
4. `revokeDeviceToken`/`revokeDevice` mark both the token rows and the lookup, so auth fails closed
   on the next request.

Token shape is `pnd_` + 43 base64url characters (32 random bytes); a malformed token never reaches
the database.

## Conflict policy

```ts
decideSyncConflict({ entityType, baseVersion, serverVersion });
// baseVersion >= serverVersion -> apply
// older money entity -> review
// older metadata -> apply
```

`conflictReason` returns `up_to_date`, `money_version_changed` or `metadata_last_write_wins` for
the audit/UI.

## Tests

`tests/v3/postgres.test.ts` creates a device, authorizes the token, rejects a malformed token,
revokes and proves the next auth fails, and asserts the money-review vs metadata-apply decisions.
The table and policy counts include the sync surface.

## API

`npm run v3:sync` starts a bearer-token API on loopback:

- `POST /api/sync/push` validates the shared contract, locks the entity, applies a non-conflicting
  change or writes an open money conflict, appends `sync_changes` and upserts the device cursor. A
  replayed idempotency key returns the original seq without a second write.
- `GET /api/sync/pull?cursor=N&limit=200` returns changes after N with `hasMore` and updates the
  cursor.
- `GET /api/sync/conflicts` lists open conflicts for the device workspace.
- `GET /health` is unauthenticated and loopback-scoped.

Every authenticated call checks the token hash, expiry and revoke, then sets
`app.current_workspace` for RLS. A token from another device is rejected with 403. Entity changes are
serialized with a transaction-scoped advisory lock.

## Remaining

- Conflict resolution endpoint and UI; a resolved money conflict writes an audit record.
- Push notification registration, remote wipe and device list UI.
- Mobile offline cache and queued writes (Phase 3).
