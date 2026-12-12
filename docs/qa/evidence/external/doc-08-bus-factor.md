# DOC-08 · Bus factor

**Owner:** Maintainer · **Status:** open · **Closure:** Two maintainers per critical area

## What this must prove

Every critical area has two people who can act, not one person who knows. Access, a drill and a
signed ownership record are the proof.

## Critical areas

1. Database, migrations, backup/restore and the key store.
2. Security, auth, the local edge and incident response.
3. Sync, providers, scrapers and source freshness.
4. Release, signing, CI, the install matrix and rollback.
5. Docs, community, translations and the website.

## Proof

- A signed `ownership.md` naming the primary and secondary for each area.
- An access audit: both people hold the accounts, keys and runbooks needed to act.
- A drill per area: the secondary performs the restore, the release, the provider triage or the
  security incident tabletop without the primary typing.
- The secondary's name is in `CODEOWNERS` and on the phase epic.

## Artifacts in `artifacts/doc-08/`

- `ownership.md` — area, primary, secondary, date, signatures.
- `access-audit.md` — account/key access and the date it was verified (no secrets).
- `drill-<area>.md` — who did it, what broke, what was fixed.
- `bus-factor.csv` — `area,primary,secondary,drill_date,status`.

## Exit checklist

- [ ] Two maintainers for each of the five areas.
- [ ] Access verified for both.
- [ ] One drill per area, done by the secondary.
- [ ] `CODEOWNERS` and the epic updated.
