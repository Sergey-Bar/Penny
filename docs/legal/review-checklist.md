# Legal and trust review checklist

**Status:** internal · **Updated:** 2026-12-16 · **Owner:** maintainer
Run this before a release that changes a legal, privacy, security or trust page.

## Source and facts

- [ ] Every number, version, retention period, field name and provider name matches the source or `CHANGELOG.md`.
- [ ] The heartbeat field list is exactly `schema`, `installId`, `version`, `install`, `firstRun`.
- [ ] The site says "no account with us", not "no user account".
- [ ] Website cookies (none) and app cookies (`penny_session`, `NEXT_LOCALE`, privacy mode) are separate.
- [ ] Any date shown is real and in `YYYY-MM-DD`.
- [ ] No claim says or implies a financial licence, regulatory supervision, certification, audit or insurance.

## Pages

- [ ] Hebrew, English and Russian versions exist for every trust page and have the same sections.
- [ ] Every trust page has one H1, a lead, "in short", a table of contents, a visible update date and a version.
- [ ] Every trust page links the trust center, related pages and a feedback channel.
- [ ] The footer trust cluster is present on every page (home, features, docs, calculators, guides, legal).
- [ ] Legal pages are indexable, self-canonical and in the sitemap with a lastmod.
- [ ] `security.txt` is valid, has an expiry, a contact and a policy URL.
- [ ] What's New shows the latest version from `package.json`; the roadmap says "not a commitment".

## Claims and disclaimers

- [ ] `npm run check:claims` passes with no unqualified high-risk phrase.
- [ ] Financial, tax, pension and investment pages say "general information; consult a licensed professional".
- [ ] AI copy says "optional; selected text leaves the computer to the provider; outputs may be wrong".
- [ ] Downloads say "not code-signed; verify the SHA-256".
- [ ] Offers say "affiliate link; ranking is not affected".
- [ ] Comparisons carry a checked date and a "verify with the provider" note.

## Gates

- [ ] `node scripts/site/build-trust.mjs` regenerates the same output (no drift).
- [ ] `npm run check:seo` passes.
- [ ] `npm run check:docs-parity` passes.
- [ ] `npm run check:claims` passes.
- [ ] `npm run check:legal` passes.
- [ ] `npm run check:links` resolves every local link and fragment.
- [ ] `npm run check:site-weight` keeps the trust pages under 200 KB and the bundle under its ceiling.
- [ ] `npm run check:ru` reports the trust set complete and the product coverage percentage.
- [ ] `npm run check:changelog` confirms the latest version in the canonical, Hebrew and Russian notes.
- [ ] `npm run e2e:site` passes (axe, phone overflow, language links, Pip panel).
- [ ] `npm run check:encoding` passes.
- [ ] `npm run site:build` then `git diff --exit-code -- website` is clean in CI.

## Honesty

- [ ] Nothing says "lawyer-reviewed", "certified", "compliant" or "guaranteed".
- [ ] Known gaps (charts, wide tables, Russian translation of product pages) are stated, not hidden.
- [ ] The trust center's evidence table is current.
