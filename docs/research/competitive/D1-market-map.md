# D1 — Market map, longlist ו-shortlist

> **סטטוס:** טיוטה לדיון G1. **אין כאן טענות על פיצ'רים** — רק מיפוי היקף ובחירת דגימה. כל טענת יכולת תיווצר רק מ-`EVD-*` מאומת.

## 1. שכבות השוק

| שכבה | תיאור | עומק מתוכנן |
|---|---|---|
| A | מתחרים ישירים בישראל — PFM/תקצוב/תכנון | deep dive |
| B | סמוכים בישראל — אפליקציות הוצאות, תכנון, ליווי, עסקים קטנים | פרופיל חלקי/מלא |
| C | בנקים, כרטיסים וארנקים | teardown ממוקד |
| D | פנסיה, ביטוח, השקעות וברוקרים | ממוקד |
| E | מוצרים גלובליים | פרופיל + demo |
| F | OSS/self-hosted | code audit ממוקד |
| G | AI/נתונים/אגרגציה | capability benchmark |
| H | תחליפים אופקיים | ראיונות + teardown |
| I | בלוגי ותוכן פיננסי | content mining |

**הבחנה מחייבת:** שכבה G אינה מתחרה מוצרי. FinanceDatabase, FinanceToolkit, awesome-ai-in-finance ו-OpenBB הם מקורות נתונים, השראה ובנצ'מרק בגרות. אין להשוות אותם ל-Penny כ"מוצר מתחרה".

## 2. Longlist — 50 רשומות

### A. ישירים בישראל (6)

| ID | מתחרה | מה בודקים | Shortlist | Deep |
|---|---|---|---|---|
| CMP-IL-01 | RiseUp | תקצוב, חיבורים, פנסיה, מסלולים, תוכן | כן | כן |
| CMP-IL-02 | Shavve | תזרים, חיסכון, קהילה, מודל מחיר | כן | כן |
| CMP-IL-03 | Moneytor | AISP/API/MCP, פנסיה, ביטוח, נדל"ן, קריפטו | כן | כן |
| CMP-IL-04 | FamilyBiz | משק בית, פנסיה, ביטוח,יעדים | כן | כן |
| CMP-IL-05 | MyFinanda | תכנון פיננסי, ליווי, תוכן | כן | לא |
| CMP-IL-06 | Cover | ביטוח ופנסיה, השוואה, סוכנים | כן | כן |

### B. סמוכים בישראל (8)

| ID | מתחרה | מה בודקים | Shortlist | Deep |
|---|---|---|---|---|
| CMP-IL-07 | Japka | תקצוב, קבוצות, הרגלים | לא | לא |
| CMP-IL-08 | HandWallet | מעקב הוצאות, עסקים, ייצוא | כן | כן |
| CMP-IL-09 | Plangram | תכנון תזרים, יעדים | כן | לא |
| CMP-IL-10 | HaChaim BePlus | ליווי פיננסי, תוכן | לא | לא |
| CMP-IL-11 | Paamonim | ליווי משקי בית, חינוך פיננסי | לא | לא |
| CMP-IL-12 | Flowli | תקצוב, סגירה 30.11.2026 — אות יציאה/העברה | כן | לא |
| CMP-IL-13 | Moneon | מעקב הוצאות | לא | לא |
| CMP-IL-14 | Money Lover | מעקב הוצאות, multi-currency | כן | לא |

### C. בנקים וכרטיסים (6 קבוצות)

| ID | מתחרה | מה בודקים | Shortlist | Deep |
|---|---|---|---|---|
| CMP-IL-15 | Bank Hapoalim app | תזרים, הוראות קבע, חיובי כרטיס, ייצוא | כן | teardown |
| CMP-IL-16 | Bank Leumi / Pepper | תזרים, חיסכון, פתיחת חשבון, ייצוא | כן | teardown |
| CMP-IL-17 | Bank Discount | תזרים, אשראי, ייצוא | לא | teardown ממוקד |
| CMP-IL-18 | Mizrahi Tefahot | משכנתא, תזרים, ייצוא | לא | teardown ממוקד |
| CMP-IL-19 | FIBI + One Zero | תזרים, דיגיטלי, עמלות | לא | teardown ממוקד |
| CMP-IL-20 | Isracard, Visa Cal, Max, Amex | חיובים, פירוט, החזרים, ייצוא, תמחור | כן | teardown |

### D. פנסיה, ביטוח והשקעות (5 קבוצות)

| ID | מתחרה | מה בודקים | Shortlist | Deep |
|---|---|---|---|---|
| CMP-IL-21 | Clal, Harel, Meitav, Menora, Migdal | דוחות, דמי ניהול, מסלולים, מסלקה | כן | ממוקד |
| CMP-IL-22 | IBI, Psagot, Excellence | תיק, עמלות, דוחות, מס | לא | לא |
| CMP-IL-23 | סוכנויות ביטוח ואתרי השוואה | כיסוי, פרמיה, כפילויות, לידים | כן | ממוקד |
| CMP-IL-24 | Gemel-Net, Pensia-Net, Bituach-Net | דוחות מסלקה, זהות מוצרים, ייצוא | בתוך 21 | ממוקד |
| CMP-IL-25 | הר הביטוח | מלאי פוליסות, ייצוא | לא | ממוקד |

### E. גלובלי (8)

| ID | מתחרה | מה בודקים | Shortlist | Deep |
|---|---|---|---|---|
| CMP-GL-01 | YNAB | שיטת מעטפות, חינוך, מודל מחיר | כן | כן |
| CMP-GL-02 | Monarch Money | צפייה משקית, שיתוף, דוחות | כן | כן |
| CMP-GL-03 | Copilot Money | UX, סיווג AI, תובנות | כן | כן |
| CMP-GL-04 | PocketSmith | תחזית, תרחישים, multi-currency | כן | לא |
| CMP-GL-05 | Lunch Money | multi-currency, API, קהילה | כן | לא |
| CMP-GL-06 | Quicken Simplifi | תזרים, חיובים קרובים | לא | לא |
| CMP-GL-07 | Tiller | Sheets, תבניות, ייצוא | לא | לא |
| CMP-GL-08 | Empower / Personal Capital | שווי נטו, השקעות, פרישה | לא | לא |

### F. OSS / self-hosted (7)

| ID | מתחרה | מה בודקים | Shortlist | Deep |
|---|---|---|---|---|
| CMP-OS-01 | MoneyMatter | מודל נתונים, MCP, multi-currency, הרשאות | כן | כן |
| CMP-OS-02 | Monido | שווי נטו, תזרים, תחזית, Docker, MCP | כן | כן |
| CMP-OS-03 | Actual Budget | תקצוב, sync, ייבוא, קהילה | כן | כן |
| CMP-OS-04 | Firefly III | חשבונות, תקציב, API, התקנה | לא | לא |
| CMP-OS-05 | Maybe Finance | שווי נטו, השקעות, ארכיטקטורה | לא | לא |
| CMP-OS-06 | Ghostfolio | תיק השקעות, ביצועים, OSS | כן | לא |
| CMP-OS-07 | Portfolio Performance | ביצועים, תשואה, ייבוא | לא | לא |

### G. AI / נתונים / אגרגציה (4)

| ID | מקור | מה בודקים | Shortlist | Deep |
|---|---|---|---|---|
| CMP-AI-01 | FinanceDatabase | קטלוג ני"ע, ETF, מטבעות, MCP | לא (benchmark) | capability |
| CMP-AI-02 | FinanceToolkit | 1,100+ מתודות, ratios, risk, portfolio | לא (benchmark) | capability |
| CMP-AI-03 | awesome-ai-in-finance | קטלוג סוכנים, MCP, אסטרטגיות | לא (benchmark) | capability |
| CMP-AI-04 | OpenBB | אגרגציה, providers, SDK | לא (benchmark) | capability |

### H. תחליפים אופקיים (3)

| ID | תחליף | מה בודקים | Shortlist | Deep |
|---|---|---|---|---|
| CMP-ALT-01 | Excel / Google Sheets | תבניות, גמישות, כאב תחזוקה | לא | ראיונות |
| CMP-ALT-02 | WhatsApp / Telegram | תזכורות, שיתוף, קהילה | לא | ראיונות |
| CMP-ALT-03 | יועצים ורואי חשבון | מה נמסר, מה חסר, מודל שירות | לא | ראיונות |

### I. תוכן ובלוגים (3)

| ID | מקור | מה בודקים | Shortlist | Deep |
|---|---|---|---|---|
| CMP-CNT-01 | הסולידית | FIRE, חיסכון, מס, ביטוח, מחשבונים | מסלול תוכן | content mining |
| CMP-CNT-02 | השקעות לעצלנים | תיקים, קרנות, מס דיבידנד, ברוקרים | מסלול תוכן | content mining |
| CMP-CNT-03 | MoneyPlan, FinanceOwl, חתול פיננסי, בלוגי מתחרים | השוואות מוצרים, חדשות, מחשבונים, שפה | מסלול תוכן | content mining |

**ספירה:** 50 רשומות longlist. יעד התוכנית: 40-50. עומד.

## 3. Shortlist — 24

### 3.1 קריטריונים

חפיפה ל-3 מ-8 JTBD; קהל חופף; מוצר חי; נגישות ראיות; ערך למידה; סיכון תחרותי. עדיפות ל:

1. מתחרה ישיר עם קהל חופף.
2. מוצר שמגדיר table stakes בסגמנט.
3. OSS שמאפשר audit אמיתי.
4. מקור עם נגישות ראיות גבוהה.

### 3.2 הרשימה

| ID | מתחרה | למה shortlist | ראיות צפויות | בעלים |
|---|---|---|---|---|
| CMP-IL-01 | RiseUp | נתח ישראלי, חיבורים, פנסיה | אתר, pricing, demo, app store | Research |
| CMP-IL-02 | Shavve | תזרים וקהילה | אתר, pricing, demo | Research |
| CMP-IL-03 | Moneytor | AISP/API/MCP ומכסה פנסיה/ביטוח | אתר, docs, pricing, demo | Research |
| CMP-IL-04 | FamilyBiz | משק בית ופנסיה | אתר, demo, תוכן | Research |
| CMP-IL-05 | MyFinanda | תכנון מלווה | אתר, תוכן, pricing | Research |
| CMP-IL-06 | Cover | ביטוח ופנסיה | אתר, השוואות, תוכן | Research |
| CMP-IL-08 | HandWallet | מעקב ותיק עסקי | אתר, app store, ייצוא | Research |
| CMP-IL-09 | Plangram | תכנון תזרים | אתר, demo | Research |
| CMP-IL-12 | Flowli | אות יציאה והעברת נתונים | הודעת סגירה, תוכן | Research |
| CMP-IL-14 | Money Lover | הרגלי מעקב, multi-currency | אתר, app store | Research |
| CMP-IL-15 | Bank Hapoalim app | teardown תזרים וייצוא | אפליקציה, מסמכים | UX |
| CMP-IL-16 | Bank Leumi / Pepper | teardown דיגיטלי | אפליקציה, מסמכים | UX |
| CMP-IL-20 | כרטיסים | teardown חיובים וייצוא | אפליקציות, דוחות | UX |
| CMP-IL-21 | בתי השקעות/פנסיה | דוחות, דמי ניהול, מסלקה | פורטלים, דוחות | Data |
| CMP-IL-23 | סוכנויות/השוואה | כיסוי, כפילויות, לידים | אתרים, פוליסות | Legal/Research |
| CMP-GL-01 | YNAB | שיטת תקצוב ומחיר | אתר, demo, docs | Research |
| CMP-GL-02 | Monarch | תמונה משקית ושיתוף | אתר, demo | Research |
| CMP-GL-03 | Copilot | UX ותובנות | אתר, demo | UX |
| CMP-GL-04 | PocketSmith | תחזית ותרחישים | אתר, demo | Research |
| CMP-GL-05 | Lunch Money | multi-currency ו-API | אתר, docs | Research |
| CMP-OS-01 | MoneyMatter | מודל נתונים ו-MCP | GitHub | Data |
| CMP-OS-02 | Monido | שווי נטו ותחזית | GitHub | Data |
| CMP-OS-03 | Actual | תקצוב ו-sync | GitHub | Data |
| CMP-OS-06 | Ghostfolio | תיק השקעות | GitHub | Data |

**ספירה:** 24. יעד: 20-24. עומד.

## 4. Deep dives — 12

| ID | מתחרה | סוג | שאלות מפתח | בעלים |
|---|---|---|---|---|
| CMP-IL-01 | RiseUp | ישיר | מה table stakes? מה חיבור? מה פנסיה? | Research |
| CMP-IL-02 | Shavve | ישיר | מה מניע מעבר? מה מודל? | Research |
| CMP-IL-03 | Moneytor | ישיר | AISP/MCP; מה באמת אוטומטי? | Research |
| CMP-IL-04 | FamilyBiz | ישיר | משק בית, פנסיה, ביטוח | Research |
| CMP-IL-06 | Cover | ישיר | השוואה מול ייעוץ; כיסוי | Legal/Research |
| CMP-IL-08 | HandWallet | סמוך | ייצוא, עסקים, בגרות | Research |
| CMP-GL-01 | YNAB | גלובלי | שיטה, חינוך, מחיר | Research |
| CMP-GL-02 | Monarch | גלובלי | תמונה מלאה, שיתוף | Research |
| CMP-GL-03 | Copilot | גלובלי | UX, תובנות, AI | UX |
| CMP-OS-01 | MoneyMatter | OSS | schema, MCP, הרשאות | Data |
| CMP-OS-02 | Monido | OSS | שווי נטו, תחזית, Docker | Data |
| CMP-OS-03 | Actual | OSS | תקצוב, sync, ייבוא | Data |

**ספירה:** 12. יעד: 10-12. עומד.

## 5. כיסוי שכבות

| שכבה | Longlist | Shortlist | Deep |
|---|---|---|---|
| A ישירים | 6 | 6 | 5 |
| B סמוכים | 8 | 4 | 1 |
| C בנקים/כרטיסים | 6 | 3 | teardown |
| D פנסיה/ביטוח/השקעות | 5 | 3 | ממוקד |
| E גלובלי | 8 | 5 | 3 |
| F OSS | 7 | 4 | 3 |
| G AI/נתונים | 4 | benchmark | capability |
| H תחליפים | 3 | ראיונות | — |
| I תוכן | 3 | content | mining |

**פערים מכוונים:** אין deep dive לבנק בודד או למבטח בודד; הם נבדקים כ-teardown ממוקד. אין השוואת TAM. אין כיסוי מלא של כל 18 הבנקים.

## 6. רשימת מעקב (לא ב-longlist)

- FinGPT, FinRobot, TradingAgents, MCP servers — מועמדים ל-benchmark בשנת 2027, לא מתחרים.
- Moneon, Japka, HaChaim BePlus, Paamonim — נבדקים רק אם עולה שאלת שוק ספציפית.
- אפליקציות בנקים קטנים — נכללות ב-teardown אם יש ראיה ציבורית.

## 7. שאלות פתוחות ל-G1

1. האם לכלול את MyFinanda ב-deep dive במקום HandWallet?
2. האם להחליף את Copilot ב-Firefly III ל-audit עמוק יותר?
3. האם להרחיב את Longlist ל-55 עם קרנות/בתי השקעות?
4. מי הבעלים של teardown הבנקים — UX או Research?
5. האם סוכנויות ביטוח נכללות ב-shortlist משפטי או מחקרי?

**כלל:** אין להוסיף רשומה ל-shortlist בלי נימוק כתוב ובעלים.
