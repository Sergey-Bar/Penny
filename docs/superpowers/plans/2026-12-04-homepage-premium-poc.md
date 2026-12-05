# Homepage Premium POC Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `website/poc-home.html`, a standalone copy of today's Hebrew homepage with every piece of content and behaviour kept, in the "light premium" (direction C) visual system with one authored animation per chapter.

**Architecture:** A parity checker (pure functions over happy-dom, tested in Vitest) is built first and gates every later task: the POC must contain every heading, link, id, dialog, `data-*` hook and sentence of `index.html`. The page reuses today's markup hooks so the existing ES modules keep working, but loads only its own stylesheet `poc-home.css` and a small `poc-home.js` for new motion. Work proceeds chapter by chapter, each verified by the parity checker and a Playwright screenshot pass.

**Tech Stack:** Static HTML, CSS (no preprocessor), ES modules; Vitest + happy-dom for the checker; Playwright for screenshots; Python `http.server` or any static server on 127.0.0.1 for local preview.

**Spec:** `docs/superpowers/specs/2026-12-04-homepage-premium-poc-design.md`

## Global Constraints

- Hebrew, `lang="he" dir="rtl"`; copy is used verbatim from `website/index.html`, no rewrites, no new claims.
- Source of truth for content is the whole of today's `website/index.html`, not the spec's list.
- No new dependencies, no build step. Only Rubik from `website/assets/fonts/`.
- `poc-home.html` does **not** load `styles.css`. It loads `poc-home.css` only.
- Brand `#1440e6` light / `#7fa0ff` dark; canvas `#f7f6f3` light / `#0c0b0e` dark; ink `#0e0d12`, secondary `#57555f`; body text contrast ≥ 4.5:1.
- Chapter surfaces: 1 paper + blue glow, 2 white, 3 paper, 4 ink-dark stage, 5 brand-blue panel.
- Easing `cubic-bezier(.16,1,.3,1)`; durations 400-1400ms; hide-then-reveal only inside a chapter's one authored moment, starts at ≥30% in view, finishes ≤1.5s, never on headings or body copy.
- `reveal.js` hooks stay in markup; `.reveal-ready [data-reveal]` hiding is neutralised in `poc-home.css`.
- All motion stops under `prefers-reduced-motion: reduce` and under `html.motion-off`.
- Demo money is labelled "נתוני הדגמה". No fake live activity, no invented counts, no emoji, one icon family (existing 24px stroke SVGs).
- Pip stays, quieter: smaller, muted, no idle attention motion, never overlaps content.
- Page has `<meta name="robots" content="noindex">` and is not linked from any other page.
- `npm run check:encoding` and `npm run check:anonymity` pass.

## Review Focus

1. **JS disabled**: every chapter still shows its content (map fallback cards, all tab panels' text reachable, no element stuck at opacity 0). Pinned in Task 2 (`no-js render shows every heading`).
2. **Live GitHub stats unreachable** (offline, rate-limited): hero facts keep their static numbers, no empty pills, no layout jump. Pinned in Task 3.
3. **Dark theme and the accessibility panel's contrast modes**: nothing white-on-white or invisible after switching. Pinned in Task 8 screenshot matrix.
4. **375px phone**: no horizontal scroll, hero map and chips usable, dialogs fit. Pinned in Task 8 (`no page wider than viewport`).
5. **Reduced motion / motion-off**: every element in its final visible state, no paused half-drawn charts. Pinned in Task 8 (`reduced motion leaves nothing hidden`).

---

## File Structure

| File | Responsibility |
|---|---|
| `scripts/lib/page-parity.mjs` | Pure functions: extract structure and sentences from an HTML string, diff two pages |
| `tests/page-parity.test.ts` | Vitest unit tests for the parity functions |
| `scripts/check-poc-home.mjs` | CLI: runs parity of `website/index.html` vs `website/poc-home.html`, exits 1 with the missing list |
| `website/poc-home.html` | The POC page: all markup, same ids and `data-*` hooks as `index.html` |
| `website/poc-home.css` | Tokens, chrome (nav, menus, dialogs, footer, injected UI, Pip), then one block per chapter |
| `website/poc-home.js` | New motion only: hero landing + coins, count-up, scroll-timed sequences, logo wall |
| `e2e/poc-home.spec.ts` | Playwright: screenshot matrix and the Review Focus checks, against a static server |
| `package.json` | Add script `"check:poc-home": "node scripts/check-poc-home.mjs"` |

Deleted at the end: `website/poc-a.html`, `website/poc-c.html`, `website/poc-map.html`.

---

### Task 1: Parity checker

**Files:**
- Create: `scripts/lib/page-parity.mjs`, `scripts/check-poc-home.mjs`
- Test: `tests/page-parity.test.ts`
- Modify: `package.json` (scripts)

**Interfaces:**
- Produces:
  - `extractStructure(html: string): { headings: string[]; hrefs: string[]; ids: string[]; dialogs: string[]; dataHooks: string[] }`. Headings are normalised text of `h1`-`h4`; `dataHooks` are `"attr=value"` strings for every `data-*` attribute (value-less ones as `"attr"`); `dialogs` are ids of `<dialog>`.
  - `extractSentences(html: string): string[]`. Visible text of `<body>` (excluding `<script>`, `<style>`, `<template>`) plus every `aria-label`, `alt`, `title` value; whitespace collapsed; split on `.`, `!`, `?`, `·`, `|` and line breaks; trimmed; deduplicated; drops items under 2 characters.
  - `diffParity(base: string, candidate: string): { missing: { kind: string; value: string }[] }`. For each structure list and for sentences, values in base not found in candidate. A sentence counts as found if it occurs as a substring of the candidate's normalised full text.
  - CLI `node scripts/check-poc-home.mjs` prints `OK` and exits 0, or prints one `kind: value` line per missing item and exits 1.

- [ ] **Step 1: Write the failing tests** in `tests/page-parity.test.ts`:
  - `extracts headings, ids, hrefs, dialogs and data hooks`: input `<h2 id="a">כותרת</h2><a href="x.html">ק</a><dialog id="d"></dialog><div data-hub data-variant="hero"></div>` → headings `["כותרת"]`, ids include `"a"` and `"d"`, hrefs `["x.html"]`, dialogs `["d"]`, dataHooks include `"data-hub"` and `"data-variant=hero"`.
  - `sentences include aria-label and alt, skip scripts`: input `<p>שלום עולם. עוד משפט</p><img alt="תמונה"><button aria-label="סגירה"></button><script>var x="לא"</script>` → contains `"שלום עולם"`, `"עוד משפט"`, `"תמונה"`, `"סגירה"`; does not contain `'var x="לא"'`.
  - `diff reports what the candidate lost`: base `<h2>א</h2><p>משפט אחד. משפט שניים</p>`, candidate `<h2>א</h2><p>משפט אחד</p>` → `missing` equals `[{ kind: "sentence", value: "משפט שניים" }]`.
  - `restyled markup with same text passes`: base `<section><h2>א</h2><p>טקסט</p></section>`, candidate `<div class="x"><h2 class="big">א</h2><span>טקסט</span></div>` → `missing` is `[]`.
- [ ] **Step 2: Run** `npx vitest run tests/page-parity.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the three functions in `scripts/lib/page-parity.mjs` using `happy-dom`'s `Window` (`new Window().document.write(html)` or `DOMParser`), and the CLI reading both files from `website/`. Add the `check:poc-home` npm script.
- [ ] **Step 4: Run** `npx vitest run tests/page-parity.test.ts`. Expected: 4 passed.
- [ ] **Step 5: Run** `node scripts/check-poc-home.mjs`. Expected: exits 1 with a "file not found: website/poc-home.html" message (the POC does not exist yet). Make the CLI print that message instead of a stack trace.
- [ ] **Step 6: Commit** `feat(website): parity checker for the homepage POC`.

---

### Task 2: Page shell, tokens and global chrome

**Files:**
- Create: `website/poc-home.html`, `website/poc-home.css`, `website/poc-home.js` (empty module with a header comment), `e2e/poc-home.spec.ts`

**Interfaces:**
- Consumes: Task 1 CLI.
- Produces:
  - In `poc-home.css`, custom properties on `:root` with `light-dark()` pairs: `--canvas`, `--surface`, `--ink`, `--ink-2`, `--ink-3`, `--line`, `--brand`, `--brand-press`, `--brand-ink`, `--brand-soft`, `--ok`, `--warn`, `--alert`, `--ease`, `--r-card` (24px), `--r-pill` (999px), `--shadow-1`, `--shadow-2`, `--wrap` (`min(1200px, 100% - 48px)`).
  - Chapter wrappers in markup: `<div class="chapter ch-1">` … `ch-5`, each containing its sections in spec order.
  - `e2e/poc-home.spec.ts` with a `test.use({ baseURL })` pointing at a static server started in `test.beforeAll` (Node `http.createServer` serving `website/` on a free port), so it does not depend on the Next app's `webServer`.

- [ ] **Step 1:** Copy `<head>` of `index.html` into `poc-home.html` verbatim, then: replace the `styles.css` link with `poc-home.css`, add `noindex`, change the canonical to stay pointing at the real homepage. Keep `lang.js`, the pre-paint theme script and every `<script type="module">` tag at the end of body exactly as in `index.html`, plus `poc-home.js`.
- [ ] **Step 2:** Copy the skip link, header/nav/mega menus/mobile menu, the four dialogs and the footer verbatim. Paste every section of `<main>` verbatim, regrouped into `.chapter` wrappers in the spec's order (hero + map, proof strip, vault, scroll cue retargeted to the first section of chapter 2; then chapters 2-5).
- [ ] **Step 3: Run** `npm run check:poc-home`. Expected: `OK` (content is all there, unstyled).
- [ ] **Step 4:** Write `poc-home.css` base: font faces (copy the 4 `@font-face` rules from `styles.css`), tokens above, reset, type scale (display `clamp(44px, 6.4vw, 88px)` 700 -0.04em; h2 `clamp(34px, 4vw, 56px)` 700; body 17-19px), tabular numerals, themed `::selection`, focus ring, scrollbar, `.sr` and `.skip` utilities, `.reveal-ready [data-reveal], .reveal-ready [data-reveal-item] { opacity: 1; translate: none }`, chapter surfaces, and full styling of nav, mega menu, pref menus, mobile menu, dialogs and footer.
- [ ] **Step 5: Write test** `no-js render shows every heading` in `e2e/poc-home.spec.ts`: with `javaScriptEnabled: false`, every `h2` in `main` is visible (`toBeVisible`) and has computed opacity `1`.
- [ ] **Step 6: Run** `npx playwright test e2e/poc-home.spec.ts`. Expected: PASS.
- [ ] **Step 7: Commit** `feat(website): homepage POC shell, tokens and chrome`.

---

### Task 3: Chapter 1, the promise (hero + map, proof strip, vault)

**Files:**
- Modify: `website/poc-home.html` (chapter 1 markup classes only), `website/poc-home.css`, `website/poc-home.js`
- Test: `e2e/poc-home.spec.ts`

**Interfaces:**
- Consumes: tokens from Task 2; `assets/hub-map.js` renders into `[data-hub] .hub-scene` and adds `.ready` on `.hub` and `.is-enhanced` on `.hero-board`; `assets/hub-live.js` cycles centre metrics; `gh-stats.js` fills `[data-gh]`.
- Produces in `poc-home.js`: `initHeroLanding(hub: HTMLElement): void` (numbers islands/links via `--n`, adds coins along every `path.link` towards the board centre, inserted after `.links` so islands draw above them), `countUp(el: HTMLElement, durationMs = 1400): void`, `prefersCalm(): boolean` (true under reduced motion or `html.motion-off`). Later tasks import `prefersCalm`.

- [ ] **Step 1:** Hero layout: centred copy (H1, lead, CTAs, facts row as one quiet pill), the map directly below at up to `min(1440px, 100vw - 24px)` wide on a paper canvas with a single radial brand glow. Port the map's styles from `styles.css` (the `.hub`, `.hub-*`, `.chip`, `.home .hero-board …` and `.board-fallback` rules, lines ~268-380, 795-880, 1105-1205, 1380-1452, 1565-1578) into `poc-home.css` under `.ch-1`, rewritten to the new tokens; map accent `--brand`.
- [ ] **Step 2:** Hero motion in `poc-home.js` (skip entirely when `prefersCalm()`): headline lines rise 900ms staggered 80ms; board settles from `rotateX(28deg) translateY(60px) scale(.88)` + blur over 1600ms; islands land `translateY(-70px)` → 0 with delay `500ms + n*90ms`; coins start 1.8s; facts count up once; pointer tilt ≤ 4° on `(hover: hover)` only.
- [ ] **Step 3:** Proof strip as a quiet row of 5 figures under the map (big tabular number, small label); sample vault restyled as one large card with the tabs as a segmented control; keep its existing autoplay and progress bar.
- [ ] **Step 4: Write tests:**
  - `hero facts keep static numbers when GitHub fails`: route `https://api.github.com/**` to abort; after load the stars, downloads and contributors elements are visible and their text matches `/^\d[\d,]*$/`.
  - `map is enhanced`: `.hero-board` gets class `is-enhanced` within 3s and `.hub-scene svg` exists.
- [ ] **Step 5: Run** `npx playwright test e2e/poc-home.spec.ts` and `npm run check:poc-home`. Expected: PASS and `OK`.
- [ ] **Step 6: Commit** `feat(website): POC chapter 1, hero map, proof strip and vault`.

---

### Task 4: Chapter 2, how it works (tour, ingest, automation, coverage)

**Files:**
- Modify: `website/poc-home.css`, `website/poc-home.js`
- Test: `e2e/poc-home.spec.ts`

**Interfaces:**
- Consumes: `prefersCalm()` from Task 3; `assets/showcase.js` drives the product tour tabs and the ingest stages, `site.js` opens screenshot preview dialogs (keep their hooks untouched).
- Produces in `poc-home.js`: `inView(el: Element, ratio = 0.3): Promise<void>` (resolves once, IntersectionObserver) used by Tasks 5-7; `initLogoWall(root: HTMLElement): void`.

- [ ] **Step 1:** White surface. Product tour: tabs as a segmented control above a large framed window; tab change slides the screenshot 24px with a 400ms crossfade; a thin progress line shows autoplay and pauses on hover and focus.
- [ ] **Step 2:** Ingest pipeline: three columns joined by a drawn path; authored moment: on `inView`, rows travel source → engine → output and each gets its category chip (existing staged states, retimed to ≤1.5s total).
- [ ] **Step 3:** Automation plates: asymmetric grid (2 wide + 3 regular, as today) restyled; no extra motion.
- [ ] **Step 4:** Coverage: connection methods as three text links with arrows; logos in two rows drifting in opposite directions at ~30s per loop, paused on hover/focus, `initLogoWall` duplicates each row's logos with `aria-hidden="true"` on the copies; under `prefersCalm()` a static wrapped grid. Read-only note kept as a quiet line.
- [ ] **Step 5: Write test** `logo wall copies are hidden from assistive tech`: every duplicated logo `img` inside the wall has an ancestor with `aria-hidden="true"`, and the count of non-hidden logos equals the count in `index.html`'s coverage section.
- [ ] **Step 6: Run** Playwright spec and `npm run check:poc-home`. Expected: PASS and `OK`.
- [ ] **Step 7: Commit** `feat(website): POC chapter 2, tour, ingest, automation, coverage`.

---

### Task 5: Chapter 3, what you get (net worth, plan, Telegram, AI)

**Files:**
- Modify: `website/poc-home.css`, `website/poc-home.js`
- Test: `e2e/poc-home.spec.ts`

**Interfaces:**
- Consumes: `prefersCalm()`, `inView()`; `assets/life-preview.js` (keep hooks).

- [ ] **Step 1:** Paper surface. Net worth and portfolio: chart line draws (stroke-dashoffset) and figures count up once on `inView`; picture links as a text-link row.
- [ ] **Step 2:** Plan cards: three cards with their visual on top; budget bars fill once on `inView`.
- [ ] **Step 3:** Telegram: list on one side, chat mock on the other; authored moment: bubbles appear one by one with a 600ms typing indicator between them, all visible within 1.5s of entering view; final state = today's full chat.
- [ ] **Step 4:** AI: three mode cards; Q&A demo: question types in at ~40 chars/s, answer fades in by line; final state = today's full Q&A.
- [ ] **Step 5: Write test** `chat and Q&A end complete`: scroll `#telegram` and `#ai` into view, wait 2s, every bubble/answer element present in `index.html` is visible with opacity 1.
- [ ] **Step 6: Run** Playwright spec and `npm run check:poc-home`. Expected: PASS and `OK`.
- [ ] **Step 7: Commit** `feat(website): POC chapter 3, net worth, plan, Telegram, AI`.

---

### Task 6: Chapter 4, why trust it (privacy, architecture, compare, contributors)

**Files:**
- Modify: `website/poc-home.css`, `website/poc-home.js`
- Test: `e2e/poc-home.spec.ts`

**Interfaces:**
- Consumes: `prefersCalm()`, `inView()`; `site.js` opens `#tests-dialog`; `gh-stats.js` fills `[data-contributors]`.

- [ ] **Step 1:** Ink-dark stage (whole chapter). Privacy boundary map: authored moment, lines draw from sources to the computer; the outbound line stops at the computer's edge. Three trust items as a hairline-divided list.
- [ ] **Step 2:** Architecture: the seven `h3.tech-h` blocks as a vertical sequence; each step's diagram lights as it passes 30% into view; tests dialog trigger kept.
- [ ] **Step 3:** Compare callout as a full-width light card on the dark stage; contributors as an avatar row with names, live list kept.
- [ ] **Step 4: Write test** `dark stage text contrast`: for every `p` and `li` in `.ch-4`, computed color vs the chapter background has contrast ≥ 4.5 (compute WCAG ratio in the test from `getComputedStyle`).
- [ ] **Step 5: Run** Playwright spec and `npm run check:poc-home`. Expected: PASS and `OK`.
- [ ] **Step 6: Commit** `feat(website): POC chapter 4, privacy, architecture, compare, contributors`.

---

### Task 7: Chapter 5, start; Pip and injected UI

**Files:**
- Modify: `website/poc-home.css`, `website/poc-home.js`
- Test: `e2e/poc-home.spec.ts`

**Interfaces:**
- Consumes: `prefersCalm()`, `inView()`; `site.js` injects the accessibility panel, back-to-top, reading guide and scroll progress; `assets/pip.js` renders Pip.

- [ ] **Step 1:** Brand-blue panel: three steps with a line that draws across them on `inView`; download CTA opens `#download-dialog` (OS detection from `os-lead.js` unchanged).
- [ ] **Step 2:** Style every `site.js`-injected element and its contrast modes with the new tokens (inspect the live DOM after load to get their classes).
- [ ] **Step 3:** Pip, quieter: ~70% of today's size, muted palette, no idle animation until opened, positioned so it never overlaps CTAs or the accessibility button (stack with an 8px gap).
- [ ] **Step 4: Write test** `floating buttons never overlap`: at 1440 and 375, bounding boxes of Pip, the accessibility button and back-to-top do not intersect each other or any `a.btn`/`button` inside `main` in the first viewport.
- [ ] **Step 5: Run** Playwright spec and `npm run check:poc-home`. Expected: PASS and `OK`.
- [ ] **Step 6: Commit** `feat(website): POC chapter 5, Pip and injected UI`.

---

### Task 8: Full verification and cleanup

**Files:**
- Modify: `e2e/poc-home.spec.ts`
- Delete: `website/poc-a.html`, `website/poc-c.html`, `website/poc-map.html`

- [ ] **Step 1: Write tests:**
  - `no page wider than viewport`: at widths 375, 768, 1440, `document.documentElement.scrollWidth <= innerWidth`.
  - `reduced motion leaves nothing hidden`: with `reducedMotion: "reduce"`, after load every element in `main` with text has computed opacity 1 and no running animations (`document.getAnimations().filter(a => a.playState === "running").length === 0`).
  - `screenshot matrix`: full-page screenshots at 375/768/1440 × light/dark saved to `test-results/poc-home/` (artifacts, not baseline assertions).
- [ ] **Step 2: Run** `npx playwright test e2e/poc-home.spec.ts`. Expected: all PASS.
- [ ] **Step 3: Run** `npm run check:poc-home`, `npm run check:encoding`, `npm run check:anonymity`, `npx vitest run tests/page-parity.test.ts`, `npm run lint`. Expected: all clean.
- [ ] **Step 4: Run** `./.claude/skills/impeccable/scripts/impeccable detect --json website/poc-home.html website/poc-home.css`. Expected: `[]`, or every finding fixed.
- [ ] **Step 5:** Lighthouse (Chrome DevTools or `npx lighthouse` if already available locally; do not install) on `index.html` and `poc-home.html` over the static server: POC LCP and CLS no worse than `index.html`. Record both numbers in the commit message.
- [ ] **Step 6:** Trust pass: dispatch a fresh reviewer with the 1440 and 375 screenshots and the question "list anything that looks cheap, unfinished or suspicious for a listed fintech". Fix every item or note why not.
- [ ] **Step 7:** Delete the three superseded POC files.
- [ ] **Step 8: Commit** `feat(website): verify homepage POC and remove superseded POCs`.
