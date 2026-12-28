# Penny 5.0.0 — open evidence and follow-ups

This file lists the items that cannot be closed inside the repository or must be completed after
the 5.0.0 baseline. Everything else is covered by the automated gates in `npm run qa:all`.

## Open structural items

1. **Legacy SQLite backlog (Phase 0).** The PostgreSQL-only surfaces (v3 routes, Finance 360,
   integrations, new migrations, mobile companion cache, bootstrap runtime import) are clean and
   `check:pg-only` passes. 151 legacy files are registered in `docs/v3/legacy-port.json`; 16 of them
   still reference SQLite (42 prepare calls), and 75 files across `src/` still touch the legacy
   SQLite layer until they are ported to PostgreSQL. The one-time importer is isolated under `tools/legacy-sqlite-import/` and is never
   loaded by the app. Close by porting the remaining legacy modules, deleting `src/server/db/*`,
   `better-sqlite3` and the register, then running `npm run check:pg-only -- --strict`.
2. **PENNY_V3 and /v3 prefix (Phase 0).** The flag and route prefix remain for the dual-runtime
   period; remove them in the same change that finishes the legacy port.

## External review evidence (not creatable by code)

- Licensed pension / insurance professional review of catalog copy and calculators.
- National Insurance / tax professional review of rights catalog rules, ranges and dates.
- Legal review of connector wording, affiliate disclosure and "not financial advice" statements.
- Security penetration test and dependency/signature audit sign-off.
- Real-device mobile beta pass (rotation, notch, offline, store artifacts) and native-speaker review
  for Russian and French before publishing those as complete translations.
- Full 100k streaming-import evidence attached to a release run (opt-in suites).

Until these are attached, treat `5.0.0` as the release candidate baseline for review, not a general
availability claim.
