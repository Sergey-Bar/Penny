# SEC-04 · External penetration test

**Owner:** Security owner · **Status:** open · **Closure:** Scoped test, High/Critical closed, report published in summary

This pack is the security closure. MKT-03 is the market-facing claim; one independent test can
satisfy both, but each pack keeps its own summary and checklist.

## Scope

ASVS L2 and the OWASP web/API testing guide against a disposable Penny build with demo data:

- authentication, session cookies, CSRF, rate limits and lockout;
- authorization: profile/credential visibility, account shares, totals-only, editor writes, MCP;
- cryptography: credentials, SQLCipher, keychain/file fallback, key rotation and restore;
- input: statement uploads, vault, receipts, import, search, AI prompts;
- SSRF/outbound: providers, AI endpoints, market data, webhooks;
- local edge and updater: host allowlist, Tailscale/Cloudflare markers, signed update.

Out of scope: provider sites, third-party infrastructure, DoS, social engineering.

## Evidence rules

A summary is published; raw findings, proofs of concept and personal data stay private. Each
Critical/High is retested after the fix. Every Medium is accepted with an owner and an expiry in
`docs/qa/security-findings.md`.

## Artifacts in `artifacts/sec-04/`

- `scope.md`, `roe.md`.
- `findings.csv` — `id,severity,area,status,owner,fix_commit,retest`.
- `report-summary.md` — redacted, publishable.
- `retest.md`.

## Exit checklist

- [ ] Independent tester, signed scope, disposable build.
- [ ] 0 open Critical/High.
- [ ] Mediums owned and expiring.
- [ ] Public summary published; `check:accepted-risks` still passes.
