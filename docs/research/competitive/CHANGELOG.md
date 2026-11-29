# Research workspace changelog

כל שינוי מהותי ב-codebook, בהיקף, בהחלטות או בתוצרים מתועד כאן. אין למחוק רשומה; יש להוסיף תיקון עם תאריך.

## 2026-11-29 — v1.11 (pension CSV import)

- נוסף `parsePensionReportCsv` — CSV של מוצרים פנסיוניים לאותו אימות של JSON.
- מסך ייבוא הדוח מקבל `.csv` ומציג קובץ דוגמה.
- 353 בדיקות עברו בסט הנוכחי; typecheck/lint/prettier עברו.

## 2026-11-29 — v1.10 (insurance claim status)

- נוסף `claim_status` למסמכי ביטוח (migration 091) עם open/submitted/approved/paid/rejected.
- `PATCH /api/insurance/documents/[docId]` תומך ב-`claimStatus`.
- מסמך תביעה במסך הביטוח מציג בורר סטטוס.
- 349 בדיקות עברו בסט הנוכחי; typecheck/lint/prettier עברו.

## 2026-11-29 — v1.9 (workspace export)

- נוסף `GET /api/data/export?format=workspace` — JSON קריא של טבלאות המשתמש.
- נוסף מסנן עמודות רגישות וטבלאות חסומות (credentials/settings/sessions/AI chats).
- נוסף כפתור "ייצוא workspace מלא (JSON)".
- 349 בדיקות עברו בסט הנוכחי; typecheck/lint/prettier עברו.

## 2026-11-29 — v1.8 (competitor feature: insight lifecycle)

- נוסף Insight Lifecycle: migration 090, `seen/planned/done/dismissed/snoozed`, כפתור snooze, בחירה מחדש של ה-feed.
- 536 בדיקות רלוונטיות עברו; typecheck/lint/prettier עברו.
- אין AISP חדש; 4 מצבי הקליטה נשמרו.

## 2026-11-29 — v1.7 (competitor features: tax reserve + quiet hours)

- נוסף `taxReserve` לדוח העסקי (Flowli/HandWallet): אחוז editable, רזרבה ופנוי, ללא חישוב מס.
- נוספו שעות שקט להתראות דסקטופ (settings + AlertNotifier).
- 532 בדיקות רלוונטיות עברו.

## 2026-11-29 — v1.6 (competitor feature: goal probability)

- נוסף `goalSuccessProbability` (Plangram-style) ל-`goal-feasibility.ts`.
- `/api/cashflow-health` מחזיר `savingsVolatility` ו-`monthsOfHistory`.
- מסך היעדים מציג "סיכוי עמידה: X%" ליד יעדים מתוארכים.
- 15 בדיקות יעדים עברו; typecheck/lint/prettier עברו.
- אין שינוי ב-4 מצבי הקליטה.

## 2026-11-29 — v1.5 (P0 evidence UI)

- `SuggestionsCard` מציג שורת מקור לכל הצעה עם `InsightDraft` ושורת כיסוי נתונים.
- נוספו מפתחות `insightEvidence` ל-he/en.
- `src/lib/api.ts` כולל `insights` ו-`coverage` אופציונליים.
- 509 בדיקות רלוונטיות עברו; typecheck/lint/prettier עברו.
- לא שונו 4 מצבי הקליטה או מבנה הכרטיס.

## 2026-11-29 — v1.4 (P0 backend slice)

- מומש Evidence Contract: `src/lib/insight-evidence.ts` ממפה כל Suggestion ל-InsightDraft עם evidence/confidence/impact/action.
- מומש Feed selection: cap 3/day, 2/domain, dedupe, quality gate.
- `/api/suggestions` מחזיר כעת `insights` ו-`coverage`; השדות הקיימים לא השתנו וה-UI לא השתנה.
- מומש Coverage Score: `src/lib/coverage.ts`, 6 דומיינים.
- נוספו 12 בדיקות; 287 בדיקות contract עברו; typecheck/lint/prettier עברו.
- לא מומש: UI, lifecycle persistence, התראות, זיכרון, ייצוא מלא, ייבוא פנסיה.
- אין AISP חדש; 4 מצבי הקליטה נשמרו.

## 2026-11-29 — v1.3 (no new bank authorization)

- אילוץ חדש: אין אישור בנקאי חדש ואין רישיונות פיננסיים; Penny נשארת מוצר אישי למשק בית.
- **לא** משיקים AISP חדש. 4 מצבי הקליטה הקיימים — API בנקאות פתוחה, סקרייפרים, קבצים, ידני — נשמרים באותה תצוגה.
- R-05/REQ-DATA-003 הוסבו מ"זרימת הסכמה AISP" ל"**Ingestion parity**" (ללא רגרסיה, health/fallback, אין credentials חדשים).
- R-07 הוסב לייבוא דוח פנסיוני שהמשתמש סיפק; ללא חיבור למסלקה.
- D5/D6/D8/D9/D10/D18/D22/D25/G6 ו-`data/requirements.csv` עודכנו.
- G0/G4 נשארים פתוחים ל-Legal תאימות מצב קיים.

## 2026-11-29 — v1.2 (research execution)

### נוסף/עודכן

- 249 רשומות פיצ'ר מ-22 מתחרים; 249 ראיות; 237 verified.
- 13 deep/partial profiles: RiseUp, Shavve, Moneytor, FamilyBiz, MyFinanda, Cover, HandWallet, Plangram, Flowli, YNAB, Monarch, Copilot, PocketSmith, Lunch Money, MoneyMatter, Monido, Actual, Firefly III, Ghostfolio, Maybe, Portfolio Performance.
- D5 capability matrix (25 יכולות), D7 JTBD, D8 20 דרישות, D9 strategy, D10 readout.
- D11 methodology/QA, D12 monitoring, G6 handoff.
- D13 market intelligence, D14 insurance, D15 self-employed, D16 pension, D17 calculators, D18 regulated-path.
- D19 60 פוסטים (metadata-only); D20/D21 עודכנו.
- G2 pilot: κ ראשוני 0.451/0.300; לאחר v1.1 1.000/0.844 (provisional).

### מגבלות

- 22/24 shortlist; חסרים בנקים/כרטיסים ופורטלי פנסיה (teardown/Consent).
- אין ראיונות, Kano, Legal sign-off.
- gov.il/LazyInvestor 403; לא נעקפו.
- D3 narrative profiles לא נכתבו; יש ראיות גולמיות.
- Cover/HandWallet/Plangram/Flowli/MyFinanda/Money Lover/Firefly נוספו.

### החלטות

- G0 חלקי; G1 עבר; G2 provisional; G3 חלקי; G4-G6 טיוטות.
- R-07 נשאר P0 זמנית.
- D-15/D-16 עדיין מוצעים.

## 2026-11-29 — v1.1 (research authorization)

- המשתמש הורה "המשך את כל השלבים"; G0 מסומן כהרשאת מחקר חלקית.
- לא ניתנה חוות דעת משפטית; כל דגל `REG-*` נשאר פתוח.
- מתחיל פיילוט G2 על RiseUp, YNAB ו-MoneyMatter, ואז איסוף G3.

## 2026-11-29 — v1.0 (G0 package)

### נוסף

- `README.md` — אינדקס, שערים, מוסכמות וכללי אתיקה.
- `D0-charter.md` — charter, היקף, RACI, גבולות משפטיים, רמת סיכון וצ'קליסט G0.
- `D0-codebook.md` — טקסונומיה, סכימת פיצ'ר, סקלות, נורמליזציה, κ וכללי הכרעה.
- `D1-market-map.md` — longlist 50, shortlist 24, deep dive 12.
- `D6-regulatory-matrix.md` — טיוטת רגולציה; Legal טרם אישר.
- `D19-content-inventory.csv` — סכימה בלבד.
- `D20-content-gap-map.md` — השערות תוכן; לא אומתו.
- `D21-content-to-product.csv` — 12 דרישות מועמדות.
- `D22-gap-register.md` — R-01..R-24 ממופה לקוד.
- `D23-insight-engine-spec.md` — מפרט מנוע תובנות ללא AI.
- `D24-personalization-spec.md` — פרופיל, digest, quiet hours, Hill opt-in.
- `D25-release-acceptance-tests.md` — 18 תרחישי P0.
- `data/*.csv` — סכימות ו-source register.
- `templates/*.md` — תבניות פרופיל, ראיה, דרישה ותוכן.

### החלטות

- D-01..D-14 נשארים נעולים כפי שבתוכנית 1.7.
- D-15 (P0) ו-D-16 (פרסונליזציה) מסומנים "מוצע לאישור Sponsor".
- R-07 מסומן P0 וגם P1 בתוכנית; הוכרע זמנית ל-Wave 0, טעון אישור.

### לא בוצע

- לא נאספו ראיות מתחרים.
- לא בוצעו ראיונות או דמו.
- לא נוצרו פרופילים, D5 מלא, D8 מדורג או D9/D10.
- לא ניתן Legal sign-off.

### שאלות פתוחות ל-G0

1. אישור D-15/D-16.
2. הכרעה על R-07 (P0/P1).
3. תאריכי יעד ל-G1-G6.
4. תקציב נתונים ומשפטי.
5. האם 4 מצבי הקליטה הקיימים תואמים; אין AISP חדש.
