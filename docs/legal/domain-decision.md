# Custom domain decision

**Status:** decided — keep the GitHub Pages URL until a domain is bought · **Updated:** 2026-12-16 · **Owner:** maintainer

## Decision

Penny stays on `https://sergey-bar.github.io/Penny/` for now. No custom domain is owned, so the site does not claim one and does not publish placeholder URLs. This is a decision, not an oversight.

## Why

- No domain is registered for the project, and inventing one would break canonicals, hreflang, the sitemap, `security.txt` and every download link.
- GitHub Pages provides HTTPS for the project URL without extra DNS, certificates or renewal work.
- The trust pages need stable URLs more than a brand domain; a wrong canonical is worse than a long one.

## Before a custom domain can ship

1. Buy the domain and enable HTTPS at the registrar/host. Do not publish DNS before the certificate is live.
2. Change the origin in one place per surface:
   - `scripts/site/build-trust.mjs` (`ORIGIN`, `REPO` for links that stay on GitHub).
   - `scripts/site/build-calculators.mjs` (`SITE`).
   - `scripts/site/build-pages.mjs` (canonical/OG/sitemap base).
   - `scripts/site/build-offers.py` (offer links and canonical).
   - `scripts/qa/check-seo.mjs`, `check-legal.mjs`, `check-links.mjs`, `check-site-weight.mjs` (`ORIGIN`).
3. Add the `CNAME` file under `website/` and configure the host.
4. Regenerate, then verify: canonicals, hreflang and x-default, `sitemap.xml`, `robots.txt`, `security.txt` (`Canonical` and `Policy`), OG/Twitter URLs, JSON-LD `url`, all internal links.
5. Keep a permanent redirect from the old GitHub Pages URL if the host supports it; update the README and release notes.
6. Re-run `check:release` and the docs workflow.

## What must not happen

- Do not hardcode a versioned release URL or a fabricated domain.
- Do not add a custom-domain claim to the trust center before the domain resolves with a valid certificate.
- Do not split the origin between pages; one origin per build.

## Related

- `scripts/site/build-trust.mjs` generates the trust pages and `security.txt`.
- `scripts/qa/check-links.mjs` verifies same-origin canonical and hreflang URLs resolve to real files.
