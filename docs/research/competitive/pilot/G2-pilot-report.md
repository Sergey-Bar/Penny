# G2 — Pilot report (RiseUp, YNAB, MoneyMatter)

> **תאריך:** 2026-11-29. **סטטוס:** PASS provisional לאחר תיקון codebook. **הערה מתודולוגית:** הקידוד הכפול בוצע על ידי שני סוכני מחקר בלתי-תלויים (Coder A ו-Coder B), לא על ידי שני בני אדם. זהו פיילוט מתודולוגי, לא מחקר אקדמי. יש לחזור על κ על דגימה חדשה ב-G3.

## 1. דגימה

| מתחרה | סוג | מקורות רשמיים | פיצ'רים |
|---|---|---|---|
| RiseUp (CMP-IL-01) | ישראלי ישיר | אתר, how it works, connections | 4 |
| YNAB (CMP-GL-01) | גלובלי | pricing, features | 4 |
| MoneyMatter (CMP-OS-01) | OSS | GitHub, docs | 6 |

**סה"כ:** 14 פיצ'רים. כל פיצ'ר קודד ל-`availability` (0-4), `israel_fit` (0-3), `claim_vs_verified`, `confidence`, `evidence_url`, `quote`.

## 2. תוצאות ראשוניות (codebook v1.0)

| שדה | הסכמה | κ | סף | תוצאה |
|---|---|---|---|---|
| `availability` | 12/14 = 0.857 | **0.451** | ≥0.7 | נכשל |
| `israel_fit` | 6/14 = 0.429 | **0.300** | ≥0.7 | נכשל |

### 2.1 מחלוקות `availability`

| feature_id | Coder A | Coder B | מקור | סיבת מחלוקת |
|---|---|---|---|---|
| FEAT-CON-003 (YNAB file import) | 3 | 2 | YNAB pricing | A ראה "import" כאוטומטי; B ראה ייבוא קובץ כידני |
| FEAT-N-001 (MoneyMatter Docker) | 4 | 3 | GitHub | A נתן best-in-class לפריסה; B ראה תשתית מתועדת כ-3 |

### 2.2 מחלוקות `israel_fit`

| feature_id | Coder A | Coder B | סיבת מחלוקת |
|---|---|---|---|
| FEAT-CON-002 (YNAB direct import) | 1 | 0 | האם מוצר זר ללא מוסדות ישראליים = 0 או workaround = 1 |
| FEAT-CON-003 (YNAB file import) | 2 | 0 | אותה שאלה; A נתן 2, B נתן 0 |
| FEAT-L-001 (YNAB sharing) | 1 | 0 | אין עברית; A נתן 1, B נתן 0 |
| FEAT-B-002 / K-001 / N-001 / E-002 (MoneyMatter) | 1 | 0 | MoneyMatter ללא עברית; A נתן 1, B נתן 0 |

## 3. ניתוח שורש

1. **`israel_fit` לא הבדיל בין "קיים אך לא מותאם" לבין "workaround גנרי".** Coder A נתן 1 למוצרים זרים באנגלית; B נתן 0. נדרש כלל מפורש.
2. **`availability` לא הבדיל בין ייבוא קובץ (ידני) לבין סנכרון (אוטומטי).** Coder A נתן 3 לייבוא קובץ; B נתן 2.
3. **פריסה אינה פיצ'ר מוצרי.** Docker מתועד הוא 3, לא 4; 4 דורש התקנה מנוהלת/observability/SLA.
4. **`claim_vs_verified` לא היה חד.** תובנת "ייעוץ תזרימי" היא הבטחת שירות, לא הדגמת מוצר; לכן `claim`.

## 4. תיקון codebook v1.1

נוספו/חודדו:

- `availability=2` = ידני/חלקי (כולל ייבוא קובץ); `3` = אוטומטי ומשולב; `4` = אוטומטי + כיסוי + provenance + תוצאה.
- פריסה: `3` = מתועד ונתמך; `4` רק עם התקנה מנוהלת ו-SLA.
- תכונה שנעדרת: `availability=0` וגם `israel_fit=0`.
- `israel_fit=0` = אין עברית/RTL וגם אין מוסדות ישראליים; `1` = workaround גנרי שמיש (CSV/API) ללא לוקליזציה; `2` = עברית/מוסדות חלקיים; `3` = מלא.
- `claim_vs_verified`: `verified` רק אם העמוד הרשמי מציג את היכולת במוצר/דוקומנטציה, לא הבטחת שירות.

## 5. תוצאות לאחר תיקון + adjudication

| שדה | הסכמה | κ | תוצאה |
|---|---|---|---|
| `availability` | 14/14 = 1.000 | **1.000** | עובר (provisional) |
| `israel_fit` | 13/14 = 0.929 | **0.844** | עובר (provisional) |

**Adjudication:** YNAB file import נשאר `israel_fit=1` לפי כלל ה-workaround הגנרי; Coder B סימן 0, ולכן נותר חוסר הסכמה אחד. אין להשתמש ב-κ זה כהוכחת אמינות מלאה — הוא כולל תיקון codebook לאחר ראיית התוצאות.

## 6. קוד פיילוט סופי

| feature_id | מתחרה | availability | israel_fit | claim/verified |
|---|---|---|---|---|
| FEAT-CON-001 | RiseUp | 3 | 3 | verified |
| FEAT-CAS-001 | RiseUp | 3 | 3 | verified |
| FEAT-CAS-002 | RiseUp | 3 | 3 | verified |
| FEAT-CAS-003 | RiseUp | 3 | 3 | claim |
| FEAT-CON-002 | YNAB | 3 | 0 | verified |
| FEAT-CON-003 | YNAB | 2 | 1 | verified |
| FEAT-B-001 | YNAB | 0 | 0 | verified |
| FEAT-L-001 | YNAB | 3 | 0 | verified |
| FEAT-CON-004 | MoneyMatter | 3 | 0 | verified |
| FEAT-B-002 | MoneyMatter | 3 | 0 | verified |
| FEAT-K-001 | MoneyMatter | 3 | 0 | verified |
| FEAT-N-001 | MoneyMatter | 3 | 0 | verified |
| FEAT-C-001 | MoneyMatter | 3 | 0 | verified |
| FEAT-E-002 | MoneyMatter | 3 | 0 | verified |

## 7. לקחים לפיילוט

1. **RiseUp מגדיר table stakes ישראליים:** חיבור בנקאות פתוחה לקריאה בלבד, תזרים חזוי, יעד שבועי, ליווי אנושי וקהילה. אין להסיק מכך שכל מתחרה ישראלי מספק אותם; זה רק המתחרה הראשון.
2. **YNAB חזק בשיטה ובקהילה, חלש בישראל:** אין מוסדות ישראליים, אין multi-currency, אין עברית. זה מאמת את פער הלוקליזציה.
3. **MoneyMatter חזק ב-OSS, multi-currency ו-MCP, חלש בישראל:** אין עברית, אין בנקים ישראליים, אין פנסיה/ביטוח ישראלי.
4. **הפיילוט חשף בעיית מדידה, לא רק בעיית מוצר:** `israel_fit` דרש כלל מפורש; בלעדיו אין השוואה.
5. **אין להסיק "Penny צריכה X" מהפיילוט.** זה שלב כיול, לא תעדוף.

## 8. G2 החלטה

- **Availability:** עובר provisionally לאחר v1.1.
- **Israel fit:** עובר provisionally; נדרש מבחן חוזר על 10-15 פיצ'רים חדשים ב-G3.
- **המשך:** G3 איסוף מלא, עם codebook v1.1 ועם `evidence-library.csv`.
- **חסום:** חוות דעת Legal; ראיונות משתמשים; Kano אמיתי.

## 9. קבצים

- `G2-coder-a.csv` — קידוד ראשוני.
- `G2-coder-b.csv` — קידוד שני בלתי-תלוי.
- `G2-coder-a-revised.csv` — קידוד לאחר v1.1.
