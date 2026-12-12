# Key management and rotation design

**Status:** implemented in `main` by `origin/main` #708. This document is the design rationale.
**Code:** `src/server/lib/key-store.ts`, `src/server/lib/owner-only-file.ts`,
`src/server/db/rotate-key.ts`, `src/server/lib/app-lock.ts`, plus the key-store, rotation and
migration tests. **Owners:** crypto, security, release.
**Related:** `docs/security.md`, `docs/qa/asvs-l2.md`, `docs/qa/internal-security-validation.md`.

## Current state

Penny has two independent keys:

| Key | File | Used for | Owner-only |
|---|---|---|---|
| SQLCipher key | `<data>/.db-key` | The encrypted SQLite database | Yes on Unix; ACL on Windows |
| Field key | `<data>/.encryption-key` | Bank credentials, TOTP secrets and other AES-256-GCM fields | Yes on Unix; ACL on Windows |

The app-lock feature wraps the field key in `.app-lock.json` and removes the plain key file while
locked. A portable backup carries both keys inside the encrypted backup envelope. Docker relies on
the owner-only files because a container has no desktop keychain.

The ASVS V6.4 gap is real: a process or backup that can read the data directory can read both keys.
The database key being next to the database is the highest-value gap.

## Goals

1. On Windows and macOS, keep both keys in the OS-protected store by default:
   - Windows: DPAPI for the current user, stored as a protected blob in the data directory.
   - macOS: Keychain generic password, service `Penny`, account `db-key` or `encryption-key`.
2. Keep an owner-only file fallback for Docker, Linux servers without a secret service and recovery.
3. Do not lose a household on upgrade, restore, app-lock, backup or key rotation.
4. Keep backups portable: the encrypted backup still carries the key material it needs, and restore
   writes it to the best available store on the target.
5. Do not add a native dependency or a hosted KMS in this cycle.

## Non-goals

- Remote key escrow, cloud KMS or multi-device key sync.
- Protecting a running unlocked process from a root-level attacker.
- Changing the AES-GCM field format or the SQLCipher parameters as part of the store move.
- A hosted update or telemetry service.

## Proposed abstraction

```ts
export interface SecretStore {
  readonly kind: "os" | "file";
  get(name: "db-key" | "encryption-key"): string | null;
  set(name: "db-key" | "encryption-key", value: string): void;
  delete(name: "db-key" | "encryption-key"): void;
}
```

- `FileSecretStore` keeps the current owner-only file and ACL behaviour. It is the fallback and the
  recovery path.
- `DpapiSecretStore` (Windows) calls PowerShell DPAPI protect/unprotect through an injected command
  runner. The protected blob lives in `<data>/.keys/<name>.dpapi`; the raw key never touches disk.
- `MacKeychainStore` calls `/usr/bin/security add-generic-password` and
  `find-generic-password` with `-s Penny -a <name> -w`.
- `LibsecretStore` is optional and only used when `secret-tool` is available. Docker normally falls
  back to the file.
- `resolveSecretStore()` chooses by `PENNY_KEYSTORE=auto|os|file`, platform and probe result. Auto
  tries the OS store, then the file.

Every adapter accepts an injected command runner so the Windows and macOS paths are unit-tested on
Linux CI without a real keychain.

## Upgrade sequence (DB-02)

1. Open the data directory and acquire the existing single-instance lock.
2. `resolveSecretStore()`.
3. Read the OS store for both keys.
4. If missing, read the legacy owner-only file. Import it into the OS store, then verify a read-back
   and a decrypt of a known field before removing the plain file.
5. If neither store has a key, generate one with `crypto.randomBytes(32)` and write it to the OS store.
   If the OS store is unavailable, write the owner-only file as today.
6. Open SQLCipher with the resolved key. Never create or migrate a database before the key is
   verified.
7. Record the store kind in the diagnostics payload and Settings > Data, without the key value.

A failed import must leave the legacy file untouched and keep the app on the file store. A failed
OS write must not delete the only copy.

## App lock

- Lock: remove the field key from the OS store and the file store after wrapping it in
  `.app-lock.json`. Delete only after the wrapped copy is read back and verified.
- Unlock: unwrap, write to the best store, verify read-back, then delete the wrapped copy.
- A wrong passphrase or failed store write leaves the app locked and the wrapped copy intact.

## Backup and restore

- Portable backup continues to carry both keys inside the encrypted envelope. The backup manifest
  records the store kind used at export time but never exposes key material in plaintext.
- Restore writes keys to the best available store on the target, then verifies a SQLCipher open and a
  sample field decrypt before deleting the temporary import files.
- A restore to Docker writes owner-only files; a restore to macOS writes Keychain entries. The backup
  is portable because the key material travels inside it, not because the store is copied.

## Rotation design (DB-03)

A rotation is a single recoverable operation, not an in-place edit:

1. Acquire the sync and maintenance locks. Stop the scheduler and reject new writes.
2. Create a per-rotation backup and verify it restores into a temporary directory.
3. Generate `newDbKey` and `newFieldKey`.
4. Copy the database to a temporary file, open it, `PRAGMA rekey = 'newDbKey'`, and verify a query.
5. Open the original with the old field key, decrypt every encrypted column, re-encrypt with
   `newFieldKey` inside a transaction, and verify every value round-trips.
6. Atomically swap the database and the key store entries only after both verifications pass.
7. Re-wrap the next backup, delete the old keys from the OS store and file store, and record an audit
   event with the rotation id.
8. If any step fails, close the temp database, delete temporary keys, keep the old database and old
   keys, and leave the per-rotation backup for recovery.

The command is local-only, requires the owner role, prints no key material and takes a `--dry-run`
that performs steps 1-3 and 5 on a copy without swapping.

## Test matrix

| Case | Test |
|---|---|
| Windows DPAPI protect/unprotect with an injected runner | `tests/secret-store-dpapi.test.ts` |
| macOS Keychain add/find/delete with an injected runner | `tests/secret-store-keychain.test.ts` |
| Linux/Docker file fallback and permissions | `tests/secret-store-file.test.ts`, existing `tests/security/crypto.test.ts` |
| Legacy import, read-back and file removal | `tests/secret-store-import.test.ts` |
| Failed import keeps the old file and app usable | same file |
| App lock round-trip through the store | `tests/app-lock.test.ts` |
| Backup restore to file and to OS store | `tests/portable-backup-core.test.ts`, new store cases |
| Rotation dry-run, success, failure and audit | `tests/key-rotation.test.ts` |
| Wrong key fails closed and leaves the old key | same file |
| Docker has no keychain and still starts | `tests/install/docker-*` plus a container smoke test |

## Rollout

- DB-02 ships first, behind `PENNY_KEYSTORE=auto` with a documented `file` fallback.
- DB-03 ships after DB-02 is green on Windows, macOS and Docker.
- The diagnostics page shows `store: os` or `store: file` and a one-line reason, never the key.
- The release record must prove a fresh install, an upgrade from a file-key install, a backup
  restore, app lock/unlock and one rotation drill before the issues close.
