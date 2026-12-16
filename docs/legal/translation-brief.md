# Russian translation brief

**Status:** ready for a human translator · **Updated:** 2026-12-16 · **Owner:** maintainer

The Russian trust/legal set is complete (18 pages, human-written) and ten product/docs/calculator landing pages are translated. The remaining 140 root pages are the blocker for full three-way parity. This brief makes that work actionable; it does not replace a native review.

## Scope

- **Done:** `trust`, `privacy`, `cookies`, `terms`, `disclaimer`, `risk`, `security`, `accessibility`, `privacy-rights`, `subprocessors`, `licenses`, `about`, `contact`, `status`, `pricing`, `verify`, `whats-new`, `roadmap`.
- **Done (concise):** `index`, `features`, `install`, `docs`, `calculators`, `faq`, `help`, `benefits`, `compare`, `guides`. These link to the full English page.
- **Remaining:** 140 root pages, mainly `feature-*` (16), `guide-*` (17), `docs-*` (30+), `compare-*` (8), `learn-*` (24), offer topics (9), and the 36 `calculators/<slug>.html` pages.

`npm run check:ru` reports the current coverage and fails if it drops below the committed floor (17%).

## Batches

1. **Trust-adjacent** — `feature-privacy-security`, `feature-bank-sync`, `feature-ai-mcp`, `docs-privacy-and-security`, `docs-bank-sync`, `docs-backup-restore-export`. These carry claims and need the closest review.
2. **Money mechanics** — `docs-budgets`, `docs-forecast-and-insights`, `docs-how-numbers-are-calculated`, `docs-pension-and-savings`, `docs-investments-and-markets`, the tax and pension guides.
3. **Calculators** — the catalogue and 36 calculator pages. Keep the `calculators/<slug>.html` depth and the same canonical/hreflang pattern.
4. **Learning** — `learn-*` articles. Keep the checked date and source lines.
5. **Offers and comparisons** — affiliate disclosure, checked date, "verify with the provider".

## Terminology

Use `docs/i18n/glossary.md`. Keep the official Hebrew term in parentheses on first use (for example, «сберегательный фонд (קופת גמל)»). Do not translate product names, `Penny`, `Docker`, `Ollama`, `Telegram`, `MCP`, `SLSA`, `SBOM`, or command names in `<code>`.

## Rules

- No machine-only publish. A native speaker reviews each batch, especially pension, tax, mortgage and investment pages.
- Keep the page contract: one H1, lead, update date, version, trust footer, canonical/hreflang `he`/`en`/`ru`/`x-default`, JSON-LD, sitemap entry.
- Do not translate the legal pages again; they are already human-written.
- Do not strengthen a claim. If the English says "estimate", the Russian says «оценка», not a promise.
- Links from Russian pages to untranslated pages go to `../en/...` with a short «полная версия на английском» note.

## Mechanics

- Create `ru/<slug>.html` for root pages, `ru/calculators/<slug>.html` for calculator pages.
- Add the `ru` alternate to the Hebrew and English twins and to `sitemap.xml`; `build-ru.mjs` shows the exact pattern.
- Raise `PENNY_RU_MIN` in `check-ru-coverage.mjs` or the environment only after the batch is merged.
- Run `npm run check:links`, `npm run check:seo`, `npm run check:claims`, `npm run check:legal`, `npm run e2e:site`.

## Why this is blocked

The remaining work needs a Russian translator and a native reviewer; publishing machine output would violate the plan's accuracy and financial-terminology rules. The custom domain needs the owner's registrar and payment access. Both are external resources, not code changes.
