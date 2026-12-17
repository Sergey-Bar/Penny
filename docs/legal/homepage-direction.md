# Homepage direction

**Status:** locked for this release · **Updated:** 2026-12-16 · **Owner:** maintainer

## Direction

Keep the existing quiet, evidence-first system. The homepage stays a financial map with a live product-like board, not a generic SaaS landing page. The changes below are additive and reversible.

- **Keep:** the light/dark token system, the financial-map hero, the "Penny in numbers" proof row, the sample vault, the comparisons and the start section.
- **Add:** one compact trust band under the proof row with four verifiable claims and links to the trust center, security and privacy. It is the only new visual element.
- **Do not add:** stock photography, testimonials, invented customer logos, a second hero, a newsletter gate, or a different colour language. Penny has no customer logos or testimonials it can verify.
- **Language:** Hebrew stays the default at the root, English at `/en/`, with the same structure. The band is localized; the Russian trust pages link to it but the home is he/en for now.

## Why this direction

The credibility problem is not a lack of decoration; it is a lack of verifiable claims. A short band that links to the policies gives a visitor a next step without implying a licence, an audit or a customer count the project does not have.

## Evidence

- Hebrew: `website/index.html` `.trust-note` under `.proof`.
- English: `website/en/index.html` `.trust-note`.
- Styles: `website/poc-home.css` `.trust-note` rules.
- The claims match `docs/legal/claims.md`; the links resolve in `npm run check:links`.
