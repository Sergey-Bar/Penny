# Homepage premium POC (direction C, full content): design

Date: 2026-12-04 · Status: draft for approval · Scope: Hebrew homepage only (`website/index.html`)

## Why

Penny should read as a leading fintech brand and stand out from every other Israeli money app the moment someone opens the site. The owner's bar: **it must look like a site a publicly traded company spent a million dollars on, never suspicious or cheap.** People are asked to connect their bank accounts, so every visual choice either earns trust or spends it. The current homepage explains the product well but looks like 16 equal sections with delayed fade-ins. Two earlier POCs (`poc-a.html`, `poc-c.html`) looked more premium but cut most of the explanation. The owner rejected that trade: **nothing the current homepage says or does may be lost.** The job is to keep 100% of the content and behaviour and change how it looks, how it is ordered and how it moves.

## Goals

1. Every section, heading, paragraph, list item, number, link, dialog, interactive demo and script-driven behaviour on today's homepage is present in the POC (checked by script, see Verification).
2. The first screen reads as top-tier fintech: light, confident, one rich brand colour, the financial map as the hero centrepiece.
3. Motion is a signature of the brand: every chapter has one authored animation that explains something, not decoration.
4. Content is visible by default. Headings, body copy, lists and numbers never wait for a scroll trigger.
5. **Institutional trust bar** (the owner's "listed company, $1M" test). Concretely:
   - Restraint over spectacle: motion is smooth, slow-ish and purposeful; nothing bounces, blinks, spins or loops loudly.
   - One icon family (the existing 24px stroke set), one radius scale, one shadow recipe, one type family. No emoji, no clip-art, no mixed styles.
   - Real product, honestly labelled: every screenshot and figure is from the app's demo data and marked "נתוני הדגמה" where it shows money.
   - Every claim is one the site already makes, phrased plainly; no hype words, no countdowns, no "limited", no fake activity.
   - Complete corporate furniture: full footer, legal links, security policy link, privacy, terms, open-source licence, version, contact route.
   - Pixel discipline: aligned baselines, consistent spacing scale, crisp logos at 1x/2x, no layout shift, no broken states in either theme.

## Non-goals

- English page (`website/en/`), feature pages, compare pages, guides. They keep the current look.
- Replacing `index.html`. The POC lives beside it until approved.
- Rewriting copy. Existing Hebrew text is used verbatim.
- New dependencies, frameworks or build steps. Plain HTML, CSS and ES modules, like the rest of `website/`.

## Anti-goals (a failure even if it "works")

- Effects that compete: more than one moving thing fighting for attention in a viewport.
- Any content hidden, delayed or blank while scrolling (today's main defect).
- New factual claims, numbers or features not already on the site. Demo values stay labelled "נתוני הדגמה".
- Jank on a mid-range phone, or a hero that takes longer to load than today's.
- A generic SaaS template look (identical cards, eyebrow labels, gradient text).
- Anything that reads as a scam signal: fake live notifications, invented user counts or testimonials, urgency tricks, crypto-style neon glows, stock-photo people.

## Approaches considered

| Approach | Trade-off | Outcome |
|---|---|---|
| A · Quiet vault: polish the dark look, cut to ~6 sections | Cheapest, but loses most of the explanation | Rejected: content loss |
| B · Product-led: big real screenshots/video, fewer mock widgets | Strong, but the map and interactive demos would go | Rejected: loses interactivity |
| **C · Light premium, full content: restructure into 5 chapters, new visual system, keep every component** | Most work (all components restyled), keeps everything | **Chosen by owner** |

## Constraints

- RTL Hebrew, `lang="he" dir="rtl"`. Self-hosted Rubik (Hebrew + Latin subsets) already in `website/assets/fonts/`.
- Static hosting on GitHub Pages. No server code.
- Existing JS modules must keep working or be replaced with equivalent behaviour: `theme.js`, `site.js`, `assets/hub-map.js`, `assets/hub-live.js`, `assets/reveal.js`, `assets/life-preview.js`, `assets/showcase.js`, `os-lead.js`, `gh-stats.js`, `lang.js`, plus Pip (`assets/pip.js`) and the accessibility menu.
- `npm run check:encoding` and `npm run check:anonymity` must pass on the new files.
- Light and dark themes both exist today (System / Light / Dark switch), so both must work. Light is the designed-first theme.
- `prefers-reduced-motion` and the site's own "motion off" switch (`html.motion-off`) must stop every animation.

## Content inventory (must all be present)

Order below is the new order. Source line numbers refer to today's `website/index.html`. **Source of truth is the whole of today's `index.html`, not this list**: if the page has text, a number or a control that this list misses, it is still in scope.

### Global (every chapter)
- Skip link, sticky nav: brand, mega menu "פיצ'רים" (3 columns, 16 links), "הטבות", "מדריכים" menu, language + appearance menus, "הורדה" button, mobile menu (12 links + prefs) (lines 86-125).
- Floating Pip mascot button, accessibility menu button.
- Dialogs: screenshot preview (`shot-title`), sample policy (`policy-title`), download with OS detection (`download-dialog`), tests (`tests-dialog`) (lines 668-695).
- Footer: 5 columns (פיצ'רים, מוצר, השוואות, משאבים, משפטי) (lines 696-703).
- All `<head>` meta: title, description, OG/Twitter, canonical, hreflang, JSON-LD, theme-color, font preloads.

### Chapter 1 · The promise
1. **Hero** (first viewport): H1 "הכספת הפיננסית של הבית", lead paragraph, CTAs "נסו אותי" (demo) and "הורדה" with OS icons, project facts: חינם, קוד פתוח, stars, downloads, contributors (live via `gh-stats.js`), and **the financial map** (`#financial-map`) as the centrepiece: isometric board, 8 islands, 8 chips, 8 hub cards with all their ticks, live centre metrics, hint line, no-JS fallback cards. The map is the LCP-relevant visual and carries the hero animation.
2. **Penny במספרים** proof strip (today line 150): 18 בנקים וחברות אשראי · 8 גופי פנסיה ובתי השקעות · 25+ מחשבונים פיננסיים · 0 ₪ עלות חודשית · 1,200+ בדיקות אוטומטיות. Sits directly under the map as a quiet band of figures.
3. **התיק הפיננסי** sample vault: scene switcher (משפחה …) with progress, 3 tabs (עו״ש ואשראי, פנסיה וחיסכון, ביטוח ומסמכים) with their metrics, charts, details, links, and the sample policy PDF button. Still Chapter 1, right after the proof strip.
4. **Scroll cue** "המשיכו למפה" becomes a cue into Chapter 2 (same element, retargeted, since the map is now above it).

### Chapter 2 · How it works
5. **כך נראה הכסף שלכם** (`#demo`): product tour, tabs and 4 windows (home, budget, ahead, transactions) with headings, copy, and screenshot preview on click.
6. **איך הנתונים מגיעים ל־Penny** (`#how`): 3-column ingest pipeline (source, engine, output) with its staged states.
7. **התנועות נכנסות, Penny עושה סדר** (`#automation`): 5 plates (daily sync, rules, recurring charge, matched transfer, file drop).
8. **בנקים וגופים נתמכים** (`#coverage`): 3 connection methods, 2 coverage cards with every logo, read-only note.

### Chapter 3 · What you get
9. **מה יש לכם ומה אתם חייבים** (`#one-place`): net worth over time, investment portfolio, picture links.
10. **כמה אפשר להוציא, ומה אפשר לחסוך** (`#plan`): 3 plan cards (budget, forecast, fees and insurance check).
11. **הבוט של Penny בטלגרם** (`#telegram`): 6 list items + chat mock.
12. **עוזר AI וחיבור MCP** (`#ai`): 3 modes (local, external, none) + Q&A demo.

### Chapter 4 · Why trust it
13. **הנתונים נשמרים על המחשב שלכם** (`#privacy`): boundary map "מה נכנס למחשב ומה יוצא ממנו", 3 trust items (lock, open source, export).
14. **איך זה בנוי, ואיך זה נבדק** (`#architecture`): request path, four layers, one sync, security boundary, what's still open, seven test layers, merge blockers, tests dialog.
15. **האם Penny מתאימה למשק הבית שלכם?** (`#why`): compare callout.
16. **Penny מפותחת בקוד פתוח** (`#contributors`): contributor list (live).

### Chapter 5 · Start
17. **מהורדה ועד תמונה מלאה, בשלושה צעדים** (`#start`): 3 steps + download CTA.

All in-page anchors used today (`#how`, `#demo`, `#telegram`, `#ai`, `#privacy`, `#contributors`, `#financial-map`) keep their ids so the nav and other pages still link correctly.

## Visual system

- **Canvas**: warm paper `#f7f6f3` (light), `#0c0b0e` (dark). Surfaces white / `#16151a`.
- **Brand**: one rich colour, Penny blue deepened to `#1440e6` (light) / `#7fa0ff` (dark). Used for primary actions, the map accent, key figures. Never as gradient text.
- **Ink**: `#0e0d12`; secondary `#57555f`; all body text ≥ 4.5:1.
- **Type**: Rubik only (already self-hosted). Display 700 with -0.04em tracking, clamp up to ~88px; section heads up to ~56px; body 17-19px; all money in tabular numerals, `dir="ltr"` isolated.
- **Chapters as surfaces**: each chapter has its own surface so the eye knows the topic changed: 1 paper + blue glow, 2 white, 3 paper, 4 ink-dark stage (trust reads serious), 5 brand-blue panel. Inside a chapter, sections are separated by space and hairlines, not by new backgrounds.
- **Shape**: cards 20-28px radius, pill buttons, one elevation recipe (offset soft shadow, no border + shadow ghosting), hairline dividers inside lists.
- **Chrome**: themed text selection, focus rings, scrollbar, caret in brand blue.

## Motion system

Principles: one authored moment per chapter; exponential ease-out (`cubic-bezier(.16,1,.3,1)`); slow and smooth (400-1400ms), never springy or bouncy except the islands' single soft landing; **hide-then-reveal is allowed only inside a chapter's one authored moment** (hero islands, telegram bubbles, AI typing, start line, architecture steps), must start when the element is at least 30% in view, must finish within 1.5s, and never applies to headings or body copy; `reveal.js` hooks stay in the markup but their hiding (`reveal-ready` opacity 0) is neutralised in CSS; scroll-linked effects use CSS `animation-timeline: view()` where supported and simply show the final state elsewhere; all motion off under reduced motion or `html.motion-off`.

| Where | Signature animation | What it explains |
|---|---|---|
| Hero | Headline rises; the map board settles from a tilt, islands land one by one, coins flow along the links into the centre; project numbers count up once. Subtle pointer tilt (≤4°) on desktop only | Everything flows into one vault |
| Vault tabs | Scene autoplay with progress bar; numbers morph between scenes (existing behaviour kept) | One household, every account |
| Product tour | Tab change slides the screenshot with a short crossfade; autoplay with a visible progress line, pauses on hover/focus | What the app looks like |
| Ingest pipeline | Scroll-driven: transactions travel source → engine → output, rows get categorised as they arrive | How data gets in and gets sorted |
| Banks | Logo wall in two rows drifting in opposite directions, pauses on hover; static grid under reduced motion | Breadth of coverage |
| Net worth / plan | Chart line draws and budget bars fill once when scrolled into view | Your money over time |
| Telegram | Chat bubbles arrive one by one with a typing indicator | What the bot sends |
| AI | Question types, answer streams in | Ask about your money |
| Privacy | Boundary map lines draw; the outbound line stops at the edge of the computer | Data stays home |
| Architecture | Diagram steps light in sequence as they scroll by | It is built and tested seriously |
| Start | A line connects the 3 steps as you scroll | Three steps, done |

Performance: animate only transform, opacity, clip-path, filter on small elements; pause off-screen loops (IntersectionObserver, existing pattern in `hub-live.js`); no animation library.

## Decided by the owner

- Direction C (light premium) over A and B.
- Hero contains the financial map and the project numbers (חינם, קוד פתוח, 31 כוכבים, 352 הורדות, 6 תורמים, live).
- Nothing on today's homepage may be dropped.
- Strong use of animation.
- Pip the mascot stays, in a quieter form: smaller, muted, no attention-seeking idle motion, it never overlaps content or competes with the hero; full personality only once someone opens it.

## Calls I made (owner can overturn)

- The map is the hero centrepiece; the sample vault moves to right after the proof strip, still in Chapter 1.
- Hero headline stays "הכספת הפיננסית של הבית" (no copy rewrite). An outcome-led alternative can be tested later.
- The "live event" toasts from the last POC are dropped from the hero (they competed with the map). The same idea lives in the ingest chapter, where it explains something.
- Dark mode is supported but light is designed first.
- The POC uses standalone CSS and restyles the shared chrome too (see Deliverable).
- Limited hide-then-reveal inside each chapter's one authored moment (see Motion system).
- The 16 sections are grouped into 5 chapters in the order above.

## Deliverable

- `website/poc-home.html`, `website/poc-home.css`, `website/poc-home.js` (only for new motion glue). Reuse existing JS modules by keeping the markup hooks (`data-*` attributes, ids) they expect. `noindex`, not linked from the site.
- **Standalone CSS**: the POC does not load `styles.css`. `poc-home.css` styles everything on the page, including the shared chrome (nav, mega menu, mobile menu, footer, the four dialogs) and the UI `site.js` injects at runtime (accessibility panel and its contrast modes, back-to-top, reading guide, scroll progress) and Pip. The POC shows the full new look; rolling it out to the shared chrome of other pages is a later, separate step.
- `poc-a.html`, `poc-c.html`, `poc-map.html` are superseded and deleted when this lands.

## Verification

- Script check (structure): every `h1-h4`, link `href`, `id`, dialog and `data-*` hook in `index.html` must also exist in `poc-home.html`. Fails on any missing item.
- Script check (text): normalised visible text of `index.html` (every text node, `aria-label`, `alt`, `title`) split into sentences; each must appear in `poc-home.html`. Fails on any missing sentence or number.
- Trust pass: a reviewer who has not seen the work lists anything that looks cheap, unfinished or suspicious at 1440 and 375; every item gets fixed or answered.
- Screenshots at 1440, 768 and 375 px, light and dark, with motion on and with reduced motion; first viewport, each chapter.
- Impeccable detector (`impeccable detect`) clean on the new files.
- Lighthouse on the POC: LCP and CLS no worse than today's `index.html`.
- Keyboard pass: every tab set, chip, dialog and menu reachable and closable.

## Left to the builder

- Exact spacing scale, section heights, breakpoints beyond the three above.
- Whether each existing JS module works unchanged against restyled markup or needs a small adapter.
- Logo wall implementation details and timings within the motion principles.
- Splitting `poc-home.css` into files if it grows past readability.
