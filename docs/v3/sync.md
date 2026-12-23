# Penny v3 sync and device authentication

**Status:** Phase 1 foundation, updated 2026-12-15. Schema, token lifecycle, conflict policy, RLS,
the loopback sync API and the conflict-resolution endpoint are implemented and tested. The offline
queue client (IndexedDB, ordering, retry/backoff, recovery) is in `src/lib/sync`, and the local owner
can review and resolve conflicts and pair devices at [the owner page](../../src/app/v3/sync/page.tsx),
backed by the [device routes](../../src/app/api/v3/devices/route.ts) and
[their tests](../../tests/v3/devices-api.test.ts). The dedicated mobile client is Phase 3 work.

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
// baseVersion === serverVersion -> apply
// any other money entity (older, or ahead of the server) -> review
// other metadata -> apply (last write wins)
```

`conflictReason` returns `up_to_date`, `money_version_changed`, `base_version_ahead` or
`metadata_last_write_wins` for the audit/UI.

## Tests

`tests/v3/postgres.test.ts` creates a device, authorizes the token, rejects a malformed token,
revokes and proves the next auth fails, and asserts the money-review vs metadata-apply decisions.
The table and policy counts include the sync surface.

## API

`npm run v3:sync` starts a bearer-token API on loopback:

- `POST /api/sync/push` validates the whole batch, takes the workspace sync lock (pushes in one
  workspace run one at a time), applies a non-conflicting change or writes an open money conflict and
  appends `sync_changes`. It does not move the device's pull cursor: `cursor` in the response is the
  device's stored pull position (`"0"` before its first pull), and each result carries its own `seq`.
  A replayed idempotency key returns the original seq without a second write.
- `GET /api/sync/pull?cursor=N&limit=200` returns **applied** changes after N with `hasMore` and
  updates the cursor. Review and rejected rows never reach another device.
- `GET /api/sync/conflicts` lists open conflicts in camelCase with `op`, the queued `payload` and
  both versions, so the client can show what would be accepted or discarded.
- `POST /api/sync/conflicts/:id/resolve` takes `{ "resolution": "accept_local" | "keep_server" }`.
  `accept_local` writes the queued payload (or a delete, if the queued `op` was one) as the next
  server version, appends an applied change and audits the decision; `keep_server` rejects the queued change and
  marks the original review row rejected. Both are idempotent. If the entity moved again after the
  conflict, the row is refreshed and the call answers 409 `conflict_moved` instead of overwriting the
  newer value. Only the device that owns the conflict can resolve it.
- `GET /health` is unauthenticated and loopback-scoped.

The offline queue lives in `src/lib/sync/queue.ts` with an IndexedDB adapter
(`indexeddb.ts`) and the HTTP transport (`client.ts`). Keys are generated with the same
LAN-safe UUID helper as the rest of the app; flush is FIFO, a conflict blocks only later changes for
that entity, retryable failures back off with jitter, exhausted rows become visible failures, and
`recover()` turns a crash-left `inflight` row back into work. Resolving a conflict fails later queued
rows for the same entity whose base version is now stale, so nothing is silently replayed onto a
newer value.

Every authenticated call checks the token hash, expiry and revoke, then sets
`app.current_workspace` for RLS. A token from another device is rejected with 403. Entity changes are
serialized with a transaction-scoped advisory lock.

The local owner UI uses `GET /api/v3/sync/conflicts` and
`POST /api/v3/sync/conflicts/:id/resolve` inside the app. It calls `listWorkspaceConflicts` and
`resolveWorkspaceConflict` directly, so the owner can decide for any device in the workspace; the
audit actor is `user`. The device API keeps its stricter token and device-ownership checks.

The owner device routes are `GET/POST /api/v3/devices` and `DELETE /api/v3/devices/:id`. Pairing
returns the token once (stored only as a hash), lists live devices without hashes, and audits both
create and revoke with the acting app user. The phone must reach the loopback listener through a
separately configured transport; publishing the app port does not expose the sync listener. The
current token is bearer-only — device-key proof is future work — so anyone holding it has the
recorded scopes until revocation or expiry. A workspace is capped at 20 live devices. Removing an
editor does not revoke the devices they paired; the owner must revoke them. The app never shows the
token again.

## Remaining

- The dedicated mobile client on top of the queue client.
- Push notification registration and remote wipe.
- Wire the separate first-party HTTP queue into the remaining edit controls and package the mobile
  client (Phase 3). The v3 manual transaction, budget, goal and asset creates and the transaction
  categorise/exclude/approve toggles are wired.

## Companion mobile auth (2026-12-22)

The companion app uses the same Ed25519 device primitives but a narrower profile (ADR 0011):

- Pairing challenge creation is an authenticated admin route: `POST /api/v3/companion/challenges`
  returns `{ v: 1, host, challenge, code }` where `host` is the Tailscale Serve `.ts.net` host from
  `data/remote-access.json`. The QR carries a one-time grant, never a token.
- `POST /api/v3/companion/pair` verifies the Ed25519 signature over the challenge and code, consumes
  the challenge (5 minutes), records the device with scope `companion:read` only and returns access
  (15 min) and refresh (30 day) tokens once.
- `POST /api/v3/companion/token` rotates the refresh token and additionally requires a signed
  request (`keyId`, `timestamp`, `nonce`, `signature`) with the device key. Reuse still revokes the
  whole token family.
- `GET /api/v3/companion/snapshot` requires `companion:read`, an Ed25519 signature over method,
  canonical path+query, body SHA-256, timestamp and nonce, and `If-None-Match` support. Responses
  are `Cache-Control: no-store`; 304 has no body. A locked Core answers `423 core_locked` on `/pair`,
  `/token` and `/snapshot` without reading financial data.
- Every companion request consumes a nonce in `device_request_nonces` (migration `0022`); a replay
  is rejected. The snapshot payload is the closed schema in `packages/contracts/src/companion.ts`:
  no account names/numbers, merchant names, descriptions, transaction ids, categories, free text,
  tokens or identifiers.
- Revoking a device (`DELETE /api/v3/devices/:id`) revokes access, refresh and legacy token rows
  immediately. Local cache deletion on a disconnected phone is best-effort until it reconnects.
