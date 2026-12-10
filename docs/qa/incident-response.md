# Incident response runbook

One page for a security incident, a data-loss incident and a failed release. It is intentionally
short enough to follow at 02:00, and it never asks for a credential in a ticket, chat or log.

Owner: the maintainer named in `GOVERNANCE.md`. Contact: GitHub **Private Vulnerability Reporting**
on this repository for a security report; a normal issue for a non-sensitive outage. Never open a
public issue that contains a secret, a token, a bank value or a household's data.

## Severity and response times

| Severity | Example                                                                 | Acknowledge | Contain or fix target | Who decides |
| -------- | ----------------------------------------------------------------------- | ----------- | --------------------- | ----------- |
| S0       | Credential/database exposure, wrong money written broadly, app unusable | 4 hours     | 24 hours              | Maintainer  |
| S1       | One household's data loss, a broken restore, a remote authz bypass      | 1 day       | 7 days                | Maintainer  |
| S2       | A wrong total or a failed provider with a visible fallback              | 3 days      | 30 days               | Maintainer  |
| S3       | Cosmetic, docs or a single non-money defect                             | 7 days      | 90 days               | Maintainer  |

The security fix targets in `SECURITY.md` (critical 7 days, high 30 days, medium 90 days) still
apply to a reported vulnerability. A missed target is recorded, not hidden.

## First 60 minutes

1. **Stop the harm.** Turn auto-sync off, stop the bot, or stop the server. If a release is bad,
   roll back by tag and keep the previous installer and the last good backup.
2. **Preserve evidence.** Copy the relevant log lines and `qa/reports` output to a private folder.
   Do not copy the database or key files into an issue, a chat or a support bundle. Redact tokens,
   cookies, account numbers and amounts.
3. **Scope it.** Which machine, workspace, profile, route, provider and release tag? Is the data
   local-only, or was phone access, LAN access or a tunnel on?
4. **Contain credentials.** Revoke sessions, rotate the app-lock PIN, replace bank/AI/Telegram
   credentials, and restore the last good backup when the database is suspect. Re-wrap the keys with
   the documented key-rotation path rather than editing `.db-key` by hand.
5. **Tell the owner.** One sentence: severity, affected workspace, what is stopped, next update
   time. No speculation and no raw data.
6. **Open a private advisory** when a vulnerability is involved. Publish only after a fix ships,
   with the reporter's consent.

## Recovery checks

- `npm run restore:drill` restores a real backup into a scratch directory.
- `GET /api/health` and `/api/health/ready` answer from the restored instance.
- The data-integrity gate (`npm run check:data-integrity`) and reconciliation report are clean on
  the restored copy.
- The last good release still launches and can read the restored data.
- Every rotated credential is recorded by name only, never by value, in the private incident log.

## Postmortem template

Write it within five working days for S0/S1, and keep it in the private advisory or a private
document. A public version may redact household data.

```markdown
# Incident <date> - <short title>

- Severity: S0/S1/S2/S3
- Detected: <time and how>
- Contained: <time>
- Fixed: <time and release tag or commit>
- Affected: <workspace count, never names or amounts>
- Data lost or exposed: <yes/no, what class, not the values>
- Root cause: <the mechanism, not the person>
- Contributing factors: <tests, gates, docs or assumptions that let it through>
- What worked: <the detection or fallback that helped>
- What failed: <the gap, with a file or gate reference>
- Actions: <issue ids with owner and due date>
- New regression test or gate: <path and command>
- Disclosure: <private, coordinated date, credit preference>
```

## After the fix

- Add the regression test or gate before closing the incident.
- Update `docs/qa/security-findings.md` if the risk is accepted rather than fixed; every accepted
  risk needs an owner, evidence and a future expiry.
- Re-run `npm run qa:all`, the restore drill and the relevant security gate on the release commit.
- Close the private advisory only after the fixed release is available and the reporter is told.
