# M12 — מההורדה ועד מסך הבית / From download to home screen

- **File stem:** `PEN-INSTALL-75`
- **Slug:** `install-step-by-step`
- **Priority / phase:** P0 / P0
- **Length:** 75 seconds, 16:9
- **Languages:** he, en
- **Voice:** human Hebrew first, then English
- **Role:** install page and README
- **Status:** internal draft, pending G1–G4 approvals (see [approvals.md](../approvals.md))

## Claims the video is allowed to make

Only what the product and the plan's source material support. No number, URL or behaviour is invented here.

### 10s — From download to home screen.

- **On screen (he):** מההורדה ועד מסך הבית. — Penny למחשב שלכם — Windows, macOS או Linux.
- **On screen (en):** From download to home screen. — Penny for your computer — Windows, macOS or Linux.
- **Caption (he):** Penny מותקנת על המחשב שלכם — Windows, macOS או Linux. נעבור על הצעדים מההורדה ועד מסך הבית.
- **Caption (en):** Penny installs on your computer — Windows, macOS or Linux. Here are the steps from download to home screen.
- **Visual:** card

### 15s — Pick the file for your computer.

- **On screen (he):** בוחרים את הקובץ למחשב שלכם. — ההורדה תמיד מהעמוד הרשמי: אישור GitHub, הקובץ העדכני.
- **On screen (en):** Pick the file for your computer. — Always download from the official page: the GitHub release with the latest file.
- **Caption (he):** מורידים מהעמוד הרשמי של ההפצות ב-GitHub. בוחרים את הקובץ המתאים למחשב, ואם לא בטוחים — קוראים את מדריך ההתקנה.
- **Caption (en):** Download from the official GitHub releases page. Pick the file for your computer, and if unsure, read the install guide.
- **Visual:** url

### 15s — Windows warning? The installer is unsigned.

- **On screen (he):** אזהרת Windows? המתקין אינו חתום. — בדקו שהקובץ הורד מהעמוד הרשמי. אל תכבו אנטי־וירוס או הגנות מערכת.
- **On screen (en):** Windows warning? The installer is unsigned. — Check that the file came from the official page. Do not disable antivirus or system protections.
- **Caption (he):** Windows עשויה להציג אזהרה כי המתקין אינו חתום. בדקו שהקובץ הורד מהעמוד הרשמי של Penny. אל תכבו אנטי־וירוס.
- **Caption (en):** Windows may show a warning because the installer is unsigned. Check that the file came from Penny's official page. Do not disable antivirus.
- **Visual:** warning

### 10s — Open it and pick who's using it.

- **On screen (he):** פותחים ובוחרים מי משתמש. — פרופילים נפרדים לבני הבית, על אותו מחשב.
- **On screen (en):** Open it and pick who's using it. — Separate profiles for household members, on the same computer.
- **Caption (he):** אחרי הפתיחה בוחרים פרופיל. לכל בן בית יש פרופיל משלו על אותו מחשב.
- **Caption (en):** After opening, pick a profile. Each household member has their own profile on the same computer.
- **Visual:** shot (profiles) — demo badge on screen

### 15s — Everything is stored on your computer.

- **On screen (he):** הכל נשמר על המחשב שלכם. — בלי חשבון ענן. אפשר לייצא גיבוי ולשחזר.
- **On screen (en):** Everything is stored on your computer. — No cloud account. You can export a backup and restore it.
- **Caption (he):** הנתונים נשמרים על המחשב שלכם, בלי חשבון ענן. אפשר לייצא גיבוי מוצפן ולשחזר אותו.
- **Caption (en):** Your data is stored on your computer, with no cloud account. You can export an encrypted backup and restore it.
- **Visual:** shot (privacy) — demo badge on screen

### 10s — Connect a source or import a file.

- **On screen (he):** מחברים מקור או מייבאים קובץ. — חיבור פתוח בגרסת בטא, עם תצוגה מקדימה. ייבוא קובץ תמיד זמין.
- **On screen (en):** Connect a source or import a file. — An open connection in beta, with a preview. File import always works.
- **Caption (he):** מחברים מקור או מייבאים קובץ — בבחירתכם. חיבורים בגרסת בטא, ורואים תצוגה מקדימה לפני שמירה. ייבוא קובץ תמיד זמין.
- **Caption (en):** Connect a source or import a file — your choice. Connections are in beta, and you see a preview before saving. File import always stays available.
- **Visual:** end (connections) — demo badge on screen

## Mandatory qualifiers

- **demo-data:** demo data badge on every product-UI scene
- **unsigned-installer:** unsigned installer warning is explicit
- **beta-connection:** bank connection is beta and previewed
- **preview-before-save:** preview before saving is stated
- **Demo badge (he):** דוגמה — נתוני הדגמה
- **Demo badge (en):** Example — demo data
- **Disclaimer (he):** Penny היא כלי תוכנה, לא ייעוץ פיננסי, פנסיוני או מיסויי. נתוני ההדגמה להמחשה בלבד.
- **Disclaimer (en):** Penny is a software tool, not financial, pension or tax advice. Demo data is for illustration only.

## Sources and demo data

- Product UI screens come from the public demo household only, pinned by `scripts/video/shots/shotlog.json`.
- UI shots used: `profiles`, `privacy`, `connections`.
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
