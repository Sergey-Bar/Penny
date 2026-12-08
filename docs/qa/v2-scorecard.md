# Penny v2.0.0 scorecard

The v1.4.0 column is the measured baseline on `a753bcf1` from `docs/qa/scorecard.md`. The target
column is the v2.0.0 Definition of Done. The current column starts empty and is updated only with a
committed artifact or a reproducible command.

| Dimension            | v1.4.0 baseline                                                                 | v2.0.0 target                                                                 | Current |
| -------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------- |
| Unit tests           | 6,023                                                                           | 0 failures, no focused/skipped tests in the changed areas                     |         |
| Component tests      | 321                                                                             | 0 failures; premium components 90/90                                           |         |
| Server coverage      | 96.26 / 90.80 / 96.89 / 97.73                                                   | ≥90 aggregate and ≥90 on every critical file                                  |         |
| Component coverage   | 22.93 lines all-components; P0 set 90/90                                        | Premium set 90/90, enforced in the blocking gate                              |         |
| Mutation             | 92.88 total on the ten-file set                                                 | ≥90 on the expanded critical set, no suppression                              |         |
| E2E                  | 240 full-route passed / 0 failed; a11y 39/39                                    | All P0 flows, 0 flaky, 0 serious/critical axe                                  |         |
| Visual               | 81/81 in `mcr.microsoft.com/playwright:v1.64.1-noble`                           | 40 routes × he/en/ru × light/dark, 0 unapproved diffs                         |         |
| Performance          | 36k rows / 1 conn / 10 s: p95 2–7 ms on the five read endpoints (v1.3.0 record) | p95 ≤500 ms; no >10% regression; LCP ≤1.5 s p75 on 5 screens                   |         |
| Reliability          | restore 1,000 tx / 110 migrations / 3.1 s; chaos 6/6; soak 600 s 0 errors       | Same plus SQLCipher migration + rollback and v1.4→v2 upgrade                   |         |
| Security             | `security:gate` green; 0 High/Critical; six moderate accepted to 2027-03-01     | 0 High/Critical, Trivy clean, 2FA, encrypted DB, no privacy leaks             |         |
| Issues               | 132 open                                                                        | 0 open; ledger covers every number                                            |         |
| i18n                 | he/en full; no Russian                                                          | he/en/ru key parity, RTL/LTR visual, native review for #367                    |         |
| Install/update       | 5/5 automated matrix; live Docker build verified                                | source, Docker, Windows, macOS, Linux service, desktop, update + rollback      |         |
| Docs/release         | `check:release` green at 1.4.0                                                  | README/ROADMAP/CHANGELOG/docs/website/changelog-derived notes all consistent  |         |

## Rules

- Do not raise a coverage floor to make a build green; fix the gap or document it with an owner.
- The v1.4.0 load artifact with 10 connections is not a baseline. Re-record at 36k rows, one
  connection and a 10 s window before comparing.
- The release notes say "engineering/design 10/10". They never say "market 10/10".
- Every red or amber row names the next action and its owner in `docs/qa/v2-release.md`.
