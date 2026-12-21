# תוכנית 5 גרסאות GA סופיות - Penny Premium Full Stack

**בסיס:** v3.1.0, 2026-12-20. **תנאי פתיחה:** מתחילים מ-`main` נקי; השינויים המקומיים הקיימים (Render/demo/site) אינם חלק מהתוכנית ומטופלים או נשמרים בנפרד לפני תג ראשון.
**מטרה:** לסגור את כל הפערים הקריטיים של המוצר בחמש גרסאות GA ניתנות לשחרור, בלי פיצ'רים לא הכרחיים ובלי לשבור את מסלול ה-rollback.

## 1. החלטת מנהל R&D

חמש הגרסאות יוצאות ברצף הזה:

| גרסה | נושא | מה נסגר | סכימה | סיכון עיקרי |
|---|---|---|---|---|
| **3.2.0** | ייצוב, אמינות והיגיינת קוד | באגים, אזהרות, תפריטים, חלונות, מחיקת קוד מת, חיזוק אבטחה מהיר | ללא שינוי סכימה | מחיקת קובץ שעדיין בשימוש או רגרסיית דיאלוגים |
| **3.3.0** | Full Stack על PostgreSQL | סגירת 243 קבצי legacy, כל הדומיינים על `@penny/db`, RLS, audit, API, offline queue | מיגרציות additive | אי-שוויון בין SQLite ל-Postgres או אובדן נתונים ב-ETL |
| **3.4.0** | חוויית יומיום פרימיום | מעטפת אחת, ניווט, הגדרות, חלונות, מובייל, PWA, נגישות, ביצועים ומחיקת runtime v2.2 | ללא שינוי סכימה | רגרסיות ניווט ו-UX אחרי איחוד המעטפות |
| **3.5.0** | עומק פיננסי על נתונים אמיתיים | מיסוי, פנסיה, השקעות ותכנון מחוברים לנתוני המשק; אפס ברירות מחדל קשיחות | מיגרציות additive | נוסחה או מקור פיננסי שגוי; טענות מעבר ל"אומדן, לא ייעוץ" |
| **4.0.0** | Premium GA | חתימה, התקנה, macOS, בדיקות חוץ, בטא, נגישות, תרגום, שחרור ומסירה | ללא שינוי סכימה | תלות בספקי חוץ, אישורים ומכשירים אמיתיים |

**כלל שחרור:** 4.0.0 היא גרסת GA הסופית. אם בדיקה חיצונית או ראיה מחייבת חסרה, התג נדחה; היא אינה מוחלפת בהצהרה חלקית.

## 2. מצב פתיחה מאומת מתוך הקוד והמסמכים

הפערים הקריטיים שאליהם התוכנית מתייחסת:

- **שני runtime-ים:** `docs/v3/legacy-port.json` מצביע על 243 קבצים שעדיין מייבאים את שכבת SQLite הישנה (`@/server/db`), בעוד `/v3` ו-`/api/v3` כבר חייבים להיות נטולי legacy. הדומיינים הפתוחים: setup, summary/reports, connections, import, documents, pension/insurance/investments, household, tax/rights, AI/MCP ו-platform-support.
- **מעטפת כפולה:** ל-`/v3` יש header נפרד עם "Penny v3" ו-"backToV2" (`src/app/v3/layout.tsx`), בעוד האפליקציה הראשית משתמשת ב-`PersistentShell`. זה יוצר שני ניווטים, שני עיצובים ושני מסלולי מוצר.
- **תכנון לא מחובר לנתונים:** `src/components/v3/planning-lab.tsx` מריץ מנועי tax/pension/Monte Carlo על מצב קשיח (למשל שכר 20,000, פנסיה 500,000) ואינו קורא נתוני משק או API. `docs/v3/status.md` מגדיר זאת כפער פתוח.
- **חלונות לא אחידים:** קיימים 13 שימושי `window.confirm` / `window.prompt` ב-`src/components` (למשל `groups-table.tsx`, `cleanup-sheet.tsx`, `tags-manager.tsx`, `devices-list.tsx`, `account-detail.tsx`). אלה חלונות דפדפן לא ממותגים, לא נגישים ולא עקביים ב-RTL ובמובייל.
- **ניווט כפול ולא עקבי:** `src/lib/navigation.ts` מחזיק 7 hubs, אבל `src/components/layout/app-sidebar.tsx` מחזיק גם `NAV`/`SEARCH_PAGES` ו-`page-wheel-nav.tsx` משתמש ב-`NAV` הישן. `SEARCH_PAGES` מסומן במפורש כ-unused מאז commit קודם. `navigation-groups.ts` הוא רק re-export shim.
- **קוד מת ופטורי lint:** `knip.json` מתעלם במפורש מ-4 קבצים (`hero-card.tsx`, `what-is.tsx`, `more-section.tsx`, `simple-top-bar.tsx`) ומתייג `-unfinished`. בקוד קיימים פטורי ESLint, כולל `set-state-in-effect`, `no-explicit-any` ו-`no-img-element`.
- **פערי אמינות ואבטחה:** פנסיה עדיין רצה בתהליך השרת בזמן שסורקי בנקים מבודדים (`docs/qa/security-findings.md`); קיימת סתירה בין מסמכי SQLCipher לבין רישום הסיכון המקובל של SQLite בטקסט מלא; קיימים פערי ETL/rollback, offline queue ו-MFA/הרשאות שדורשים אימות מחדש.
- **פערים חיצוניים ל-GA:** חתימת Windows, notarization ל-macOS, אימות Postgres מובנה על Mac אמיתי, בדיקת חדירה חיצונית, סקירה משפטית/פרטיות, סקירה רוסית טבעית, מכשירים אמיתיים ובטא של 20-50 משקי בית רשומים כ-open ב-`docs/qa/v3.0-release.md` וב-`docs/qa/deferred-2027.md`.

## 3. עקרונות שחלים על כל חמש הגרסאות

1. **רק קריטי:** אין פיצ'רים חדשים שאינם סוגרים פער מוגדר. אחרי 3.5.0 יש feature freeze מוחלט.
2. **מקור אחד לאמת:** PostgreSQL הוא ה-store הראשי מ-3.3.0; SQLite נשאר רק כ-rollback מוגבל ומוסר ב-3.4.0 לאחר soak.
3. **מיגרציות additive בלבד:** כל שינוי סכימה מלווה בבדיקת מיגרציה, ETL note, rollback note, גיבוי ושחזור. 4.0.0 ללא שינוי סכימה.
4. **חוזה API ו-OpenAPI:** כל route חדש או ששונה נרשם ב-route policy, ב-OpenAPI ובבדיקות contract. אין breaking change בלי גרסת API.
5. **ראיה לכל מספר:** כל נתון כספי מציג מקור, תאריך "as of" ונוסחה או הפניה. אין ייעוץ, אין custody, אין money movement ואין הגשת דוחות.
6. **שער GA זהה בכל גרסה:** `qa:all`, `typecheck`, `lint`, `format:check`, `build`, `test:v3` (כשנגע ב-DB), `e2e`, `test:a11y`, `visual`, `security:gate`, `check:release`, `check:docs`, `check:docs-parity`, `check:seo`.
7. **מחיקה רק אחרי הוכחה:** קובץ או route נמחקים רק לאחר `knip`, חיפוש call-sites, בדיקת route/visual ושמירת redirect אם ה-URL היה ציבורי.
8. **ניהול שינוי:** כל גרסה היא PR/סדרת PR קטנים עם CHANGELOG, ROADMAP, `package-lock.json`, `sonar-project.properties`, תרגומים ואתר מסונכרנים. אין שכתוב ידני של עמודי אתרgenerated.

---

## 4. גרסה 3.2.0 - ייצוב, אמינות והיגיינת קוד

### מטרה
להקטין סיכון לפני מעבר הנתונים: לסגור באגים ואזהרות, לנקות קוד מת, לאחד ניווט וחלונות, ולחזק את נקודות האבטחה הזולות. ללא פיצ'רים וללא שינוי סכימה.

### רכיבים עיקריים
- ניווט: `src/lib/navigation.ts`, `src/components/layout/app-sidebar.tsx`, `src/components/layout/page-wheel-nav.tsx`, `src/components/layout/command-palette.tsx`, `src/components/more/more-hub.tsx`.
- הגדרות: `src/components/settings/settings-sidebar.tsx`, `src/app/settings/**`.
- חלונות ו-states: `src/components/ui/dialog.tsx`, `sheet.tsx`, `data-state.tsx`.
- היגיינה: `knip.json`, `eslint` disables, `src/components/layout/navigation-groups.ts`, `src/components/home/more-section.tsx`, `hero-card.tsx`, `what-is.tsx`, `simple-top-bar.tsx`.
- אבטחה: `src/server/scrapers/isolate.ts`, `src/server/pension/*`, `docs/qa/security-findings.md`, `docs/qa/asvs-l2.md`, `src/server/db/encryption.ts`.

### שינויים מתוכננים
1. **באגים ואזהרות**
   - לפתוח רשימת באגים סגורה לגרסה: כל באג P0/P1 פתוח ברישום הבעיות או ב-QA report מקבל repro, תיקון, בדיקת רגרסיה ורשומה ב-CHANGELOG. אין "ידוע ולא מטופל" ב-P0/P1.
   - להסיר שגיאות קונסול והידרציה בטעינת עמודים; להוסיף בדיקת E2E שכל מסך ראשי נטען עם 0 `console.error` ו-0 `pageerror`.
   - לאמת מחדש חישובי כסף חוצי-מסכים (Today, Recap, Budget, Reports, Pivot) על fixture אחד ולסגור כל אי-התאמה כ-regression test.
2. **ניווט אחד**
   - להפוך את `src/lib/navigation.ts` למקור היחיד גם לסיידבר, גם ל-wheel, גם ל-command palette וגם ל-`/more`. `page-wheel-nav.tsx` יעבוד מול 7 ה-hubs ולא מול `NAV` הישן.
   - למחוק את `SEARCH_PAGES` אחרי אימות שאין לו קורא, להעביר את צרכני `navigation-groups.ts` ל-`src/lib/navigation.ts` ואז למחוק את ה-shim.
   - לוודא שכל 23 מסכי ההגדרות (כולל redirects legacy) נגישים מהאינדקס או מהחיפוש, ושאין קבוצה עם יותר מ-5 שורות.
3. **חלונות אחידים**
   - להוסיף `ConfirmDialog` ו-`PromptDialog` על בסיס `Dialog` הקיים, עם focus trap, Esc, החזרת פוקוס, כותרת/תיאור, כפתור destructive מובחן, RTL ומובייל.
   - להחליף את כל 13 שימושי `window.confirm` / `window.prompt` ברכיבים האלה; לשמור התנהגות זהה ולעדכן בדיקות קומפוננטה.
   - לתקן את מאפייני האנימציה בין `dialog.tsx` ל-`sheet.tsx` לשימוש עקבי ב-API של Base UI; להבטיח ש-Sheet במובייל נפתח כ-bottom sheet עם גלילה פנימית ו-sticky footer.
4. **היגיינת קוד ומחיקות**
   - להסיר מ-`knip.json` את `ignoreFiles` וה-`ignoreIssues` שאינם מוצדקים; להריץ `knip` נקי, למחוק ייצוא/קובץ/תלות שלא בשימוש. ארבעת הקבצים המוסתרים מ-knip נמחקים רק לאחר הוכחת היעדר call-site.
   - להסיר את תג `-unfinished` ואת `SEARCH_PAGES`; לטפל בכל פטורי ה-ESLint הקיימים: חלק יתוקנו, חלק יוחלפו בפתרון נכון, ורק פטור עם סיבה טכנית מתועדת יישאר.
   - לאחד `DataState`/`QueryState` לשימוש בעמודי המוצר במקום עותקים מקומיים; לא להשאיר עותק שני של אותו state.
5. **אבטחה מהירה**
   - לבודד גם את סורקי הפנסיה באותו מנגנון של סורקי הבנקים (process נפרד, env מינימלי, stdin secrets, מגבלות heap/זמן/פלט, kill של עץ התהליכים) ולעדכן את רישום הממצאים.
   - לסגור את הסתירה התיעודית حول הצפנת הנתונים במנוחה: לקבוע חוזה אחד, לאמת אותו בבדיקה, ולהסיר סיכון מקובל כפול. אם נשאר סיכון, יהיו לו בעלים, פקיעה ופקודת re-test.
   - לעבור על כל ממצא High/Critical פתוח; כל ממצא שאינו מתוקן חייב להיות עם owner, expiry ו-evidence.

### תלויות
אין תלות בגרסאות קודמות. דורש `main` ירוק ו-QA baseline. אין תלות חיצונית.

### סיכונים
- מחיקת קובץ שנמצא בשימוש עקיף דרך dynamic import או route נסתר. מיטיגציה: `knip`, `rg`, route manifest tests, build ו-E2E מלא.
- החלפת דיאלוגים משנה התנהגות אישור. מיטיגציה: בדיקות קומפוננטה לכל זרימה הרסנית + visual/a11y.
- שינוי ניווט עלול לשבור deep links. מיטיגציה: שמירת redirects ובדיקת `test:navigation` ו-route list.

### השפעה על המשתמש ועל ה-Full Stack
- **משתמש:** תפריט אחד עקבי, חלונות ממותגים ונגישים, פחות שגיאות בקונסול, פחות מסכים "תקועים", תחושת מוצר מתוחזק.
- **Full Stack:** צמצום קוד מת ופטורי lint מקטין סיכון לפני המיגרציה; ניווט אחד מקטין כפילות ב-frontend; בידוד סורקי פנסיה סוגר פער אבטחה ממשי; אין שינוי סכימה או API.

### קריטריוני קבלה ל-GA
- `npm run qa:all`, `typecheck`, `lint` (0 warnings), `format:check`, `build`, `test:security`, `test:a11y`, `visual`, `e2e` ירוקים.
- `knip` מחזיר 0 ממצאים; 0 `@unfinished`; 0 `window.confirm` / `window.prompt` ב-`src`; 0 שימוש ב-`any` או `@ts-ignore` חדש.
- קיים מקור ניווט אחד; כל route ראשי ו-23 מסכי ההגדרות נגישים; `test:navigation` ירוק.
- E2E ראשי עם 0 שגיאות קונסול/הידרציה; 0 ממצאי axe serious/critical.
- בדיקת בידוד לפנסיה עוברת; רישום security-findings ו-ASVS עקבי; לכל סיכון מקובל יש owner ו-expiry.
- CHANGELOG, ROADMAP, lockfile, sonar, אתר ותרגומים מסונכרנים; `check:release` ירוק; אין מיגרציות חדשות.

---

## 5. גרסה 3.3.0 - Full Stack על PostgreSQL

### מטרה
לסיים את המעבר מ-SQLite ל-PostgreSQL בכל הדומיינים, להפוך את Postgres למקור האמת היחיד של המוצר, ולהשאיר את v2.2 כ-rollback מוגבל בלבד. זו הגרסה הטכנית הכבדה ביותר ולכן היא מגיעה מיד אחרי הייצוב.

### רכיבים עיקריים
- `packages/db/src/repositories/*`, `packages/db/src/migrations/*`, `packages/db/src/ops/*`.
- דומיינים פתוחים: setup-onboarding, summary-reports, connections, import, documents, pension-insurance-investments, household, tax-rights, ai-mcp, platform-support.
- `src/app/api/v3/**`, `src/app/v3/**`, `src/server/v3/**`, `src/lib/offline*`, sync/worker routes.
- `docs/v3/legacy-port.json`, `check:legacy-port`, OpenAPI ו-route policy.

### שינויים מתוכננים
1. **סגירת הפורט הדומיין-אחר-דומיין**
   - לכל דומיין: repository עם `withWorkspace`/RLS, שאילתות פרמטריות, כספים כ-`numeric`/bigint, audit row לכל write, inverse/undo היכן שרלוונטי.
   - route תחת `/api/v3`, רישום ב-route policy וב-OpenAPI, בדיקת parity SQLite מול Postgres על אותו fixture, ובדיקת isolation בין workspaces.
   - `/v3` ו-`/api/v3` לא מייבאים legacy. הדומיינים מועברים מאחורי feature flag עד שכל הבדיקות ירוקות, ואז ה-flag מוסר.
2. **סגירת פערים ב-ETL ובשדרוג**
   - להריץ ETL על fixtures של v2.0/v2.1, לבדוק counts/checksums, crash/resume בכל checkpoint, ו-100k/1M שורות.
   - להפעיל את אשף השדרוג בפועל: גיבוי מוצפן, ייבוא, אימות, דיווח אזהרות, ומסלול rollback מתועד ל-v2.2.
   - לוודא שכל טבלה עם `workspace_id` תחת RLS מאולץ ושהחריגים המאושרים מרשומים בבדיקה.
3. **סנכרון, התקנים ו-offline queue**
   - להשלים את ה-queue לכל פעולות הכתיבה הנותרות (לא רק create של ישויות): idempotency key, סדר, retry/backoff, dead-letter, התנגשויות ופתרון שלהן במסך הבעלים.
   - לחבר push subscriptions, device pairing/tokens ו-worker jobs ל-Postgres בלבד; לבדוק 404/410 cleanup ומגבלות rate.
   - להשלים את ה-API לסנכרון מרובה-התקנים ולבדוק שאין כתיבה כפולה או אובדן פעולה.
4. **סגירת legacy**
   - להוריד את `baselineFiles` ב-`docs/v3/legacy-port.json` לשורות המינימליות של rollback בלבד, ולתעד כל חריג. יעד: 0 קבצים מייבאים legacy תחת `src/app/v3`, `src/app/api/v3`, וכל מסך המוצר הראשי.
   - לשמור את קוד ה-rollback=q שכבת SQLite רק כחבילה מבודדת ולא מיובאת, עד מחיקתה ב-3.4.0 לאחר soak.
5. **חוזי API ותצפית**
   - `check:openapi`, `test:contract`, `test:security`, `check:backend` ירוקים.
   - מדדים תפעוליים ב-Postgres: jobs, rate limits, push, health/readiness; ללא דליפת נתוני משק בלוגים או מטריקות.

### תלויות
3.2.0 חייבת להיות ירוקה. דורש PostgreSQL 17 (Docker או `PENNY_TEST_PG_URL`), Embedded Postgres ל-Windows, ויכולת Docker ל-`test:v3`.

### סיכונים
- **פער parity בין SQLite ל-Postgres:** מיטיגציה: parity test לכל דומיין, fixtures זהים, checksums, ו-flag rollback.
- **אובדן נתונים ב-ETL או בשדרוג:** מיטיגציה: גיבוי לפני, ETL עם checkpoint/resume, אי-שינוי קובץ SQLite, restore drill חובה.
- **ביצועים ב-1M שורות:** מיטיגציה: אינדקסים, `EXPLAIN`, בדיקות scale, p95 budgets.
- **הסרת legacy מוקדמת מדי:** מיטיגציה: השאר rollback לשחרור אחד, אל תמחק קוד SQLite ב-3.3.0.

### השפעה על המשתמש ועל ה-Full Stack
- **משתמש:** המספרים, ההיסטוריה וההגדרות זהים בכל מסך ובכל התקן; סנכרון אמין יותר; התאוששות מגיבוי מהימנה; אין הבדל בין "אפליקציה ישנה" ל-"v3".
- **Full Stack:** Postgres הוא מקור אמת אחד עם RLS, audit, API contract ו-OpenAPI; שכבת ה-ETL/upgrade מתורגלת; בסיס יציב לכל שאר הגרסאות.

### קריטריוני קבלה ל-GA
- `npm run check:legacy-port` עובר עם baseline מוסכם ו-0 ייבואי legacy ב-`/v3`, `/api/v3` ובמסכי המוצר הראשי.
- `npm run test:v3` ירוק, כולל סכימה, RLS, ETL v2.0/v2.1, crash/resume, repositories, sync, upgrade, push, device auth ו-restore.
- `PENNY_V3_ETL_ROWS=100000,1000000` עובר עם counts/checksums שווים וזמני יעד מתועדים.
- `npm run restore:drill` ו-`npm run restore:v3` עוברים; rollback ל-v2.2 מתועד ומתורגל.
- `npm run check:openapi`, `test:contract`, `test:security`, `check:backend`, `check:migrations` ירוקים.
- 0 אי-התאמות parity פתוחות; 0 באג P0/P1 פתוח; offline queue ו-sync עוברים בדיקות chaos/concurrency/idempotency.
- אין פיצ'ר חדש שאינו חלק מהפורט או מסגירת פערי אמינות.

---

## 6. גרסה 3.4.0 - חוויית יומיום פרימיום

### מטרה
אחרי שאחיד את הנתונים, לאחד את המוצר למעטפת אחת ברמה פרימיום: ניווט, הגדרות, חלונות, מובייל, PWA, נגישות, שפה וביצועים. בסוף הגרסה נמחק runtime v2.2 הישן.

### רכיבים עיקריים
- `src/components/layout/*`, `src/lib/navigation.ts`, `src/components/settings/*`, `src/app/settings/**`.
- `src/components/ui/*` (Dialog, Sheet, Pagination, Table, Menu, Tabs, Toast), `src/app/globals.css`, `src/components/a11y/*`.
- `src/app/v3/layout.tsx`, `src/app/v3/**`, `src/components/v3/*`, `public/sw.js`, `src/components/pwa/*`.
- קבצי legacy שנשארו ב-`docs/v3/legacy-port.json` ו-`src/server/db/**` (מחיקה לאחר soak).

### שינויים מתוכננים
1. **מעטפת אחת ושני ניווטים כבר לא**
   - להסיר את ה-header הנפרד של `/v3` ("Penny v3", "backToV2") ואת הכפילות עם `PersistentShell`. `/v3/*` הופך ל-alias/redirect פנימי או לעמודים תחת המעטפת הראשית, בלי לשבור deep links.
   - להשאיר 7 hubs + Home واحدة + Settings מאחורי גלגל השיניים; לעדכן Sidebar, Command Palette, `/more`, wheel ו-mobile dock לאותו מקור.
   - לתקן active state, מצבי collapsed, RTL, גלילה וניווט מקלדת; להבטיח ש-`/settings` הוא אינדקס מלא עם חיפוש.
2. **הגדרות פרימיום**
   - לאחד כרטיסי הגדרות לתבנית אחת: כותרת, תיאור, סטטוס, פעולה ראשית, פעולה משנית, אזהרות והרשאות.
   - להשלים חיבוריות, AI/Pip, פרטיות, התראות/שקט, גיבוי/ייצוא/מחיקה, מכשירים וגישה מרחוק תחת זרימות ברורות. אין מסך הגדרות יתום.
   - לחדד נוסחי פרטיות, usage count, consent ואי-ייעוץ; לעדכן he/en/ru.
3. **חלונות ופעולות**
   - כל פעולה הרסנית: ConfirmDialog עם פירוט מה יימחק/ישתנה, כפתור destructive, ו-undo היכן שאפשר. מחיקות גדולות דורשות הקלדת שם או אישור כפול.
   - כל טופס: Validation inline, שמירה עם disabled/busy, שגיאה ברורה, שמירה על קלט בשגיאה, מצב "יציאה בלי לשמור".
   - Sheet במובייל כ-bottom sheet עם גלילה פנימית, sticky actions ו-safe-area insets; Dialog למסכים צרים ללא חריגה.
4. **מובייל, PWA ונגישות**
   - טבלאות כבדות עוברות לכרטיסים או עמודות נבחרות במובייל; אין גלילה אופקית של העמוד כולו; 320px נבדק.
   - PWA: התקנה, share target, offline queue, push, iOS instructions, service worker מעודכן; אין פעולה שנעלמת offline בלי הודעה.
   - נגישות: ניהול פוקוס, תוויות, aria, ניגודיות, מצבי disabled/error, ניווט מקלדת מלא; 0 serious/critical axe.
5. **ביצועים ותחושת מהירות**
   - להסיר fade-in מאוחר שמונע רפרוף; להציג skeleton מיידי; לעבוד עם Server Components/streaming ו-query keys יציבים.
   - לתקן N+1 ו-payload כבד במסכי Today, Transactions, Reports; לעמוד ב-p95 budgets.
6. **מחיקת v2.2 ו-housekeeping**
   - לאחר ש-3.3.0 הייתה ב-GA ו-soak ללא rollback, למחוק את `src/server/db/**`, קבצי legacy שנשארו, routes/דפים כפולים, מפתחות תרגום מתים, scripts/דגלים לא בשימוש ותלויות מתות.
   - להשאיר redirects ציבוריים ותיעוד rollback היסטורי; לא למחוק את היכולת לשחזר מגיבוי.

### תלויות
3.3.0 ירוקה ותקופת soak. דורש גיבוי/restore מאומת, route map מלא ו-baseline visual/a11y.

### סיכונים
- איחוד מעטפות ו-route aliases עלול לשבור deep links או הרשאות. מיטיגציה: route manifest test, redirect map, E2E לכל flow P0, visual diff.
- מחיקת legacy עלולה למחוק fallback בשוגג. מיטיגציה: מחיקה רק אחרי 3.3.0 GA + soak, tag שמור, restore drill מתורגל, ומחיקה ב-PR נפרד.
- שינויי מובייל עלולים לפגוע בשולחן העבודה. מיטיגציה: matrix של 320/375/768/1024/1440, RTL, dark/light, zoom.

### השפעה על המשתמש ועל ה-Full Stack
- **משתמש:** מרגיש מוצר אחד מלוטש: ניווט ברור, הגדרות מובנות, חלונות נגישים, מובייל אמיתי, מהירות, נגישות ועקביות he/en/ru.
- **Full Stack:** front-end אחד, חוזה UI אחד, פחות קוד כפול, PWA ודסקטופ חולקים אותה מעטפת; הקוד הישן יורד מהמסלול.

### קריטריוני קבלה ל-GA
- 0 שימוש ב-`window.confirm` / `window.prompt`; כל dialog/sheet עובר בדיקות מקלדת, focus, Esc, RTL ומובייל.
- `test:navigation` ירוק; לכל route ראשי ו-Settings יש כניסה מהניווט או החיפוש; אין route יתום.
- `e2e`, `test:a11y`, `visual` ירוקים; 0 serious/critical axe; matrix 320/375/768/1024/1440 ו-dark/light/rtl.
- `check:bundle`, `check:perf`, p95 budgets עוברים ב-36k/100k שורות; 0 שגיאות קונסול.
- PWA install/share/offline/push עוברים; offline queue עובד לפעולות הכתיבה המרכזיות.
- `check:legacy-port` 0; ייבוא `@/server/db` נעדר מקוד המוצר; `qa:all`, `restore:drill`, `restore:v3` ירוקים.
- he/en/ru coverage תקין; כל מחרוזת חדשה קיימת בכל השפות; אין טקסט אנגלי שנשאר בממשק עברי.

---

## 7. גרסה 3.5.0 - עומק פיננסי על נתונים אמיתיים

### מטרה
לסגור את פערי התוכן הפיננסי הקריטיים שכבר קיימים כמנועים אבל אינם מחוברים למשק האמיתי: מיסוי, פנסיה, השקעות ותכנון פרישה. להפוך את Penny מ"מציג מספרים" ל"נותן תמונה מלאה עם מקור ואומדן, בלי ייעוץ".

### רכיבים עיקריים
- `packages/core/src/{tax,pension,monte-carlo,daily-analytics,safe-to-spend,il}.ts`.
- repositories חדשים/מורחבים ב-`packages/db/src/repositories/*` ו-APIs תחת `/api/v3/{tax,pension,investments,planning,household}`.
- `src/components/v3/planning-lab.tsx`, עמודי `tax`, `pension`, `investments`, `fi`, `net-worth`, `reports`.
- `data/` או טבלאות הגדרות למקורות/קבועים שנתיים; מסמכי `docs/v3/finance-depth.md` ומרשם מקורות.

### שינויים מתוכננים
1. **תכנון על נתוני אמת**
   - להחליף את ה-state הקשיח ב-`planning-lab.tsx` בקריאה מ-API/Mשק: שכר ופרופיל מס, הכנסות והפקדות פנסיה, נכסים, קטגוריות הוצאה, שכירות ורווחי הון.
   - כל קלט אוטומטי מציג מקור ותאריך; קלט ידני נשמר כ-override עם "as of"; אין ברירת מחדל שקטה שמציגה מספר שאינו של המשק.
2. **מרכז מס**
   - התאמת ניכוי מס במקור מול תלושי שכר וטפסים; מסמכי מס ב-Vault; "מה אם אמכור" על אחזקות אמיתיות; lots ו-cost basis; מסלולים 25%/30%, מס יסף, מסלול שכירות 10%, צ'קליסט 1320/1325/867/135.
   - להציג נוסחה, מקור רשמי ושנת מס; אין הגשה, אין ייעוץ, אין הבטחת החזר.
3. **פנסיה וגמל**
   - חיבור/ייבוא חשבונות פנסיה, גמל, השתלמות וביטוח; איזון בין נזיל לנעול; תחזית, פיצויים, פער פרישה, דמי ניהול ונזילות.
   - השפעה על FIRE ונכס נקי; בדיקת מקרים: שכיר, עצמאי, פוטר, פרישה מוקדמת.
4. **השקעות ידניות ואירועי חברה**
   - אחזקות בלי טיקר, סחורות, דיבידנדים, פיצולים, עלויות, FX, ריכוז חשיפה וניתוח תיק.
   - התאמה למקורות קיימים (ברוקר/IBKR/קריפטו) ול-import; אין מסחר ואין custody.
5. **חיי היום-יום שחייבים להיות מחוברים**
   - לחבר Safe-to-spend ל-Today/Home, goals עם pace, תקציב לפי תגיות, התראות שקטות ו-calendar/forecast קיים. רק חיווט יכולות קיימות, לא פיצ'ר חדש גדול.
6. **שלמות נתונים ושקיפות**
   - לכל דומיין: מצב "מה חסר" (missing data), freshness, מקור, אומדן והסתייגות. דוחות reconciliation מציגים פערים במקום להסתיר אותם.
   - לעדכן OpenAPI, route policy, MCP read tools ו-audit; כל פעולה כותבת שורה אחת.

### תלויות
3.3.0 (DB/API) ו-3.4.0 (UI/ניווט). דורש עדכון קבועי מס 2027 ואישור tax reviewer לפני tag. אין תלות חיצונית לבדיקת חדירה.

### סיכונים
- **נוסחה או קבוע מס שגוי:** מיטיגציה: golden fixtures, מקור רשמי עם שנה, בדיקת source-freshness, סקירת רואה חשבון/מומחה מס, אי-הצגת מספר בלי מקור.
- **טענות מצטברות לייעוץ/הבטחה:** מיטיגציה: `check:claims`, `check:legal`, נוסח "אומדן, לא ייעוץ", הסתייגויות והצגת הנחות.
- **מיגרציות מורכבות:** מיטיגציה: additive only, migration tests, backup/restore, ETL checksums.

### השפעה על המשתמש ועל ה-Full Stack
- **משתמש:** רואה תמונה מלאה ואמיתית של מס, פנסיה, השקעות ופרישה; מבין מאיפה כל מספר ומה חסר; מקבל החלטה מושכלת בלי שהמוצר ינהל לו את הכסף.
- **Full Stack:** מנועי `@penny/core` מחוברים ל-`@penny/db`, API, UI ו-MCP; מקור אחד לקבועים ולנוסחאות; עומק ישראלי הוא היתרון התחרותי.

### קריטריוני קבלה ל-GA
- אין state פיננסי קשיח בפרודקשן; כל מסך תכנון קורא מנתוני המשק או מ-override מסומן.
- לכל חישוב: בדיקת golden, מקור רשמי עם שנה ותאריך בדיקה; `check:source-freshness`, `check:evidence`, `check:claims`, `check:legal` ירוקים.
- tax reviewer מאשר את קבועי 2027 ואת תרחישי השכיר/עצמאי/שכירות/רווח הון.
- `test:money`, `test:integrity`, `test:pip`, `test:contract`, parity tests לכל repository חדש עוברים.
- תרחישי E2E: חיבור פנסיה, ייבוא תיק, "מה אם אמכור", מסמך מס, פרישה מוקדמת; כולם עם מקור וגילוי.
- export/wipe/restore ו-MCP read-only מחזירים אותה תמונה; אין דליפת נתונים.
- ביצועים ב-36k/100k שורות, a11y/visual, 0 serious/critical; מיגרציות + restore drill ירוקים.

---

## 8. גרסה 4.0.0 - Premium GA

### מטרה
להפוך את 3.5.0 למוצר GA שאפשר להתקין, לעדכן, לשחזר ולתמוך בו בביטחון, עם ראיות חיצוניות. אין פיצ'רים חדשים בגרסה הזו; רק סגירת פערים, חתימה, בדיקות, תיעוד ושחרור.

### רכיבים עיקריים
- `desktop/**`, `scripts/build-desktop.mjs`, `scripts/service/*`, `scripts/qa/install-matrix.mjs`, `Dockerfile`, `docker-compose.yml`, `deploy/**`.
- `.github/workflows/release.yml`, `scripts/release/check.mjs`, `CHANGELOG.md`, `ROADMAP.md`, `website/**`, `docs/qa/**`.
- `docs/qa/evidence/external/**`, `docs/qa/v3.0-release.md`, `docs/v3/final-release.md`, `docs/v3/maintenance.md`.

### שינויים מתוכננים
1. **חתימה והתקנה**
   - לחתום על מתקין Windows ועל עדכוני אפליקציה עם תעודות הבעלים; להפעיל notarization ל-macOS.
   - לאמת Embedded PostgreSQL על macOS ARM64 ו-x64 במכונה אמיתית; אם נכשל, להפוך את macOS למסלול source/Docker ולתעד זאת במפורש, בלי לטעון תמיכה.
   - מטריצת התקנה נקייה: Windows/macOS/Linux, Docker, שדרוג מ-v2/v3, הסרה, כשל התקנה, rollback. `qa:install` חייב לעבור.
2. **אמינות ושחזור**
   - `restore:drill` ו-`restore:v3` על CI release; בדיקת שחזור מגיבוי מוצפן; PITR מתועד כ-operator-owned בלבד, לא כהבטחה.
   - בדיקת עומס/soak/chaos ותרחישי כשל: DB למטה, דיסק מלא, worker תקוע, מכשיר מנותק, גרסה לא תואמת.
   - בדיקת שדרוג מ-3.x ל-4.0 וחזרה לאחור; שום מיגרציה הרסנית.
3. **אבטחה וראיות חיצוניות**
   - בדיקת חדירה חיצונית: כל ממצא High/Critical מתוקן או accepted עם owner/expiry/re-test; `security:gate`, `trivy`, `zap`, secret scanning ו-Dependabot נקיים.
   - סקירה משפטית/פרטיות סופית של טענות, פרטיות, usage count, תנאים והסתייגויות; `check:claims`, `check:legal`.
   - סקירה רוסית טבעית או הסרה/הסתרה של רוסית לא מאומתת מהמוצר והאתר; אין טקסט לא מאומת שמוצג כמאומת.
4. **איכות ומוכנות שוק**
   - בטא של 20-50 משקי בית, שלושה מחזורי nightly ללא כשל P0 ואובדן נתונים; תיקון כל ממצא.
   - מכשירים אמיתיים: iPhone/Android/macOS/Windows; PWA מותקן, push, share, offline.
   - נגישות ידנית מלאה (מקלדת, קורא מסך, zoom, RTL) ו-0 serious/critical axe.
   - תיעוד: מדריך התקנה, תפעול, גיבוי/שחזור, תמיכה, אבטחה, הגירת נתונים, rollback ו-FAQ; he/en/ru מסונכרנים.
5. **ניקוי סופי ושחרור**
   - למחוק דגלי feature flags שכבר הוסרו, routes/redirects כפולים, scripts ותלויות לא בשימוש, קובצי rollback שכבר אינם נתמכים, ומפתחות תרגום מתים. להשאיר רק redirects ציבוריים ותיעוד היסטורי.
   - לעדכן `package.json`, lockfile, `sonar-project.properties`, `ROADMAP.md`, `CHANGELOG.md`, אתר ותרגומים; `check:release`, `check:docs`, `check:docs-parity`, `check:seo`, `check:links`, `check:site-weight` ירוקים.
   - להפעיל את ה-release workflow בלבד: gate, v3-db, image scan, visual, installers, attest, signed checksums, SBOM, publish. לא לערוך ידנית הערות או קישורי הורדה.
   - להגדיר מדיניות patchหลัง GA: תיקוני באגים בלבד, סכמה ללא שינוי, תהליך חתום, rollback ואיסוף ראיות.

### תלויות
3.2.0-3.5.0 ירוקים ויציבים. תלויות חיצוניות עם בעלים: תעודות Windows/Apple, ספק בדיקת חדירה, עורך דין/פרטיות, סוקר רוסי, מעבדת מכשירים, משקי בית לבטא, חשבון/גישה ל-macOS. יש להתחיל את התלויות הארוכות כבר ב-3.2.0.

### סיכונים
- **תעודות או notarization לא זמינות:** מיטיגציה: מעקב owner מהיום הראשון; אם חסר, אין GA חתום. אין להסתיר installer לא חתום.
- **בדיקה חיצונית או בטא מתעכבת:** מיטיגציה: תאריכי יעד מוסכמים, בעלים וגיבוי; התג נדחה, לא מורידים את הסטנדרט.
- **macOS נכשל ב-smoke:** מיטיגציה: החלטה מוקדמת אם משחררים Windows-only/source/Docker בהודעה כנה, או דוחים GA.
- **רגרסיה בשינויי ניקוי סופי:** מיטיגציה: קפיאת קוד אחרי 3.5, שינויים קטנים, כל שינוי עובר gate מלא.

### השפעה על המשתמש ועל ה-Full Stack
- **משתמש:** מתקין גרסה חתומה ומאומתת, מקבל עדכונים בטוחים, יכול לשחזר, ורואה מוצר מתורגם, נגיש ואמין. יש דרך תמיכה ו-rollback ברורים.
- **Full Stack:** ארטיפקט אחד ל-Windows/PWA/Docker/Postgres, pipeline יחיד, ראיות שחזור וחתימה, תיעוד תפעולי מלא; אין הפתעות בין התקנה מקומית ל-self-host.

### קריטריוני קבלה ל-GA
- `npm run qa:full`, `e2e:full`, `test:load`, `check:perf`, `test:a11y`, `visual` ירוקים; `qa:install` עובר בכל המטריצות.
- `restore:drill` ו-`restore:v3` עברו על ה-release commit; מטריצת שדרוג/rollback מתועדת.
- מתקינים חתומים ומאומתים ל-Windows; macOS נבדק בפועל או מתועד בבירור כ-source/Docker בלבד.
- `security:gate`, סריקות תלויות/סודות, בדיקת חדירה חיצונית וסקירה משפטית סגורים או accepted עם owner/expiry; 0 High/Critical פתוח ללא החלטה.
- 0 באג P0/P1 פתוח; 0 serious/critical axe; 0 כשל בטא P0; 3 מחזורי nightly נקיים.
- סקירה רוסית או הסרה מלאה; `check:docs`, `check:docs-parity`, `check:seo`, `check:release` ירוקים.
- `check:legacy-port` 0; 0 `@unfinished`; 0 קבצים/תלויות מתות; `knip` נקי.
- ה-release workflow פרסם את v4.0.0 עם SBOM, checksums חתומים, notes מ-CHANGELOG, וקישורי הורדה יציבים. אין publisher נוסף.

---

## 9. מפת סגירת פערים קריטיים

| פער קריטי | נסגר ב- | ראיה מחייבת |
|---|---|---|
|243 קבצי legacy ו-SQLite כ-store ראשי|3.3.0 + 3.4.0|`check:legacy-port` 0, parity, ETL, restore|
|שני runtime-ים ושני ניווטים|3.4.0|מעטפת אחת, redirects, `test:navigation`|
|ברירות מחדל פיננסיות קשיחות בתכנון|3.5.0|תכנון מחובר לנתונים, מקור ו-as-of|
|מס/פנסיה/השקעות לא מחוברים למשק|3.5.0|golden tests, tax reviewer, E2E|
|13 חלונות דפדפן לא ממותגים|3.2.0|0 `window.confirm` / `prompt`, component tests|
|קוד מת, פטורי lint, קבצים לא בשימוש|3.2.0 + 3.4.0|`knip` נקי, 0 `@unfinished`|
|בידוד סורקי פנסיה וסתירת הצפנה|3.2.0|process isolation test, security findings מעודכן|
|offline queue וסנכרון חלקי|3.3.0|queue/sync/conflict/idempotency tests|
|מובייל, PWA, נגישות ו-i18n|3.4.0 + 4.0.0|matrix, axe, manual a11y, ru review|
|חתימה, macOS, התקנה, rollback|4.0.0|signed installers, `qa:install`, restore drills|
|בדיקת חדירה, משפט, בטא ומכשירים|4.0.0|ראיות חתומות או תג נדחה|

## 10. מחוץ לתחום (לא חלק מחמש הגרסאות)

- מסחר, העברת כספים, תשלום חשבונות, בקשות אשראי, custody או סליקה.
- ייעוץ השקעות/מס/ביטוח או הגשת דוחות.
- בנקאות פתוחה עם ספק חיצוני, חוזי ספק, או תלות ב-API בנקאי.
- אחסון ענן/מסד נתונים מנוהל או שירות hosted.
- אפליקציות נייטיב ל-App Store/Play שאינן נדרשות ל-GA.
- פיצ'רים חברתיים, גיימיפיקציה, השוואות או streaks.
- הרחבת שפות מעבר ל-he/en/ru, או Arabic.
- פיצ'רים חדשים שאינם סוגרים פער מהרשימה למעלה. כל בקשה כזו נדחית ל-post-GA.
