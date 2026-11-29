# D11 — Methodology & QA pack

> **סטטוס:** G6 טיוטה. מתעד מה נעשה, מה לא נעשה, ואיך לשחזר. **אין יומרה למחקר אקדמי.**

## 1. שאלות מחקר

1. מהם table stakes בשוק PFM הישראלי?
2. אילו יכולות נדירות/קשות להעתקה מספיק כדי להיות יתרון?
3. היכן המתחרים נכשלים באמון, פנסיה, ביטוח, מס ועצמאים?
4. אילו דרישות רגולטוריות חלות?
5. אילו מודלים גלובליים/OSS מתאימים לישראל?
6. מהו MVP והגל הבא?

## 2. דגימה

| סוג | כמות | פירוט |
|---|---|---|
| מתחרים | 22 | 6 ישראלים ישירים, 4 סמוכים, 4 גלובליים, 7 OSS, 1 data |
| פיצ'רים | 249 | `data/feature-inventory.csv` |
| ראיות | 249 | `data/evidence-library.csv` |
| תוכן | 60 | metadata-only מ-2 בלוגים |
| פיילוט | 3 | RiseUp, YNAB, MoneyMatter |

**כיסוי:** 22/24 shortlist (92%). חסרים: בנקים/כרטיסים (teardown) ופורטלי פנסיה (login/Consent). לא נכללו בטבלה.

## 3. מקורות

| סוג | דוגמאות | משקל |
|---|---|---|
| official | אתרי מוצר, pricing, docs, help centers | גבוה |
| code | GitHub README/docs, schema | גבוה ל-OSS |
| regulatory | BTL, TASE, ISA | גבוה לרגולציה |
| market/secondary | לא נאספו באופן שיטתי | נמוך |
| blog | Hasolidit, MoneyPlan (metadata) | השערה |

**לא נאסף:** חשבונות, סיסמאות, נתונים אישיים, תוכן מאחורי paywall.

## 4. קידוד

- Codebook v1.1: `D0-codebook.md`.
- סקלות: availability 0-4, israel_fit 0-3, confidence 0-1.
- `verified` = העמוד/הדוקומנטציה מציגים את היכולת; `claim` = הצהרה שיווקית.
- פיילוט: 14 פיצ'רים, 3 מתחרים, שני סוכני מחקר בלתי-תלויים.
- κ ראשוני: availability 0.451, israel_fit 0.300.
- לאחר codebook v1.1 + adjudication: availability 1.000, israel_fit 0.844 (provisional).
- **הסתייגות:** הקידוד בוצע על ידי סוכני AI, לא בני אדם; κ הוא מתודולוגי, לא אקדמי.

## 5. איכות נתונים

| בדיקה | תוצאה |
|---|---|
| שורות | 249 |
| מזהים ייחודיים | 249/249 |
| URL | 249/249 |
| ציטוט | 249/249 |
| תאריך גישה | 249/249 (2026-11-29) |
| verified | 237 (95.2%) |
| claim | 12 (4.8%) |
| confidence ממוצע | 0.840 |
| תחומים | A-Q, 17 תחומים |
| מתחרים | 22 |

### 5.1 מקורות חסומים

- `gov.il` (רשות המסים, רשות שוק ההון) — 403. לא עקפנו.
- LazyInvestor — 403. לא עקפנו.
- Ghostfolio pricing — SPA ללא JS; הסתמכנו על GitHub.
- Flowli — אתר סגירה; הראיות מ-terms/privacy.
- Cover calculator — script-rendered; אומת רק title.

## 6. מגבלות

1. **אין ראיונות משתמשים** (12-18 מתוכננים). D7 הוא השערות.
2. **אין Kano** (100+ משיבים). D8 הוא desk-scored.
3. **אין Legal sign-off.** D6 הוא בסיס לבדיקה.
4. **אין teardown בנקים/כרטיסים.** C layer חסר.
5. **אין דמו עם חשבונות אמיתיים.** כל הראיות פומביות.
6. **AI coders.** ייתכנו שגיאות סיווג; spot-check 10 מקורות.
7. **לא כל 24 ה-shortlist נאספו.** 22/24.
8. **תמחור עלול להשתנות.** תאריך רכישה מצוין.
9. **תוכן metadata-only.** אין תזה לרוב הפוסטים.
10. **אין TAM/שווי שוק.**

## 7. Spot checks

| מקור | בדיקה | תוצאה |
|---|---|---|
| Shavve security | קריאה | אומת: AISP, read-only, MCP, audit |
| Moneytor API | קריאה | אומת: read-only endpoints, MCP, rate limits |
| Flowli privacy | קריאה | אומת: on-device CSV, cloud OCR consent, deletion |
| Monido GitHub | קריאה | אומת: MIT, SQLite, Docker, MCP, no bank |
| Cover AI | קריאה | אומת: RAG, policy docs, human review |
| Plangram plans | קריאה | אומת: 55/39, 468/year, 14-day trial |
| Copilot FAQ | קריאה | אומת: US-only, no MCP; **הוסר שורה שגויה** |
| Monarch MCP | קריאה | אומת: read/write scopes, limits |

## 8. Deviations

| סטייה | סיבה | השפעה |
|---|---|---|
| G0 לא נחתם רשמית | המשתמש אישר המשך | Legal פתוח |
| κ על AI coders | אין צוות אנושי | provisional |
| 22/24 shortlist | זמן/גישה | כיסוי חלקי |
| 60 content metadata | 403/זמן | אין תזה מלאה |
| D5 curated manually | מיפוי מילות מפתח רועש | דורש review |
| No bank teardown | נדרש חשבון/דמו | C layer חסר |

## 9. שחזור

1. קרא `D0-codebook.md`.
2. אסוף ראיות לפי `data/source-register.csv`.
3. מלא `data/raw/*.csv` באותה סכימה.
4. הרץ את סקריפט המיפוי (מתועד ב-CHANGELOG) או ידנית.
5. עדכן `feature-inventory.csv` ו-`evidence-library.csv`.
6. הרץ κ על 20% מדגימה חדשה.
7. עדכן D5/D8/D9.

## 10. רענון

- רבעוני; מיידי על שינוי רגולציה/מחיר/סגירה.
- שמור snapshot; אין דריסת ראיה.
- תאריך רענון הבא: 2027-02-28.

## 11. QA gates

- [x] 249 שורות עם URL/quote/date.
- [x] מזהים ייחודיים.
- [x] κ מתועד.
- [x] spot checks.
- [ ] κ על דגימה אנושית חדשה.
- [ ] Legal sign-off.
- [ ] 24/24 shortlist.
- [ ] 12-18 ראיונות.
- [ ] Kano.
