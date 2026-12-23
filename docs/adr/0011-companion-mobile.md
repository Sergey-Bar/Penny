# ADR 0011: Read-only companion mobile app over Tailscale

- Status: Accepted
- Date: 2026-12-22
- Owners: Mobile, gateway and security maintainers

## Context

`docs/v3/sync.md` plans a mobile client on the existing device-auth primitives. The product needs a
fast read-only glance at one household's Penny state from a phone, without a Penny cloud, relay,
push notification infrastructure or a second source of truth. The Core may be locked or offline.

## Decision

- A native Expo (React Native) app in `mobile/` with prebuild, TypeScript and native navigation. It
  imports only `@penny/contracts`, `@penny/core` and `@penny/design`, never `src/server` or
  `src/app`. No WebView, no offline write queue, no WebPush, no analytics or crash SDK, no OTA
  updates.
- Transport is HTTPS directly to the user's Core over Tailscale MagicDNS
  (`https://<host>.ts.net`). Production refuses `http`, IP literals, localhost, non-`.ts.net` hosts
  and cross-origin redirects. The Core must run remote access in Tailscale Serve `proxy` mode; the
  phone must be in the tailnet.
- Polling only: `GET /api/v3/companion/snapshot` every 10 seconds while the app is foreground and
  interactive, with `If-None-Match` and 304 support, immediate refresh on foreground, 8-second
  timeout, exponential backoff 10→20→40→60 seconds with jitter, and no polling in the background.
  SSE/WebSocket are intentionally not used.
- The snapshot contract (`packages/contracts/src/companion.ts`) is a closed schema: schema version,
  revision, timestamps, sync state, per-currency decimal totals, month totals and canonical budget,
  goals and alert counts only. Names, account/card numbers, merchants, descriptions, transaction ids,
  categories, free text, tokens and identifiers are forbidden; a strict Zod schema rejects extras.
- Pairing uses the existing Ed25519 challenge primitives plus a six-digit verification code shown in
  the desktop QR (`{v:1, host, challenge, code}`, five minutes). Pairing returns access (15 min) and
  rotating refresh (30 day) tokens once; only token hashes are stored server-side. Signed companion
  requests include method, canonical path+query, body SHA-256, timestamp and a one-time nonce stored
  in `device_request_nonces`. Scope is `companion:read` only.
- Companion routes accept native Ed25519 device auth but still require the Tailscale Serve identity
  allowlist. They never bypass the app lock: a locked Core answers `423 core_locked` for `/pair`,
  `/token` and `/snapshot` without reading financial data. There is no remote unlock.
- Device revocation (`DELETE /api/v3/devices/:id`) revokes access, refresh and legacy tokens
  immediately; local cache deletion is best-effort until the device reconnects.
- On-device security: access token in memory only, refresh token and Ed25519 private key in
  `expo-secure-store`, SQLCipher-encrypted SQLite cache (`useSQLCipher: true`, fail closed if
  `cipher_version` is missing) with a random 32-byte key in SecureStore, biometric/passcode lock with
  a 60-second background timeout, blurred app-switcher privacy screen, strict ATS and
  `usesCleartextTraffic=false`, no telemetry, no unnecessary permissions. The Ed25519 key is not
  claimed to be hardware-backed or inside a Secure Enclave on every device.
- Store distribution only (Google Play AAB and App Store archive), with a local static Demo mode for
  store reviewers. No public APK.

## Consequences

- The phone cannot write, cannot unlock the Core and shows the last snapshot with an honest
  `dataAsOf` and status when offline, stale, locked or revoked.
- Store accounts, signing keys and native-speaker French review are external prerequisites; without
  them the app is built and tested internally only.

## Verification

- Contract tests reject forbidden keys and non-decimal amounts.
- Postgres tests cover pairing/expiry/replay/bad signature, missing scope, expired/revoked tokens,
  refresh rotation and reuse detection, nonce replay, RLS isolation, ETag/304, lock 423, rate limit
  and immediate revocation.
- App tests cover state transitions, backoff, formatting, SQLCipher guard, no secrets in logs and
  French coverage without fallback.
