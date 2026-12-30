<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Release contract (mandatory for every AI)

- A version is not releasable until `npm run check:release` passes. Every `package.json` bump needs a matching `## [x.y.z] - YYYY-MM-DD` entry in `CHANGELOG.md`; the release notes are generated from that section, not a second file.
- The thin installer has ONE canonical location: the fixed, **non-latest** GitHub release `installer-v1` at `https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1` (defined once in `scripts/release/assets.mjs`). It contains exactly `Penny-Installer-win32-x64.exe`, `Penny-Installer-linux-x64.deb`, `Penny-Installer-linux-x64.tar.gz`, `SHA256SUMS.txt`, `SHA256SUMS.txt.sig` and the SBOM. README, every website locale and docs link only that page; never add a direct `releases/latest/download/Penny-Installer-*`/`releases/download/...` installer or checksum link, a versioned `releases/download/v...` URL, a hardcoded `download-ver`/`softwareVersion`, or a macOS/arm64 installer option. Download markup uses `data-download-file` only for platform highlighting and `data-release-version` for the snapshot version; `site.js` never constructs asset URLs.
- Normal application releases (`release.yml`) publish only the five updatable components, `update-manifest.json`, signatures, checksums and SBOM; they never build, package, upload or attest the thin installer. The installer is built once from a signed GA tag on main by the manual, protected-environment `installer-release.yml` workflow (refuses when `installer-v1` exists, publishes with `--latest=false`, verifies the application release remains `latest`).
- Installer download counts (README generated blocks, website badge, `docs/metrics`) sum GitHub `download_count` on the three `installer-v1` assets only and are labeled "installer downloads (not installs)". Historical per-release installer downloads are internal archive figures only. Refresh with `scripts/metrics/release-downloads.mjs --readme --write --history ...` or the metrics workflow; never hand-edit the count.
- `ROADMAP.md`, `sonar-project.properties` and `package-lock.json` must match `package.json`; `check:release` enforces them.
- The application release workflow runs `check:release` in the gate, derives the GitHub release body from `CHANGELOG.md`, and publishes the application release. Do not hand-edit release notes or download URLs.
- If a release or download detail is missed, fix the automation, not just the generated HTML.

## Website content contract

- `scripts/site/content/*.mjs` is the only place website copy is edited. The pages under `website/` are generated; never hand-edit a built page, a bundle, `sitemap.xml` or `assets/docs-index.json`.
- After any content change run `npm run site:build` and keep the generated `website/**` output in the same change. CI fails when a rebuild produces a diff. `site:build` ends with `scripts/site/canonicalize-downloads.mjs`, which rewrites any direct installer asset URL to the canonical `installer-v1` page; never reintroduce direct installer URLs in base HTML or content.
- Every page exists in both languages in one change: Hebrew at the site root and English under `website/en/`, with the same file name. `npm run check:docs-parity` is the guard.
- Deep docs live in `assets/site-docs.css` and `scripts/site/content/docs-*.mjs`. Each page keeps the reference shape: definition and scope, how it works, rules or a formula, a worked example, edge cases, sources, and a checked date/version line.
- Feature pages get their mechanics, rules/edge cases, worked example and extra questions from `scripts/site/content/feature-depth.mjs`; the nine original guides get a troubleshooting note and a next step from `guide-depth.mjs`. Both are merged by the builder, so edit the depth file rather than duplicating in `features-*.mjs` or `guides.mjs`.
- The calculators tab comes from `scripts/site/content/calculators.mjs`; the formulas shared by the build and the browser live in `website/assets/calc-core.js`, and the index/search/forms in `website/assets/site-calculators.js`. Every calculator is live on the site and has one canonical `calculators/<slug>.html` page in both languages, built by `npm run site:calculators`; the old flat `calculator-<id>.html` files are noindex redirects only. Keep the catalogue titles, slugs, fields, results, the question and the deep docs links in sync.
- The learning articles are generated from `src/content/learn.ts` into `scripts/site/content/learn-articles.json` with `node scripts/site/export-learn.mjs`; edit the TS source, regenerate, then run `npm run site:build`. The knowledge center exposes them as article pages and a `learn` tab.
- The knowledge center is the only documentation tab: `מרכז מידע / Knowledge center`. It contains the product explainer, guides, reference, answers, learning and glossary. There is no separate FAQ tab; `faq.html` remains as a direct shortcut and must stay linked from the footer and knowledge center.
- Facts come from `docs/`, the source, or a verified external URL. Do not invent numbers, URLs or behavior; cite the internal path and mark yearly figures with their year. Never strengthen a claim beyond its source (beta sync, unsigned installer, terms, affiliate disclosure, "not financial advice").
- UI labels in steps use the real strings from `src/i18n/messages/he.json` and `en.json`; financial terms follow `docs/i18n/glossary.md`.
- `tests/site-docs.test.ts` pins the docs schema, slugs, he/en pages, search index and internal links.
- SEO is part of the page contract: keep canonical/hreflang, a unique title and description, JSON-LD (WebSite/SoftwareApplication on home, BreadcrumbList on every content page, FAQPage, HowTo for guides, TechArticle for reference, Article for learning, WebApplication for calculators, DefinedTermSet for the glossary), and the sitemap entry. The homepage GitHub numbers are live-only; the static contributor count must equal the rendered list snapshot. `npm run check:seo` enforces unique metadata, canonical/hreflang, parseable JSON-LD and a sitemap entry with `lastmod` for every indexable page.

## Benefits contract

- `data/benefits.json` is the single source of truth for offer ids, partners, values, links, eligibility, dates, translations and disclosures. Never hardcode those in a component or in the website builder.
- Matching is pure and local (`src/lib/benefits.ts`): no AI, no network, no household data to partners. Keep the ₪100 threshold, the 90-day stale rule, the "never infer new customer" rule and the one-primary-offer-per-opportunity rule.
- Affiliate disclosure is required. `compensation` is display-only and must never affect inclusion, filtering or order.
- When an offer changes: update the catalogue, run `python scripts/site/build-offers.py website`, review the generated diff, and run the benefits tests in `docs/BENEFITS.md`.
- The general catalogue stays available when personalized matching is off in Settings.
