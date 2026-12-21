# Penny Video Content Plan

**Status:** Draft for production · **Prepared:** 2026-12-21  
**Repo basis:** `package.json` v3.2.0; product, legal and release docs current to 2026-12-16/21  
**Scope:** Complete video system — website, product, onboarding, features, trust, compliance, acquisition, launch, lifecycle, social, help, developer/community and future app-store video.  
**Languages:** Hebrew first (RTL), English second. Russian and Arabic are gated.  
**Guardrail:** Every recommendation is grounded in the repository. No unshipped feature, customer, logo, certification, security claim or performance number is invented.

---

## 1. Decision summary

Penny is not a conventional venture-backed fintech that should lead with paid acquisition. It is local-first, open-source, Hebrew-first household finance software for Israeli households, currently shipping engineering releases that are explicitly **not market GA** (`docs/v3/final-release.md:3-7`; `README.md:150`; `docs/qa/v3.0-release.md:3-7`). Trust, installation and first value are the bottlenecks.

**Lead with:**
1. **Trust and comprehension** — what runs locally, what can leave, what Penny is not, where the limits are.
2. **Activation** — install → first sync or import → first useful answer → one safe next step.
3. **Product depth** — budget, rules, savings check, pension/insurance, Pip, household and Telegram.
4. **Derivatives** — vertical cutdowns and help clips from approved masters, not a second factory.

**Do not publish yet:** paid acquisition at scale, a public market-launch film, customer testimonials, native app-store previews, or Russian/Arabic product videos. Each is blocked by a repository gate (Section 10).

**Recommended first six:** `M01` website hero loop, `M02` 90-second tour, `M12` install, `M13` first bank connection, `M14` file-import fallback, `M18` data-flow trust explainer. Add `M20` “What Penny is not” immediately as the compliance anchor.

---

## 2. Repository evidence and product truth

### 2.1 What Penny is

- A local-first household finance workspace for Israel: bank/card data in, transactions sorted, budget and forecast, pension/investments/insurance, “Money on the table,” calculators and benefits, Pip assistant, household profiles, optional Telegram, desktop/Docker/self-host/PWA (`README.md:20-39`; `docs/features.md:13-35,81-109`; `docs/strategy/north-star.md`).
- Installs like software: no sign-up, no subscription, MIT open source, Hebrew first with full RTL and an English interface (`README.md:20-22`).
- Data stays on the user’s computer; bank credentials are AES-256-GCM encrypted locally and sent only to the bank’s own site during sync; cloud AI, Telegram and cloud backup are off unless enabled; app listens on `127.0.0.1` by default; one optional pseudonymous usage heartbeat with five fields after a notice (`docs/features.md:11,158-172`; `docs/security.md:16-29,104-134`).
- Bank sync is **beta**, covers 18 Israeli banks/card companies, and may break when a bank changes its site; file import always works as fallback (`docs/features.md:83-86`; `docs/install.md:11`).
- Not a bank, broker, insurer, lender, tax-filing service, open-banking provider or licensed financial service; not financial, tax, pension or investment advice (`docs/strategy/north-star.md:31-37`; `docs/legal/claims.md:8-45`).

### 2.2 Audience

- Israeli households wanting checking, cards, loans, savings and pension in one place, in shekels and local terms.
- People who will not hand a bank password to a cloud service.
- Couples/families sharing one household: profiles share household data; each person has their own layout and accessibility choices.
- Hebrew speakers first; English second. Poor fit: hosted multi-tenant service, business bookkeeping, licensed adviser, native mobile app (`docs/features.md:13-20`; `README.md:140-150`).

### 2.3 Release truth that changes the plan

| Fact | Evidence | Video consequence |
|---|---|---|
| Engineering releases, not market GA | `docs/v3/final-release.md:3-7`; `README.md:150` | No public market-GA launch film or scaled paid media yet. |
| `package.json` v3.2.0; README still calls 3.0.5 the current patch | `package.json:4`; `README.md:150`; `CHANGELOG.md:5-21` | Never hardcode versions. Generate release video from the tag/`CHANGELOG.md`; link to `releases/latest`. |
| External signing, pen test, legal/privacy review, native Russian review, real-device/beta evidence and store submission remain open | `docs/v3/final-release.md:95-107`; `docs/qa/v3.0-release.md:115-117` | Gate launch, paid ads, testimonials, Russian product video, app-store video. |
| Windows installer unsigned; macOS DMGs unverified/unsigned and not the supported installer; macOS is source/Docker until a real-Mac smoke passes | `docs/install.md:7-29`; `README.md:51-59` | Show SmartScreen and SHA-256 verification. Do not present a polished Mac DMG install as supported. |
| No native phone app in stores; phone use is PWA/private remote access requiring HTTPS, a running computer/always-on host, app lock for remote | `README.md:140-150`; `docs/install.md:70-76,78-103` | Produce PWA/phone-access explainers, not App Store/Play previews. |
| Site has no analytics and no ads | `docs/legal/claims.md:14`; `docs/legal/israeli-privacy-assessment.md:8-10` | No tracking pixels for video attribution. Measure with aggregate platform metrics, download counts and consented research. |
| Homepage direction is locked: no stock photography, testimonials, invented logos or fake activity | `docs/legal/homepage-direction.md:7-16`; `docs/superpowers/specs/2026-12-04-homepage-premium-poc-design.md:23-37` | Testimonial placement on the homepage needs an owner decision. Use YouTube/help/campaign pages until then. |

### 2.4 Brand and visual truth

- **Tone:** quiet, evidence-first, institutional, calm; no hype, urgency, shaming or gamification (`docs/strategy/north-star.md:11-19`; homepage POC spec `15-20`).
- **Palette:** neutral paper/ink with one rich Penny blue. Canonical app token source is `src/app/tokens.css` (`--penny-brand: #1657ff`, dark `#7fb0ff`; `website/tokens.css` generated from it); homepage POC uses `#1440e6` light / `#7fa0ff` dark (POC spec `96-104`). **Open decision:** approve one video palette. Recommended default: canonical token source `#1657ff` / `#7fb0ff`.
- **Type:** Rubik for display, Assistant for app UI; money figures tabular and isolated LTR inside Hebrew RTL (`src/app/tokens.css`; POC spec `101`).
- **Motion:** one authored moment per idea; slow ease-out 400–1400ms; no bouncing, blinking, neon, coin explosions or fake notifications; reduced-motion parity for web embeds (POC spec `106-124`).
- **Pip:** quiet companion; full personality only when opened; never competes with money (`POC spec:132`).
- **Real product:** actual UI from a pinned release and demo workspace, with “Demo data / נתוני הדגמה” visible wherever money is shown. No stock people, fake live activity, invented counts or customer logos.

### 2.5 Claims policy translated into video rules

Source: `docs/legal/claims.md:8-45`.

**Approved baseline language:** “Self-hosted, local-first software.” · “Not a licensed financial service.” · “Estimates, not advice.” · “Designed to keep data on your computer.” · “No analytics, no ads, no sale of personal information on this site.” · “Pseudonymous install ID.” · Scoped security wording: “bank credentials encrypted with AES-256-GCM,” “app listens on 127.0.0.1 by default,” “encrypted backup,” “TLS in transit,” “disk encryption required for self-host.”

**Never use in scripts, titles, captions, thumbnails or end cards:** “licensed/regulated/approved/certified/10/10/audited” about Penny · “GDPR compliant/ISO 27001/SOC 2” · “bank-grade/military-grade/secure” unscoped · “guaranteed/risk-free/100% accurate/always/never fails” · “we keep your money safe/we protect your funds/your money is insured” · “anonymous” for the install ID · “end-to-end encrypted” · “open banking provider” about Penny (there is no built-in Open-Finance.ai connection; Penny does not issue consent/tokens) · “we never collect any data” (heartbeat, update and market calls exist) · “financial adviser/portfolio manager/recommendation/suitable for you” · competitor names anywhere (`docs/roadmap/PLAN-2027.md:273,467,1343`).

**Mandatory qualifiers**

| Topic | On-screen/spoken treatment |
|---|---|
| Every public video | End card: “Penny is self-hosted, local-first software. Not a licensed financial service. Estimates, not advice.” |
| Money on the table, forecasts, insights | “Based on your data and assumptions; estimate, not advice.” |
| Pension, tax, investment, insurance | “General information; consult a licensed professional.” |
| Calculators | “Estimate only; figures valid for the stated year; verify with the official source.” Show the year. |
| AI / Pip | “Optional; cloud AI sends selected text to the provider; outputs may be wrong.” |
| Bank sync | “Beta; may breach your bank’s terms; use only your own accounts, locally, not as a service.” |
| Download/install | “The installer is not code-signed; verify the SHA-256 before running.” |
| Benefits/offers | “Affiliate link; we may be compensated; ranking is not affected.” |
| Demo footage | Persistent “Demo data / נתוני הדגמה” badge on any screen with amounts. |

---

## 3. Audience, narrative and calls to action

### 3.1 Audience matrix

| Audience | Job to be done | Must see | Primary videos |
|---|---|---|---|
| Spreadsheet-fatigued Israeli household | “Show me what is left this month without rebuilding a spreadsheet.” | Import/sync, clear home, budget pace | `M01`, `M02`, `M14`, `A1` |
| Privacy-minded bank customer | “Can I get the picture without giving a cloud service my bank password?” | Local boundary, encrypted credentials, optional connections, export/wipe | `M18`, `M20`, `M13`, `A2` |
| Couple/family | “We share money; can each of us use it without losing the shared picture?” | Profiles, shared household, own layouts, optional Telegram | `M09`, `M23`, `L05` |
| Pension/fees checker | “Am I overpaying or missing something?” | Money on the table as estimate + next step; pension/insurance limits | `M06`, `M07`, `A3` |
| Self-hoster/developer/OSS | “What is it built on, how is it tested, can I inspect/contribute?” | Repo, tests, security policy, read-only MCP, install options | `M19`, `M03`, `D1`, `D2` |
| Phone-first user | “Can I use it on my phone?” | Honest PWA path, host requirement, lock, no store app | `M17`, `M20` |
| Russian speaker (gated) | Same jobs in Russian | Native-reviewed UI and glossary | None until `MKT-04` closes |

### 3.2 Master narrative and proof pillars

**English:** “Your household’s money, in one clear picture, on your computer.”  
**Hebrew (from repo):** “כל הכסף של הבית במקום אחד, על המחשב שלכם.” (`README.md:7`)

1. **One clear picture** — accounts, cards, budget, forecast and long-term money in one workspace.
2. **Less monthly busywork** — daily sync where supported, file import always, rules and merchant memory.
3. **Find what may be leaking** — fees, overlapping insurance, idle cash and tax-credit checks as estimates with next steps, not advice.
4. **You stay in control** — local-first, open source, scoped encryption, app lock, encrypted backup, export and wipe.

### 3.3 CTA hierarchy

1. **Primary:** “Try the demo” → `https://penny-demo-wdzc.onrender.com` (read-only demo; spins down after inactivity; demo data only).
2. **Secondary:** “Download for Windows” → `https://github.com/Sergey-Bar/Penny/releases/latest` (never a versioned release URL).
3. **Learning:** feature page, guide, calculator page or trust center on the existing GitHub Pages site (no custom domain; `docs/legal/domain-decision.md`).
4. **Developers:** repository, `docs/`, security policy, release notes.

No newsletter/waitlist gates, countdowns or “limited time” CTAs. They conflict with the product’s anti-goals and homepage direction.

---

## 4. Video system and reusable kit

### 4.1 Baseline specification

| Element | Standard |
|---|---|
| Masters | 1920×1080; 23.976/25 fps for motion graphics; 60 fps for UI captures; high-bitrate master; no burned-in locale text except approved open captions |
| Vertical / square | 1080×1920 9:16 and 1080×1080 1:1; platform safe areas; captions burned in for sound-off social plus SRT/VTT |
| Web loops | 15–20s, muted, self-hosted WebM + MP4 fallback + poster; no autoplay audio; pause/reduced-motion respected. Do not replace existing `website/assets/tour-he.webm` / `tour-en.webm` until a reviewed replacement exists |
| Voiceover | Hebrew first; English adaptation second; native speakers; calm pace; separate audio stems |
| Music/SFX | Licensed calm beds; subtle UI sounds; no unlicensed tracks; speech-forward mix |
| Captions/transcripts | Hebrew/English `.vtt` + `.srt`; transcript on page; no auto-caption-only publishing |
| Legibility | UI zoomed 120–150% for key figures; max 2 focal points per beat; avoid text over dense UI |
| Money | Tabular figures, isolated LTR; shekel sign as the product shows it; no real account numbers |
| Branding | Approved lockup, token palette, Rubik/Assistant, consistent lower thirds, disclaimer end card |
| Links | Stable URLs only: `releases/latest`, demo, feature/trust pages; no `releases/download/vX` URLs, no fabricated domain |

### 4.2 Capture kit

- **Source:** pinned release build running `npm run demo:readonly` (or public read-only demo if local capture is unavailable). Log the exact release tag and demo date.
- **Demo routes** from the feature content: `/accounts`, `/import`, `/transactions`, `/budget`, `/summary`, `/investments`, `/insurance`, `/settings`, plus onboarding and home. Verify routes and exact labels on the pinned build before capture.
- **Locale/theme:** Hebrew RTL + English; light first, dark variant where useful; desktop 16:9; phone/PWA 9:16 only from a real device/viewport and labeled truthfully.
- **Shot log:** shot ID, route, locale, theme, viewport, release, date, demo-data confirmation, consent/privacy check, mouse path, caption text, source claim.
- **Never capture:** real bank data, account numbers, passwords, OTPs, real emails, usernames/paths, personal browser tabs, Telegram tokens or a live bank session.

### 4.3 Reusable asset library

1. **UI shot library:** home, accounts, transactions, rules, import preview, budget pace, envelopes/50-30-20, forecast, Money on the table, pension, insurance, net worth, Pip evidence panel, Telegram chat mock, profile switch, app lock, privacy mode, backup/restore/export, benefits disclosure, calculator result, onboarding review.
2. **Motion kit:** title/chapter cards, lower thirds, money callout, boundary map, “optional/default” labels, chart draw-on, source/as-of tag, demo-data badge, “beta” badge, “estimate, not advice” badge, affiliate badge, unsigned-installer warning, end card.
3. **Audio kit:** calm licensed beds (short/medium/long), subtle SFX, Hebrew/English VO specs and glossary pronunciation.
4. **Caption kit:** approved terminology (`docs/i18n/glossary.md`), RTL line breaks, English adaptations.
5. **Claims kit:** claims table above, disclaimer cards, shot source map, approval form.
6. **Distribution kit:** stable links, platform captions, pinned comments (“Demo data; not financial advice”), thumbnail rules (no fake balances, no “you’re losing ₪X”), release-note template.

### 4.4 Naming and archive

`PEN-VDO-<ID>-<locale>-<aspect>-<duration>-v<NN>` for masters; suffix `-captions`, `-vertical`, `-square` for derivatives. Keep project files, footage logs, captions, approvals and source release tag with the master. Retire/re-capture any asset with changed UI, changed year figures or an outdated product limit.

---

## 5. Master video slate

Priority: **P0** publish now for trust/activation · **P1** next for depth/retention · **P2** supporting/community · **GATED** blocked by a repository or owner gate.

### M01 · WEB-HERO-15 — “One clear picture”
**P0 · Website hero loop**
- **Goal / audience:** Explain Penny in one viewport and route to demo/download; first-time Hebrew/English site visitors and Israeli households.
- **Core message / format / channel:** “Your accounts, cards, budget and pension in one clear picture — on your computer.” 15s silent loop, 16:9 + 15s 9:16; website hero (he/en), organic Shorts/Reels.
- **Script / storyboard:** 0–3s real home + accounts snap into one frame with “Demo data”; 3–7s budget pace and upcoming charges; 7–11s Money on the table + pension with “Estimate, not advice”; 11–15s boundary line stops at the laptop edge, logo, “Try the demo · Download,” legal line.
- **Visual / production:** Actual pinned-release UI, light theme, token blue, quiet motion; no stock people, fake notifications or coin effects; persistent demo-data badge; safe areas for both aspects.
- **Compliance / approval:** R1/R2/R4. Public disclaimer end card; no unscoped “secure”; no “never leaves”; download link is `releases/latest`.
- **Distribution:** Self-hosted WebM/MP4 + poster on site; no third-party tracking embed; organic social.
- **Metrics:** 5-second comprehension test (≥80% can say “one picture” and “on your computer”); social 3s/15s retention; outbound social clicks; GitHub download trend (directional). No site analytics added.

### M02 · TOUR-90 — “Penny in 90 seconds”
**P0 · Website tour and YouTube overview**
- **Goal / audience:** Explain breadth honestly and drive demo use; evaluators, comparison shoppers, privacy-minded households.
- **Core message / format / channel:** “From bank and cards to budget, pension and savings checks in one local app — with the limits shown.” 90s 16:9 (Hebrew VO + English version), 60s cut, 45s 9:16; website tour, YouTube, README/feature pages.
- **Script / storyboard:** 0–6s five tabs/statements; 6–22s connect or import, noting beta sync + file fallback; 22–38s home and budget pace; 38–52s transactions/rules; 52–67s Money on the table + pension/insurance (estimate/general information); 67–80s local boundary, lock, export; 80–90s CTA + disclaimer.
- **Visual / production:** Actual UI; persistent demo-data badge; lower-third labels; 1080p60 captures; one idea per beat; captions.
- **Compliance / approval:** R1–R4. Bank-sync beta/ToS warning; not licensed; estimates not advice; no guaranteed savings; no competitor names.
- **Distribution:** Website, YouTube chapters, README/feature pages; self-host short loops, click-to-load third-party players.
- **Metrics:** YouTube retention at 30s/60s; outbound demo/release clicks; helpfulness survey; fewer “what does it do?” support questions.

### M03 · DEMO-LONG — “Penny full demo”
**P1 · Self-serve product demo**
- **Goal / audience:** Let an evaluator see the real product step by step without a live call; technical evaluators, self-hosters, privacy-minded.
- **Core message / format / channel:** “Here is the real product, including fallback paths and limits.” 6–8 min chaptered 16:9, 1080p60, optional VO, low/no music; YouTube, help center, GitHub/docs.
- **Script / storyboard:** Demo mode and data safety → onboarding → connect bank/import and a failed-sync fallback → home/first answer → transactions/rules → budget/forecast → Money on the table → pension/insurance → lock/backup/export → limits/CTA. Include one honest failure-to-fallback path.
- **Visual / production:** Long capture from a pinned demo workspace; cursor spotlight; 120–140% zoom for key controls; chapter cards; no cuts that misrepresent speed; captions.
- **Compliance / approval:** R1–R4. State demo is read-only/sample data; no live bank or cloud AI; repeat estimate/general-information notes; no audit/certification claims.
- **Distribution:** YouTube chapters; help center; “Watch full demo” from feature pages; not paid.
- **Metrics:** Chapter retention/top drop-off; outbound demo/download clicks; support tickets on covered tasks; qualitative evaluator feedback.

### M04 · FEAT-BUDGET — “A budget that shows pace”
**P1 · Feature explainer**
- **Goal / audience:** Activate budget/forecast and answer “Am I on track before month-end?”; spreadsheet households, couples, new users with data.
- **Core message / format / channel:** “See whether you are on pace mid-month, not only what is left at the end.” 60–75s 16:9 + 15s vertical; feature page, YouTube, help, lifecycle `L03`, Shorts.
- **Script / storyboard:** 0–5s “Day 18 — are you actually on pace?”; 5–15s build budget from your own average; 15–30s category rows + pace; 30–45s envelopes/50-30-20; 45–60s planned expense joins forecast; 60–75s one adjustment + CTA + “estimate, not advice.”
- **Visual / production:** Real budget/forecast screens; animate bars/charts once; no shaming or alarm theatrics; demo-data badge; tabular numbers.
- **Compliance / approval:** R1/R2/R4. “Based on your data and assumptions; not advice”; no “never overspend” or guaranteed outcome.
- **Distribution:** Feature page, YouTube, help, lifecycle in-app card, Shorts.
- **Metrics:** Budget created in consented beta cohort; task success; outbound demo/feature clicks; support questions.

### M05 · FEAT-TRANSACTIONS — “Sorted the way you taught it”
**P1 · Feature explainer**
- **Goal / audience:** Overcome “do I have to categorize everything?”; people with messy statements and switchers.
- **Core message / format / channel:** “Sort once; Penny remembers your corrections and rules — with or without AI.” 60–75s 16:9 + 15–20s vertical; feature page, help, YouTube, onboarding after first data.
- **Script / storyboard:** Messy merchant strings → one weekly list → correct one merchant → same merchant auto-categorized next sync/import → a rule sets category/tags/owner → remaining items in “to review” → split/business share/owed → export CSV/OFX.
- **Visual / production:** Real transactions/rules UI; show no-AI path first; AI only for what remains; no magic sparkle; demo data.
- **Compliance / approval:** R1/R4. No “100% automatic”; AI optional; duplicate protection described as designed behavior, not absolute.
- **Distribution:** Feature page, help, YouTube, onboarding.
- **Metrics:** Rules created; review queue handled; support themes; comprehension test.

### M06 · FEAT-SAVINGS — “Money on the table: one estimate, one next step”
**P1 · Highest compliance sensitivity**
- **Goal / audience:** Explain the savings finder without advice or promised savings; fee-aware households, pension holders.
- **Core message / format / channel:** “One yearly estimate of where you may be overpaying, with a next step — not advice.” 75–90s 16:9; 20s vertical only after legal sign-off; feature page, YouTube, help; paid gated.
- **Script / storyboard:** “Where does money quietly leak?” → annual figure assembled from rows (bank fees, overdraft interest, FX markup, fund fees above typical market, overlapping insurance, idle cash, donation tax credit) → open one item with source/as-of and next step → mark done → “You carry out the step with the bank/fund/insurer; Penny does not move money or cancel policies” → disclaimer.
- **Visual / production:** Real savings screen; animate the sum building from rows, not a slot-machine reveal; persistent “Estimate, not advice” + “Demo data”; no real figures; source tags.
- **Compliance / approval:** R1/R2/R3. Never “we found you ₪X,” “save ₪X guaranteed,” “cancel this policy,” or “recommended.” State data dependency (no pension/insurance data means those items do not appear). General information; consult a licensed professional.
- **Distribution:** Feature page, YouTube, help; paid only after market-GA and legal sign-off.
- **Metrics:** Comprehension (“estimate vs advice”); feature/demo clicks; support questions; documented legal approval. Do not measure success by claimed savings.

### M07 · FEAT-PENSION — “Pension, insurance and net worth, side by side”
**P1 · Feature explainer**
- **Goal / audience:** Show the long-term picture and limits; households with pension, study funds, investments or insurance.
- **Core message / format / channel:** “Pension, investments, insurance and net worth in one place — with estimates and questions to check.” 90s 16:9 + 30s vertical; feature page, YouTube, help.
- **Script / storyboard:** Net worth over time → pension/study fund/investment balances from connected/imported data → fees vs typical market (estimate) → insurance list, renewal, matched payments, possible overlap flagged “check, don’t cancel” → family document → disclaimer.
- **Visual / production:** Calm charts; no stock retirement imagery; source/as-of tags; no personalized recommendation; demo data.
- **Compliance / approval:** R2. “General information; consult a licensed professional”; no “best fund,” “switch now” or guaranteed return; show data/coverage limits.
- **Distribution:** Feature page, YouTube, help; no paid until market-GA.
- **Metrics:** Comprehension; feature visits; support questions; beta task success.

### M08 · FEAT-PIP-AI — “Ask your money, see the evidence”
**P1 · Feature explainer**
- **Goal / audience:** Differentiate the evidence-first assistant while keeping AI optional/read-only; AI-curious and AI-skeptical households, developers.
- **Core message / format / channel:** “Ask in plain words; see the evidence; AI is optional and cannot change your data.” 75–90s 16:9 + 20s vertical; feature page, YouTube, help, LinkedIn.
- **Script / storyboard:** No-AI baseline (rules + dictionary) → enable local Ollama → ask a demo question → evidence panel shows tools, as-of date, sources and “what Pip sees” → cloud AI data flow only if chosen → memory saved only on user action → read-only/no money movement → CTA.
- **Visual / production:** Quiet Pip; evidence panel is the hero; no magic sparkle; local-vs-cloud data-flow graphic; demo data.
- **Compliance / approval:** R2/R3. “Optional; cloud AI sends selected text to the provider; outputs may be wrong”; no “AI adviser,” no “always accurate”; read-only.
- **Distribution:** Feature page, YouTube, help; short-form cutdown.
- **Metrics:** Comprehension of optional/read-only/evidence; AI settings visits; support themes.

### M09 · FEAT-HOUSEHOLD-TELEGRAM — “One household, everyone’s screen, updates in Telegram”
**P1 · Feature explainer**
- **Goal / audience:** Explain shared profiles and optional Telegram; couples/families and phone-out users.
- **Core message / format / channel:** “Everyone shares one household but gets their own screen; Telegram is an optional window when you are out.” 75s 16:9 + 30s vertical; feature page, YouTube, help.
- **Script / storyboard:** “Who’s using?” profile switch → shared accounts/budget, individual layout/accessibility → split expense and “paid it all back” → Telegram: private bot, summary three mornings a week, alerts, OTP, hide amounts → bot talks to the app on your computer and only your connected chat; messages pass through Telegram; computer must be on; optional.
- **Visual / production:** Real profile UI and phone chat mock with fake data; no stock family photos; no “private accounts” claim.
- **Compliance / approval:** R1–R3. Profiles share household data; Telegram is optional third party; no “secure messaging” absolute; bot quiet while app is locked.
- **Distribution:** Feature page, help, YouTube, Shorts.
- **Metrics:** Telegram setup completion in beta; support tickets; profile usage; comprehension of shared-data model.

### M10 · FEAT-CALCULATORS — “Israeli calculators, with the year attached”
**P2 · Calculator series, one calculator per episode**
- **Goal / audience:** Drive website calculator use and explain assumptions; Israelis researching mortgage, credit points/refund, rent vs buy, emergency fund.
- **Core message / format / channel:** “Israeli calculators with this year’s numbers, assumptions and an estimate you can check.” 60–90s 16:9 + 20–30s vertical; calculator pages, YouTube search, help, short-form.
- **Script / storyboard:** Pick one calculator (e.g. credit points/refund or mortgage) → enter demo inputs → show year badge + official source/as-of → animate result → show what changes it → calculator disclaimer.
- **Visual / production:** Actual web calculator; large year/source; no “you are owed”; no personalized result; RTL layout; captions.
- **Compliance / approval:** R2. “Estimate only; figures valid for the stated year; verify with the official source.” Plus “General information; consult a licensed professional.” Annual refresh required.
- **Distribution:** Calculator page, YouTube, short-form; update yearly.
- **Metrics:** Calculator opens from platform; support questions; comprehension; annual refresh completed.

### M11 · FEAT-BENEFITS — “Offers with the disclosure attached”
**P2 · Feature explainer**
- **Goal / audience:** Explain the partner-offer catalogue transparently; deal-aware, privacy-sensitive households.
- **Core message / format / channel:** “A small catalogue of partner offers, matched locally only when your data supports it — with disclosure and an off switch.” 60s 16:9 + 20s vertical with disclosure burned in; benefits/offers page, YouTube, help; not paid initially.
- **Script / storyboard:** General catalogue available → optional matching → show a data-backed match only when supported (₪100 annual-impact threshold; stale offers excluded) → terms/eligibility; new-customer status never inferred → disclosure beside CTA → turn matching off and catalogue remains.
- **Visual / production:** Benefits UI; disclosure visually attached to CTA; no “recommended for you” or “best”; no urgency; partner logos only if cleared.
- **Compliance / approval:** R2. “Affiliate link; we may be compensated; ranking is not affected.” Compensation never ranks; not advice; offers change/expire; no account opening/form prefilling.
- **Distribution:** Benefits/offers page, help; social only with disclosure.
- **Metrics:** Disclosure comprehension; offer-page visits; complaints; survey on off-switch use.

### M12 · ONB-INSTALL — “Install Penny on Windows in three steps”
**P0 · Install/onboarding, OS variants**
- **Goal / audience:** Reduce install drop-off and make the unsigned warning expected; Windows households, secondary macOS/Docker self-hosters.
- **Core message / format / channel:** “Download from the latest release, verify the checksum, run setup — no account or subscription.” 75–90s Windows 16:9; 60–90s macOS source/Docker variant; 75s Docker/Linux variant; install page, help, YouTube, onboarding.
- **Script / storyboard:** Open `releases/latest` → download Setup exe → SmartScreen “More info → Run anyway” → show SHA-256 verification from release checksums/docs → launch/onboarding → connect/import. Mac: state DMG is unverified; show source/Docker. Linux: Docker/Tailscale self-host only.
- **Visual / production:** Real Windows capture; blur username/paths; no real data; real release page; no fake “verified” seal.
- **Compliance / approval:** R1–R3. Mandatory: “The installer is not code-signed; verify the SHA-256 before running.” No “safe/secure.” Do not present macOS DMG as supported until a real-Mac smoke passes.
- **Distribution:** Install page, help, YouTube, onboarding checklist.
- **Metrics:** SmartScreen support tickets; install task success; aggregate downloads; no Mac/wrong-installer confusion.

### M13 · ONB-BANK — “Connect your first bank (and handle the one-time code)”
**P0 · Onboarding/help**
- **Goal / audience:** Get a first successful sync and set expectations; new users connecting a bank/card.
- **Core message / format / channel:** “Connect your own accounts locally; sync is beta, and file import is always the fallback.” 90–120s 16:9 + 45s vertical; onboarding, help, YouTube, bank-sync page.
- **Script / storyboard:** Read “Before you connect” (beta, may breach bank terms, own accounts only, local use, not as a service) → choose bank/card → do not disable 2FA → credentials encrypted AES-256-GCM and sent only to the bank site → test/save → Sync now → OTP in app/Telegram → sync complete/new transactions → daily while computer is on → if it fails, import a file.
- **Visual / production:** Actual connection UI; mask credentials; demo data; show Chrome/Edge requirement; no live bank; bank logos only in neutral coverage context, never implying partnership.
- **Compliance / approval:** R2/R3. Bank-sync beta/ToS warning; never advise disabling 2FA; no “open-banking provider”; no “always connects.”
- **Distribution:** Help center, onboarding, YouTube, pinned support reply.
- **Metrics:** First successful sync/import within 48h (target ≥70% per `MKT-02`); OTP completion; sync support tickets; fallback-import rate.

### M14 · ONB-IMPORT — “If your bank can export it, Penny can import it”
**P0 · Onboarding/help**
- **Goal / audience:** Activate via file import and reassure that no bank password is needed; unsupported banks, privacy-first and failed-sync users.
- **Core message / format / channel:** “Any statement your bank exports can become a clear month — without giving Penny your bank password.” 75–90s 16:9 + 30s vertical; import page, help, YouTube, onboarding fallback card.
- **Script / storyboard:** Download statement from bank (generic, no real data) → drop CSV/XLSX/XLS or paste into smart sheet → map columns, preview/fix cells → duplicates flagged per account before saving → undo available → categorized from memory/dictionary → open the month.
- **Visual / production:** Real import UI with a fake file; show supported formats; no real bank export screens; demo badge.
- **Compliance / approval:** R1/R2. No “any file” absolute; no “100% accurate”; describe duplicate protection accurately; if PDFs appear, state text-layer and provider limits.
- **Distribution:** Help, feature page, YouTube, fallback card after failed sync.
- **Metrics:** Import completion; time to first data; support tickets; successful fallback after sync failure.

### M15 · ONB-FIRST-ANSWER — “From setup to your first useful answer”
**P1 · Activation**
- **Goal / audience:** Turn data arrival into time-to-value under ten seconds; new users right after first sync/import.
- **Core message / format / channel:** “Open Penny and get one clear answer about your month, then one safe next step.” 60s 16:9 + 20s vertical; onboarding, in-app help, lifecycle `L01`/`L02`, help center.
- **Script / storyboard:** Onboarding review “Here is what arrived” → home with one or two sources → highlight one answer using the exact pinned-release UI label (do not invent “free until payday” if not shown) → one next step (target/budget or review one category) → “Based on your data and assumptions; not advice.”
- **Visual / production:** Real home screen; zoom on the answer; demo-data badge; cursor highlights; do not speed through loading states.
- **Compliance / approval:** R1/R2. Estimates, not advice; no shame; no “guaranteed clarity.”
- **Distribution:** Onboarding completion, lifecycle, help center.
- **Metrics:** Time-to-answer under 10s (benchmark); activation; onboarding completion; task success.

### M16 · ONB-PROTECT — “Lock it, back it up, own your exit”
**P1 · Trust/onboarding**
- **Goal / audience:** Drive app-lock, backup and export habits; explain data ownership; all users, especially privacy-minded households.
- **Core message / format / channel:** “Lock the app, back it up encrypted, and leave with your data whenever you want.” 75–90s 16:9 + 30s vertical; onboarding, help, trust center, YouTube.
- **Script / storyboard:** App lock on (passphrase/PIN/passkey where available), auto-lock, recovery code shown once → privacy mode shortcut → automatic encrypted backup to a chosen folder (note the folder may sync through a third-party cloud) → restore flow/drill → full export → wipe → disk encryption (BitLocker/FileVault/LUKS) and v3 database note.
- **Visual / production:** Settings UI; recovery code masked/fake; no “end-to-end”; no “we can recover”; demo data.
- **Compliance / approval:** R2/R3. Scoped encryption only; backup opens with passphrase; no “bank-grade”; no “we keep your money safe”; no “anonymous.”
- **Distribution:** Help, trust center, onboarding, YouTube.
- **Metrics:** Lock/backup adoption in beta; restore test success; support tickets; comprehension of recovery-code responsibility.

### M17 · ONB-PHONE — “Use Penny from your phone without opening it to the internet”
**P1 · Phone/PWA onboarding**
- **Goal / audience:** Set honest expectations for phone use and reduce “where is the app?” support; mobile-first users, self-hosters.
- **Core message / format / channel:** “No native app in the stores; use Penny as an installable web app over a private HTTPS path.” 75–90s 16:9 + 30s vertical; install page, FAQ, help, YouTube.
- **Script / storyboard:** “Penny is not in the app stores” → install PWA on iPhone/Android via HTTPS (Tailscale Serve or named Cloudflare Access; localhost for same-device use) → app lock required for remote; Tailscale allowlist → home-screen icon → phone UI → offline/stale state → limits: computer/always-on host must run; plain LAN HTTP cannot unlock; quick tunnel is development only.
- **Visual / production:** Record from a real device once the device matrix exists; until then use a labeled viewport capture, never fake a device test. Clean UI; show real PWA state.
- **Compliance / approval:** R1–R3. No App Store/Play badges; no “works anywhere”; remote access and app-lock rules; no “end-to-end.”
- **Distribution:** Install page, help, PWA section, YouTube.
- **Metrics:** PWA support tickets; device-matrix findings; install task success in usability study.

### M18 · TRUST-DATAFLOW — “What stays on your computer, and what leaves”
**P0 · Flagship trust explainer**
- **Goal / audience:** Answer “what can see my money?” for bank-password-hesitant users, privacy-minded households, journalists/partners.
- **Core message / format / channel:** “Your financial data stays on your computer; only connections you enable send data out.” 90s 16:9 + 30s vertical, VO + captions; trust/privacy pages, YouTube, FAQ, help; paid trust variant only after market-GA.
- **Script / storyboard:** 0–10s laptop boundary, app listens on `127.0.0.1`, no Penny financial-data server; 10–30s what enters (bank sync to bank site, file imports, manual entries); 30–55s what can leave only if enabled (cloud AI, Telegram, cloud backup folder) plus default update check/public market data and optional pseudonymous heartbeat (`schema`, `installId`, `version`, `install`, `firstRun`; notice; off switch); 55–75s controls (AES-256-GCM credentials, app lock/recovery, privacy mode, export/wipe, disk encryption); 75–90s limits + trust-center CTA.
- **Visual / production:** Ink-dark trust stage; boundary map; lines stop at laptop edge unless user-enabled; labels “optional” and “default”; source links on screen; no hacker/scare imagery.
- **Compliance / approval:** R1–R3, mandatory. Exact heartbeat fields; no “anonymous,” “end-to-end,” “no server” or “fully encrypted”; distinguish v3 PostgreSQL disk encryption from app-level encryption.
- **Distribution:** Trust center, privacy/security pages, YouTube, support; vertical cutdown.
- **Metrics:** 5-question comprehension ≥80% (data location, optional connections, heartbeat, encryption scope, not licensed); support tickets; trust-page visits.

### M19 · TRUST-OPEN-SOURCE — “Open source, open to inspection”
**P1 · Technical trust and contributor video**
- **Goal / audience:** Earn technical trust and contributors; developers, self-hosters, OSS community, privacy researchers.
- **Core message / format / channel:** “Open source (MIT), tested in the open, with public security and release evidence.” 75–90s 16:9 + 45s vertical; GitHub, YouTube, LinkedIn, OSS communities.
- **Script / storyboard:** Repo + MIT license → docs/security policy/threat model → CI tests + restore drill (show current CI badge/run, not a hardcoded test count) → release assets/checksums/signed tag/SBOM → caveat unsigned installers → “read the code, try the demo, report security privately.”
- **Visual / production:** Repo/terminal captures with no secrets; calm pacing; source citations on screen; no stock developer imagery.
- **Compliance / approval:** R1–R3. No “audited/certified”; do not imply the external pen test is complete (it is open); distinguish signed release artifacts from unsigned installers.
- **Distribution:** GitHub README/release, YouTube, LinkedIn.
- **Metrics:** Repo stars/forks/clones; contributor inquiries; demo clicks; security reports handled.

### M20 · TRUST-NOT — “What Penny is not”
**P0 · Compliance anchor and trust short**
- **Goal / audience:** Build trust by stating limits plainly; skeptics, new users, partners/regulators.
- **Core message / format / channel:** “Penny is self-hosted software, not a bank, adviser or licensed service — and it is honest about its limits.” 60s 16:9 + 30s vertical; trust center, FAQ, YouTube, GitHub, pinned social.
- **Script / storyboard:** Typographic cards: not a bank · not a licensed financial service · not financial, tax, pension or investment advice · not an open-banking provider · no account with us · not in app stores · bank sync is beta and may breach bank terms · installer is unsigned · AI is optional and may be wrong. Close: “What it is: local-first software for one clear household picture.”
- **Visual / production:** Calm dark stage, typography, small real UI proof; no scare music; citations.
- **Compliance / approval:** R2/R3. Exact approved language; legal review; no “we never”; no “10/10.”
- **Distribution:** Trust center, FAQ, YouTube, support macro, social.
- **Metrics:** Comprehension; support volume on “is this a bank/adviser?”; qualitative trust; zero claims violations.

### M21 · LAUNCH-GA — “Your money, your computer, one clear picture”
**GATED · Market-GA launch film, only after gates close**
- **Goal / audience:** Public launch when the product is actually market-ready; broad Israeli households + OSS/technical audience.
- **Core message / format / channel:** “Your money, your computer, one clear picture.” 60–75s 16:9 + 20s teaser, Hebrew/English; YouTube, website, social, launch communities.
- **Script / storyboard:** 0–8s fragmented money; 8–25s one place (home/budget); 25–42s less busywork (sync/import, rules); 42–55s find money you may be losing (estimate, not advice); 55–65s data stays home/open source/export; 65–75s CTA + disclaimers.
- **Visual / production:** Product-led, real demo data, no stock people/fake counts/logos; 9:16 teaser; premium but quiet.
- **Compliance / approval:** Only after signed installers, external legal/privacy review, pen test, beta cohort, real-device matrix close. Claims lock; no “10/10” or market claim without MKT-07 method; no market claims beyond evidence.
- **Distribution:** Launch day, YouTube, site, OSS communities; paid only after readiness.
- **Metrics:** Aggregate downloads/demo clicks; activation in consented cohort; support load; no P0 incidents. No vanity user counts.

### M22 · RELEASE-UPDATE — “What’s new in [version]”
**P1 · Recurring release video; usable now**
- **Goal / audience:** Communicate changes accurately and reduce support; existing users.
- **Core message / format / channel:** “Here is what changed in this release, and what to know before updating.” 30–60s; GitHub release, in-app What’s New, YouTube.
- **Script / storyboard:** Max 3 changes from `CHANGELOG.md`, 5–8s real UI each; backup/upgrade note; link to release notes; for v2→v3 mention backup formats/rollback; no versioned download URL.
- **Visual / production:** Real UI of the tagged build; version generated from release metadata; no evergreen branding claims.
- **Compliance / approval:** R1/R2. Changelog-only; no unshipped features; state engineering-release vs market-GA status when relevant.
- **Distribution:** Release notes, in-app What’s New, YouTube.
- **Metrics:** Views; support tickets; update adoption (aggregate if available).

### M23 · TEST-HOUSEHOLD — “An early household story”
**GATED · Testimonial, only with real consent**
- **Goal / audience:** Provide authentic social proof only after real users; undecided households.
- **Core message / format / channel:** “A real household describes one job Penny made clearer — in their words, with limits.” 60–90s + 30s cut; website only after homepage direction changes, YouTube, social/ads after legal.
- **Script / storyboard:** Consent caption → participant intro (name/role optional) → before (spreadsheet/tabs) → one concrete job (monthly budget/import) → product screen (demo or consented data) → what they would tell a friend → limits. No scripted praise.
- **Visual / production:** Original interview footage, no stock people; captions; product b-roll; no balances, account numbers or real bank details.
- **Compliance / approval:** Written consent per MKT-01 consent template; fact-check every claim; no advice/earnings claims; disclose any incentive; raw recordings deleted after 90 days; recruit from beta waitlist, not maintainer contacts.
- **Distribution:** Only after consent + owner approval for homepage; YouTube/social/ads.
- **Metrics:** Consent record complete; comprehension; qualitative trust; outbound clicks. Do not fabricate conversion lift.

**Testimonial variants (both GATED; same consent, fact-check, no-real-data and 90-day deletion rules as M23):**

| Variant | Goal / audience | Core message / format / channel | Script / storyboard | Visual / production | Compliance / distribution | Metrics |
|---|---|---|---|---|---|---|
| T01 · Couple, one household | Show shared-household value to couples | “Two people, one shared household, each with their own screen — and the data is shared.” 45–60s, YouTube/social; homepage only after G7. | Both partners consent → profile switch → shared budget and split expense → each person’s layout/accessibility → what they would tell another couple. | Original footage; no stock family; both participants on camera or voice; demo/consented UI; no balances. | Both partners consent; clarify profiles share data (not private accounts); no advice/earnings claims; no homepage before G7. | Consent complete; comprehension of shared-data model; outbound clicks. |
| T02 · Contributor / self-hoster | OSS recruiting and technical trust | “Why I use or contribute to Penny: open code, tests, honest limits.” 45s, GitHub/LinkedIn/YouTube. | Contributor intro → what they inspected/fixed → repo/test/security proof → what is still open. | Original interview + repo/UI b-roll; no real bank data; no stakeholder logos. | Contributor consent; no “audited/certified”; do not imply pen test complete; disclosure of any paid work. | Repo clicks, contributor inquiries, qualitative trust. |

---

## 6. Acquisition and performance creative

**Gate:** Do not run paid media until the market-GA gates in Section 10 close. Organic versions of these concepts may be used earlier to test hooks. No tracking pixels/retargeting on the site or app; measure with platform-native metrics, aggregate GitHub downloads and consented survey/cohort data. No competitor names, fake balances, fake urgency, “guaranteed savings” or “bank-grade” security. All paid scripts need R2 (claims/legal) and R3 (security) sign-off.

**Hook bank for testing:** “Five tabs open, and you still don’t know what’s left this month.” · “Your bank already exports the data. Penny turns it into a month you can read.” · “The spreadsheet isn’t the problem. Rebuilding it every month is.” · “Your bank password should not live on someone else’s server.” · “One yearly estimate of where you may be overpaying — then check it yourself.” · “Free, open source, and it runs on your computer.” · “Ask your money a question. See where the answer came from.” · “No app store. No pressure. Here’s how phone access actually works.”

### A1 · “The monthly spreadsheet”
- **Goal / audience:** Acquire spreadsheet-fatigued Israeli households; Meta/Instagram Reels and YouTube Shorts/Google Video.
- **Core message / format / length:** “Your bank exports don’t have to become a monthly spreadsheet.” 20–30s, 9:16 priority, 1:1 and 16:9 cuts; 6s hook variants.
- **Script / storyboard:** 0–3s messy spreadsheet/five tabs; 3–8s import/sync into sorted transactions; 8–16s budget pace + upcoming charges; 16–22s local boundary + export; 22–30s “Try the demo” + disclaimer.
- **Visual / production:** Real demo UI, simple spreadsheet-to-clean-surface motion; persistent demo-data badge; no fake “before/after” balances; captions.
- **Compliance / approval:** R1/R2/R3. No “save thousands,” “automatic forever,” “secure”; bank sync beta/ToS note in caption/end card; estimates not advice.
- **Distribution:** Paid social/search after GA; organic Shorts/Reels now; link to demo or `releases/latest`.
- **Metrics:** 3s hold, completion, outbound CTR, cost per outbound click, download trend (directional); no site pixel attribution.

### A2 · “Your bank password should not live on someone else’s server”
- **Goal / audience:** Trust-led acquisition to privacy-minded bank customers; YouTube, Meta, LinkedIn.
- **Core message / format / length:** “Your data stays on your computer; bank credentials are encrypted locally and sent only to your bank during sync.” 30s, 16:9 + 9:16.
- **Script / storyboard:** 0–4s password/server fear (no fake breach visuals); 4–14s local boundary and AES-256-GCM credentials; 14–22s optional connections are off until enabled; 22–30s demo/download + trust-center line.
- **Visual / production:** Boundary-map animation, actual security settings UI, no hacker imagery, no padlock cliché overload.
- **Compliance / approval:** R2/R3. No “never leaves,” “anonymous,” “bank-grade,” “end-to-end.” Mention optional heartbeat only if the ad claims total data flow; keep the claim scoped.
- **Distribution:** Paid after GA; organic YouTube/LinkedIn now.
- **Metrics:** 3s hold, CTR, trust survey (“where does data live?”), outbound clicks.

### A3 · “The money you’re not checking”
- **Goal / audience:** Savings-finder interest to fee/pension-aware households; Meta/YouTube; **requires legal review**.
- **Core message / format / length:** “One estimate of where you may be overpaying — fees, duplicate insurance, idle cash. Estimate, not advice.” 20–25s, 9:16 + 1:1.
- **Script / storyboard:** 0–3s “Where is money quietly leaking?”; 3–10s demo annual estimate builds from rows; 10–17s one item with evidence + next step; 17–24s “You decide; Penny doesn’t cancel or move anything” + disclaimer.
- **Visual / production:** Real savings UI, persistent “Demo data” and “Estimate, not advice”; no jackpot/coins; no real user figures.
- **Compliance / approval:** R1/R2/R3. Never “we found you ₪X,” “save ₪X,” “cancel this policy,” “recommended.” No paid placement until GA + legal sign-off.
- **Distribution:** Organic feature video now; paid gated.
- **Metrics:** Compliance sign-off; comprehension; outbound clicks; support questions. Do not optimize on claimed savings.

### A4 · “Free, open source, on your computer”
- **Goal / audience:** OSS/developer/privacy community; Reddit, LinkedIn, YouTube, GitHub.
- **Core message / format / length:** “MIT open source. No sign-up. No subscription. Inspect it, export your data, leave whenever you want.” 15–20s, 16:9 + 9:16.
- **Script / storyboard:** 0–4s repo/MIT license; 4–10s app overview; 10–15s export/wipe; 15–20s demo/GitHub CTA.
- **Visual / production:** Repo and UI captures, current CI badge, no hardcoded test count, no “free forever” claim.
- **Compliance / approval:** R1–R3. “Free” refers to Penny; optional AI providers/CLI plans may cost money; no “no costs at all.” No “audited.”
- **Distribution:** Organic OSS communities now; paid only if targeting developer audiences post-GA.
- **Metrics:** Outbound GitHub/demo clicks, stars/forks trend, contributor inquiries.

### A5 · “From bank export to one clear picture”
- **Goal / audience:** High-intent search/YouTube demand for bank exports and budgeting; Google/YouTube search.
- **Core message / format / length:** “If your bank can export it, Penny can import it — then show you the month.” 15–30s, 16:9 + 9:16.
- **Script / storyboard:** 0–3s search-intent problem; 3–10s import file/smart sheet; 10–18s sorted transactions + home; 18–25s budget/forecast; 25–30s demo/download + disclaimer.
- **Visual / production:** Actual import and home UI, no unsupported bank claims, captions, demo data.
- **Compliance / approval:** R1/R2. No “works with every bank/file”; no competitor names; no “100% accurate.”
- **Distribution:** Search/YouTube after GA; organic import tutorial now.
- **Metrics:** Qualified outbound clicks, import-video completion, support-ticket themes.

**Testing plan:** 3 hooks × 2 proof styles (product-led vs trust-led) × 2 CTAs (demo vs download); refresh monthly; kill any creative that misleads, triggers complaints or requires a claim we cannot source. Do not use “financial advice” framing, fake testimonials or dramatized bank failures.

---

## 7. Lifecycle and retention videos

**Shared fields for all lifecycle episodes:** **Audience:** existing users, segmented by real product state (not surveillance); **format:** 30–60s, 16:9 or 1:1, captioned; **channels:** in-app onboarding/home cards, help center, optional Telegram if the user enabled it, email only if a consent-based list exists (no newsletter gate); **production:** actual UI from the pinned release, demo or consented data, calm motion, no fake alerts; **compliance:** R1/R2/R4, estimates-not-advice and privacy qualifiers, no shaming/urgency/gamification, no “you’re losing money”; **distribution:** contextual, one CTA per episode, suppress if the job is already done; **metrics:** activation/retention from consented beta cohort (`MKT-02` targets: ≥70% first sync/import within 48h, ≥40% week-4 session), support-ticket deflection, task success. Never use dark-pattern re-engagement.

| ID | Trigger / audience | Goal and core message | Script / storyboard | CTA and success metric |
|---|---|---|---|---|
| L01 | First run, before/during onboarding | Increase completion: “Three steps from install to your first clear month.” | Welcome → connect/import → review/first home; show time-to-value, not feature tour. | Open install/connect videos; onboarding completion. |
| L02 | No successful sync/import after 48h | Remove password barrier: “No bank password? Start with one statement file.” | One file → import preview → categorized month; mention no passwords. | Open `M14`; first sync/import ≤48h. |
| L03 | First data arrived, no budget set | Activate budget: “Turn your first month into a budget built from your own average.” | Budget screen → build from average → adjust one category → pace view. | Open `M04`; budget created. |
| L04 | Week 2, data present | Drive a safe next step: “Check one item on Money on the table — an estimate, not advice.” | One row with source/as-of → next step → mark done; no promise of savings. | Open `M06`; report opened / next step marked. |
| L05 | Month end / recap available | Habit and calm reflection: “Your month in one minute, no shame.” | Recap headline → income/spend/savings rate → one next step; no streak or ranking. | Open recap; return session; opt-out respected. |
| L06 | Day 14 or before an update | Protect continuity: “A backup you never tested isn’t a backup.” | Encrypted backup → restore drill → export/wipe; note disk encryption. | Open `M16`; backup set and restore tested. |
| L07 | After an update | Reduce confusion: “What changed in this release, and what to know before updating.” | Three changes from `CHANGELOG` + upgrade/backup note. | Reuse `M22`; release-note views, support tickets. |

---

## 8. Social cutdowns, app store and website

### 8.1 Social cutdown system

**Shared fields:** 9:16 1080×1920 and 1:1; 15–30s (devlog 45–90s); burned-in captions + SRT/VTT; platform-safe zones; licensed audio only; **channels:** YouTube Shorts, Instagram Reels, TikTok (organic test only), LinkedIn, GitHub; **production:** cut only from approved masters, zoom/re-frame UI for vertical, keep demo-data badge visible; **compliance:** cutdowns inherit the master’s approval plus R2/R4 check; never cut a qualifier out of context; **distribution:** 3 hook variants per master where possible; pinned comment “Demo data; not financial advice”; link to demo/feature page; **metrics:** 3s hold, completion, outbound clicks, comments asking genuine questions (not vanity likes). No reposting stale calculator figures or outdated UI.

| Series | Goal / audience | Core message | Format / script direction | Channel / metrics |
|---|---|---|---|---|
| S1 · “Feature in 15” | Awareness/consideration; households and evaluators | One proof per clip: “Here is one thing Penny does.” | 15–20s: 2s hook → 10s real UI proof → 3s CTA; cut from `M02`, `M04`, `M05`, `M12`, `M14`, `M15`; no voiceover required. | Shorts/Reels/TikTok/LinkedIn; hold, completion, outbound clicks. |
| S2 · “Myth vs Penny” | Answer objections without competitor names | “Free means ads?” No. “Local means no sync?” Optional sync + file import. “AI is required?” No. “No app store means unusable on phone?” Honest PWA path with limits. | 20–30s: myth on screen → product proof → one-line limit; use only approved claims; R2 review each. | Shorts/Reels/LinkedIn; hold, saves/shares, outbound clicks. |
| S3 · “Build in public” | OSS/developer trust | Why local-first, what is open, what is still unfinished. | 45–90s founder/engineer talking over repo/UI; show tests, security policy, open external items; no hype. | LinkedIn/YouTube/GitHub; completion, repo clicks, contributor inquiries. |
| S4 · “One question, one answer” | Show product utility and evidence | “Ask your money a question; see where the answer came from.” | 20–30s: question → Pip evidence panel/as-of → answer → “optional; outputs may be wrong.” Do not show write actions. | Shorts/Reels; hold, completion, support questions. |

**Cutdown matrix:** `M02` → 3× S1 + 1× S2 · `M04` → 1× S1 · `M06` → 1× S2 (legal review; no paid cut without disclosure) · `M12` → 2× S1 · `M14` → 1× S1 + 1× S2 · `M17` → 1× S2 · `M18` → 2× S2 + 1× S1 · `M20` → 2× S2 · `M22` → 1× S3. Cadence: publish only from approved inventory; refresh calculator/legal clips annually or when rules change.

### 8.2 App store and website videos

**No native app store video now.** Penny has no App Store/Play listing; store submission is explicitly open/out of scope (`docs/v3/final-release.md:22-24,95-107`; `README.md:140-150`). Do not use App Store/Google Play badges or imply availability. The current mobile deliverable is `M17` (PWA/private remote access) plus `M01`/`M02` for the website.

**STORE-01 · Native store preview (future, GATED)**
- **Goal / audience:** Store listing conversion once a native companion exists; App Store/Play browsers.
- **Core message / format / length:** “Your household’s money, one clear picture — with the privacy limits shown.” 15–30s, 1080×1920, no fake phone frame UI or unshipped features.
- **Channel / script:** App Store/Google Play preview + store screenshots; first 3s value, 5–8s core flow (home → budget → one insight), end card with real availability; use actual native build.
- **Visual / production:** Real device capture from the shipped native build; localized Hebrew/English; captions; store-compliant metadata and privacy labels; no “free” claim if store terms or future pricing change.
- **Compliance / approval:** R1–R3 + store review + legal; all claims must match shipped native app; no “licensed,” “bank-grade,” “AI adviser.” Do not produce before the native app, signing identity, store accounts and reviewer access exist.
- **Distribution / metrics:** Store listing; impressions, product-page views, conversion rate, crash-free/retention from store console.

**Website video rules:** keep hero loops self-hosted and muted; replace `tour-he/en.webm` only after review; use click-to-load for third-party players; keep text visible without motion; never place a video where it blocks the demo or download CTA; no newsletter gate.

---

## 9. Help center, developer and community videos

**Shared fields:** **Format:** 16:9 screen capture, 45–120s (dev/community longer), 1080p60, captions + transcript; **production:** real UI from pinned release, demo data, cursor spotlight, no live bank/credentials; **channels:** help center/guide pages, YouTube (unlisted or public playlist), GitHub/docs; **compliance:** R1–R3, task-focused, repeat qualifiers where the task touches estimates/AI/security; **distribution:** embed beside the matching text guide, link from support macros, no autoplay; **metrics:** task success, support-ticket deflection by topic, help-page exits, qualitative feedback.

| ID | Goal / audience | Core message | Script / storyboard | Channel / metrics |
|---|---|---|---|---|
| H01 · Read your home screen | New users; reduce “what am I looking at?” tickets | “One screen: what came in, what went out, what needs attention.” | 45–60s: highlight home tiles one by one using exact labels; show Focus/quiet view if present; no feature dump. | Help center/onboarding; task success, tickets. |
| H02 · Fix a failed bank sync | Users with sync errors | “Check connection/2FA, retry, or import a statement; no data is lost.” | 60–90s: common failure states → OTP/2FA guidance → retry → import fallback → support file (no real data). | Help/YouTube; sync tickets, fallback rate. |
| H03 · Backup, restore, export, wipe | Privacy-minded users | “Your data, your exit: encrypted backup, tested restore, full export, full wipe.” | 90s: create backup → restore drill → export → wipe warning; note v2/v3 backup formats differ. | Help/trust; restore success, tickets. |
| H04 · Privacy mode and accessibility | Users sharing screens; accessibility users | “Hide amounts instantly; adjust text, contrast, motion and readable font per profile.” | 45–60s: shortcut for privacy mode; Alt+A menu; text size, contrast, reduced motion; show captions. | Help/accessibility page; task success, a11y feedback. |
| H05 · Connect the Telegram bot | Users wanting updates away from PC | “Optional private bot; summaries, reminders and OTP; messages pass through Telegram.” | 60–75s: BotFather → token in Settings → Start → chat commands; note computer on, app lock, hide amounts. | Help/feature; setup completion, tickets. |
| D01 · Add a bank connector | Contributors/developers | “How to add or fix a scraper safely, with fixtures and tests.” | 3–5 min: repo tour → connector contract/docs → fixture → test → PR checks; no real bank accounts. | GitHub/YouTube; contributor PRs, docs visits. |
| D02 · How Penny is tested | Technical evaluators | “Money, security and restore paths are tested in public.” | 90s: test layers, CI, restore drill, security gates; use current CI badge, no hardcoded counts. | Website/GitHub/LinkedIn; repo clicks, questions. |
| C01 · Community demo / AMA | OSS/community, prospective users | “Show the real product, answer questions, state limits.” | 20–30 min live/recorded: demo workspace only; no real user data in Q&A/screens; edit into 3–5 shorts. | YouTube/GitHub; attendance, clip retention, repo/demo clicks. |

---

## 10. Localization and release gates

### 10.1 Hebrew first

- Hebrew is the source language, not a translation of English. Write scripts in Hebrew first, adapt to English second, and keep the same visual hierarchy.
- Mirror layouts, motion, callouts and before/after direction for RTL. Money, URLs and code stay LTR isolated; never let mirrored brackets or punctuation corrupt amounts.
- Use real UI labels from `src/i18n/messages/he.json` / `en.json` and approved terms from `docs/i18n/glossary.md`: פנסיה, קופת גמל, קרן השתלמות, נקודת זיכוי, מע״מ, מס הכנסה, ביטוח לאומי, פיצויי פיטורים, משכנתה. Do not invent synonyms.
- Hebrew voiceover by a native speaker; Hebrew captions separately timed. Do not burn Hebrew text into the master if an English version is planned.
- “Demo data” badge localized: “נתוני הדגמה” / “Demo data.”
- Hebrew/English feature pages and trust pages exist; keep them in parity (`docs/qa/evidence/external/mkt-04-native-review.md` for the Russian exception).

### 10.2 English

- Full English adaptation for the `/en/` site, GitHub/developer audience and international OSS. Keep Israeli context, shekels and local terms; do not replace examples with US tax/currency examples.
- Use UI labels from `en.json`; same claims, qualifiers and end cards.
- English is not an excuse to make broader claims than the Hebrew version.

### 10.3 Russian and Arabic

- **Russian is gated.** Some Russian UI/error/trust/offer copy exists and the site has Russian trust pages, but native review (`MKT-04`) is open and repository documentation still describes the app interface as Hebrew/English (`docs/qa/evidence/external/mkt-04-native-review.md`; `docs/BENEFITS.md:150-155`). Do not publish Russian product walkthroughs or machine-translated voiceover before a native finance-product reviewer signs the glossary and interface. After sign-off, start with trust/security and onboarding, then feature videos.
- **Arabic is explicitly out of scope** for this release; interface falls back to English and fallback is documented (`docs/qa/evidence/external/mkt-04-native-review.md:3`). Do not produce Arabic video or imply Arabic support.

### 10.4 Localization production rules

- One editable master with separate text/audio layers; export locale versions from the same cut. No translated subtitle over Hebrew UI unless the UI itself is localized.
- Text expansion: English/Russian strings are longer; leave 20–30% breathing room in graphic cards and buttons.
- Captions and transcripts per locale; open captions for social; RTL line breaks tested on phone.
- Calculator and tax videos carry the valid year and source; schedule annual review. If the year changes, re-render or unpublish — do not leave stale figures online.
- Voiceover: native speaker, calm pace, correct product/term pronunciation; no synthetic voice without disclosure and approval.

### 10.5 Release gates for video

| Gate | What must be true | Blocks |
|---|---|---|
| G1 Brand | One approved palette/logo lockup; font/assets cleared; motion/caption templates approved | All rendering |
| G2 Claims | Script, storyboard, captions and thumbnails pass the claims table; R2 sign-off recorded | All public videos |
| G3 Security/privacy | Data-flow, encryption and optional-connection wording verified by R3; no real data anywhere | Trust, install, bank, AI, backup and ad videos |
| G4 Market GA | Signed installers/notarization, external pen test and legal/privacy review, beta cohort (`MKT-02`), real-device matrix (`PLAT-02`), market-claim method (`MKT-07`) closed | `M21`, paid media, public launch, broad testimonials |
| G5 Native Russian | `MKT-04` native reviewer signs glossary/interface | Russian product videos |
| G6 Native app/store | Native companion shipped, signing identity and store accounts/reviewer access exist | `STORE-01` |
| G7 Homepage testimonials | Owner changes locked homepage direction and approves placement | Homepage testimonial distribution |

---

## 11. Practical roadmap

No calendar estimates are given; sequence is by dependency and exit criteria.

| Phase | Priority | Videos | Exit criteria |
|---|---|---|---|
| **Phase 0 · Foundations** | P0 | Prepare capture kit, motion/caption/disclaimer templates, claims/approval forms, channel owners; audit existing `tour-he/en.webm` and screenshots | G1/G2/G3 scripts signed; demo workspace captured; no real data; stable links verified |
| **Phase 1 · Trust and activation** | P0 | `M01`, `M02`, `M12`, `M13`, `M14`, `M15`, `M18`, `M20`, `H01`, `H02`, lifecycle `L01`–`L02` | Website hero/tour + install/connect/import/trust pages updated; YouTube/help published; support-ticket themes tracked |
| **Phase 2 · Depth and retention** | P1 | `M03`, `M04`, `M06`, `M08`, `M11`, `M16`, `M17`, `M22`, `H03`–`H05`, `L03`–`L07`, social `S1`/`S2` cutdowns | Feature and helper pages updated; consent-based beta shows activation/retention learning; stale assets retired |
| **Phase 3 · Depth, OSS and community** | P1/P2 | `M05`, `M07`, `M09`, `M10`, `M19`, `D01`, `D02`, `C01`, `S3`/`S4`, `M23` preparation/recruitment | Contributor/community content live; testimonial consent process ready; calculator yearly refresh owner assigned |
| **Phase 4 · Market GA and acquisition** | GATED | Close G4; produce `M21`, final `M23`/household variants, paid versions of `A1`–`A5` | Gates closed; legal/claims sign-off; measurement plan approved (no site pixels); launch readiness review |
| **Phase 5 · Future** | GATED | Native Russian set after G5; `STORE-01` after G6; homepage testimonial variant after G7 | Respective gate closed; native app/store assets exist |

**If only a minimal library can be produced:** ship Phase 1 exactly, then `M04`, `M06`, `M08`, `M16`, `M17`, `H02`, `L06` and S2 cutdowns. That covers installation, fallback, first value, trust, budget, savings check, AI safety, protection, phone expectations and the most common support failure.

---

## 12. Production workflow and approval

### 12.1 Workflow

1. **Brief and source map.** One-page brief: audience/job, single message, format, CTA, locale, source files, demo route, risky words. Every factual sentence gets a source path or a UI shot reference.
2. **Script and storyboard.** Table columns: time, visual, Hebrew VO/on-screen, English adaptation, UI source, claim/source, qualifier, approval notes. Lock storyboard before capture.
3. **Pre-production approval.** R1 product accuracy, R2 claims/legal, R3 security/privacy as applicable; run the claims table and the “never use” list. No capture of unsupported features.
4. **Capture.** Record from a pinned release in the demo workspace; log shots; capture light/dark and he/en as needed; confirm demo-data labels; blur local identifiers. Do not mix v2 and v3 UI in one film.
5. **Edit masters and derivatives.** Apply motion kit; one authored moment per idea; add captions, source tags, qualifiers and end card; keep audio stems and text layers editable.
6. **QA.** Frame-by-frame factual check; claims scan of script/captions/title/thumbnail; privacy scan for real data; accessibility (caption accuracy, contrast, no >3 Hz flashing, audio levels); RTL/LTR check; link check (`releases/latest`, no versioned URLs).
7. **Publish.** Use naming convention; upload transcript; set thumbnail/title/caption; stable links; click-to-load embeds; no tracking pixels.
8. **Measure, review, refresh.** Review platform metrics, support themes, beta activation and survey feedback; retire/refresh stale videos; update yearly calculator/tax clips.

### 12.2 Approval matrix

| Code | Reviewer | Scope | Required for |
|---|---|---|---|
| R1 | Product owner / maintainer | Feature accuracy, UI labels, flow, demo mode | Every video |
| R2 | Claims/legal owner; external counsel once engaged | Financial/legal wording, disclaimers, comparisons, offers, launch claims | Every public video; mandatory for `M06`, `M07`, `M10`, `M11`, `M18`, `M20`, `M21`, `M23`, all ads, testimonials |
| R3 | Security/privacy owner | Data flows, encryption scope, remote access, AI, heartbeat, bank credentials | `M12`–`M18`, `M20`, `M22`, ads, dev/community, any security claim |
| R4 | Hebrew/English editor; native Russian reviewer later | RTL, labels, glossary, tone, caption quality | Every localized version |
| R5 | Accessibility reviewer | Captions, transcripts, contrast, flashing, audio description/text alternative | Every video |
| R6 | Brand/visual owner | Palette, logo, motion, layout, thumbnail consistency | Masters and ad creative |

**Important:** internal sign-off does not replace the open external legal/privacy review once counsel is engaged. For public market claims, MKT-07 requires method, sample, date, limits and conflicts published with the claim (`docs/qa/evidence/external/mkt-07-market-claim.md`).

---

## 13. Execution checklist

### Decisions and ownership
- [ ] Name owners for content, product accuracy (R1), claims/legal (R2), security/privacy (R3), Hebrew/English editorial (R4), accessibility (R5), brand (R6), channel publishing and measurement.
- [ ] Approve video palette: recommend `#1657ff` / `#7fb0ff` from `src/app/tokens.css`, or explicitly adopt homepage POC `#1440e6` / `#7fa0ff`.
- [ ] Approve whether video files live in a marketing asset repo or in-repo folder; never commit real data or secrets.
- [ ] Decide video hosting/embed approach: self-hosted WebM/MP4 for web loops; click-to-load for third-party players; captions/transcripts.

### Compliance and content
- [ ] Turn Section 2.5 into a one-page claims card on set and in the edit.
- [ ] Create disclaimer end cards and badges: demo data, beta, estimate-not-advice, general information, affiliate, unsigned installer, AI optional.
- [ ] Write and approve scripts for P0 videos before capture.
- [ ] Confirm no competitor names; no “recommended/best/guaranteed/secure/certified/anonymous/E2E” language.
- [ ] Review existing `website/assets/tour-he.webm`, `tour-en.webm`, `website/demo/*/*.webp` and `public/screenshots/*` for stale UI/claims; replace only after review.
- [ ] Confirm homepage direction before placing any testimonial there.

### Assets and capture
- [ ] Prepare a pinned release demo workspace with `npm run demo:readonly`; fixed date; Hebrew and English; light/dark; no real data.
- [ ] Capture the UI shot library; log route, release, locale, theme, date and demo-data confirmation.
- [ ] Build motion, lower-third, caption, badge and end-card templates.
- [ ] License music/SFX; book Hebrew and English voice talent; use approved glossary pronunciation.
- [ ] Build thumbnail rules: real UI, no fake balances/urgency/people, clear product + one message.

### Distribution and measurement
- [ ] Confirm/create owned channels and publish owner (YouTube, GitHub, help center; social accounts only if owner approves).
- [ ] Use stable links: demo, `releases/latest`, feature/trust pages; no versioned download URLs.
- [ ] Approve no-pixel measurement plan: platform aggregate metrics, GitHub downloads (directional), 5-second comprehension tests, consented beta cohort, support-ticket themes.
- [ ] Set review cadence: monthly performance review; annual calculator/tax refresh; re-capture on major UI release.

### External gates
- [ ] Track G4 blockers: signed/notarized installers, external pen test, legal/privacy review, real-device matrix, beta cohort, MKT-07 method if making a “10/10” or equivalent claim.
- [ ] Track G5 (native Russian review), G6 (native app + store), G7 (homepage testimonials).

---

## 14. Missing information and decisions before production

The plan is implementation-ready for Phases 0–3 with the defaults below. These exact inputs are not in the repository and should be confirmed by the owner; they do **not** block the recommended first six videos:

| Missing input | Why it matters | Recommended default | Blocks |
|---|---|---|---|
| Video palette decision (`#1657ff` token vs `#1440e6` homepage POC) | Assets must match the approved brand; both appear in repo | Use canonical token palette `#1657ff` / `#7fb0ff`; revisit only if site direction changes | All rendering |
| Paid media budget, ad accounts, target geos/audiences | Cannot finalize media plan, creative volume or cost targets | Organic-first; no paid media before G4; run paid only as a small, source-reviewed pilot | `A1`–`A5` paid |
| Existing marketing channels/accounts and publishing owner | No evidence of active social/YouTube/email accounts | Create only owned YouTube/help/GitHub presence; add social accounts when an owner can maintain them | Distribution schedule |
| Customer testimonial participants and consent | Repo explicitly has no verified testimonials; `MKT-02` cohort not open | Recruit 2–3 beta households from the waitlist after G4; consent + playback approval before publishing | `M23`, couple/contributor variants |
| External legal/privacy reviewer and pen-test vendor | G4 requires external evidence; internal review is not counsel | Engage before market-GA; keep Phases 0–3 internal-review only | `M21`, paid ads, broad launch |
| Market-GA date and closure of open external items | Launch/ads timing depends on signing, pen test, legal, beta, device matrix | Publish only product/trust/activation video now; hold launch film | `M21`, ads |
| Native app roadmap, signing identity, store accounts | App-store preview needs a shipped native app and reviewer access | No store video now; keep PWA video (`M17`) as mobile answer | `STORE-01` |
| Russian go/no-go and native reviewer | `MKT-04` open; Arabic out of scope | Confirm Russian market only if a native finance-product reviewer can sign; otherwise he/en only | Russian videos |
| Video hosting/embed and analytics stance | Site has no analytics and static hosting; video measurement must respect that | Self-host web loops; click-to-load third-party; no pixels; aggregate metrics + surveys | Measurement plan |
| Brand audio/voice budget and licenses | No audio identity or music licenses in repo | Licensed calm beds; native Hebrew/English VO; no synthetic voice without approval | All audio |
| Homepage testimonial policy | Homepage direction currently forbids testimonials | Keep testimonials off homepage until owner changes the direction | `M23` homepage placement |

**Evidence map:** `README.md`, `README.en.md`, `docs/features.md`, `docs/install.md`, `docs/security.md`, `docs/BENEFITS.md`, `docs/strategy/north-star.md`, `docs/legal/claims.md`, `docs/legal/homepage-direction.md`, `docs/legal/israeli-privacy-assessment.md`, `docs/v3/final-release.md`, `docs/qa/v3.0-release.md`, `docs/qa/evidence/external/mkt-01-usability.md`, `mkt-02-beta-cohort.md`, `mkt-04-native-review.md`, `mkt-07-market-claim.md`, `plat-02-device-matrix.md`, `docs/i18n/glossary.md`, `src/i18n/messages/en.json`, `src/app/tokens.css`, and `docs/superpowers/specs/2026-12-04-homepage-premium-poc-design.md`.

