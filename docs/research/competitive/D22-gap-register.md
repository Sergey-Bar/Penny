# D22 — Release-critical gap register

> **סטטוס:** מיפוי ראשוני. כל שורה טעונה אימות G3G מול הקוד, המוצר והראיות. **אין להתייחס לשורה כסגורה** עד שיש בדיקה, תיעוד ומשטח משתמש.
>
> **מקור:** תוכנית 1.7, סעיף 9F. **בעלים:** Product + Eng + Legal.

## 1. כללים

- **P0** = חייב בגרסה הקרובה (Wave 0). **P1** = הגל הבא. **P2** = הרחבה.
- פער הוא Release-Critical אם הוא פוגע באמון/פרטיות/נגישות/ציות, שובר את הבטחת הליבה, מונע יציאה בטוחה, או חוסם יתרון תחרותי.
- אין לסגור פער בלי acceptance test, תיעוד ומשטח משתמש שאפשר להגיע אליו.
- פער שנוגע לכסף, credentials או גישה מרחוק דורש reviewer שני.
- **סתירה בתוכנית:** R-07 מופיע גם ב-Wave 0 (P0) וגם ב-Wave 1 (P1). הוכרע זמנית ל-Wave 0 כי הוא P0; טעון אישור Sponsor ב-G0.

## 2. Register

| ID | פער | ראיה בקוד/מסמכים | עדיפות | Wave | Acceptance (תמצית) | תלות | בעלים |
|---|---|---|---|---|---|---|---|
| R-01 | אין מנוע תובנות מאוחד עם מחזור חיים | `src/lib/suggestions.ts:245` (`buildSuggestions`), `src/lib/pip-coach.ts`, `src/lib/next-step.ts`, `src/server/pip/briefing.ts:21` — רצים בנפרד | P0 | 0 | ישות `Insight` אחת עם new/seen/planned/done/dismissed/snoozed, dedupe, evidence, impact, confidence | R-04, R-02 | Product/Eng |
| R-02 | פרסונליזציה בסיסית בלבד | `src/lib/plan.ts:188` (`UserProfile`), `src/lib/personal-layout.ts`; memory מפורשת | P0 | 0 | פרופיל העדפות/סדרי עדיפויות/אוריינות סיכון/אילוצים; למידה מ-feedback; editable | R-01 | Product/UX |
| R-03 | אין ציון שלמות/כיסוי נתונים | `src/server/db/queries/home.ts:99` (`getNeedsAttentionCounts`) מכסה בעיקר לא-מסווג | P0 | 0 | ציון לפי דומיין: חשבונות, פנסיה, ביטוח, יעדים, מסמכים; "מה חסר כדי לדעת יותר" | Data providers | Data/Product |
| R-04 | חוסר עקביות בראיות והסבר | `src/server/pip/briefing.ts` מצטט evidence; `suggestions.ts` לא תמיד | P0 | 0 | לכל תובנה: מקור, as-of, נוסחה, confidence, "מה ישנה את זה" | R-01 | Product/Data |
| R-05 | 4 מצבי קליטה קיימים; אין אישור בנקאי חדש | `src/server/open-banking/client.ts`, scrapers, import routes | P0 | 0 | אותה תצוגה ל-API/scrapers/files/manual; health/status; fallback; אין AISP חדש ואין credentials חדשים | — | Eng/Data |
| R-06 | ייצוא מלא של סביבת עבודה חסר | Gap G28; `src/app/api/data/export/route.ts` | P0 | 0 | ייצוא אחד: טבלאות, קבצים, מטא-דאטה; ניתן לשחזור | Export coverage | Eng/Data |
| R-07 | דוח פנסיוני שהמשתמש סיפק לא מפוענח במלואו | `src/lib/pension-report.ts:279` (`parsePensionReport`) מקבל JSON; Roadmap | P0 | 0 | ייבוא דוח שהמשתמש הוריד/קיבל; מוצרים, דמי ניהול, מסלולים, פערים; ללא חיבור למסלקה | R-03, G14 | Data/Eng |
| R-08 | ביטוח: OCR ותביעות חסרים | `src/lib/insurance.ts:22` (`insuranceOverlaps`) ממפה כיסויים/כפילויות בלבד | P1 | 1 | העלאת PDF, חילוץ כיסוי/השתתפות/חידוש, מעקב תביעה | G15 | Data/Eng |
| R-09 | ניהול זיכרון משתמש חסר UI | Gap G22; `src/app/api/pip/memory/route.ts`, `src/components/settings/data-cards.tsx` | P0 | 0 | מסך צפייה/עריכה/מחיקה של זיכרונות | R-01 | Product/UX |
| R-10 | העדפות התראה/שקט חסרות | Gap G21; `src/app/api/notifications/route.ts`, `src/lib/digest-schedule.ts` | P0 | 0 | ערוץ, שעות שקט, digest, opt-in per alert | — | Product/Eng |
| R-11 | Pip אינו בוחר כלים בעצמו | Gap G19; `src/server/pip/planner.ts` | P1 | 1 | planner בוחר tool; golden suite; כשל מדורג ל-fallback | G23 | Eng |
| R-12 | אין ניתוח קונפליקט יעדים ועלות הזדמנות | `src/lib/goal-feasibility.ts` מפצל סכום קבוע | P1 | 1 | השוואת 2-3 הקצאות, תאריכים, trade-offs, "מה מוותרים" | R-01 | Product |
| R-13 | מתכנן תרחישים שטחי | `src/lib/scenario.ts` רק הוצאה/חיסכון על תחזית | P1 | 1 | what-if רב-דומיינים: הכנסה, הוצאה, דיור, פרישה, השקעה | R-12 | Product |
| R-14 | אין יומן החלטות ומדידת תוצאה | אין מודל | P1 | 1 | החלטה, חלופות, השפעה צפויה, תאריך בקרה, תוצאה בפועל | R-01 | Product |
| R-15 | זיהוי מנויים ללא workflow | `recurring` קיים; `money-on-table` מפנה לעמוד | P1 | 1 | השהיה/ביטול/משא ומתן, תזכורת, חיסכון שנמדד | R-04 | Product |
| R-16 | עצמאים: מעקב ולא תכנון מס שוטף | `src/server/db/queries/business.ts`; מחשבון בלבד | P1 | 1 | P&L עסקי, מע"מ, רזרבה, דדליינים, ייצוא לרו"ח | REG-TAX/VAT | Product/Legal |
| R-17 | פנסיה: פער דמי ניהול ללא מסלול פעולה | `src/lib/plan.ts:38` (`feeCost`); `money-on-table` | P1 | 1 | השוואת מוצרים/מסלולים, השפעת דמי ניהול, צ'קליסט מעבר | R-07 | Product |
| R-18 | זכויות מס/הטבות לא מותאמות לנתונים | `src/lib/tips.ts`, `src/lib/calculators.ts`; אין מנוע eligibility | P1 | 1 | אותות זכאות, מקור, דדליין, מסמכים, "מה כדאי לבדוק" | REG-TAX/NII | Product |
| R-19 | מחקר מניות/תיק נייר לא קיים | תוכנית 9A | P1 | 1 | סקרינר, ניתוח, תיק נייר, ללא ביצוע | REG-MARKET-DATA | Product/Data |
| R-20 | מובייל/PWA לא ממוקד | PWA קיים; native לא | P2 | 2 | מסעי מפתח במובייל, offline, push | R-01 | Eng/UX |
| R-21 | אין ערבית/רוסית | i18n עברית/אנגלית | P2 | 2 | לוקליזציה, RTL, תוכן | — | Product/Content |
| R-22 | אין benchmark אופציונלי | אין מודל | P2 | 2 | השוואה אנונימית opt-in, k-anonymity | R-03 | Data/Legal |
| R-23 | wellbeing לא מחובר לתובנות | CFPB קיים; לא ממופה ל-Insight | P2 | 2 | check-in -> תובנות/המלצות עדינות | R-01 | Product/UX |
| R-24 | אין יישור משק בית | profiles/הרשאות; אין יעדים משותפים | P2 | 2 | יעדים משותפים, תצוגת הוגנות, הרשאות | R-02 | Product |

## 3. Wave 0 — P0

### 3.1 היקף

R-01, R-02, R-03, R-04, R-05, R-06, R-07, R-09, R-10.

### 3.2 Acceptance ברמת Wave

- משתמש חדש יכול לייבא/לחבר מקור, לראות ציון כיסוי, ולקבל תובנה אחת עם מקור ו-as-of.
- כל תובנה מוצגת פעם אחת, ניתנת ל-snooze/dismiss/ done, ואינה חוזרת ללא שינוי נתון.
- "מה חסר כדי לדעת יותר" מציג לפחות 3 דומיינים.
- ארבעת מצבי הקליטה (API/scrapers/files/manual) ממשיכים לעבוד באותה תצוגה, עם סטטוס בריאות ו-fallback; אין AISP חדש ואין credentials חדשים.
- ייצוא מלא מייצר חבילה שאפשר לשחזר; מחיקה מוכיחה כיסוי.
- ייבוא דוח פנסיוני שהמשתמש סיפק מייצר מוצרים, דמי ניהול ופערים עם מקור.
- מסך זיכרון מאפשר צפייה, עריכה ומחיקה.
- העדפות התראה כוללות ערוץ, שעות שקט ו-digest.

### 3.3 Definition of Done

- [ ] acceptance test אוטומטי או ידני מתועד.
- [ ] מקור/evidence לכל מספר.
- [ ] בדיקות נגישות RTL ומקלדת.
- [ ] Legal sign-off לדגלים.
- [ ] תיעוד מוצר/משתמש מעודכן.
- [ ] ייצוא/מחיקה מכסים טבלאות חדשות.
- [ ] אין write action חדש ב-Pip.

## 3.4 Code progress (2026-11-29)

| R | מומש | עדיין פתוח |
|---|---|---|
| R-01 | `buildInsightFeed` מאחד suggestions ל-InsightDraft עם cap/dedupe | persistence, lifecycle, UI |
| R-03 | `coverageScore` + שורת כיסוי ב-SuggestionsCard | חיבור מלא לדף overview |
| R-04 | evidence contract + שורת מקור ב-UI | הרחבת הפירוט המלא |
| R-05 | אין שינוי ב-4 מצבי הקליטה; API מחזיר שדות additive | בדיקות parity מלאות |
| R-06 | JSON workspace export + מסנן סודות | קבצים בינאריים בגיבוי המוצפן |
| R-07 | — | ייבוא דוח פנסיוני |
| R-09 | — | מסך זיכרון |
| R-10 | — | העדפות התראה |

## 4. Crosswalk לפערים קיימים

| R | Gap קיים | סטטוס נוכחי | מה חסר |
|---|---|---|---|
| R-03 | G2/G3/G13/G14 | Partial | ציון מאוחד לפי דומיין |
| R-05 | G2/G3 | Partial | parity ל-4 מצבים; ללא AISP חדש |
| R-06 | G28 | Covered חלקית | ייצוא workspace מלא |
| R-07 | G14 | Partial | parser לדוח משתמש |
| R-08 | G15 | Partial | OCR ותביעות |
| R-09 | G22 | Phase 1 hooks | מסך ניהול |
| R-10 | G21 | Phase 1 | שעות שקט והעדפות |
| R-11 | G19 | Deferred | בחירת כלים |
| R-23 | — | CFPB קיים | מיפוי ל-Insight |
| R-24 | G1 | Covered בסיסי | יעדים משותפים |

## 5. סיכונים

| סיכון | השפעה | מיטיגציה |
|---|---|---|
| Scope creep של P0 | גבוהה | Wave 0 קפוא; תוספת עוברת ל-Wave 1 |
| רגרסיה ב-4 מצבי קליטה | גבוהה | בדיקות parity; fallback; אין הצגת "מחובר" מדומה |
| ייצוא לא שלם | גבוהה | סכמת coverage; בדיקת restore |
| תובנה ללא מקור | גבוהה | verifier; הסתרה לפני הצגה |
| עומס התראות | גבוהה | cap 3/day; quiet hours; dedupe |
| OCR שגוי | בינונית | confidence; אישור משתמש; מקור מסמך |

## 6. שאלות פתוחות

1. האם R-07 נשאר P0 או עובר ל-P1? (סתירה בתוכנית)
2. האם 4 מצבי הקליטה הקיימים עומדים בדרישות, בלי AISP חדש?
3. האם R-03 מוצג למשתמש חדש לפני שיש נתונים?
4. מי הבעלים של R-06 — Eng או Data?
5. האם R-10 כולל Telegram או רק in-app ב-Wave 0?
