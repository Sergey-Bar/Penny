# Legacy SQLite import (one-time tool)

This folder is the only place in the repository that reads a v2.2 SQLite database. The app, tests,
demo, desktop shell and mobile companion never open SQLite. The tool is intentionally outside
`src/` and is not bundled by Next.js.

## Usage

```bash
# Rehearse: preflight, encrypted source backup, copy and verification without cutover
npm run legacy:import -- --source /path/to/penny.db --target "$PENNY_DATABASE_URL"

# Commit after reviewing the rehearsal
npm run legacy:import -- --source /path/to/penny.db --target "$PENNY_DATABASE_URL" --live --yes

# Resume after a failure, or roll back while the journal says rollback is available
npm run legacy:import -- --source /path/to/penny.db --target "$PENNY_DATABASE_URL"
npm run legacy:import -- --rollback --state-dir .penny-upgrade
```

## Safety rules

- The SQLite key is read from `PENNY_SQLITE_KEY`; passing `--key` in argv is rejected.
- `--live` requires `--yes`, and the target must be a PostgreSQL URL.
- The runner verifies row counts and checksums before cutover and keeps a journal in `--state-dir`.
- Rollback never deletes the source file; the v2.2 backup stays outside the product.
- After the 5.0 migration window this folder and the `legacy:import` script are deleted; SQLite is
  then gone from the repository entirely.
