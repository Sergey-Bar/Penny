# Bank Hapoalim SMS verification (experimental)

Penny's default Hapoalim connector opens Chromium on the server for manual verification. A container browser is usually invisible to the person using Penny. This opt-in path uses the [Hapoalim callback](https://sergienko4.github.io/israeli-bank-scrapers/banks/hapoalim/) in the existing `@sergienko4/israeli-bank-scrapers` dependency (10.1.1). It needs no extension, remote desktop or additional package.

## Scope and trade-offs

- Use a single Penny server process with isolated workers, a secure browser connection and the standard workspace-scoped web UI. In separate-user mode this path requires an administrator with workspace access. The existing workspace and credential checks still apply.
- Enabling this mode affects **all Hapoalim connections marked for manual verification**. Leave it off on installations with Hapoalim history until account identifiers and transaction matching have been reconciled. Changing provider implementations can produce duplicate rows. This change includes no migration or deduplication changes.
- The browserless route does not fetch the Chromium connector's separate securities snapshot. Scheduled sync skips manual connections unless the owner has separately enabled **Allow scheduled sync** for that login and a valid device token is available. If the bank requests verification, the attempt stops and the saved token is cleared. Penny shows a manual sync reminder for shared connections. No background prompt is answered.
- A connection test is a real login if pointed at a bank. A second SMS can authorize device registration. Confirm the purpose in the bank message before proceeding. By default, another attempt can require registration again. For a saved connection, **Remember this device** opts into encrypted storage of the device token. The separate scheduled sync switch defaults to off, including for previously remembered devices. It requires the global scheduler. Disabling scheduled sync retains manual device recognition. Forgetting the device removes both permissions. The bank can still request verification. Turning the setting off removes the local token. Older encrypted backups can still contain it. Cancelling cannot undo an action the bank already accepted.

## Configuration

The flag is off by default. On a reviewed build set the following in the server environment and restart the application. No database migration is required.

```dotenv
PENNY_SCRAPER_ISOLATION=required
PENNY_HAPOALIM_SMS=1
```

In the Hapoalim connection, enable manual two-factor verification. Start a connection test or a manual sync from that workspace. Keep the initiating tab open. The dialog appears only when the connector requests a code. Each prompt has a new ID and a two-minute deadline. Bank deadlines can be shorter. A third prompt fails the attempt. Cancellation stops the worker without falling back to another login.

The in-memory challenge is scoped to the initiating tab, workspace and signed-in administrator where enabled. The tab key is a correlation value, not a substitute for access controls. Reloading loses it. Never log request bodies or forward codes to support. Use the Cancel button to end a prompt. Closing the tab also ends the attempt if the server observes the disconnect, otherwise the timeout applies.

Remove the flag and restart to restore the default connector. This does not reverse imported data or deregister a device.

## Offline verification

Run from a reviewed checkout with installed dependencies and Node 24.

```sh
node_modules/.bin/vitest run --project unit --project components tests/hapoalim-sms.test.ts tests/hapoalim-device.test.ts tests/components/hapoalim-sms.test.tsx
```

The unit fixture starts the real worker with a synthetic connector substituted before loading the worker. Component tests use mocked HTTP responses. They cover prompting, isolation, cancellation, stale replies and the existing OTP flow. They do not establish live bank compatibility, registration behavior, transaction parity or a successful production deployment.

## Interpreting the result

The settings connection test requests seven days and reports account discovery. It imports no rows. Saving the connection stores its settings. The manual sync uses the workspace's full configured history (three months by default). A test can therefore succeed even if the full sync cannot confirm complete coverage. Each operation starts a new authentication attempt.

The worker translates only allowlisted outcomes. The authentication callback sets a boolean without reading its payload. A sign-in error, a second verification failure, missing accounts, an incomplete window and a failure after confirmed sign-in are distinct. A generic failure without a confirmation signal cannot prove the bank rejected a code. A failure while saving or processing may occur after a write. Check existing rows before retrying. This change uses the existing coverage checks. A quiet start day can still cause an unconfirmed history window. No dependency is patched and the requested range is unchanged.

The synthetic coverage fixture returns a complete short window and an unproven longer window. It demonstrates one possible explanation and does not identify the cause of any live failure.

## When the first prompt is followed by a failure

A single prompt does not establish whether the login code was accepted. Version 10.1.1 can return a generic failure with a fixed step name. The worker maps known steps to localized messages for initial verification, opening a session, device identification, requesting the registration SMS, verifying it and completing registration. An explicit error in the bank response does not necessarily mean an invalid code. The worker never sends through the bank's response or dynamic message content. A prompt count alone is only a fallback. An exception without a sign-in confirmation is reported separately.

The web app keeps the results dialog open on Hapoalim errors. Dismiss it after reading the message. An error does not trigger a retry or change verification requirements.
