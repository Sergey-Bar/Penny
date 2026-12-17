# Claims policy

**Status:** internal decision record · **Updated:** 2026-12-16 · **Owner:** maintainer
**Scope:** every page under `website/`, the app UI, the README and the store copy. The automated gate is `npm run check:claims` (`scripts/qa/check-claims.mjs`).

This file is not legal advice. It is the list of wording the project may use, must qualify, and must not use. When in doubt, use the weaker sentence and link to the source.

## Approved wording

- "Self-hosted, local-first software."
- "Not a licensed financial service."
- "Estimates, not advice."
- "Designed to keep data on your computer."
- "No analytics, no ads, no sale of personal information on this site."
- "Some optional connectors are provided by licensed third parties under their terms."
- "Pseudonymous install ID" for the usage heartbeat.
- "Encrypted at rest; TLS in transit" for the app.
- "Partially conforms" for accessibility until the audit is complete.

## Forbidden or requiring qualification

| Wording | Status | Use instead |
|---|---|---|
| "Licensed", "regulated", "approved", "certified" about Penny | Forbidden | "Not a licensed financial service" |
| "GDPR compliant", "ISO 27001", "SOC 2" | Forbidden | "Designed with privacy in mind"; link to the policies |
| "Bank-grade", "military-grade", "secure" without scope | Forbidden | Name the control: "encrypted at rest" |
| "Guaranteed", "risk-free", "100% accurate", "always", "never fails" | Forbidden about Penny's output | "Estimate", "may be wrong", "check the official source" |
| "We keep your money safe", "we protect your funds", "your money is insured" | Forbidden | "The data stays on your computer" |
| "Anonymous" | Forbidden for the install ID | "Pseudonymous install ID" |
| "End-to-end encrypted" | Forbidden | "Encrypted at rest; TLS in transit" |
| "Open banking provider" about Penny | Forbidden | "Penny is not an open-banking provider" |
| "We never collect any data" | Forbidden | "No analytics on the site; one optional pseudonymous heartbeat" |
| "Financial advisor", "portfolio manager", "recommendation", "suitable for you" | Forbidden about Penny | "General information", "estimates" |

## Required placements

- Every page footer: self-hosted software, not a licensed financial service, no financial/tax/pension advice, estimates only, with links to the trust pages.
- Calculator result: "Estimate only; figures are valid for the stated year; verify with the official source."
- Forecasts and insights: "Based on your data and assumptions; not advice."
- Pension, tax and investment pages: "General information; consult a licensed professional."
- AI page and panel: "Optional; cloud AI sends selected text to the provider; outputs may be wrong."
- Download and install: "The installer is not code-signed; verify the SHA-256 before running."
- Bank sync: "Scraping may breach your bank's terms; use only your own accounts, locally, not as a service."
- Offers: "Affiliate link; we may be compensated; ranking is not affected."
- Comparisons: "Facts checked on {date}; prices and terms change; verify with the provider."

## Exceptions

A sentence may use a forbidden phrase only with a visible qualification in the same sentence, or with a justified page marker:

```html
<!-- claim-ok: explaining what Penny is not -->
```

The gate allows negation in the same sentence ("not a licensed financial service", "we never sell", "אינו", "לא", "не", "без"). Do not use the marker to keep a marketing claim; fix the copy.
