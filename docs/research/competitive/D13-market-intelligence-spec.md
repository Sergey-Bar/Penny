# D13 — Market Intelligence Spec (מודל A)

> **סטטוס:** מפרט מחקר/מוצר. **מודל:** A — מחקר והחלטה + תיק נייר. **אין ביצוע פקודות, אין ברוקר, אין שורט בפועל.**
>
> **בעלים:** Product + Data + Legal. **שער:** G3A. **תלוי:** REG-MARKET-DATA, REG-INV-ADVICE, REG-BROKER, REG-SHORT, REG-AI-FIN.

## 1. מטרה

לתת למשק בית סקרן מרחב מחקר מקומי: מה קורה בשוק, למה נייר זז, מה הסיכון, ומה היה קורה בתיק נייר — עם מקור, זמן ורמת ודאות לכל מספר. אין המלצה אישית ואין ביצוע.

## 2. עקרונות

1. **צפייה בלבד.** אין route שמבצע פקודה; אין שמירת credentials של ברוקר.
2. **Provenance.** לכל ציטוט: ספק, timestamp, מטבע, דיליי, confidence.
3. **ייחוס, לא סיבתיות מומצאת.** "למה זה זז" מציג ראיות ומסומן כהשערה.
4. **סימולציה מסומנת.** תיק נייר תמיד מסומן "וירטואלי".
5. **ללא FOMO.** אין leaderboards, אין push "קנה", אין התראות מומנטום.
6. **AI מסביר, לא ממליץ.** סיכום, השוואה ו-red-team; אין תחזית מחיר.

## 3. כיסוי

| סוג | בתוך ההיקף | מחוץ להיקף |
|---|---|---|
| שווקים | TASE, US large/mid caps, ETFs גלובליים | penny stocks, microcaps |
| מוצרים | מניות, ETF, מדדים, מט"ח | אופציות למסחר, חוזים, קריפטו-דרייביטיבים |
| נתונים | ציטוטים בדיליי, פונדמנטלס, דוחות, חדשות | real-time ללא רישיון |
| פעולות | תיק נייר, התראות, דוחות | ביצוע, margin, שורט בפועל |
| AI | סיכום, השוואה, red-team | תחזית, המלצה אישית, פקודות |

## 4. מקורות נתונים

| מקור | סוג | שימוש | רישיון/סיכון | סטטוס |
|---|---|---|---|---|
| TASE Data Services | רשמי | ציטוטים, מדדים, נתוני ת"א | ברישיון; API/קבצים | מועדף לישראל |
| TASE Maya | רשמי | דוחות, אירועים, הנפקות | תנאי שימוש | מחקר |
| SEC EDGAR | רשמי | דוחות 10-K/10-Q/8-K | חינם | פונדמנטלס US |
| Yahoo Finance | ציבורי | אב-טיפוס | לא ברור למסחרי | לא ל-10/10 |
| OpenBB | OSS אגרגציה | מחקר, providers | OSS | benchmark |
| FinanceDatabase / FinanceToolkit | OSS reference | קטלוג, ratios, risk | OSS | לא מחיר |
| Polygon/IEX/Finnhub/FMP/Twelve/EODHD | paid | real-time/delayed | חוזי ספק | רק אם ייפתח B |
| Globes/Calcalist/TheMarker | עיתונות | חדשות, הקשר | זכויות יוצרים | סיכום/קישור |

**כלל:** מקור לא מורשה — לא נכנס למוצר. לפני בחירה: כיסוי, עדכניות, עלות, רישוי ו-redistribution.

## 5. מודל נתונים

```ts
interface Quote {
  symbol: string;
  exchange: "TASE" | "NYSE" | "NASDAQ" | "OTHER";
  price: number;
  currency: string;
  asOf: string;            // ISO timestamp
  delayMinutes: number;
  sourceId: string;
  confidence: number;
}

interface SecurityProfile {
  symbol: string;
  name: string;
  sector: string | null;
  marketCap: number | null;
  currency: string;
  fundamentalsAsOf: string | null;
  sourceIds: string[];
}

interface MarketEvent {
  id: string;
  symbol: string;
  kind: "earnings" | "ipo" | "lockup" | "offering" | "dividend" | "split" | "mna" | "news";
  date: string;
  title: string;
  sourceId: string;
  url: string;
  confidence: number;
}

interface Attribution {
  symbol: string;
  window: "1d" | "1w" | "1m" | "3m";
  drivers: { kind: "earnings" | "guidance" | "sector" | "macro" | "fx" | "flows" | "news"; weight: number; evidence: string }[];
  caveat: "hypothesis";
}
```

## 6. יכולות

### 6.1 ציטוטים וגרפים

- ציטוט אחרון, שינוי יומי/שבועי/חודשי, נפח.
- גרף נרות/קו, טווחים, השוואה למדד.
- מקור, timestamp, מטבע, דיליי.
- אין "real-time" ללא רישיון מפורש.

### 6.2 סקרינר

- שווי, סקטור, מדינה, צמיחה, רווחיות, תמחור, דיבידנד, נמונטום, נזילות.
- תוצאה עם מקור וזמן; אין "ציון קנייה".
- שמירת מסננים; ייצוא.

### 6.3 פונדמנטלס

- דוחות, ratios, תזרים, חוב, הנהלה, בעלי עניין.
- מקור: SEC EDGAR/TASE/דוחות; timestamp.
- חישוב מחדש מוצג בנוסחה.

### 6.4 "מי עלה/ירד"

- Movers יומי/שבועי/רבעוני.
- ייחוס: earnings, guidance, sector, macro, FX, flows, news.
- כל driver עם מקור ו-weight; מסומן `hypothesis`.
- אין "הסבר יחיד" כשהראיות חלקיות.

### 6.5 "מניות חדשות"

- IPO/הנפקה, lockup, float, שווי, הכנסות, הפסד, דילול, קטליזטורים, סיכון.
- אין "המלצת השתתפות".

### 6.6 סיכון שורט (סימולציה)

- short interest, borrow fee, utilization, days-to-cover, squeeze risk, נזילות.
- מסומן "סימולציה"; הסבר הפסד בלתי מוגבל תאורטית.
- אין זמינות שאילה בפועל, אין ביצוע.

### 6.7 אופציות (חינוך בלבד)

- chain, Greeks, IV, open interest, unusual activity — לקריאה והסבר.
- אין מסחר, אין אסטרטגיות ביצוע.

### 6.8 תיק נייר

- פקודות מדומות: market, limit, stop, stop-limit.
- Ledger: cash, positions, lots, realized/unrealized P&L, fees, FX, dividends, splits.
- מילוי: last/bid-ask, slippage, partial fill, rejection, latency assumption.
- בקרות: position limits, concentration, leverage caps, short exposure caps, kill switch.
- דוחות: performance, benchmark, attribution, drawdown, VaR, stress.
- Audit: כל פקודה, הנחה ומקור; ניתן לשחזור.
- אין חיבור לברוקר, אין credentials, אין order routing.

### 6.9 התראות

- price, volume, news, earnings, short squeeze, risk limits.
- opt-in per alert; quiet hours; אין FOMO push.
- כל התראה מקושרת למקור.

### 6.10 AI

- סיכום דוח/חדשות עם ציטוט.
- השוואת peers.
- red-team לתזה: מה מפריך, מה חסר, מה הסיכון.
- אין תחזית מחיר, אין המלצה אישית, אין פקודה.

## 7. רגולציה

| דגל | דרישה | השלכה |
|---|---|---|
| REG-INV-ADVICE | אין ייעוץ/שיווק השקעות מותאם | אין "מומלץ"; רק מידע, השוואה, תרחיש |
| REG-BROKER | ביצוע מחייב ברוקר/KYC/AML | אין ביצוע; אין order routing |
| REG-SHORT | שורט מוגבל | סימולציה בלבד; הסבר סיכון |
| REG-MARKET-DATA | רישיון נתונים, דיליי, redistribution | licensed data; Yahoo prototype only |
| REG-AI-FIN | שקיפות, מקורות, אי-הסתמכות | evidence-first; human control |
| REG-CONTENT | זכויות יוצרים | סיכום/קישור/ציטוט קצר |

## 8. Acceptance criteria

- [ ] אפשר להפעיל/לכבות מצב מחקר; אזהרת סיכון מוצגת.
- [ ] לכל ציטוט: מקור, timestamp, מטבע, דיליי, confidence.
- [ ] "למה זה זז" מציג drivers עם מקור ומסומן `hypothesis`.
- [ ] ניתוח שורט מציג borrow/fee/utilization/days-to-cover/squeeze ומסומן "סימולציה".
- [ ] תיק נייר ניתן לייצוא/מחיקה; ledger ניתן לשחזור.
- [ ] אין route שמבצע פקודה; אין שמירת credentials של ברוקר.
- [ ] AI לא מחזיר תחזית מחיר/המלצה; verifier חוסם.
- [ ] נגישות RTL ומקלדת.

## 9. Non-goals

- ברוקר, ציות KYC/AML, best execution.
- שורט בפועל, margin, אופציות למסחר.
- penny stocks, leveraged/inverse, binary options, forex, crypto derivatives.
- day trading, leaderboards, FOMO.

## 10. שאלות פתוחות

1. איזה ספק TASE/דיליי נבחר ומה העלות?
2. האם להציג ציטוטי US בדיליי 15 דקות או EOD?
3. מהו סט הסקרינר המינימלי ל-MVP?
4. האם תיק נייר כולל אופציות לחינוך?
5. מי הבעלים של attribution — Data או Content?
