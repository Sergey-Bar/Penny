# Russian translation brief

**Status:** full coverage shipped; native review ongoing · **Updated:** 2026-12-17 · **Owner:** maintainer

Every English page has a Russian twin: **168/168 root pages** and **205/205 site pages**, including the small in-browser demo page. `check:ru` enforces 100% and `check-docs-parity` enforces full three-way parity.

## What is human and what is machine

- **Human-written:** the 18 trust/legal pages (privacy, cookies, terms, legal status, risk, security, accessibility, privacy rights, subprocessors, licenses, about, contact, status, pricing, verify, what's new, roadmap, trust center).
- **Machine-translated with a visible note:** every product page — home, features, install, the knowledge center, the calculator catalogue and all 36 calculator pages, FAQ, help, offers, comparisons, guides, learning and feature pages — plus the demo page. Each carries «Автоматический перевод. Полная версия на английском» under the main content.
- **Cache:** `scripts/site/content/ru-translations.json` holds every translated segment. `npm run site:build` replays the cache, so a build never needs the network. `npm run translate:ru` fills missing segments.

## Native review batches

1. **Claims-sensitive:** `feature-privacy-security`, `feature-bank-sync`, `feature-ai-mcp`, `docs-privacy-and-security`, `docs-bank-sync`, `docs-backup-restore-export`.
2. **Money mechanics:** `docs-budgets`, `docs-forecast-and-insights`, `docs-how-numbers-are-calculated`, `docs-pension-and-savings`, `docs-investments-and-markets`, tax and pension guides.
3. **Calculators:** the catalogue and 36 `calculators/<slug>.html` pages. Check results, units, and the "estimate, not advice" wording.
4. **Learning:** `learn-*` articles. Keep the checked date and source lines.
5. **Offers and comparisons:** affiliate disclosure, checked date, "verify with the provider".

## Terminology

Use `docs/i18n/glossary.md`. Keep the official Hebrew term in parentheses on first use (for example, «сберегательный фонд (קופת גמל)»). Keep product names, `Penny`, `Docker`, `Ollama`, `Telegram`, `MCP`, `SLSA`, `SBOM`, command names and numbers unchanged. Do not strengthen a claim: "estimate" is «оценка», never a promise.

## Rules

- Keep the page contract: one H1, lead, update date, version, trust footer, canonical/hreflang `he`/`en`/`ru`/`x-default`, JSON-LD and sitemap entry.
- Do not re-translate the human-written trust/legal pages.
- A machine page keeps its automatic-translation note until a native review removes it.
- Every new English page needs a Russian twin; `check:ru` and `check-docs-parity` fail on any gap.

## Mechanics

- Root pages: `ru/<slug>.html`; calculators: `ru/calculators/<slug>.html`; demo: `ru/demo/index.html`.
- `translate-ru.mjs` mirrors the English tree, translates text and UI attributes, and updates hreflang/sitemap.
- After a batch: `npm run check:ru`, `npm run check:links`, `npm run check:seo`, `npm run check:claims`, `npm run check:legal`, `npm run e2e:site`.
