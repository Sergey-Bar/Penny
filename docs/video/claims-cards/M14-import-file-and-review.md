# M14 — מייבאים דוח קובץ ובודקים לפני שמירה / Import a statement file and review before saving

- **File stem:** `PEN-FILE-75`
- **Slug:** `import-file-and-review`
- **Priority / phase:** P0 / P0
- **Length:** 75 seconds, 16:9, 9:16
- **Languages:** he, en
- **Voice:** human Hebrew first, then English
- **Role:** feature-import-files, guide-import-statements-and-smart-sheet
- **Status:** internal draft, pending G1–G4 approvals (see [approvals.md](../approvals.md))

## Claims the video is allowed to make

Only what the product and the plan's source material support. No number, URL or behaviour is invented here.

### 12s — Import a bank or card statement.

- **On screen (he):** מייבאים דוח בנק או אשראי. — CSV או XLSX. דוח PDF עם ספק AI דורש הגדרה.
- **On screen (en):** Import a bank or card statement. — CSV or XLSX. A PDF statement with an AI provider requires setup.
- **Caption (he):** מייבאים דוח תנועות של בנק או אשראי. קבצי CSV ו-XLSX עובדים תמיד. דוח PDF או תמונה עם ספק AI דורש הגדרה.
- **Caption (en):** Import a bank or card statement. CSV and XLSX files always work. A PDF or image statement with an AI provider requires setup.
- **Visual:** shot (data) — demo badge on screen

### 13s — The file is read on this computer.

- **On screen (he):** הקובץ נקרא במחשב הזה. — אתם מורידים מהבנק ומעלים כאן. אנחנו לא רואים את הסיסמה.
- **On screen (en):** The file is read on this computer. — You download from the bank and upload here. We never see your password.
- **Caption (he):** זו הדרך הפרטית ביותר: נכנסים בעצמכם לאתר הבנק או חברת האשראי, מורידים את פירוט התנועות ומעלים אותו כאן. אנחנו לא רואים את הסיסמה, והקובץ נקרא במחשב הזה.
- **Caption (en):** This is the most private path: you sign in to your bank or card site yourself, download the transactions file and upload it here. We never see your password, and the file is read on this computer.
- **Visual:** shot (transactions) — demo badge on screen

### 13s — Map the columns once.

- **On screen (he):** מיפוי עמודות פעם אחת. — תאריך, תיאור, סכום — כל עמודה ניתנת להתאמה.
- **On screen (en):** Map the columns once. — Date, description, amount — every column can be mapped.
- **Caption (he):** Penny מזהה את שורת הכותרות, וכל עמודה ניתנת למיפוי: תאריך, תיאור, סכום, חובה או זכות. אפשר לבחור גם חשבון קיים כדי שלא ייספר פעמיים.
- **Caption (en):** Penny detects the header row, and every column can be mapped: date, description, amount, debit or credit. You can pick an existing account so nothing is counted twice.
- **Visual:** shot (data) — demo badge on screen

### 13s — You see it before saving.

- **On screen (he):** רואים לפני ששומרים. — עשר השורות הראשונות, כמה שורות מוכנות וכמה כפילויות.
- **On screen (en):** You see it before saving. — The first ten rows, how many are ready and how many are duplicates.
- **Caption (he):** לפני שמירה רואים תצוגה מקדימה: עשר השורות הראשונות, כמה שורות מוכנות לייבוא וכמה כפילויות יודלגו.
- **Caption (en):** Before saving you see a preview: the first ten rows, how many rows are ready to import and how many duplicates will be skipped.
- **Visual:** shot (transactions) — demo badge on screen

### 12s — Duplicates are matched, never skipped silently.

- **On screen (he):** כפילויות מזוהות, לא נעלמות בשקט. — אפשר לבטל ייבוא אחר כך.
- **On screen (en):** Duplicates are matched, never skipped silently. — An import can be undone later.
- **Caption (he):** כפילויות מזוהות לפי חשבון, סכום, תאריך, תיאור והפנייה. אם יש ספק, השורה לא נעלמת בשקט. אפשר לבטל ייבוא אחר כך.
- **Caption (en):** Duplicates are matched by account, amount, date, description and reference. If there is doubt, a row is never skipped silently. An import can be undone later.
- **Visual:** shot (transactions) — demo badge on screen

### 12s — What you should know.

- **On screen (he):** מה צריך לדעת. — קובץ xls ישן לא נתמך — שמרו כ-xlsx או CSV. Penny אינה ייעוץ.
- **On screen (en):** What you should know. — A legacy xls file is not supported — save it as xlsx or CSV. Penny is not advice.
- **Caption (he):** קובץ xls ישן עדיין לא נתמך, אפשר לפתוח ב-Excel ולשמור כ-xlsx או CSV. יש תצוגה מקדימה לפני שמירה. Penny היא כלי תוכנה, לא ייעוץ פיננסי.
- **Caption (en):** A legacy xls file is not supported yet; open it in Excel and save as xlsx or CSV. There is a preview before saving. Penny is a software tool, not financial advice.
- **Visual:** end

## Mandatory qualifiers

- **demo-data:** demo data badge on every product-UI scene
- **preview-before-save:** preview before saving is stated
- **ai-setup:** AI requires setup
- **setup-required:** requires setup is stated
- **Demo badge (he):** דוגמה — נתוני הדגמה
- **Demo badge (en):** Example — demo data
- **Disclaimer (he):** Penny היא כלי תוכנה, לא ייעוץ פיננסי, פנסיוני או מיסויי. נתוני ההדגמה להמחשה בלבד.
- **Disclaimer (en):** Penny is a software tool, not financial, pension or tax advice. Demo data is for illustration only.

## Sources and demo data

- Product UI screens come from the public demo household only, pinned by `scripts/video/shots/shotlog.json`.
- UI shots used: `data`, `transactions`.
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
