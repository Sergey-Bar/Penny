# D26 — P0 implementation log

> **תאריך:** 2026-11-29. **סטטוס:** Evidence, Coverage, Goal Probability, Tax Reserve, Quiet Hours, Insight Lifecycle, Workspace Export, Insurance Claim Status ו-Pension CSV Import implemented. ללא שינוי במצבי הקליטה.

## 1. מה מומש

### 1.1 Evidence Contract

- קובץ: `src/lib/insight-evidence.ts`.
- ממיר כל `Suggestion` ל-`InsightDraft` עם:
  - `domain`, `title`, `why`.
  - `evidence[]` עם `kind`, `id`, `label`, `asOf`, `href`, `formula/quote`, `confidence`.
  - `impactIls`, `impactKind`, `urgency`, `confidence`, `effortClass`.
  - `action`, `alternatives`, `tradeoffs`, `whatWouldChange`.
  - `qualityScore`.
- מכסה את כל 16 סוגי ה-Suggestion הקיימים.

### 1.2 Feed selection

- `selectInsights`:
  - cap 3 תובנות.
  - cap 2 לדומיין.
  - dedupe לפי `dedupeKey`.
  - סף `qualityScore >= 3`.
  - דירוג: `impact × urgency × confidence / effort`.
- `buildInsightFeed` עוטף את כל הזרימה.

### 1.3 API additive

- `GET /api/suggestions` מחזיר כעת גם:
  - `insights: InsightDraft[]` — עד 3 תובנות מדורגות.
  - `coverage: CoverageScore`.
- השדות הקיימים (`suggestions`, `stageHints`, `donations`, `dismissed`) לא השתנו.
- ה-UI מציג שורת מקור מתחת להצעות ושורת כיסוי; מבנה הכרטיס לא השתנה.

### 1.4 UI

- `src/components/home/suggestions-card.tsx`:
  - מציג שורת מקור קצרה מתחת לכל הצעה שיש לה `InsightDraft` (formula/label).
  - מציג תחת הרשימה "כיסוי נתונים: X% · חסר: ..." כאשר הכיסוי חלקי.
- נוספו מפתחות תרגום `insightEvidence` ב-`he.json` וב-`en.json`.
- אין שינוי במבנה הכרטיס או בניווט.

### 1.5 Coverage Score

- קובץ: `src/lib/coverage.ts`.
- שישה דומיינים ומשקלים:
  - תנועות 25.
  - חשבונות ונזילות 20.
  - פנסיה וחיסכון 20.
  - השקעות 15.
  - ביטוח 10.
  - יעדים 10.
- מחזיר `score`, `complete`, `domains`, `missing`.

### 1.6 Goal Success Probability (from Plangram)

- `src/lib/goal-feasibility.ts` — `goalSuccessProbability`:
  - קלט: פער ליעד, חיסכון חודשי, תנודתיות חודשית, חודשים שנותרו.
  - פלט: probability 0-1, projected, months.
  - קירוב נורמלי עם erf; clamp לתנודתיות כדי למנוע קיצוניות.
- `/api/cashflow-health` מחזיר כעת `savingsVolatility` ו-`monthsOfHistory`.
- `src/components/household/custom-goals.tsx` מציג "סיכוי עמידה: X%" ליד יעדים מתוארכים.
- מקור תחרותי: Plangram — "סיכוי עמידה מעודכן" לכל יעד.

### 1.7 Tax Reserve (from Flowli/HandWallet)

- `src/lib/business.ts` — `taxReserve(net, pct)`; clamp 0-100, no reserve on a loss.
- `src/components/business/business-report.tsx` — באדר "רזרבה למס": אחוז ניתן לעריכה, רזרבה ופנוי אחרי רזרבה.
- דיסקליימר: אומדן בלבד; לא חישוב מס, דיווח או ייעוץ.
- לא נכתב לשום טבלה; לא משנה את התנועות.

### 1.8 Quiet Hours (notifications)

- `src/lib/quiet-hours.ts` — `isWithinQuietHours` תומך בטווח שחוצה חצות.
- `AppSettings` כולל `notifyQuietEnabled`, `notifyQuietStart`, `notifyQuietEnd`.
- `src/components/settings/notification-quiet-card.tsx` — מתג ושני שדות שעה.
- `AlertNotifier` לא מציג התראת דסקטופ בשעות השקט; ההתראות נשארות באפליקציה.

### 1.9 Insight Lifecycle

- מיגרציה `090_insight_state.sql`: `seen / planned / done / dismissed / snoozed`.
- `src/lib/insight-lifecycle.ts` — `isInsightSuppressed` + `addDaysISO`.
- `src/server/db/queries/insight-state.ts` — קריאה/כתיבה.
- `POST /api/suggestions` מקבל `action` ו-`days`; ברירת מחדל נשארת dismiss.
- snoozed insight לא מוצג עד התאריך; done/dismissed מוסרים; seen/planned נשארים עם סטטוס.
- כפתור "להזכיר בעוד שבוע" ב-SuggestionsCard.
- ה-feed בוחר מחדש את 3 התובנות אחרי סינון, כך ש-snooze לא משאיר חור.

### 1.10 Full Workspace Export

- `src/server/export/workspace.ts` — JSON קריא של טבלאות המשתמש מתוך allowlist קבוע.
- `src/lib/export-safety.ts` — מסנן עמודות רגישות (`password`, `token`, `api_key`, `encrypted`, `auth_tag`, `cookie`, `credential`).
- `GET /api/data/export?format=workspace` — קובץ `penny-workspace-YYYY-MM-DD.json`.
- לא נכללים: `bank_credentials`, `settings`, sessions, device tokens, צ'אטים גולמיים של AI, וקבצים בינאריים (נשארים בגיבוי המוצפן).
- כפתור "ייצוא workspace מלא (JSON)" ב-Settings → Data.

### 1.11 Insurance Claim Status (from Cover/FamilyBiz)

- מיגרציה `091_insurance_claim_status.sql`: עמודת `claim_status` על `insurance_documents`.
- סטטוסים: open / submitted / approved / paid / rejected.
- `PATCH /api/insurance/documents/[docId]` מקבל `claimStatus` (ו-`kind`), ומעדכן רק מסמך מסוג claim.
- במסך הביטוח, מסמך תביעה מציג בורר סטטוס ליד סוג המסמך.
- אין OCR ואין חישוב זכאות; רק מעקב.

### 1.12 Pension Report CSV Import

- `src/lib/pension-report-csv.ts` — ממיר CSV של מוצרים פנסיוניים לאותו `PensionReport` שממנו מייבאים JSON.
- דורש `asOf`, `totalSavings`, `type`, `name`, `provider`, `balance`; בודק שכל השורות תואמות ל-`asOf` ול-`totalSavings`.
- משתמש באותו אימות סכומים/דמי ניהול של ה-JSON, כך שסכום לא תואם נדחה.
- `PensionReportImport` מקבל `.csv` לצד `.json`, ומציג קישור ל-`pension-report.example.csv`.
- אין חיבור למסלקה; הקובץ מגיע מהמשתמש.

## 2. בדיקות

| בדיקה | תוצאה |
|---|---|
| `tests/insight-evidence.test.ts` | 8 עברו |
| `tests/coverage.test.ts` | 4 עברו |
| `tests/suggestions.test.ts` | 11 עברו |
| `tests/api-contract.test.ts` + `tests/response-contract.test.ts` | 287 עברו |
| `tests/api-client.test.ts` | 199 עברו |
| `tests/goal-feasibility.test.ts` + `tests/custom-goals.test.ts` | 15 עברו |
| `tests/business-reserve.test.ts` | 3 עברו |
| `tests/quiet-hours.test.ts` | 5 עברו |
| `tests/insight-lifecycle.test.ts` | 5 עברו |
| `tests/workspace-export.test.ts` + `tests/export-safety.test.ts` | 5 עברו |
| `tests/pension-report-csv.test.ts` | 4 עברו |
| סה"כ בסט הנוכחי | 353 עברו (13 קבצים) |
| `tsc --noEmit` | עבר |
| ESLint על הקבצים שהשתנו | עבר |
| Prettier | עבר |

**הערה 1:** `tests/api-client.test.ts` היה קיים כ-untracked עם שני ליקויים (cast ו-unused `num`); תוקן כדי לאפשר typecheck/lint.

**הערה 2:** לאחר סיום המימוש נוספו לקובץ העבודה קבצי בדיקה untracked (לא שלנו), בהם `tests/accounts-forecast.test.ts` ו-`tests/planned-queries.test.ts`, עם שגיאות typing. לכן `tsc --noEmit` repo-wide עלול להיכשל עליהם; קבצי P0 עברו typecheck לפני הופעתם.

## 3. מה לא מומש

- העדפות ערוץ/digest מלאות (שעות שקט מומשו).
- מסך ניהול זיכרון מרכזי (קיים ב-Pip; לא הורחב).
- ייבוא דוח פנסיוני PDF (JSON ו-CSV קיימים).
- OCR לפוליסות, סכום/תאריך תביעה ותביעות מלאות (סטטוס בסיסי מומש).
- AISP חדש — **לא נדרש ולא מומש**; 4 מצבי הקליטה נשמרו.

## 4. סיכונים

| סיכון | מיטיגציה |
|---|---|
| כפילות בין `suggestions` ל-`insights` | ה-UI מציג מקור/כיסוי; מיגרציה מדורגת |
| Impact משוער | `confidence` ו-`whatWouldChange` בכל תוצאה |
| Coverage מחמיר מדי | משקלים מתועדים; ניתן לכייל |
| API contract | בדיקות contract עברו |

## 5. השלב הבא

1. לחבר את מסך ה-overview ל-`insights` (עד 3) עם כפתור evidence.
2. להוסיף טבלת lifecycle + endpoints ל-seen/planned/done/snoozed.
3. לחבר `coverage` ל"מה חסר כדי לדעת יותר".
4. להוסיף העדפות התראה ושעות שקט.
5. להשלים ייצוא workspace וייבוא דוח פנסיוני.
