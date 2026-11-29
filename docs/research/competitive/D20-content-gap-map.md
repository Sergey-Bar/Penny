# D20 — Content gap & topic map (draft)

> **סטטוס:** השערות בלבד מתוך תוכנית 1.7 (סעיף 9B.3). **לא אומתו** מול המקורות. כל שורה תסומן `verified` רק לאחר איסוף ב-G3F.
>
> **כלל זכויות:** סיכום, קישור וציטוט קצר בלבד. אין העתקת מאמר, אין RAG על טקסט מלא ללא רישיון, אין אימון מודל.

## 1. מקורות עדיפות

| עדיפות | מקור | מה מייחד | הסתייגות | בעלים |
|---|---|---|---|---|
| 1 | הסולידית | FIRE, חיסכון, השקעה פסיבית, מס, ביטוח, קהילה | תוכן ארוך ואידיאולוגי; דיסקליימר חזק | Content |
| 2 | השקעות לעצלנים | תיקים, קרנות איריות, מס דיבידנד, ברוקרים | 403 ל-fetch; גישה ידנית; funnel מסחרי | Content |
| 3 | MoneyPlan | שוק ההון, נדל"ן, פנסיה, מחשבונים | תוכן שיווקי/שותפים | Content |
| 4 | חתול פיננסי | שוק, נדל"ן, פנסיה, צרכנות, מחשבונים | רעננות משתנה | Content |
| 5 | FinanceOwl | קרנות איריות, מיסוי, תקציב | אתר תוכן/קהילה | Content |
| 6 | בלוגי מתחרים | איך מסבירים מוצר, SEO, FAQ | תוכן שיווקי; לא ראיה לפיצ'ר | Content |
| 7 | מקורות רשמיים | אימות מספרים, זכויות, מס | מקור סמכות; תאריך | Research |

## 1.1 כיסוי ראשוני (G3F, 2026-11-29)

- **60 פוסטים** ב-`D19-content-inventory.csv`: 30 הסולידית + 30 MoneyPlan.
- שיטה: sitemap + סינון מילות מפתח + פענוח slug. **Metadata-only** — אין תזה/ציטוט לכל פוסט.
- שדה `date` הוא `lastmod` מ-sitemap, לא בהכרח תאריך פרסום.
- LazyInvestor: 403 ל-feed; לא נעקף.
- אין תפיסת תוכן מלא, אין RAG, אין העתקה.
- מסקנה: יש היצע תוכן רחב; הפער הוא **חיבור לתוצר ולא עוד מאמר**.

## 2. אשכולות תוכן — השערות

| # | אשכול | מה קיים לכאורה | פער לתוצר | עדיפות | ראיה נדרשת |
|---|---|---|---|---|---|
| C-01 | FIRE, שיעור חיסכון, 4% rule | מדריכים, מחשבונים, סיפורים | FI dashboard אישי, safe-withdrawal, sequence risk | P1 | 3 פוסטים + מחשבון |
| C-02 | קרנות איריות ומס דיבידנד | השוואות, מיסוי, יתרונות/חסרונות | השוואה tax-aware עם FX ודמי ניהול | P1 | 3 פוסטים + דוח רשמי |
| C-03 | השוואת ברוקרים ועמלות | טבלאות, ניסיון | scorecard עם עלות אפקטיבית ואירועים | P1 | 2 פוסטים + מחירון |
| C-04 | בניית תיק וסיבולת תנודתיות | תיקים מודל, risk profile | guided allocation + stress test | P1 | 2 פוסטים |
| C-05 | דמי ניהול פנסיה/גמל | הסברים, מחשבונים | fee drag אישי + פער פרישה + התראה | P0 | 3 פוסטים + מסלקה |
| C-06 | ביטוח חיים ואובדן כושר | צורך, השוואה, מלכודות | coverage need + policy tracker | P1 | 2 פוסטים + פוליסה |
| C-07 | קרן השתלמות לעצמאים, מע"מ, מס | מדריכים | business mode + tax reserve + deadlines | P1 | 2 פוסטים + רשות המסים |
| C-08 | שכירות מול קנייה, פריעת משכנתא | מחשבונים, תרחישים | calculator משווה עם עלויות בעלות | P1 | 2 פוסטים + מחשבון |
| C-09 | כרטיסי אשראי, מנויים, צרכנות | השוואות, הטבות | subscription audit + benefit comparison | P2 | 2 פוסטים |
| C-10 | חדשות שוק, דולר, מניות | briefs, פרשנות | daily/weekly brief with evidence, no advice | P2 | 2 פוסטים |
| C-11 | התנהגות, FOMO, ירידות | פסיכולוגיה, סיפורים | calm nudges, checklists, pre-commitment | P1 | 2 פוסטים |
| C-12 | זכויות מס והטבות | רשימות, קישורים | eligibility engine + deadlines + docs | P1 | מקור רשמי |
| C-13 | פנסיה: קצבה מול היוון | הסברים | calculator + trade-offs + מס | P1 | 2 פוסטים + רשות |
| C-14 | נדל"ן: תשואה, מיסוי, משכנתא | מדריכים | property yield + tax + stress | P2 | 2 פוסטים |
| C-15 | עולים/רוסית/ערבית | תוכן חלקי | לוקליזציה מלאה | P2 | ראיונות |

## 3. פערי תוכן מרכזיים

1. **מתוכן סטטי לכלי אישי:** המחשבונים הקיימים אינם מחוברים לנתוני המשק.
2. **שאלות חוזרות:** "מה לקנות/לבחור?" ו"מה משתלם?" — דורשות נתונים אישיים, מס, עמלות וסיכון.
3. **פחדים והתנגדויות:** הפסד, תנודתיות, "לא מבין", "אין לי כסף" — חומר ל-UX, התראות ותוכן מנטלי.
4. **המרת תזה להמלצה:** יש להיזהר מלהפוך דעה אישית ל"מומלץ".
5. **מספרים מתיישנים:** שנת מס, תקרות, שיעורים — חייבים מקור ותאריך.
6. **אינטרסים מסחריים:** affiliate, קורסים, ייעוץ — disclosure חובה.

## 4. מיפוי אשכול → תוצר

| אשכול | תוצר/יכולת | סוג | עדיפות |
|---|---|---|---|
| C-01 | FI dashboard, savings-rate, safe-withdrawal, sequence-risk | calculator + dashboard | P1 |
| C-02 | fund comparison, withholding tax, FX, tax-aware portfolio | data + calculator | P1 |
| C-03 | broker scorecard, commission calculator | calculator + content | P1 |
| C-04 | allocation, risk profile, rebalancing, stress test | guided tool | P1 |
| C-05 | fee drag, track comparison, retirement gap | calculator + alert | P0 |
| C-06 | coverage need, policy cost, portability | insurance tracker | P1 |
| C-07 | tax reserve, study fund, deductible expenses, deadlines | business mode + calculator | P1 |
| C-08 | rent-vs-buy, prepayment, purchase tax | calculator | P1 |
| C-09 | fee/benefit comparison, subscription audit | insight + content | P2 |
| C-10 | market brief with evidence | content + deterministic summary | P2 |
| C-11 | calm nudges, checklists, pre-commitment | coaching | P1 |
| C-12 | eligibility signals, deadlines, docs | rules engine | P1 |
| C-13 | annuity vs lump sum, tax | calculator | P1 |
| C-14 | property yield, tax, stress | calculator | P2 |
| C-15 | Russian/Arabic content | localization | P2 |

## 5. פרוטוקול איסוף

- סריקת sitemap, RSS, קטגוריות, ארכיון, חיפוש פנימי ו-site search.
- 403: גישה ידנית בדפדפן, ציטוט פומבי, בקשה מפורשת; אין עקיפת חסימות.
- תפיסת מטא-דאטה ותזה, לא העתקת מאמר.
- אימות כל מספר/שיעור מול מקור רשמי.
- תיעוד author, credentials, disclosures, affiliate, תאריך עדכון.
- ניקוד relevance ו-productizability; מיפוי ל-JTBD/feature/calculator/REQ.
- שמירת קישור, תאריך, ציטוט קצר ו-confidence.

## 6. יעד G3F

- 50-100 פוסטים ב-`D19-content-inventory.csv`.
- 100% עם מקור, תאריך, author, הטיה וניקוד.
- 0 העתקות; 0 RAG על טקסט מלא ללא רישיון.
- 10-15 אשכולות מתועדפים.
- 8-12 דרישות תוכן-למוצר ב-`D21-content-to-product.csv`.
- Legal flag לכל תוכן רגיש (מס, פנסיה, ביטוח, השקעות).

## 7. שאלות פתוחות

1. אילו 3 בלוגים ראשונים? (מוצע: הסולידית, השקעות לעצלנים, חתול פיננסי)
2. האם להשתמש ב-SEO או רק בתוך האפליקציה?
3. האם לשתף פעולה עם מחברים? (פיילוט 1-2)
4. תדירות רענון: רבעוני או לפי שינוי רגולטורי?
5. מדיניות affiliate: אפס בתוכן ליבה?
6. האם מותר RAG על סיכומים פנימיים? (דורש Legal)
