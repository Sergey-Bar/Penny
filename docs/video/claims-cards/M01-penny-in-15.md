# M01 — Penny ב-15 שניות / Penny in 15 seconds

- **File stem:** `PEN-WEB-HERO-15`
- **Slug:** `penny-in-15`
- **Priority / phase:** P0 / P0
- **Length:** 15 seconds, 16:9, 9:16
- **Languages:** he, en
- **Voice:** no voice, no text-to-speech; captions shown on screen
- **Role:** website hero loop
- **Status:** internal draft, pending G1–G4 approvals (see [approvals.md](../approvals.md))

## Claims the video is allowed to make

Only what the product and the plan's source material support. No number, URL or behaviour is invented here.

### 3s — All your household money. One picture.

- **On screen (he):** כל הכסף של הבית. בתמונה אחת. — חשבונות, כרטיסים, השקעות ופנסיה — במקום אחד.
- **On screen (en):** All your household money. One picture. — Accounts, cards, investments and pension — in one place.
- **Caption (he):** כל הכסף של הבית בתמונה אחת. חשבונות, כרטיסים, השקעות ופנסיה במקום אחד.
- **Caption (en):** All your household money in one picture. Accounts, cards, investments and pension in one place.
- **Visual:** shot (home) — demo badge on screen

### 3s — Spending pace against the plan.

- **On screen (he):** קצב הוצאה מול התוכנית. — תקציב לפי קטגוריה, לא רק סכום אחד.
- **On screen (en):** Spending pace against the plan. — A budget per category, not one lump sum.
- **Caption (he):** תקציב לפי קטגוריה מראה קצב הוצאה מול התוכנית, לא רק סכום אחד.
- **Caption (en):** A budget per category shows spending pace against the plan, not one lump sum.
- **Visual:** shot (budget) — demo badge on screen

### 3s — What's already on its way.

- **On screen (he):** מה שכבר בדרך. — חיובים קבועים ותזרים — לפני שהם מפתיעים.
- **On screen (en):** What's already on its way. — Recurring charges and cash flow — before they surprise you.
- **Caption (he):** חיובים קבועים ותזרים מוצגים מראש, לפני שהם מפתיעים.
- **Caption (en):** Recurring charges and cash flow are shown ahead of time, before they surprise you.
- **Visual:** shot (ahead) — demo badge on screen

### 3s — Money on the table.

- **On screen (he):** כסף על השולחן. — פנסיה, ביטוח והטבות — לפי הנתונים שהזנת.
- **On screen (en):** Money on the table. — Pension, insurance and benefits — based on the data you entered.
- **Caption (he):** כסף על השולחן: פנסיה, ביטוח והטבות לפי הנתונים שהזנת.
- **Caption (en):** Money on the table: pension, insurance and benefits based on the data you entered.
- **Visual:** duo (optimizations + pension) — demo badge on screen

### 3s — Your data stays with you.

- **On screen (he):** הנתונים נשארים אצלכם. — נסו את ההדגמה או הורידו בחינם.
- **On screen (en):** Your data stays with you. — Try the demo or download free.
- **Caption (he):** הנתונים נשארים על המחשב שלכם. נסו את ההדגמה או הורידו בחינם.
- **Caption (en):** Your data stays on your computer. Try the demo or download free.
- **Visual:** end (privacy) — demo badge on screen

## Mandatory qualifiers

- **demo-data:** demo data badge on every product-UI scene
- **savings-estimate:** savings are an estimate based on entered data
- **Demo badge (he):** דוגמה — נתוני הדגמה
- **Demo badge (en):** Example — demo data
- **Disclaimer (he):** Penny היא כלי תוכנה, לא ייעוץ פיננסי, פנסיוני או מיסויי. נתוני ההדגמה להמחשה בלבד.
- **Disclaimer (en):** Penny is a software tool, not financial, pension or tax advice. Demo data is for illustration only.

## Sources and demo data

- Product UI screens come from the public demo household only, pinned by `scripts/video/shots/shotlog.json`.
- UI shots used: `home`, `budget`, `ahead`, `optimizations`, `pension`, `privacy`.
- Copy sources: the video content plan, the product UI strings in `src/i18n/messages`, and the repository docs it cites.
- Never-use list: checked automatically by `scripts/video/claims.mjs` and `npm run video:check`.

## Stable links

- **Demo:** https://penny-demo-wdzc.onrender.com/
- **Download:** https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1
- **Site:** https://sergey-bar.github.io/Penny/

## Approval

| Gate | Requirement | State |
| --- | --- | --- |
| G1 | Script, storyboard and super list approved before capture | pending |
| G2 | R2 sign-off against this card before any public video | pending |
| G3 | Captions, contrast, 16:9 and 9:16 safe areas checked | pending |
| G4 | Final render pass: sound, caption sync, on-screen badges, disclaimer and stable links | pending |
