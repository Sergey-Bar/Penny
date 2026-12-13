# ADR 0008: Encryption and key management after SQLCipher

- Status: Accepted
- Date: 2026-12-13
- Owners: Penny maintainers
- Depends on: ADR 0004 (PostgreSQL 17), ADR 0005 (distribution profiles)

## Context

Today the SQLite file is encrypted by SQLCipher with a 32-byte database key. The key lives in the OS
keychain on Windows and macOS and in an owner-only file on Docker/Linux. Credentials, the AI key and
the Telegram token are separately encrypted with AES-256-GCM under a data key; the app lock can wrap
that data key with a passphrase, a recovery code or a passkey (WebAuthn PRF). The model is documented
in `docs/security.md` and implemented in `src/server/db/encryption.ts`,
`src/server/lib/encryption.ts` and `src/server/lib/key-store.ts`.

PostgreSQL has no SQLCipher equivalent. Pointing the app at a cluster must not silently downgrade
the data to plaintext on disk.

## Decision

1. **Full-disk or volume encryption is mandatory** for every profile: LUKS on Linux, FileVault on
   macOS, BitLocker on Windows, or an encrypted volume for Core Server. The app detects and warns;
   it does not pretend that a database password is disk encryption.
2. **Transport encryption is mandatory** where a network is involved: TLS for a Core Server, loopback
   only for the embedded profile, and the existing Tailscale/Cloudflare identity boundary for remote
   access.
3. **Secret fields stay application-encrypted.** Bank credentials, AI keys, bot tokens and other
   secrets are AES-256-GCM under an envelope key with a key id. The plaintext never reaches a log,
   an error envelope, a backup manifest or a database dump. `pgcrypto` may wrap a per-row data key,
   but it is not the only control and it does not replace disk encryption.
4. **The key hierarchy is explicit:** a root key in the OS keychain or an owner-only file wraps a
   data-encryption key; the data key wraps field secrets; the app lock can wrap the data key for
   user presence. Rotation writes a journal with both keys, re-wraps secrets, updates the key id and
   shreds the journal only after verification. A crash completes or safely refuses on the next start.
5. **ETL re-encrypts, never exposes.** The migration reads the old SQLCipher key, decrypts in memory,
   writes the new envelope ciphertext to Postgres and checks a round-trip sample. Plaintext is never
   written to a temporary file, a log or a Postgres table.
6. **Backups are encrypted and restorable.** A pre-migration SQLite snapshot and a Postgres dump are
   treated as secrets. The portable backup keeps its own wrapped key so an old backup remains
   restorable after rotation.
7. **Redaction is tested.** Logs, support bundles, crash reports and migration reports run through
   the existing redaction rules; a security test fails on a leaked credential-shaped value.

## Consequences

- A copy of the data directory on a desktop no longer carries the SQLCipher database key in the same
  way; the keychain and the app lock become more important, and a machine without disk encryption
  is a supported warning, not a silent success.
- Core Server operators must provision an encrypted volume and a TLS terminator. The compose file
  documents both.
- `pgcrypto` adds a database extension and a key-handling path that must be reviewed. It is used for
  narrow field wrapping, not as a substitute for disk or transport encryption.
- Losing every key copy is unrecoverable by design. The recovery code and backup key custody are
  part of the setup and restore documentation.

## Rejected alternatives

- **Treat the Postgres password as encryption.** Rejected: it protects a network login, not a stolen
  disk or a dump.
- **Store bank passwords in plaintext because the disk is encrypted.** Rejected: defense in depth
  and the existing secret-field contract stay.
- **Use `pgcrypto` as the only layer.** Rejected: a database superuser or a dump would see the
  ciphertext and the key material path; field encryption plus disk encryption is the baseline.
- **Keep SQLCipher alongside Postgres.** Rejected: two encryption models and two key stores create
  a false sense of safety and complicate the ETL.
- **Put keys in environment variables in the compose file.** Rejected: environment and process
  listings leak. Secrets come from the keychain, an owner-only file or a secret mount.

## Verification

- Encryption tests: wrap/unwrap, wrong key fails closed, rotation journal crash recovery, backup
  restore after rotation, redaction of credential-shaped values.
- ETL test: an encrypted credential survives the migration and a byte comparison of the plaintext
  is never written to disk.
- Release gate: security review, dependency scan and a documented threat model update
  (`docs/v3/threat-model.md`).
