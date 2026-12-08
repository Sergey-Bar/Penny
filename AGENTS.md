<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Release contract (mandatory for every AI)

- A version is not releasable until `npm run check:release` passes. Every `package.json` bump needs a matching `## [x.y.z] - YYYY-MM-DD` entry in `CHANGELOG.md`; the release notes are generated from that section, not a second file.
- Website download links must stay stable: use `data-download-file` plus `https://github.com/Sergey-Bar/Penny/releases/latest`, never a versioned `releases/download/v...` URL or a hardcoded `download-ver`/`softwareVersion`. `site.js` resolves the latest asset names at runtime.
- `ROADMAP.md`, `sonar-project.properties` and `package-lock.json` must match `package.json`; `check:release` enforces them.
- The release workflow runs `check:release` in the gate, derives the GitHub release body from `CHANGELOG.md`, and is the only publisher. Do not hand-edit release notes or download URLs.
- If a release or download detail is missed, fix the automation, not just the generated HTML.

## Benefits contract

- `data/benefits.json` is the single source of truth for offer ids, partners, values, links, eligibility, dates, translations and disclosures. Never hardcode those in a component or in the website builder.
- Matching is pure and local (`src/lib/benefits.ts`): no AI, no network, no household data to partners. Keep the ₪100 threshold, the 90-day stale rule, the "never infer new customer" rule and the one-primary-offer-per-opportunity rule.
- Affiliate disclosure is required. `compensation` is display-only and must never affect inclusion, filtering or order.
- When an offer changes: update the catalogue, run `python scripts/site/build-offers.py website`, review the generated diff, and run the benefits tests in `docs/BENEFITS.md`.
- The general catalogue stays available when personalized matching is off in Settings.
