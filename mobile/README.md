# Penny companion (Expo)

Read-only native companion app (ADR 0011). It talks directly to one Penny Core over Tailscale Serve
`https://<host>.ts.net`; there is no Penny cloud, relay, push service, WebView, analytics or OTA
update channel. It imports only `@penny/contracts` and pure modules from this folder.

## What it can and cannot do

- Shows the closed snapshot contract: net worth by currency, month totals and canonical budget,
  goals and alert counts. It never displays or receives account names/numbers, merchants,
  descriptions, transaction ids, categories or free text.
- Polls every 10 seconds only while foreground and interactive, supports `If-None-Match`/304,
  backs off 10→20→40→60 seconds with jitter and has an 8-second request timeout.
- Cannot write, unlock the Core or bypass the app lock. A locked Core answers `423 core_locked` and
  the app clears its visible data and in-memory snapshot.
- Pairing scans the desktop QR `{v:1, host, challenge, code}`, signs the challenge with a device
  Ed25519 key and stores the refresh token and device key in `expo-secure-store`. The access token
  stays in memory. There is no local database cache: the snapshot lives only in memory and is
  fetched again from the PostgreSQL-backed Core.
- Demo mode uses the static local `DEMO_SNAPSHOT` only for store review; it never contacts the Core.

## Build prerequisites (external)

Store accounts, signing keys and a native French review are not in this repository:

1. `npm install` inside `mobile/`, then `npx expo prebuild` (native projects).
2. Build store artifacts only: `eas build -p android --profile production` (AAB) and
   `eas build -p ios --profile production` (App Store archive). No public APK is published.
3. Native-speaker French review of the store listing and app strings before publishing French.
4. No push, analytics, crash reporting or OTA credentials are needed; keep them unconfigured.

## Tests

Root unit tests cover host validation, pairing QR validation, polling/backoff state transitions,
app-lock timeout, money formatting and the demo snapshot contract.
