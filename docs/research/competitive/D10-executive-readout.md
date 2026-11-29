# D10 — Executive readout

> **קהל:** Sponsor, Product, Eng, Legal. **אורך:** 15 דקות. **סטטוס:** desk research; אין ראיונות/Kano/Legal sign-off.

## 1. השאלה

איך Penny מנצחת בשוק PFM ישראלי crowded, בלי להיכנס לייעוץ/ביצוע, ובלי להישרף על אמון?

## 2. מה עשינו

- 22 מתחרים, 249 רשומות פיצ'ר, 60 פריטי תוכן (metadata), 3 פיילוטים.
- מקורות רשמיים: אתרים, pricing, docs, GitHub, regulatory (חלקי).
- פיילוט קידוד כפול: κ ראשוני 0.45/0.30; לאחר codebook v1.1: 1.0/0.844 (provisional).
- **לא:** ראיונות, Kano, Legal, teardown בנקים.

## 3. מה למדנו

1. **Table stakes ברורים:** חיבור בנקים/כרטיסים, פנסיה, ביטוח, תזרים, דמי ניהול, כפילויות, שיתוף, עברית, ייצוא.
2. **אין מתחרה ישראלי עם local-first/self-host + ייצוא מלא.**
3. **AI/MCP הוא differentiator, לא table stakes.**
4. **פנסיה וביטוח הם זירת קרב:** Shavve/Moneytor/FamilyBiz/Cover.
5. **עצמאים/מע"מ פחות מכוסה:** HandWallet/Flowli בלבד.
6. **תמחור ישראלי:** ₪19-55/חודש; Penny MIT לא מתחרה על מחיר.
7. **Flowli נסגר 30.11.2026:** אות יציאה/מיגרציה.

## 4. הפער של Penny

| תחום | מצב | פער |
|---|---|---|
| חיבורים | 4 מצבים קיימים | parity/health; אין AISP חדש |
| תובנות | מנועים מנותקים | Insight entity + evidence |
| ייצוא | חלקי | G28 |
| פנסיה | סנכרון | מסלקה + fee gap |
| ביטוח | מיפוי | OCR/claims |
| עצמאים | חלקי | מע"מ/רזרבה |
| שוק | אין | תיק נייר |

## 5. האסטרטגיה המומלצת

**Differentiation + Regulated-safe.**

- לא Parity.
- לא "ברוקר".
- לא ייעוץ.
- כן local-first, evidence, ישראל, קהילה.

## 6. ה-Wedge

משפחות צעירות + קריירה מוקדמת + זוגות.

**"כל הכסף שלך. תמונה אחת. תובנה אחת ביום. בלי למסור סיסמה."**

## 7. P0 המומלץ

R-01 Insight, R-02 profile, R-03 coverage, R-04 evidence, R-05 ingestion parity (4 modes), R-06 export, R-07 pension report, R-09 memory, R-10 notifications.

**סתירה:** R-07 גם P0 וגם P1 בתוכנית; הוכרע זמנית ל-P0.

## 8. מה לא נכלל

- ביצוע/שורט/ברוקר.
- ייעוץ השקעות/פנסיה/ביטוח/מס.
- הגשה/ייצוג.
- feature parity.

## 9. סיכונים

1. Legal לאימות 4 מצבי הקליטה; אין AISP חדש.
2. P0 גדול מדי.
3. Trust incident.
4. Price war.
5. Feature parity trap.

## 10. מדדים

- Time to first insight <10 דקות.
- Coverage ≥60%.
- Evidence rate 100%.
- D30 ≥35%.
- Export/delete 100%.

## 11. החלטות נדרשות

1. אשר אסטרטגיה.
2. אשר Wave 0.
3. תקציב Legal לבדיקת מצב קיים.
4. בעלי P0.
5. תאריך beta.
6. האם R-07 P0.

## 12. 30/60/90

| תקופה | יעד |
|---|---|
| 30 יום | Legal לבדיקת 4 מצבים; P0 spec; export fix |
| 60 יום | Insight + evidence + coverage; beta recruit |
| 90 יום | Ingestion parity; pension report import; beta launch |

## 13. נספח ראיות

- `data/feature-inventory.csv` — 249 שורות.
- `data/evidence-library.csv` — 249 ראיות.
- `D5-capability-matrix.md`.
- `D8-prioritized-requirements.md`.
- `D9-strategy-memo.md`.
