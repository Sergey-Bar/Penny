# Israeli privacy assessment (internal)

**Status:** internal decision record · **Updated:** 2026-12-16 · **Owner:** maintainer
**Not legal advice.** This records the reasoning behind the published notice and the high-risk register for a future review with counsel.

## Roles

- **Website:** GitHub Pages hosts it. The project receives no visitor data. GitHub may log IP addresses under its own policy.
- **App:** the user controls the data. It stays on the user's computer, encrypted. The project has no access, no copy and no recovery.
- **Usage heartbeat:** the project receives a pseudonymous payload. It is the only project-side processing.

## Heartbeat assessment

| Question | Answer |
|---|---|
| Purpose | Know how many installs and households are active without a user database |
| Legal basis | Legitimate interest in aggregate product usage; no profiling; opt-out available |
| Data | `schema`, random `installId`, `version`, `install`, `firstRun` |
| Not collected | IP, OS, locale, timezone, workspace, profile, household, accounts, transactions, amounts, names, free text |
| Storage | HMAC of the install ID per day; rows older than 400 days deleted |
| Recipients | Project collector on Cloudflare; no sale or sharing |
| Rights | Object, turn off, reset; see the privacy-rights page |
| Special categories | None |

## High-risk register

| Area | Risk | Current mitigation | Revisit |
|---|---|---|---|
| Bank scraping | May breach bank terms or lock an account | Copy says "use your own accounts, locally, not as a service"; no open-banking claim | With counsel |
| Liability limits | May not be enforceable against consumers | Mandatory consumer rights expressly preserved | With counsel |
| Cross-border transfers | Providers process outside Israel | Provider table; user-initiated transfers only | With counsel |
| AML/sanctions | Penny could be mistaken for a financial institution | Explicit "not a financial institution, no funds, no accounts" | With counsel |
| Children | A minor could use the app | Notice says not intended under 16; no collection | Review if a family feature ships |
| Accessibility | IS 5568 obligations could apply | Statement, WCAG 2.2 AA target, known gaps, feedback channel | After the audit |
| Heartbeat | Re-identification or scope creep | Five fields, HMAC, 400 days, no IP, reset | Each schema change |

## Published notice and complaint path

- The notice is `website/privacy.html` (he/en/ru) and the choices page is `website/privacy-rights.html`.
- The Israeli complaint path is the Privacy Protection Authority: <https://www.gov.il/he/departments/the_privacy_protection_authority>.
- Any schema change to the heartbeat requires a new assessment entry, a CHANGELOG line and a policy review.
