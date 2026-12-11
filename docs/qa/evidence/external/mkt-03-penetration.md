# MKT-03 · Penetration test

**Owner:** Security owner · **Status:** open · **Closure:** High/Critical closed before public launch

## What this must prove

An independent tester, with a written scope and a real test build, could not find an open High or
Critical issue in the household boundary, authentication, credential storage or local edge.

## Scope

- The web app and API on a disposable instance with demo data.
- Authentication, sessions, authorization/IDOR across profiles, app lock, 2FA and recovery.
- Credential storage, the OS keychain/file fallback, backup and restore, export and wipe.
- The local edge: LAN binding, Tailscale/Cloudflare markers, host allowlist, desktop updater.
- Uploads (statements, vault, receipts), AI payload redaction, the bot and MCP permissions.

Out of scope: bank/provider sites, third-party services, destructive load testing, social engineering
of the maintainer.

## Rules of engagement

Written scope and dates; test accounts and demo data provided; no real household data; no DoS; stop
and report a Critical within 24 hours; a retest of every High/Critical after the fix. The report is
shared with the maintainer, and a redacted summary is published.

## Acceptance

- 0 open Critical and 0 open High at launch.
- Every Medium has an owner and an expiry, recorded in `docs/qa/security-findings.md`.
- A retest confirms each High/Critical fix.
- The public summary names the scope, dates and counts; raw findings stay private.

## Artifacts in `artifacts/mkt-03/`

- `scope.md`, `roe.md` — signed scope and rules of engagement.
- `report-summary.md` — redacted findings, counts and fixes.
- `findings.csv` — `id,severity,area,status,owner,fix_commit,retest`.
- `retest.md` — the retest result.

## Exit checklist

- [ ] Independent tester and signed scope.
- [ ] 0 open Critical/High.
- [ ] Retest recorded.
- [ ] Public summary published; SEC-04 cross-references it when the same test satisfies both.
