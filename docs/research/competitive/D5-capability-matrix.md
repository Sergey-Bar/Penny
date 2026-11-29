# D5 — Capability matrix (curated)

> **סטטוס:** G4 טיוטה. מבוסס על **249 רשומות פיצ'ר מ-22 מתחרים** (`data/feature-inventory.csv`). **אין ראיות מ-24 shortlist במלואן**; פערים מסומנים. אין Legal sign-off.

## 1. שיטה

- `coverage` = מספר מתחרים ישירים בישראל (CMP-IL-01..06) עם ראיה לפיצ'ר, מתוך 6.
- `class` = Must (table stakes) אם ≥5/6 + בגרות ≥3; Should אם 3-4/6; Differentiator אם ≤2/6 וערך גבוה; Must (regulatory/trust) אם חובה משפטית/אמון גם ללא שכיחות.
- **הסתייגות:** שכיחות נמוכה אינה הוכחה להיעדר. "לא נמצא" = 0 עם confidence נמוך.
- **הסתייגות 2:** עברית/RTL אינם מדווחים תמיד כדגל פיצ'ר; לכן הכיסוי שלהם בטבלה אינו משקף את המציאות.
- **הסתייגות 3:** AI/MCP סווג ידנית כ-Differentiator למרות שכיחות גבוהה לכאורה, כי המיפוי משלב "ייעוץ אנושי" ו-API.

## 2. מטריצה

| # | יכולת | תחום | כיסוי ישראלי ישיר | כיסוי גלובלי/OSS | Penny | סיווג | ראיות | ודאות | הערה |
|---|---|---|---|---|---|---|---|---|---|
| 1 | חיבור בנקים וכרטיסים | A | 5/6 | 13 | **קיים — API/scrapers/files/manual** | **Must (table stakes)** | RiseUp, Shavve, Moneytor, FamilyBiz, MyFinanda | גבוהה | 4 מצבי קליטה באותה תצוגה; אין AISP חדש |
| 2 | צבירת פנסיה/גמל/השתלמות | A/F | 4/6 | 6 | **קיים — 5 מוסדות + ייבוא** | **Must (table stakes)** | Shavve, Moneytor, FamilyBiz, Cover | גבוהה | MyFinanda אינה כוללת פנסיה; 4/6 |
| 3 | מלאי פוליסות ביטוח | A/G | 4/6 | 7 | חלקי — ידני | **Must (table stakes)** | Shavve, Moneytor, FamilyBiz, Cover | גבוהה | Cover מוביל; OCR חסר |
| 4 | תזרים חזוי ונקודת שפל | C/D | 3/6 | 7 | קיים | **Must/Should** | RiseUp, Shavve, FamilyBiz | גבוהה | "כמה נשאר עד המשכורת" |
| 5 | תקצוב וקטגוריות | C | 3/6 | 14 | קיים | **Should/Must** | Shavve, Moneytor, MyFinanda | בינונית | ייתכן table stakes; חסר דגימה |
| 6 | זיהוי חיובים חוזרים/מנויים | C | 3/6 | 14 | קיים | **Should** | Shavve, Moneytor, FamilyBiz | גבוהה | כולל התראה על שינוי מחיר |
| 7 | סיווג אוטומטי | B | 3/6 | 12 | קיים | **Should** | Shavve, Moneytor, MyFinanda | גבוהה | AI + חוקים; Flowli סגור |
| 8 | שווי נטו | E | 2/6 | 8 | קיים | **Should** | Shavve, FamilyBiz | גבוהה | Moneytor/Plangram מרחיבים |
| 9 | יעדים ותכנון רכישות | D | 1/6 | 7 | קיים | **Should** | FamilyBiz | בינונית | חסר דגימה |
| 10 | השקעות ותיק | A/E | 2/6 | 8 | חלקי | **Should** | Moneytor, Plangram | בינונית | RSU/קריפטו אצל Moneytor |
| 11 | השוואת דמי ניהול פנסיה | F | 4/6 | 6 | קיים — פער | **Must (table stakes)** | Shavve, Moneytor, FamilyBiz, Cover | גבוהה | "מול חציון" — לא ייעוץ |
| 12 | כפילויות ופערים בביטוח | G | 4/6 | 7 | קיים — ללא OCR | **Must (table stakes)** | Shavve, Cover, FamilyBiz, Moneytor | גבוהה | "כפילות אפשרית", לא ביטול |
| 13 | שיתוף משק בית והרשאות | L | 4/6 | 11 | קיים | **Must/Should** | RiseUp, Shavve, Moneytor, FamilyBiz | גבוהה | מודל הרשאות שונה |
| 14 | ייצוא/מחיקה מלאה | M | 4/6 | 17 | חלקי — G28 | **Must (trust)** | Shavve, Moneytor, Flowli, MyFinanda | גבוהה | דרישת אמון, לא רק פיצ'ר |
| 15 | עברית/RTL | N | 6/6 (מציאות) | 1 | קיים | **Must (table stakes)** | כל הישראלים | גבוהה | הדגל לא תמיד מתועד |
| 16 | נגישות IS 5568 | N | לא נמדד | 2 | קיים חלקי | **Must (regulatory)** | — | נמוכה | דרישת חובה; חסר teardown |
| 17 | AI/MCP מבוסס ראיות | K | 3/6 (ידני) | 17 | קיים — Pip | **Differentiator** | Shavve, Moneytor, Cover | גבוהה | לא table stakes |
| 18 | מחשבונים ותוכן | J | 2/6 | 3 | קיים — 25+ | **Should** | Moneytor, Cover, Shavve | בינונית | 12-15 מחשבונים ממוקדים |
| 19 | מסלול עצמאים/מע"מ | Q | 0/6 | 1 | חלקי | **Differentiator/Could** | HandWallet (סמוך), Flowli | בינונית | לא מכוסה ע"י ישירים |
| 20 | הלוואות/משכנתא | H | 2/6 | 5 | קיים | **Should** | FamilyBiz, Moneytor, MyFinanda | בינונית | מסלולים/פריעה |
| 21 | בריאות חיבורים ושגיאות | O | 1/6 | 2 | קיים | **Should** | Shavve, Cover | נמוכה | לא מתועד היטב |
| 22 | תמחור/trial | P | 5/6 | 12 | N/A — MIT | **Must (commercial)** | RiseUp, Shavve, Moneytor, FamilyBiz, MyFinanda | גבוהה | Free/OSS משנה את המשוואה |
| 23 | Local-first/self-host | M/N | 0/6 | 4 | **חזק** | **Differentiator** | MoneyMatter, Monido, Actual, Ghostfolio | גבוהה | החפיר המרכזי |
| 24 | Reconciliation | O | 0/6 | 1 | חלקי | **Could** | Actual | נמוכה | לא table stakes ישראלי |
| 25 | נתוני שוק/מחקר מניות | E | 1/6 | 4 | לא קיים | **Could/Differentiator** | Moneytor, Plangram, TASE | בינונית | מודל A; ללא ביצוע |

## 3. מסקנות

### 3.1 Table stakes

- חיבור בנקים/כרטיסים, פנסיה, ביטוח, תזרים, דמי ניהול, כפילויות ביטוח, שיתוף משק בית, עברית/RTL, ייצוא/מחיקה.
- אלה לא מבדילים; היעדרם מוציא מהשוק.

### 3.2 Differentiators

- Local-first + self-host + ייצוא מלא (Penny).
- AI/MCP עם ראיות, לא צ'אט גנרי.
- מסלול עצמאים/מע"מ (פחות מכוסה).
- מחקר מניות בתיק נייר (מודל A).

### 3.3 פערי נתונים

- בנקים/כרטיסים ופורטלי פנסיה טרם נאספו ב-teardown (נדרש חשבון/דמו). Maybe ו-Portfolio Performance נוספו.
- RiseUp/YNAB/MoneyMatter 4-6 ראיות; שאר הישראלים 12-14.
- אין teardown אמיתי של בנקים/כרטיסים.
- אין ראיונות משתמשים; Kano לא בוצע.

## 4. החלטות G4

- **Must (regulatory/trust):** תאימות 4 מצבי הקליטה הקיימים, פרטיות, נגישות, ייצוא/מחיקה.
- **Must (table stakes):** 1-3, 11-15, 22.
- **Must/Should:** 4.
- **Should:** 5-10, 18, 20-21.
- **Differentiator:** 17, 19, 23, 25.
- **Could:** 24.
- **Legal flag פתוח:** תאימות מצבי קליטה קיימים, AI, market data, insurance/pension advice.
