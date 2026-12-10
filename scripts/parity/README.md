# Parity audit tooling (D5 / #384)

The audit runs against a writable Penny instance and a self-hosted Firefly III.

1. Start Firefly III (Docker + MySQL) on `http://localhost:8081`.
2. Register a local user in the browser (`/register`).
3. Create a personal access token: Profile -> OAuth -> Create new token.
4. Save the token to a local file outside git and create the token with
   `node scripts/parity/firefly-create-token.mjs <email> <password> <token-file>`.
5. Start Penny with `PENNY_DATA_DIR=<temp> PENNY_DEMO=1 npx next start -p 41235`.
6. Run `node scripts/parity/run-parity.mjs <token-file>`.

The run writes `docs/qa/v2-parity-run.json` and `docs/qa/v2-parity.md`. A token is a local demo
credential and must never be committed.
