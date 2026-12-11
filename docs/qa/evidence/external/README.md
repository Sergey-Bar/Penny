# External evidence packs

Ten issues in the program are marked **External** or need people and devices the repository cannot
create: a usability study, a beta cohort, a penetration test, a native-language review, a market
claim, real phones, sustained scraper coverage and a second maintainer. They stay open until a real
owner attaches real artefacts.

This directory is the evidence pack for each of them. `index.json` is the machine-readable register;
`check:external-evidence` verifies that every listed pack exists, that the register and the pack
agree, and that nothing is marked `collected` without the named artefacts.

## Rules

- **Never fabricate a participant, household, penetration finding, store review or maintainer.**
  A placeholder name, a invented count or a copied screenshot is a release blocker, not evidence.
- Household data is anonymised before it leaves the participant's machine. No real bank data,
  account numbers, balances or names in a screenshot; use a demo workspace.
- Consent is explicit and written: purpose, what is recorded, retention and withdrawal.
- A pack moves to `collected` only when `artifacts/<id>/` contains the files named in its checklist
  and the summary records the date, scope and result.
- The issue stays open until the pack is `collected`; the release notes link the summary, never the
  raw personal data.

## Status

| Pack | Issue | Owner | Status |
| --- | --- | --- | --- |
| [mkt-01-usability.md](mkt-01-usability.md) | MKT-01 | Product owner | open |
| [mkt-02-beta-cohort.md](mkt-02-beta-cohort.md) | MKT-02 | Support owner | open |
| [mkt-03-penetration.md](mkt-03-penetration.md) | MKT-03 | Security owner | open |
| [mkt-04-native-review.md](mkt-04-native-review.md) | MKT-04 | Product owner | open |
| [mkt-07-market-claim.md](mkt-07-market-claim.md) | MKT-07 | Product owner | open |
| [sec-04-penetration.md](sec-04-penetration.md) | SEC-04 | Security owner | open |
| [doc-08-bus-factor.md](doc-08-bus-factor.md) | DOC-08 | Maintainer | open |
| [plat-02-device-matrix.md](plat-02-device-matrix.md) | PLAT-02 | Release owner | open |
| [in-02-scraper-beta.md](in-02-scraper-beta.md) | IN-02 | Ingestion owner | open |
| [doc-04-contributor-path.md](doc-04-contributor-path.md) | DOC-04 | Community owner | open |

## Commands that support a pack

These prove the software side. They do not replace the human or external half.

- `npm run qa:all`, `npm run qa:full` — the gate set a participant build must pass.
- `npm run restore:drill` — restore a real backup into a scratch data directory.
- `npm run check:source-freshness`, `GET /api/ops/status` — scraper/provider health evidence.
- `npm run check:accepted-risks` — every accepted risk still has an owner and a future expiry.
