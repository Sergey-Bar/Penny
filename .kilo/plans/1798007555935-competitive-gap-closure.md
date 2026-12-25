# תוכנית סגירת פערים תחרותיים ל-Penny (4.1-4.3)

**תאריך:** 2026-12-23  
**בסיס:** Penny `4.0.0-rc.2`, Next.js 16, PostgreSQL 17 + SQLite fallback, `@penny/core`, `@penny/db`, PWA + Electron + Docker  
**מטרה:** למפות את כל הפערים האמיתיים של Penny מול המוצרים בישראל, מול מוצרי צרכן גלובליים ומול פרויקטי קוד פתוח דומים, ולהוציא מהם תוכנית מימוש שמכניסה את הפערים בעלי הערך הגבוה למוצר.  
**כלל עליון:** לא מוסיפים מסכים כדי "להיות כמו מתחרה". כל פער נכנס רק אם הוא משפר החלטה, נכונות מספר או יכולת שימוש, ויש לו מקור, בדיקה ושער שמירה.

---

## 1. גבולות והחלטות שכבר נעולות

1. **Local-first.** הנתונים, סיסמאות הבנק והמסמכים נשארים במכונה או בשרת הבית של המשתמש. אין שירות SaaS מרובה דיירים בבעלות Penny.
2. **אין רישיון, חזקה או פעולה פיננסית.** Penny מציגה, מחשבת, מסבירה ומתעדת. אין העברת כסף, מסחר, תשלום חשבונות, תיווך ביטוח, ייעוץ השקעות, הגשת דוח או ייצוג.
3. **אין הבטחת כיסוי אוניברסלי.** כל מקור נתונים חייב fallback של ייבוא קובץ או הזנה ידנית.
4. **אין העתקת קוד או תוכן.** פרויקטים ברישיון AGPL, כמו MoneyMatter ו-Firefly III, נבדקים כ-reference התנהגות בלבד. כל מימוש הוא clean-room.
5. **אין שמות מתחרים במוצר.** השוואות מותרות רק במסמכי מחקר פנימיים, עם תאריך בדיקה וקישור. ב-UI, ב-i18n ובשיווק אין שמות מתחרים.
6. **עברית קודם, RTL מלא, אנגלית באותה רמה.** מחרוזות חדשות נכנסות לכל ה-locales הקיימים לפי השערים הקיימים.
7. **לא חוזרים על תוכניות קיימות.** מתקין רזה ואפליקציית לוויה לנייד נמצאים ב-`.kilo/plans/1797934967313-thin-installer-companion-mobile.md`. אין לשכפל אותם כאן.

---

## 2. מה כבר קיים ולא צריך למפות מחדש כפער

הבדיקה בקוד ובמסמכים הראתה שהרבה יכולות שכבר מופיעות ב-roadmap או בפערים קודמים כבר נבנו. אין לפתוח מחדש כ"פער" את הדברים הבאים:

- 18 בנקים וחברות אשראי, ייבוא CSV/XLSX/OFX/QIF/HTML/PDF, ייבוא מפורמטים של אפליקציות אחרות, ייבוא Wise, IBKR, PayPal, בורסות קריפטו, מסלקה פנסיונית ו-Har HaBituach.
- תנועות, קטגוריות, תת-קטגוריות, תגיות, בעלים, פיצול הוצאה, התאמות, מחזורים, ביטולים, פח, ייבוא חכם וגיליון.
- תקציב מעטפות, rollover, 50/30/20, תקציבי תגיות, safe-to-spend, תחזית תזרים, חיובים מתוכננים, מנויים ותזכורות.
- לוגיקת תקציב חודשי/שבועי/דו-שבועי/חצי-חודשי קיימת ב-`packages/core/src/period.ts` וב-`src/lib/finance-period.ts`.
- דוחות pivot, saved views, Net Worth Drivers, Cash Flow, תחזיות, FIRE, Monte Carlo, מטרות, הלוואות, משכנתא, נכסים, פנסיה, השקעות, RSU, חלוקת יעד, מסלולי מס, מה-אם מכירה, מע"מ, דוחות רואה חשבון.
- ביטוח, כפילויות כיסוי, חידושים, מסמכים, כספת, יורשים, שלבי חיים, טיפולי משק בית, פרופילים, הרשאות, workspace נפרד, גירושין, טיפול בהורים.
- Pip עם ראיות, fallback דטרמיניסטי, זיכרון מפורש, ספקי AI מרובים, MCP לקריאה ולטיוטות, התראות, טלגרם, PWA, push, share target, quick-add, גישה מרחוק, הצפנה, 2FA/passkeys, גיבוי ושחזור.
- תשתית איכות: OpenAPI, route policy, migrations, RLS, axe, visual, chaos, soak, 36k/100k/1M evidence חלקי, restore drill ו-release gates.

המסקנה: הפערים שנשארו אינם "אין מוצר". הם פערים בשלושה סוגים: דיוק ואי-עקביות של מספרים, עומק תפעולי מול הכלים החזקים בשוק, ושערים חיצוניים שלא נסגרים בקוד.

---

## 3. שיטת המיפוי

### 3.1 מקורות ההשוואה

מסמך המחקר הפנימי יבדוק שלוש קבוצות, לפי מידע ציבורי ודמו בלבד, עם תאריך בדיקה:

- **ישראל:** RiseUp, FamilyBiz, Moneytor, MyFinanda, Shavve, Lyra, Finto.
- **גלובלי:** YNAB, Monarch Money, Copilot Money, PocketSmith, Lunch Money, Empower, ProjectionLab.
- **קוד פתוח:** Actual Budget, Firefly III, Maybe (לא מתוחזק), Ghostfolio, Wealthfolio, MoneyMatter, GnuCash, Beancount/hledger.

לכל שורה נרשמים: מקור ציבורי, תאריך, מה קיים ב-Penny בקוד ובבדיקה, הפער, האם הוא הבדל מכוון, והחלטה: `Build`, `Deepen`, `Import`, `Connector`, `External`, `Skip`.

### 3.2 כלל אמת

- פער נחשב מאומת רק אם הוא נבדק בקוד או בבדיקה אוטומטית, לא רק ב-README או ב-roadmap.
- טענה שמתגלה כשגויה או לא מדויקת מתוקנת מיד, גם אם הפיצ'ר לא נבנה עכשיו.
- כל שורה במפה חייבת להצביע על קובץ קוד, בדיקה או מקור חיצוני מתוארך.
- מסמכי האתר לא נערכים ידנית. אם טענה מוצרית משתנה, עורכים `scripts/site/content/*.mjs` ומריצים `npm run site:build`.

---

## 4. מפת הפערים המאומתת

| ID | קטגוריה | הפער המאומת | החלטה | גל |
|---|---|---|---|---|
| G0 | אמת ותיעוד | roadmap, features ו-parity לא מסונכרנים עם הקוד. יש טענות כמו "rules קובעים תגיות ובעלים", בעוד המנוע הנוכחי קובע קטגוריה ו-kind בלבד. | Build מיד: מפת יכולות אחת, תיקון טענות ושער בדיקה | 4.1 |
| G1 | כללי סיווג | מנוע הכללים תומך בתנאי אחד, התאמה ראשונה בלבד, ופעולות category/kind בלבד. אין תנאי AND/OR, תגיות, בעלים, אחוז עסקי, הערה, שם בית עסק, split או כלל מרובה. | Build: Rules v2 | 4.1 |
| G2 | תקציב ותקופות | המנוע כבר תומך במחזור חודשי/שבועי/דו-שבועי/חצי-חודשי, אבל אין UI לבחור אותו; חלק מהמסכים קוראים ישירות ל-`monthStartDay`. מחזור חיוב של כרטיס אשראי לא נשמר לכל כרטיס; `card-month-card` הוא state מקומי, וברירת המחדל היא env גלובלי. | Build: תקופת תקציב פעילה + מחזור לכל כרטיס | 4.1 |
| G3 | השקעות | אין TWR/MWR/XIRR ואין תשואה מול benchmark. יש snapshots, trades, dividends, target allocation ו-quotes, אבל אין מנוע תשואה שמסביר מה מקור המספר ומה חסר. | Build: Investment performance | 4.1 |
| G4 | דיוק מספרים | קיימים 33 `shortcut:` מתועדים. החשובים: פיצול מטרות קבוע, הכנסה "קבועה" לפי קטגוריה, מדרגת מס יחידה, FI שלא מזיז יעד, סכומי יום חלקיים בעמוד, scrape תלוי שלא מבוטל, הצעות SMS וסטטוס פנסיה בזיכרון. | Build: תיקוני נכונות ממוקדים | 4.1 |
| G5 | העברות מחוץ לארנק | אין דרך לתעד חשבון חיצוני במעקב (ילד/הורה/ארנק) או להעביר אליו בלי לספור כהוצאה, ואין הבחנה בין העברה לחשבון במעקב לבין תמיכה לאדם לא במעקב. | Build: External transfers | 4.2 |
| G6 | דוחות ושיתוף | יש דוחות, pivot ו-saved views, אבל אין "חבילת דוח" עקבית להדפסה/PDF/CSV לכל המסכים, ואין הגדרת דוח שמורה או תזמון דוח מותאם. | Build: Report pack | 4.2 |
| G7 | אינטגרציה | יש OpenAPI ו-MCP, אבל אין API tokens מקומיים למשתמש, webhooks או runner ל-connectors חיצוניים. | Build: Local API tokens + webhooks + connector runner | 4.2 |
| G8 | מס | יש מחשבונים, מה-אם מכירה, טפסים ואומדנים, אבל אין reconciliation בין ניכוי שנוכה בפועל לבין האומדן ואין "חבילת שנת מס" מלאה. | Build: withholding reconciliation + annual pack | 4.3 |
| G9 | קריפטו | יש סנכרון בורסות, אבל אין ייבוא ארנק ציבורי לקריאה בלבד. | Build: watch-only wallet addresses | 4.3 |
| G10 | נדל"ן | יש שערוך לפי מדד מחירי דירות, אבל אין השוואת עסקאות או טווח שווי שוק. | Research + Import: official comparable data only | 4.3 |
| G11 | מסמכים | יש קריאת PDF טקסטואלי, OCR בענן דרך AI וייבוא טקסט, אבל אין OCR מקומי לתמונות במצב פרטי/offline. | Build: local OCR אופציונלי | 4.3 |
| G12 | פנסיה וביטוח | יש סנכרון 5 גופי פנסיה, ייבוא מסלקה ו-Har HaBituach, אבל אין איסוף אוטומטי מלא מכל הגופים. | Connector אופציונלי בלבד; לא לבנות רישיון | 4.3 |
| G13 | כיסוי מקורות | בנקים וחברות אשראי בישראל חזקים; Bit/PayBox/CashCash, בנקים זרים וברוקרים שאינם IBKR נשארים ידני/ייבוא. | ייבוא או connector אופציונלי; לא להבטיח כיסוי אוניברסלי | מתמשך |
| G14 | פעולות אסורות | העברת כסף, מסחר, תשלום חשבונות, בקשת אשראי, הגשת דוח, ייעוץ, שכר, הנפקת חשבוניות ומאגר אשראי. | Skip או connector חיצוני מורשה | מחוץ להיקף |
| G15 | מובייל | PWA, share target ו-quick-add קיימים; אפליקציית לוויה native לא. | תוכנית נפרדת | נפרד |
| G16 | שערים חיצוניים | penetration test, סקירה משפטית/פרטיות, ביקורת שפה, מכשירים אמיתיים, בטא, חתימה, notarization ו-macOS נתמך. | External evidence; לא להצהיר כ-GA | מתמשך |
| G17 | איכות וקנה מידה | 100k/1M evidence חלקי, בדיקת מקלדת ידנית, מחזור מפתחות והצפנת DB ב-v3, תרחישי שחזור. | Harden, לא פיצ'ר | מתמשך |
| G18 | קהילה ותיעוד | רק מעט Issues פתוחים, מראה ציבורית דקה, תלות במתחזק יחיד. | Process: Issue mirror, good-first tasks, release notes | מתמשך |
| G19 | תפעול בין מערכות | יש CSV/OFX/JSON/MCP, אבל אין ייצוא Beancount/plain-text ledger או API ציבורי יציב. | Deepen אחרי G7 | 4.3 |

---

## 5. סדר עבודה

### 4.1: אמת, כללים, תקופות ותשואה

זהו הגל הראשון. הוא לא מוסיף "עוד מסך גדול"; הוא סוגר את מה שמשפיע ישירות על אמון במספרים ועל היכולת להחליף כלים בשוק.

#### E0. מפת פערים ושער אמת

**תוצרים**

- `docs/roadmap/COMPETITIVE-GAP-MAP.md` באנגלית, עם תקציר בעברית, עמודות: ID, קטגוריה, Penny היום, מקור חיצוני, פער, החלטה, גל, ראיה, תאריך בדיקה.
- עדכון `ROADMAP.md`, `ROADMAP.he.md`, `docs/features.md`, `docs/roadmap/PARITY.md`, `docs/roadmap/GAP-REGISTER.md` כך שלא יישארו טענות סותרות.
- `scripts/qa/check-gap-map.mjs`: בודק שלכל שורה יש ID ייחודי, החלטה חוקית, גל, תאריך, וקובץ/קישור ראיה; נכשל על קישור פנימי חסר.
- הוספת `check:gap-map` ל-`qa:all`.

**כללי מימוש**

- כל שורה שמסומנת `Build` חייבת להצביע על קובץ קוד או בדיקה קיימת. שורה שאין לה ראיה נשארת `verify` ולא נכנסת לגל.
- שם מתחרה מותר רק במסמכי מחקר, לא ב-`src/i18n`, לא ב-`src/components`, לא ב-`scripts/site/content`.
- אם טענה מוצרית משתנה, לערוך מקור ב-`scripts/site/content`, להריץ `npm run site:build`, ולשמור את התוצר הנוצר.

**קבלה**

- `npm run check:gap-map` ירוק.
- `npm run check:docs`, `check:docs-parity`, `check:claims`, `check:anonymity` ירוקים.
- אין טענה ב-README/features שמתארת יכולת שלא קיימת בקוד.

---

#### E1. Rules v2 - מנוע כללים עם תנאים ופעולות

**תוצאת משתמש**

משתמש יכול ליצור כלל אחד שמזהה בית עסק או חשבון, בודק כמה תנאים, ומפעיל כמה פעולות בבת אחת: קטגוריה, סוג, תגיות, בעלים, אחוז עסקי, הערה, שם תצוגה או הסתרה מדוחות. אפשר לראות preview, להחיל רטרואקטיבית ולבטל.

**מודל**

- להרחיב את טבלת `rules` ב-SQLite וב-PostgreSQL בשדות חדשים: `conditions_json`, `actions_json`, `stop_on_match`, `priority` או `position`, `enabled`.
- לא למחוק את העמודות הישנות (`field`, `op`, `value`, `category_id`, `kind`) בגל הראשון. Migration ממלא JSON מכלל ותיק; קריאה חדשה עובדת מ-JSON עם fallback לעמודות הישנות. כך rollback לא שובר כללים קיימים.
- כלל ותיק נשמר עם `stop_on_match=true` ושמירה על סדר `id`, כדי לא לשנות התנהגות קיימת.
- תנאים: `all` או `any`, עם fields `merchant`, `description`, `account`, `amount`, `categoryId`, `kind`; אופרטורים `contains`, `equals`, `startsWith`, `regex`, `gt`, `gte`, `lt`, `lte`, `in`, `empty`, `notEmpty`.
- פעולות: `setCategory`, `setKind`, `addTags`, `removeTags`, `setOwner`, `setBusinessPct`, `setNote`, `setPayeeName`, `excludeFromReports`.
- אין פעולות destructive: אין מחיקה, אין שינוי סיסמאות, אין תנועת כסף, אין שינוי הגדרות משק בית.
- `regex` ממשיך לעבור `isSafeRegex`; להוסיף בדיקות גבול ואורך.

**מימוש**

- `packages/core/src/rules.ts`: להרחיב תנאים, פעולות, סדר, stop-on-match, מיזוג פעולות ותוצאת patch. להשאיר API תואם לכללים ותיקים.
- `src/server/db/queries/rules.ts` ו-`packages/db/src/repositories/rules.ts`: list/create/update/delete/preview/apply/undo, audit, transaction, RLS.
- נתיבי החלה משותפים: `src/server/sync/post-process.ts`, `src/server/lib/import/categorize.ts`, `preview.ts`, `save.ts`, `src/server/lib/folder-import.ts`, `sheet-imports.ts`, `manual-transactions.ts` לפי הצורך. אין לשכפל לוגיקה.
- API: `/api/rules`, `/api/rules/preview`, `/api/v3/rules`, `/api/v3/rules/preview`; עדכון route policy, OpenAPI ו-`tests/v3/rules.test.ts`.
- UI: `src/components/rules/rules-view.tsx`: בונה תנאים, סדר כללים, preview עם דוגמאות, apply/undo, נגישות מלאה, RTL. מחרוזות ב-`he.json`, `en.json`, `fr.json`, `ru.json`.
- הואיל והמנוע יכתוב תגיות ובעלים, לתקן רק אחרי המימוש את הטענה ב-`docs/features.md` ובמקורות האתר.

**בדיקות וקבלה**

- בדיקות יחידה: AND/OR, amount, regex בטוח, legacy rule, عدة כללים, stop-on-match, add/remove tags, owner, business, note, payee, exclude.
- בדיקות DB: migration, SQLite/PG parity, preview, apply רטרואקטיבי, undo מחזיר את כל השדות, audit שורה לכל שינוי.
- בדיקות ייבוא וסנכרון: אותו כלל חל על שני המסלולים; תנועה שסומנה ידנית לא נדרסת.
- UI: component test, axe, Hebrew/English, RTL, מקלדת.
- `check:localization`, `check:mcp-parity` אם נוסף כלי MCP, `check:openapi`, `test:v3`, `check:family-isolation`.
- קבלה: משתמש יוצר כלל אחד עם שני תנאים ושלוש פעולות, רואה preview, מחיל על 100 תנועות, ומבטל בפעולה אחת.

---

#### E2. תקופת תקציב פעילה ומחזור חיוב לכל כרטיס

**תוצאת משתמש**

משק בית בוחר אם החודש שלו מתחיל בשכר, ביום חיוב, בשבוע, בדו-שבוע או בחצי חודש. כל מסך "החודש" משתמש באותה תקופה. לכל כרטיס אשראי יש יום חיוב וימי קליטה משלו, והתחזית, החיובים המתוכננים והתקציב משתמשים בהם.

**מה קיים**

- `packages/core/src/period.ts` תומך חודשי עם `anchorDay`, שבועי, דו-שבועי וחצי-חודשי.
- `src/lib/finance-period.ts` כולל `budgetSchedule`, `budgetSchedulePeriod`, `budgetScheduleOf`.
- חסרים: בחירת schedule ב-UI, איחוד כל הקוראים, מחזור כרטיס פרסיסטנטי, ו-custom period אופציונלי.

**מימוש**

- להרחיב `BudgetScheduleKind` ל-`custom` אופציונלי עם `periodDays` ו-`anchorDate`, אם נדרש; לא לחייב את זה אם monthly/weekly/biweekly/semimonthly מספיקים. להחליט בעת המימוש לפי צורכי UI, ולשמור על backward compatibility.
- להוסיף helper אחד `activeBudgetPeriod(workspaceId, now)` שמחזיר schedule, period, basis ו-label. להחליף קריאות ישירות ל-`monthStartDay` ב-:
  - `src/server/insights/cash-ahead.ts`
  - `src/server/insights/accounts-forecast.ts`
  - `src/server/insights/suggestion-feed.ts`
  - `src/server/pip/facts.ts`
  - `src/server/bot/feedback.ts`
  - `src/components/dashboard/dashboard.tsx`
  - `src/components/recap/recap-story.tsx`
  - `src/components/home/simple-home.tsx`
- settings/onboarding: `src/app/settings/general/page.tsx`, `src/components/setup/essentials-step.tsx`, `src/app/api/v3/setup/recommended/route.ts`, `src/app/api/plan/route.ts`. להציג למשתמש את סוג התקופה ויום העוגן, לא רק "יום שכר".
- מחזור כרטיס: להוסיף לעמודת `accounts` או טבלת `card_cycles` את `card_charge_day` ו-`card_posting_days` בשתי המיגרציות. לעדכן `src/lib/card-month.ts`, `src/components/debt/card-month-card.tsx`, `src/server/insights/forecast.ts`, `planned`, `accounts-forecast.ts`. להסיר את השימוש ב-`process.env.CARD_BILLING_DAY` כברירת מחדל גלובלית; להשאיר fallback רק לנתונים ישנים.
- להציג "basis" ליד כל מספר חודשי: "לפי תקופת התקציב" או "לפי חודש קלנדרי", כדי למנוע את באג סכומים כפולים.

**בדיקות וקבלה**

- גבולות תקופה: חודשי עם יום 1/10/28, שבועי, דו-שבועי, חצי-חודשי, מעבר שנה, אזור זמן ישראל.
- מחזור כרטיס: קנייה לפני/אחרי cutoff, posting delay, חיוב בפועל, חודש לוגי זהה ב-card-month, forecast ו-planned.
- SQLite/PG parity, migration, route policy, OpenAPI, component tests, axe, i18n.
- קבלה: אותו חודש מציג אותו סכום ב-Home, Transactions, Budget, Forecast ו-Recap; כרטיס עם יום חיוב 10 וכרטיס עם יום חיוב 15 אינם משתמשים באותו חודש לוגי.

---

#### E3. תשואה אמיתית: TWR, MWR ו-benchmark

**תוצאת משתמש**

בעמוד ההשקעות מופיעה תשואה כספית-זמנית (TWR), תשואה משוקללת כספים (MWR/XIRR), והשוואה ל-TA-125 ול-S&P 500, עם תקופה, תאריך, מקור ומה חסר. המסך לא אומר "קנה" או "מכור".

**מודל**

- `@penny/core/performance`: פונקציות טהורות:
  - `xirr(flows, asOf)` עם bisection יציב; מחזיר `null` כשאין שינוי סימן או שהפתרון לא סביר.
  - `twr(valuations, flows)` לפי תת-תקופות בין תזרימים; אם אין valuation בתאריך תזרים, מחזיר `null` או תווית "אומדן Modified Dietz" ולא מציג כמספר מדויק.
  - `totalReturn` הכולל דיבידנדים ו-fees לפי הנתונים הקיימים.
  - `benchmarkReturn(series, from, to)` מחישוב מחיר בלבד, עם תווית "price return, dividends not included" אם אין נתוני total return.
- מקורות נתונים: `asset_snapshots`, `holding_trades`, `tax_dividends`, `assets`, `quotes_cache`; לפעול גם ב-SQLite וגם ב-PostgreSQL.
- תזרימים: קניות/מכירות/דיבידנדים/עמלות של תיק ההשקעות. אם cash פנימי לא מתועד, לתעד במפורש שהתזרים נגזר מהפעולות; לא להמציא deposit/withdrawal שלא קיים.
- כאשר חסר מחיר, שער, snapshot או טווח benchmark: להחזיר `null` ולהציג "לא זמין" עם סיבה. אין להציג 0 או תשואה חלקית כמספר מלא.
- להרחיב את `fetchQuote` לטווחים נדרשים (למשל 5y) ולשמור ב-`quotes_cache`; ב-demo אין רשת והנתון מוצג כ"לא זמין" או מנתוני הדמו.

**מימוש**

- `packages/core/src/performance.ts` + tests.
- `src/server/markets/performance.ts` ואם צריך `src/server/db/queries/performance.ts` ו-`packages/db/src/repositories/performance.ts`.
- API: `/api/v3/investments/performance` או `/api/reports/performance`, עם route policy, roles, OpenAPI, RLS.
- UI: כרטיס ב-`src/components/investments/` או תחת `/reports`, עם בחירת טווח, benchmark, missing data, as-of, הסבר נוסחה.
- לא להוסיף המלצות, דירוג מוצרים או תחזית תשואה.

**בדיקות וקבלה**

- דוגמאות סינטטיות עם תזרים ידוע: TWR, MWR/XIRR, דיבידנד, fee, הפקדה, משיכה, הפסד.
- בדיקות קצה: כל התזרימים שליליים, אין מחיר, snapshot חסר, FX חסר, טווח קצר, תאריך עתידי.
- SQLite/PG parity, route authz, OpenAPI, component tests, axe, i18n, screenshots.
- קבלה: תיק עם תזרים ידוע מציג TWR ו-MWR נכונים ביחס לחישוב חיצוני; תיק חסר נתונים מציג "לא זמין" עם סיבה ולא מספר שגוי.

---

#### E4. תיקוני נכונות ממוקדים מה-shortcuts

זוהי קבוצת PR-ים קטנים, לא אפיק אחד. כל תיקון משנה התנהגות רק אם יש בדיקה שמוכיחה את המקרה.

| מזהה | קובץ | תיקון | בדיקה |
|---|---|---|---|
| C1 | `src/lib/goal-feasibility.ts` | סימולציה חודשית במקום פיצול קבוע; כסף שמשתחרר ממטרה מוקדמת חוזר למאגר | יעד מוקדם שמסתיים באמצע התקופה מגדיל את ההקצאה ליעד הבא |
| C2 | `src/lib/simple-cashflow.ts`, `src/server/insights/recurring.ts` | זיהוי הכנסה חוזרת לפי היסטוריה, לא רק לפי `costType`; שיפור זיהוי חיוב חוזר ושינוי מחיר | הכנסה לא-קבועה בקטגוריה "קבועה" לא מסומנת כקבועה; חיוב עם שינוי מחיר מזוהה |
| C3 | `src/lib/tax-benefits.ts` | חישוב לפי מדרגות מס ולא לפי מדרגה אחת | הכנסה שמעבירה חלק מהניכוי למדרגה אחרת מחזירה תוצאה שונה מהחישוב הישן |
| C4 | `src/lib/fi.ts` | אירוע חיים משנה גם את יעד ה-FI, לא רק את החיסכון החודשי | לידת ילד/רכישת בית מגדילים את היעד |
| C5 | `src/components/dashboard/transactions-table-state.ts` | סכומי יום מגיעים מהשרת או מכל הטווח, לא מחמישים השורות בעמוד | יום שמתפרס על שני עמודים מציג את אותו סכום |
| C6 | `src/server/sync/orchestrator.ts` | העברת `AbortSignal`/ביטול scrape תלוי; שחרור דפדפן | scrape תלוי לא משאיר תהליך חי |
| C7 | `src/server/bot/sms.ts`, `src/server/pension/sync.ts` | להפוך הצעות SMS וסטטוס פנסיה מ-in-memory ל-persisted או להודיע במפורש שהן זמניות | הפעלה מחדש לא מאבדת הצעה פעילה / סטטוס |
| C8 | `src/lib/periodic.ts`, `src/lib/holidays.ts` | להרחיב טבלת חגים מעבר ל-2032 או להחזיר "לא ידוע"; להבהיר שהזיהוי העונתי הוא heuristic | תאריך מחוץ לטבלה לא מקבל תחזית שגויה |

לאחר כל תיקון: לעדכן הערת ה-shortcut או להסיר אותה, ולהוסיף שורה ב-`docs/roadmap/GAP-REGISTER.md`.

---

### 4.2: העברות, דוחות ואינטגרציה

#### E5. External transfers

**החלטת מוצר**

- **חשבון חיצוני במעקב** (חשבון של ילד, הורה או ארנק שהמשתמש מנהל): העברה אליו וממנו היא `transfer_external`, לא הכנסה ולא הוצאה. היתרה שלו נשמרת כ-asset snapshot ומשפיעה על השווי הנקי.
- **אדם או גוף לא במעקב** (תמיכה בהורה, מתנה, תשלום לקבלן): התנועה נשארת הוצאה עם קטגוריה ותגית נמען, ונספרת פעם אחת בלבד. אין להפוך אותה ל-transfer סתמי שמעלים הוצאה אמיתית.
- אין pairing אוטומטי בין תנועה בחשבון פנימי לבין נמען חיצוני. רק משתמש מסמן במפורש; preview Before/After.

**מימוש**

- טבלת `transfer_destinations` או `external_accounts` עם `name`, `kind`, `tracked`, `asset_id` אופציונלי, `archived`; עמודת `destination_id` ו-flow type חדש בתנועה. migration ב-SQLite/PG, RLS, export/wipe/backup.
- `src/lib/flows.ts`: להוסיף `transfer_external`; `cashAmount` מחזיר 0 ל-transfer_external; `SPEND_FLOWS` לא כולל אותו. הוצאה לנמען לא במעקב נשארת `expense`.
- `src/server/finance/pairing.ts`: לא לנסות pairing אוטומטי עם נמען חיצוני; לאפשר mark/unmark ידני עם audit ו-undo.
- לעדכן `src/lib/simple-cashflow.ts`, `src/server/finance/facts.ts`, דוחות, תקציב, תחזית, נכסים ושווי נקי. להבטיח ש-transfer_external לא מגדיל הכנסה/הוצאה אבל כן משנה יתרות.
- UI: ניהול נמענים, בחירה ב-transaction sheet, תצוגת "הועבר מחוץ לארנק", אזהרה לפני סימון שמוחק הוצאה מהתקציב.
- API/DB parity, OpenAPI, route policy, import mapping ו-rules action אופציונלי (`setDestination`).

**קבלה:** תשלום לילד מחשבון במעקב מקטין את חשבון הבנק ומגדיל את נכס הילד, לא מופיע כהוצאה; תמיכה בהורה לא במעקב מופיעה כהוצאה אחת עם תגית נמען; undo מחזיר את המצב הקודם.

#### E6. Report pack

- עמוד "חבילת דוח" שמורכב מ-sections: תזרים, תקציב, שווי נקי, השקעות, פנסיה, מס, ביטוח, מטרות.
- כל section ניתן להדפסה/PDF דרך print CSS קיים, וייצוא CSV נפרד. לא להוסיף ספריית PDF כבדה אם `window.print()` מספיק; אם נדרש PDF בצד השרת, להחליט רק אחרי בדיקת תלות ואיכות.
- Saved report definitions ב-preferences: טווח, sections, filter, locale. אין לשמור נתונים אישיים מחוץ ל-workspace.
- תזמון digest קיים בטלגרם; להרחיב אותו ל"דוח שבועי/חודשי" עם אותם sections, off by default, כיבוד quiet hours והסתרת סכומים.
- בדיקות: escaping של CSV, print snapshot, component/a11y, i18n, route policy אם נוסף API.

#### E7. Local API tokens, webhooks ו-connector runner

- API tokens מקומיים עם scopes: `read:transactions`, `read:reports`, `read:networth`, אולי `read:pension`; ברירת מחדל read-only. אין write בסבב הראשון.
- טוקן נשמר כ-hash, מוצג פעם אחת, ניתן לביטול, נרשם ב-audit, מוגבל rate ו-IP loopback. לא לפתוח גישה מרחוק אוטומטית; אם remote access פעיל, לדרוש הגדרה נפרדת.
- Webhooks יוצאים רק ל-URL שהמשתמש הגדיר, עם חתימה, retry/backoff, dead-letter וסכמת אירועים יציבה: `transaction.created`, `sync.completed`, `sync.failed`, `budget.threshold`, `report.ready`.
- Connector runner: להפעיל קוד ספק מקומי לפי `docs/CONNECTOR-SDK.md` עם הרשאות מינימום, בלי לעקוף את ה-source registry. לא להריץ קוד ספק אוטומטית מהרשת.
- בדיקות אבטחה: token scope, revocation, SSRF ל-webhook, signing, replay, redaction, rate limit, audit. `check:security`, `test:security`, `check:family-isolation`.

---

### 4.3: עומק שוק ותפעול בין מערכות

- **E8 withholding reconciliation:** להשוות ניכוי בפועל מטפסי 106/דוחות בנק/קרנות לאומדן; להציג פער, מקור ושנה. אין הגשה ואין ייעוץ.
- **E9 watch-only crypto wallets:** כתובת ציבורית בלבד, בלי מפתחות; fetch read-only מ-API ציבורי, opt-in, cache, missing price = null. לא להציג כ"ארנק Penny".
- **E10 property comparables:** רק מקור רשמי (למשל עסקאות ומדדים ממשלתיים), עם תאריך, אזור וטווח. אין "שווי מוערך" בלי מקור.
- **E11 local OCR:** אופציונלי, לא ברירת מחדל, לא שולח תמונה לענן. אם אין מודל מקומי זמין, להחזיר "לא זמין" ולא לשלוח בשקט.
- **E12 קונקטורים לפנסיה/ביטוח:** רק דרך ספק מורשה אופציונלי או ייבוא. לא לבנות שירות שמחזיק סיסמאות של משתמשים מרובים.
- **E13 Beancount/plain-text export:** ייצוא חד-כיווני, clean-room, מה-export הקיים, בלי לשנות את ה-ledger הפנימי. לא להשקיע לפני G7.

---

## 6. מה לא עושים

- לא בונים Chase/Wise/Revolut-like ארנק, לא מחזיקים יתרה, לא מעבירים כסף ולא מנפיקים כרטיס.
- לא בונים סוכן ייעוץ, לא מדרגים מוצרים, לא ממליצים "קנה/מכור", לא משווקים ביטוח או פנסיה.
- לא מגישים דוחות למס, לא מייצגים מול ביטוח לאומי, לא קובעים זכאות.
- לא בונים hosted multi-tenant SaaS, לא מוכרים נתונים, לא שמים פרסום ממוקד.
- לא מבטיחים "כל בנק" או "כל ברוקר"; כל מקור חסר מקבל ייבוא/ידני.
- לא מעתיקים קוד, טקסט, מבנה או נכסים מ-MoneyMatter, Firefly III או כל פרויקט AGPL אחר.
- לא מציגים סטטוס "מאומת/חתום/מוכן לשוק" לפני G16.

---

## 7. שערי אימות לכל PR

1. **לוגיקה חדשה:** Vitest ב-`packages/core` או `src/lib`, כולל מקרי קצה ומקרה שמאמת את הערך העסקי.
2. **מסד נתונים:** migration ב-SQLite וב-PostgreSQL, בדיקת migration, RLS/workspace, export/wipe, backup/restore, parity.
3. **API:** route policy, roles, OpenAPI, Zod/validation, idempotency אם mutation, audit.
4. **UI:** component test, empty/loading/error, axe, מקלדת, RTL, screenshots ב-he/en light/dark.
5. **שפה:** `he.json`, `en.json`, `fr.json`, `ru.json`; אין מחרוזות אנגליות קשיחות ב-RTL.
6. **טענות:** `check:claims`, `check:legal`, `check:anonymity`; אין שם מתחרה ב-UI.
7. **אתר:** אם טענה ציבורית משתנה, לערוך `scripts/site/content/*.mjs`, להריץ `npm run site:build`, ולא לערוך `website/**` ידנית.
8. **שער מלא:** `npm run qa:all`; ל-P0 גם `npm run e2e:p0`; לשינויים כספיים `test:money`, `test:integrity`, `check:money-paths`; לאבטחה `test:security`.
9. **מסמכים:** לעדכן `CHANGELOG.md` לפי המדיניות, `docs/roadmap/GAP-REGISTER.md`, ומפת הפערים. אין טענה בלי תאריך ומקור.

---

## 8. סיכונים והחלטות פתוחות שצריך לסגור בזמן המימוש

1. **TWR חסר נתונים:** אם אין valuation בתאריך תזרים, לא להמציא מספר. להחליט אם מציגים `null` או "Modified Dietz" עם תווית; ברירת המחדל המוצעת היא `null` עם סיבה.
2. **External transfers:** להחליט אם חשבון חיצוני במעקב הוא asset snapshot בלבד או ledger מלא. ברירת המחדל המוצעת: asset snapshot + תנועות קיימות, בלי ledger כפול.
3. **Custom budget period:** אם monthly/weekly/biweekly/semimonthly מספיקים, לא להוסיף `custom` עכשיו. להחליט לפי משוב מהמשתמשים.
4. **API tokens:** להתחיל read-only. write scope רק אחרי מודל הרשאות, audit, undo ו-rate limit נפרד.
5. **G16:** לא לתלות פיצ'רים חדשים בשערים חיצוניים, אבל לא להצהיר עליהם כ"סגורים" עד שיש ראיה.

---

## 9. סדר ביצוע מוצע

1. E0 מיפוי ואמת.
2. E2 תקופות ומחזורי כרטיס, כי הוא מתקן את בסיס המספרים.
3. E1 Rules v2, כי הוא משפר סיווג ותפעול יומי.
4. E4 תיקוני נכונות ממוקדים.
5. E3 תשואה ו-benchmark.
6. E5 העברות חוץ-ארנק.
7. E6 דוחות.
8. E7 API/webhooks.
9. E8-E13 לפי עדיפות עסקית ובהתאם לראיות.

כל שלב נסגר רק כאשר הקבלה שלו ירוקה, המסמכים מעודכנים ואין טענה שקדמה לקוד.
