# D8 — Prioritized requirements (desk-scored)

> **סטטוס:** G5 טיוטה. **אין Kano אמיתי ואין ראיונות.** הדירוג מבוסס ראיות מתחרים, פערי מוצר ו-WSJF משוערך. **Job Size טעון grooming הנדסי.** שער רגולטורי קודם ל-WSJF.

## 1. כללים

1. **שער אמון/פרטיות:** 4 מצבי קליטה, פרטיות, נגישות, ייצוא/מחיקה — Must גם אם WSJF נמוך.
2. **Kano-light:** Must-be → Must; Performance → Should; Attractive → Differentiator.
3. **WSJF** = (Business Value + Time Criticality + Risk Reduction) / Job Size.
4. **Job Size** כאן הוא הערכה גסה (1-10), לא אומדן הנדסי.
5. **אין דרישה ללא ראיה/בעלים/acceptance.**

## 2. 20 הדרישות המובילות

| # | ID | דרישה | Gate | MoSCoW | BV | TC | RR | Size | WSJF | Wave | בעלים |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | REQ-INS-002 | Evidence contract | Trust | Must | 9 | 7 | 9 | 3 | **8.33** | 0 | Product/Data |
| 2 | REQ-PER-002 | Notification preferences | Privacy | Must | 7 | 8 | 6 | 3 | **7.00** | 0 | Product/Eng |
| 3 | REQ-PRV-001 | Memory management | Privacy | Must | 7 | 6 | 7 | 3 | **6.67** | 0 | Product/UX |
| 4 | REQ-DATA-002 | Full workspace export | Privacy/Trust | Must | 9 | 7 | 9 | 4 | **6.25** | 0 | Eng/Data |
| 5 | REQ-DATA-001 | Coverage score | Trust | Must | 8 | 7 | 8 | 4 | **5.75** | 0 | Data/Product |
| 6 | REQ-DATA-003 | Ingestion parity (4 modes) | Existing modes | Must | 8 | 7 | 8 | 4 | **5.75** | 0 | Eng/Data |
| 7 | REQ-INS-001 | Unified Insight entity | Trust | Must | 9 | 8 | 8 | 5 | **5.00** | 0 | Product/Eng |
| 8 | REQ-INS-003 | Insight lifecycle/caps | Trust | Must | 7 | 6 | 7 | 4 | **5.00** | 0 | Product |
| 9 | REQ-PER-001 | Personalization profile | Privacy | Must | 8 | 6 | 6 | 5 | **4.00** | 0 | Product/UX |
| 10 | REQ-PEN-002 | Pension fee comparison | Pension | Should | 8 | 6 | 6 | 5 | **4.00** | 1 | Product |
| 11 | REQ-MKT-001 | Market quote provenance | Data | Should | 6 | 5 | 5 | 4 | **4.00** | 1 | Data/Product |
| 12 | REQ-PEN-001 | Clearinghouse import | Pension | Must | 8 | 7 | 8 | 6 | **3.83** | 0 | Data/Eng |
| 13 | REQ-LEG-001 | Rights eligibility signals | Tax/NII | Should | 7 | 6 | 6 | 5 | **3.80** | 1 | Product/Legal |
| 14 | REQ-INS-004 | Insurance coverage/duplicates | Insurance | Should | 7 | 6 | 7 | 6 | **3.33** | 1 | Product/Legal |
| 15 | REQ-BIZ-001 | Self-employed VAT/reserve | Tax/VAT/NII | Should | 8 | 7 | 7 | 7 | **3.14** | 1 | Product/Legal |
| 16 | REQ-CNT-001 | FI dashboard | — | Should | 6 | 4 | 4 | 5 | **2.80** | 1 | Product |
| 17 | REQ-MKT-003 | Short risk panel | Short | Should | 5 | 4 | 4 | 5 | **2.60** | 1 | Product/Legal |
| 18 | REQ-CNT-002 | Tax-aware fund comparison | Inv. advice | Should | 5 | 4 | 3 | 5 | **2.40** | 1 | Product/Legal |
| 19 | REQ-MKT-002 | Movers attribution | AI | Should | 5 | 4 | 3 | 5 | **2.40** | 1 | Content/Data |
| 20 | REQ-MKT-004 | Paper trading ledger | Broker/Short | Should | 5 | 3 | 3 | 6 | **1.83** | 1 | Product/Eng |

## 3. פירוט acceptance

### P0 — Wave 0

- **REQ-INS-002:** כל תובנה כוללת source, as-of, formula, confidence, "what-would-change"; verifier חוסם תובנה ללא מקור.
- **REQ-PER-002:** ערוץ, שעות שקט, digest, opt-in per alert, "עצור הכל".
- **REQ-PRV-001:** מסך זיכרון: צפייה, עריכה, מחיקה, איפוס למידה.
- **REQ-DATA-002:** ייצוא אחד: טבלאות, קבצים, מטא-דאטה; שחזור מוכח.
- **REQ-DATA-001:** ציון כיסוי לפי דומיין + "מה חסר"; אין "תמונה מלאה" מדומה.
- **REQ-INS-001:** ישות `Insight` אחת; dedupe; impact; confidence; lifecycle.
- **REQ-INS-003:** cap 3/day, 10/week; גיוון; היסטוריה.
- **REQ-PER-001:** פרופיל editable; אין הסקת שלב חיים; למידה ניתנת לאיפוס.
- **REQ-PEN-001:** ייבוא מסלקה; מוצרים, דמי ניהול, מסלולים, פערים.
- **REQ-DATA-003:** אותה תצוגה ל-API/scrapers/files/manual; health/status; fallback; אין AISP חדש ואין credentials חדשים.

### P1 — Wave 1

- **REQ-PEN-002:** fee drag + טווח שוק + צ'קליסט; לא "מומלץ".
- **REQ-MKT-001:** מקור/timestamp/מטבע/delay לכל ציטוט.
- **REQ-LEG-001:** אות זכאות + מקור + דדליין + מסמכים; לא קביעה.
- **REQ-INS-004:** מפת כיסוי, כפילויות, פערים; לא המלצת פוליסה.
- **REQ-BIZ-001:** P&L, מע"מ טיוטה, רזרבה, דדליין, ייצוא לרו"ח.
- **REQ-CNT-001:** FI dashboard עם יחס חיסכון, יעד, פער, תרחיש.
- **REQ-MKT-003:** borrow/fee/utilization/days-to-cover/squeeze; "סימולציה".
- **REQ-CNT-002:** השוואת קרנות tax-aware; דיסקליימר.
- **REQ-MKT-002:** ייחוס movers; מסומן השערה.
- **REQ-MKT-004:** ledger, slippage, fees; אין ברוקר.

## 4. תרחישי roadmap

### 4.1 Parity

- Wave 0: P0 + חיבורים + בסיס.
- Wave 1: פנסיה/ביטוח/עצמאים.
- סיכון: אין בידול; Penny נראית כמו RiseUp/Shavve זולה.

### 4.2 Differentiation (מומלץ)

- Wave 0: P0 + local-first + evidence.
- Wave 1: pension/insurance depth + accountant/advisor + content.
- סיכון: איטי יותר מ-parity; דורש סבלנות.

### 4.3 Regulated-safe

- שימור 4 מצבי הקליטה; ללא AISP חדש; Legal בודק את המצב הקיים.
- סיכון: רגרסיה ב-4 מצבים; אי-התאמה בין מקורות.

**המלצה:** Differentiation + Regulated-safe, ללא AISP חדש ועם שימור 4 מצבי הקליטה.

## 5. מה לא נכלל

- ביצוע פקודות, שורט בפועל, ברוקר.
- ייעוץ השקעות/פנסיה/ביטוח/מס.
- הגשת מס/מע"מ.
- feature parity מלא.

## 6. סיכונים

| סיכון | השפעה | מיטיגציה |
|---|---|---|
| WSJF מבוסס הנחות | בינונית | grooming הנדסי; רגישות ±20% |
| P0 גדול מדי | גבוהה | Wave 0 קפוא; תוספת ל-Wave 1 |
| רגרסיה ב-4 מצבים | גבוהה | בדיקות parity; fallback; אין הצגת "מחובר" מדומה |
| Legal לא סגור | גבוהה | חוות דעת לפני Wave 0 חיבור |
| אין Kano | בינונית | ראיונות + שאלון לפני G5 סופי |

## 7. שאלות פתוחות

1. האם 4 מצבי הקליטה עומדים בדרישות, בלי AISP חדש?
2. האם REQ-PEN-001 הוא P0 או P1? (סתירה בתוכנית)
3. מה Job Size האמיתי של REQ-INS-001?
4. האם REQ-MKT-004 שייך ל-Wave 2?
5. מי הבעלים של REQ-LEG-001 — Product או Legal?
