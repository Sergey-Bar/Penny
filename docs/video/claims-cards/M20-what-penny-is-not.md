# M20 — מה Penny היא — ומה היא לא / What Penny is — and is not

- **File stem:** `PEN-TRUST-NOT-60`
- **Slug:** `what-penny-is-not`
- **Priority / phase:** P0 / P0
- **Length:** 60 seconds, 16:9, 9:16, 1:1
- **Languages:** he, en
- **Voice:** no voice, no text-to-speech; captions shown on screen
- **Role:** compliance anchor; every trust page and campaign
- **Status:** internal draft, pending G1–G4 approvals (see [approvals.md](../approvals.md))

## Claims the video is allowed to make

Only what the product and the plan's source material support. No number, URL or behaviour is invented here.

### 6s — What Penny is — and is not.

- **On screen (he):** מה Penny היא — ומה היא לא. — כלי תוכנה מקומי לניהול כספים.
- **On screen (en):** What Penny is — and is not. — A local software tool for managing money.
- **Caption (he):** מה Penny היא ומה היא לא: כלי תוכנה מקומי לניהול כספים.
- **Caption (en):** What Penny is and is not: a local software tool for managing money.
- **Visual:** card

### 10s — Penny is not financial, pension or tax advice.

- **On screen (he):** Penny אינה ייעוץ פיננסי, פנסיוני או מיסויי. — היא מראה נתונים ומספרים, לא מחליטה במקומכם.
- **On screen (en):** Penny is not financial, pension or tax advice. — It shows data and figures; it does not decide for you.
- **Caption (he):** Penny אינה ייעוץ פיננסי, פנסיוני או מיסויי. היא מראה נתונים ומספרים, ואת ההחלטה אתם עושים.
- **Caption (en):** Penny is not financial, pension or tax advice. It shows data and figures; you make the decision.
- **Visual:** card

### 8s — Not a bank, an insurance agent or an investment adviser.

- **On screen (he):** לא בנק, לא סוכן ביטוח, לא יועץ השקעות. — Penny אינה מחזיקה את הכספים שלכם ואינה מבצעת פעולות בהם.
- **On screen (en):** Not a bank, an insurance agent or an investment adviser. — Penny does not hold your money and does not perform actions in your accounts.
- **Caption (he):** Penny אינה בנק, אינה סוכן ביטוח ואינה יועץ השקעות. היא אינה מחזיקה את הכספים שלכם ואינה מבצעת פעולות בהם.
- **Caption (en):** Penny is not a bank, an insurance agent or an investment adviser. It does not hold your money and does not perform actions in your accounts.
- **Visual:** card

### 8s — We say 'may', not 'will'.

- **On screen (he):** אומרים 'עשוי', לא 'בטוח'. — חיסכון הוא אומדן לפי הנתונים שהזנת.
- **On screen (en):** We say 'may', not 'will'. — Savings are an estimate based on the data you entered.
- **Caption (he):** כשמדברים על חיסכון אומרים עשוי לחסוך, לפי הנתונים שהזנת. זה אומדן, לא הבטחה.
- **Caption (en):** When we talk about savings we say 'may save', based on the data you entered. It is an estimate, not a promise.
- **Visual:** card

### 10s — Numbers with a year and a source.

- **On screen (he):** מספרים עם שנה ומקור. — מספרי מס והטבות מסומנים לפי השנה והמקור. בדקו כל מספר.
- **On screen (en):** Numbers with a year and a source. — Tax and benefit figures are marked with their year and source. Check every figure.
- **Caption (he):** כל מספר כספי מגיע עם מקור ותאריך. מספרי מס והטבות מסומנים לפי השנה והמקור, ואפשר לבדוק אותם מול המקור.
- **Caption (en):** Every money figure comes with a source and a date. Tax and benefit figures are marked with their year and source, and you can check them against the source.
- **Visual:** card

### 8s — Some things require setup.

- **On screen (he):** כמה דברים דורשים הגדרה. — AI דורש הגדרה. חיבור בנק בגרסת בטא. תצוגה מקדימה לפני שמירה.
- **On screen (en):** Some things require setup. — AI requires setup. A bank connection is in beta. Preview before saving.
- **Caption (he):** AI דורש הגדרה. חיבור בנק הוא בגרסת בטא, ויש תצוגה מקדימה לפני שמירה. בלי חיבור אפשר לייבא קובץ.
- **Caption (en):** AI requires setup. A bank connection is in beta, and there is a preview before saving. Without a connection you can import a file.
- **Visual:** card

### 10s — Check every decision against the source.

- **On screen (he):** בדקו כל החלטה מול המקור. — נסו את ההדגמה או הורידו בחינם. Penny אינה ייעוץ.
- **On screen (en):** Check every decision against the source. — Try the demo or download free. Penny is not advice.
- **Caption (he):** Penny היא כלי תוכנה, לא ייעוץ או שירות פיננסי. בדקו כל החלטה מול המקור. נסו את ההדגמה או הורידו בחינם.
- **Caption (en):** Penny is a software tool, not advice or a financial service. Check every decision against the source. Try the demo or download free.
- **Visual:** end

## Mandatory qualifiers

- **tax-sources:** yearly figures carry their year and source
- **ai-setup:** AI requires setup
- **beta-connection:** bank connection is beta and previewed
- **preview-before-save:** preview before saving is stated
- **setup-required:** requires setup is stated
- **savings-estimate:** savings are an estimate based on entered data
- **Demo badge (he):** דוגמה — נתוני הדגמה
- **Demo badge (en):** Example — demo data
- **Disclaimer (he):** Penny היא כלי תוכנה, לא ייעוץ פיננסי, פנסיוני או מיסויי. נתוני ההדגמה להמחשה בלבד.
- **Disclaimer (en):** Penny is a software tool, not financial, pension or tax advice. Demo data is for illustration only.

## Sources and demo data

- Product UI screens come from the public demo household only, pinned by `scripts/video/shots/shotlog.json`.
- UI shots used: none (typographic only).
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
