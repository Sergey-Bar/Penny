# Penny v2.0.0 external dependencies

These are the only items the v2.0.0 tag may not be able to close from the repository alone. The tag
cannot be created while a blocking row is unresolved. Each row names the owner, the evidence that
closes it and the fallback if the evidence is unavailable.

| #   | Dependency                                                       | Why it is external                                                                                          | Owner                        | Evidence that closes it                                                                                      | Blocks tag |
| --- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------- |
| D1  | Russian linguistic review (#367)                                  | The issue requires native review; machine translation alone is explicitly out of scope                      | Product owner / native reviewer | Reviewed `ru.json`, reviewed long-Cyrillic screens, sign-off recorded in the issue                            | Yes        |
| D2  | Official tax sources                                             | Israeli tax figures and forms must cite the current official publication, never memory                      | Tax content reviewer         | `src/lib/tax/sources.ts` table with year, title, official URL and last-checked date; reviewer sign-off        | Yes        |
| D3  | Official pension and rights sources                              | Benefit/pension figures and Form 161d guidance must cite official publications                              | Pension content reviewer     | Source table with year/URL/checked date; ranges and "check with the authority" copy reviewed                 | Yes        |
| D4  | Har HaBituach policy export sample (#366)                        | The parser must be validated against a real export, with masked policy numbers                              | User/owner willing to share  | Anonymised sample stored outside git; synthetic fixtures added for all five policy types                      | Yes        |
| D5  | Hands-on parity audit (#384)                                     | Requires installing the reference self-hosted app with demo data and walking ten flows                      | Product/QA reviewer          | `docs/roadmap/PARITY.md` with scores, step counts and gaps; one issue per gap or a written "not doing"       | Yes        |
| D6  | Release environment approval                                     | The `publish` job requires the repository owner's protected `release` environment approval                   | Repo owner                   | GitHub Actions run showing gate, builds, attest and publish green                                            | Yes        |
| D7  | SonarQube self-hosted token                                      | The full scanner needs the maintainer's server and token; without it the scan is recorded as external       | Repo owner                   | `qa/reports/sonar/` artifact with 0 open findings/0 hotspots, or a written external-gap record                | No         |
| D8  | External penetration test                                        | Not part of the automated gate this cycle                                                                   | Security owner               | Accepted-gap entry in `docs/qa/v2-release.md`; internal ASVS/ZAP/Sonar evidence stands in                    | No         |
| D9  | Human usability study                                            | The release claims engineering/design, not market quality                                                   | Product owner                | Accepted-gap entry in `docs/qa/v2-release.md`                                                                | No         |

## Resolution log

| Date       | Dependency | Result | Artifact |
| ---------- | ---------- | ------ | -------- |
| 2026-12-08 | —          | Opened | This file |
| 2026-12-08 | D1         | Russian locale core shipped (`ru.json`, LTR, English fallback for unreviewed keys). **Native review still blocks the tag.** | `src/i18n/messages/ru.json`, `tests/i18n.test.ts` |
| 2026-12-08 | D2/D3      | Source tables still require a tax/pension reviewer for the 2026/2027 figures. | Phase 3 work |
| 2026-12-08 | D4         | Har HaBituach sample still needed for #366; synthetic fixtures only so far. | — |
| 2026-12-08 | D5         | Hands-on parity audit not started; needs the reference app with demo data. | — |
