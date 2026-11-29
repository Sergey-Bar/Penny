# Competitive research workspace

מרחב העבודה של תוכנית המחקר התחרותי עבור Penny. היעד אינו להעתיק פיצ'רים של מתחרים, אלא לבנות **מפת ראיות מתועדת** שמתרגמת פיצ'רים, תכנים, UX, תמחור, אמון ורגולציה לסט דרישות מתועדף.

- **מקור האמת:** `C:\Users\User\.local\share\kilo\plans\1795850193354-competitive-research-israeli-fintech.md` (גרסה 1.7).
- **מיקום:** `docs/research/competitive/` בלבד. אין לשנות קוד, API או מסמכי מוצר במסגרת המחקר.
- **סטטוס כולל:** G0 חלקי (הרשאת מחקר ניתנה; Legal פתוח). G2 עבר provisionally. G3: 22/24 מתחרים, 249 ראיות. G4-G6 טיוטות.
- **מגבלה מחייבת:** אין אישור בנקאי חדש ואין רישיונות פיננסיים. אין AISP חדש; 4 מצבי הקליטה הקיימים (API/scrapers/files/manual) נשמרים באותה תצוגה.

## 1. כללים מחייבים

1. מקורות פומביים בלבד. אין עקיפת paywall, login, 403 או robots.
2. אין שימוש בסיסמאות בנק, נתונים אישיים או חשבונות אמיתיים. דמו רק עם נתוני דמה ובאישור.
3. כל טענה מהותית מסומנת `claim` עד שנבדקה מול מקור רשמי או הדגמה. טענה מאומתת מסומנת `verified`.
4. כל רשומת ראיה כוללת URL, תאריך גישה, ציטוט קצר, סוג מקור ורמת ודאות.
5. "לא פורסם" אינו הוכחה ל"לא קיים". במצב כזה: בגרות `0`, ודאות נמוכה, והסבר.
6. תוכן בלוגים הוא **השערה וקלט לניסוח**, לא ראיה רגולטורית ולא הוכחה לקיום פיצ'ר.
7. אין העתקת תוכן או קוד. סיכום, קישור וציטוט קצר בלבד; RAG או אימון על טקסט מלא רק ברישיון.
8. כל דרישה מקושרת לראיה, לקהל, ל-JTBD ולסטטוס רגולטורי, או שהיא מסומנת `unsupported`.

## 2. סטטוס תוצרים

| תוצר | קובץ | סטטוס | שער |
|---|---|---|---|
| D0 Charter | `D0-charter.md` | טיוטה מוכנה לחתימה | G0 |
| D0 Codebook | `D0-codebook.md` | טיוטה מוכנה לאישור | G0 |
| D1 Market map + longlist/shortlist | `D1-market-map.md` | טיוטה מוכנה לאישור | G1 |
| D2 Source register + evidence library | `data/source-register.csv`, `data/evidence-library.csv` | 249 ראיות; 237 verified | G2-G3 |
| D3 Competitor profiles | `D3-competitor-profiles.md` | 22 פרופילים compact; 15 deep/deep-lite | G3 |
| D4 Feature inventory | `data/feature-inventory.csv` | 249 שורות | G3 |
| D5 Capability matrix | `D5-capability-matrix.md`, `data/capability-matrix.csv` | 25 יכולות; טיוטה | G4 |
| D6 Israel/regulatory matrix | `D6-regulatory-matrix.md` | טיוטה; gov.il 403; Legal פתוח | G4 |
| D7 JTBD & segments | `D7-jtbd-segment-needs.md` | desk-only; אין ראיונות | G4 |
| D8 Prioritized requirements | `D8-prioritized-requirements.md`, `data/requirements.csv` | 20 דרישות; desk-scored | G5 |
| D9 Strategy memo | `D9-strategy-memo.md` | טיוטה | G5 |
| D10 Executive readout | `D10-executive-readout.md` | טיוטה | G5 |
| D11 Methodology/QA | `D11-methodology-qa.md` | מוכן | G6 |
| D12 Monitoring | `D12-monitoring-dashboard.md` | מפרט | G6 |
| D13-D18 Domain specs | `D13`-`D18` | מפרטים | G3A-E |
| D19 Content inventory | `D19-content-inventory.csv` | 60 פוסטים; metadata-only | G3F |
| D20 Content gap map | `D20-content-gap-map.md` | השערות + כיסוי ראשוני | G3F |
| D21 Content-to-product | `D21-content-to-product.csv` | 12 דרישות מועמדות | G3F |
| D22 Gap register | `D22-gap-register.md` | ממופה לקוד; אימות G3G פתוח | G3G |
| D23 Insight Engine spec | `D23-insight-engine-spec.md` | מפרט טיוטה | G3H |
| D24 Personalization spec | `D24-personalization-spec.md` | מפרט טיוטה | G3H |
| D25 Release acceptance tests | `D25-release-acceptance-tests.md` | 18 תרחישי P0 | G3G/G3H |
| G6 Handoff | `G6-handoff.md` | טיוטה | G6 |
| D26 P0 implementation | `D26-p0-implementation-log.md` | Evidence Contract + Coverage backend; UI unchanged | Post-G6 |

## 3. שערים

| שער | תנאי מעבר | מצב |
|---|---|---|
| G0 | Charter חתום; D-01..D-16 מאושרים; RACI; גבולות משפטיים; רמת סיכון | **חלקי** — הרשאת מחקר; Legal פתוח |
| G1 | Longlist 40-50, shortlist 20-24, כיסוי כל השכבות, source register מאושר | **עבר** — 50/24/12 |
| G2 | פיילוט 3 מתחרים; קידוד כפול; Cohen's κ ≥ 0.7; תיקון codebook | **עבר provisionally** — κ 1.0/0.844 לאחר v1.1 |
| G3 | כיסוי ≥90%; ≥5 ראיות מהותיות למתחרה; 100% טענות מתועדות | **חלקי** — 22/24; 249 ראיות |
| G3A-G3E | עומק מניות/ביטוח/עצמאים/פנסיה/מחשבונים; Legal flag לכל תחום | **טיוטות** — Legal פתוח |
| G3F | 50-100 פוסטים; איכות מקור; בדיקת זכויות יוצרים | **חלקי** — 60 metadata-only |
| G3G | P0 מאושר; אין פער אמון/רגולציה פתוח | **חלקי** — P0 ממופה; Legal פתוח |
| G3H | Insight Engine + פרופיל + בדיקות + Legal | **מפרטים** — Legal/eng פתוח |
| G4 | Legal sign-off; כיסוי ≥95% | **טיוטה** — Legal חסר |
| G5 | 20 דרישות מובילות מדורגות ומקושרות | **טיוטה** — desk-scored |
| G6 | Backlog מיובא; owners; תאריך רענון | **טיוטה** — owners/date |

**כלל עצירה:** דגל משפטי פתוח עוצר את המסלול. גישה לראיות <70% מרחיבה או מצמצמת את ההיקף. κ <0.6 מאמן מחדש את ה-codebook.

## 4. תהליך עבודה

1. אשר G0 וקבע בעלים ותאריכי יעד.
2. השלם longlist → shortlist → 10-12 deep dives.
3. הרץ פיילוט על 3 מתחרים; קודדו 20% מהדגימה בשני מקודדים; חשבו κ; תקנו את ה-codebook.
4. אסוף ראיות לפי היררכיית המקורות; מלא `data/evidence-library.csv` ו-`data/feature-inventory.csv`.
5. תעדף: שער רגולטורי → Kano → MoSCoW → WSJF. שום דרישה רגולטורית לא יורדת בדירוג בגלל מאמץ.
6. עדכן את D22/D23/D24 ואת תרחישי D25; העבר ל-G4.
7. פרסם readout ו-handoff; קבע רענון רבעוני.

## 5. מוסכמות שמות

| ישות | תבנית | דוגמה |
|---|---|---|
| מתחרה | `CMP-<LAYER>-<NN>` | `CMP-IL-03` |
| מקור | `SRC-<NNN>` | `SRC-014` |
| ראיה | `EVD-<NNNN>` | `EVD-0042` |
| פיצ'ר | `FEAT-<DOMAIN>-<NNN>` | `FEAT-PEN-007` |
| דרישה | `REQ-<DOMAIN>-<NNN>` | `REQ-INS-001` |
| רגולציה | `REG-<TOPIC>` | `REG-AI-FIN` |
| פער שחרור | `R-<NN>` | `R-01` |
| תובנה | `INS-<DOMAIN>-<NNN>` | `INS-CASH-004` |

## 6. רענון

- רענון שגרתי: רבעוני.
- רענון מיידי: שינוי רגולציה, שינוי מחיר מהותי, השקת מתחרה, סגירת שירות (למשל Flowli, 30.11.2026), או שבירת מקור נתונים.
- כל רענון שומר snapshot חדש; אין דריסה של ראיה קודמת ללא רשומת provenance.

## 7. תוצרים שטרם נוצרו

אלה ייווצרו רק לאחר סגירת השערים המתאימים, ואין להמציא להם תוכן:

- D3 — פרופילי מתחרים (10-12 deep + 8-12 משניים).
- D7 — JTBD וצורכי סגמנטים.
- D9 — Strategy memo.
- D10 — Executive readout.
- D11 — Methodology & QA pack.
- D12 — Monitoring dashboard.
- D13 — Market Intelligence Spec.
- D14 — Insurance Coverage Matrix.
- D15 — Self-employed Requirements.
- D16 — Pension Requirements.
- D17 — Calculator Catalog (12-15 מחשבונים).
- D18 — Regulated-path Decision Record (A/B/C).

D19-D21 קיימים כטיוטות בלבד; אין בהם איסוף תוכן מאומת.

## 8. מגבלות ידועות

- אין ייעוץ משפטי בענף. D6 הוא בסיס לבדיקה, לא חוות דעת.
- אין עדיין ראיות מתחרים מאומתות. D1 הוא מיפוי היקף, לא מפת פיצ'רים.
- D22 מבוסס על מיפוי קוד ותוכנית; הוא טעון אימות G3G מול הקוד והמוצר בפועל.
- כל מספר, שיעור מס, תקרה או מחיר חייבים מקור רשמי, שנה ותאריך בדיקה.
