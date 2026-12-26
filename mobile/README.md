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
  the app clears its visible data and cached snapshot.
- Pairing scans the desktop QR `{v:1, host, challenge, code}`, signs the challenge with a device
  Ed25519 key and stores the refresh token and device key in `expo-secure-store`. The access token
  stays in memory. The cache is SQLCipher-encrypted with a random key in secure storage and fails
  closed when `PRAGMA cipher_version` is missing.
- Demo mode uses the static local `DEMO_SNAPSHOT` only for store review; it never contacts the Core.

## Build prerequisites (external)

Store accounts, signing keys and a native French review are not in this repository:

1. `npm ci --ignore-scripts` inside `mobile/`, then `npx expo prebuild` (native projects). Expo
   packages use `~`/`^` ranges so `expo install` can keep them SDK-compatible; the committed
   `mobile/package-lock.json` pins the exact resolved tree, and CI runs typecheck, unit tests and
   formatting with install scripts disabled.
2. Confirm the SQLCipher-enabled `expo-sqlite` build reports `PRAGMA cipher_version` on both
   platforms; the app refuses to open the cache otherwise.
3. Build store artifacts only: `eas build -p android --profile production` (AAB) and
   `eas build -p ios --profile production` (App Store archive). No public APK is published.
4. Native-speaker French review of the store listing and app strings before publishing French.
5. No push, analytics, crash reporting or OTA credentials are needed; keep them unconfigured.

## Tests

`cd mobile && npm test` runs the root pure-module suite (`tests/mobile-pure.test.ts`) with the
companion's own Vitest version. It covers host validation, pairing QR validation, polling/backoff
state transitions, app-lock timeout, money formatting and the demo snapshot contract. `npm run
typecheck` checks the companion and the contracts it imports; `npm run format:check` enforces
Prettier formatting.
