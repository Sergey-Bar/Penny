# D23 — Personal Insight Engine spec (ללא AI)

> **סטטוס:** מפרט טיוטה ל-G3H. **בעלים:** Product + UX + Data. **תלוי:** R-01, R-02, R-04, R-09, R-10.

## 1. מטרה

להחליף אוסף מנועים מנותקים (`suggestions`, `pip-coach`, `next-step`, `briefing`) במנוע אחד שמפיק **מעט תובנות רלוונטיות, מבוססות ראיה, ניתנות לביצוע ומדידות** — בלי AI ובלי עידוד יתר.

**הבטחת ליבה:** "תמונה מלאה, תובנה אישית, בלי רעש."

## 2. עקרונות

1. **מעט ומדויק** — עד 3 תובנות ביום, עד 10 בשבוע.
2. **ראיה לפני משפט** — לכל תובנה מקור, as-of, נוסחה ו-confidence.
3. **הסבר מלא** — "למה זה מופיע", "מה הנתון", "מה יקרה אם לא", "מה ישנה", "מה הוודאות".
4. **שליטה** — done/dismissed/snoozed/not relevant; אין ענישה ואין streak.
5. **ללא שיימינג** — אין "בזבזת", אין FOMO, אין leaderboards.
6. **דטרמיניסטי** — אותו קלט ואותם כללים = אותה תובנה.
7. **מדיד** — impact צפוי מול outcome בפועל.

## 3. Pipeline

```text
Signals → Candidates → Dedupe → Rank → Explain → Act → Feedback → Outcome
```

| שלב | קלט | פלט | כללים |
|---|---|---|---|
| Signals | תנועות, יתרות, התחייבויות, פנסיה, ביטוח, יעדים, מסמכים | אירועים/מדדים | מקור, as-of, confidence |
| Candidates | Signals + פרופיל | `InsightCandidate[]` | כל מועמד חייב לעבור סף איכות |
| Dedupe | Candidates | ייחודי לפי `dedupeKey` | אותו דבר לא מוצג פעמיים |
| Rank | Candidates | `Insight[]` | נוסחה + caps + גיוון |
| Explain | Insight | טקסט + evidence | ללא LLM |
| Act | Insight | action/CTA | קישור פנימי או צ'קליסט |
| Feedback | תגובת משתמש | משקלים | עדכון עדין |
| Outcome | מדידה | למידה | impact צפוי מול בפועל |

## 4. סכימות

### 4.1 `Insight`

```ts
type InsightStatus =
  | "new"
  | "seen"
  | "planned"
  | "done"
  | "dismissed"
  | "snoozed"
  | "expired";

type ImpactKind = "save" | "avoid_cost" | "risk" | "growth" | "admin";

interface Insight {
  id: string;                 // INS-<DOMAIN>-<NNN>
  domain: DomainL1;           // A-Q
  title: string;              // קצר, ניטרלי
  why: string;                // למה זה מופיע
  evidence: EvidenceRef[];    // ≥1, לרוב ≥2
  impactIls: number | null;   // אפקט כספי שנתי מוערך
  impactKind: ImpactKind;
  urgency: 1 | 2 | 3 | 4 | 5;
  confidence: number;         // 0-1
  effortClass: "S" | "M" | "L";
  prerequisites: string[];    // נתונים/פעולות נדרשים
  action: InsightAction;
  alternatives: InsightAction[];
  tradeoffs: string[];
  expiresAt: string | null;   // ISO
  audience: string[];         // segments
  status: InsightStatus;
  snoozedUntil: string | null;
  outcome: InsightOutcome | null;
  qualityScore: 1 | 2 | 3 | 4 | 5;
  dedupeKey: string;
  createdAt: string;
  updatedAt: string;
}
```

### 4.2 `EvidenceRef`

```ts
interface EvidenceRef {
  kind: "transaction" | "account" | "asset" | "policy" | "goal" | "document" | "knowledge" | "calculator";
  id: string;
  asOf: string;
  label: string;
  href: string;
  quote?: string;       // קצר
  formula?: string;     // לחישוב
  confidence: number;
}
```

### 4.3 `InsightAction`

```ts
interface InsightAction {
  label: string;
  href: string;
  kind: "review" | "compare" | "calculate" | "checklist" | "export" | "dismiss";
  requiresConfirmation: boolean; // פעולה כספית/מחיקה
}
```

### 4.4 `InsightOutcome`

```ts
interface InsightOutcome {
  expectedIls: number | null;
  actualIls: number | null;
  measuredAt: string | null;
  status: "pending" | "measured" | "unmeasurable";
  note?: string;
}
```

### 4.5 `InsightCandidate`

```ts
interface InsightCandidate {
  domain: DomainL1;
  dedupeKey: string;
  title: string;
  why: string;
  evidence: EvidenceRef[];
  impactIls: number | null;
  impactKind: ImpactKind;
  urgency: number;
  confidence: number;
  effortClass: "S" | "M" | "L";
  prerequisites: string[];
  action: InsightAction;
  alternatives: InsightAction[];
  tradeoffs: string[];
  expiresAt: string | null;
  audience: string[];
  qualityScore: number;
}
```

## 5. דירוג

```text
Score = Impact × Urgency × Confidence × Relevance × Freshness / EffortClass
```

| רכיב | טווח | מקור |
|---|---|---|
| Impact | 1-5 | `impactIls` מנורמל; `risk`/`growth` לפי חומרה |
| Urgency | 1-5 | דדליין, חידוש, חוסר נזילות, חוב יקר |
| Confidence | 0.2-1 | איכות מקור + כיסוי נתונים |
| Relevance | 0-1 | פרופיל, שלב חיים, העדפות, התנגדויות |
| Freshness | 0.5-1 | גיל הנתון; ירידה אחרי 30/90 יום |
| EffortClass | 1/2/3 | S/M/L — סולם קטן, לא אומדן שעות |

### 5.1 Cap

- מקסימום 3 תובנות ביום, 10 בשבוע.
- גיוון דומיינים: לא יותר מ-2 מאותו L1 ביום.
- מקסימום 1 "כספית", 1 "סיכון", 1 "צמיחה" ביום.
- תובנה שנדחתה לא חוזרת אלא אם הנתון השתנה מהותית או עבר `snoozedUntil`.
- תובנה שפגה (`expiresAt`) לא מוצגת.

### 5.2 סף איכות

תובנה לא מוצגת אם `qualityScore < 3` או:

- אין `evidence` בכלל.
- `confidence < 0.4` לטענה כספית.
- `impactIls` חסר כאשר `impactKind = save/avoid_cost`.
- הכפילות קיימת ב-`dedupeKey`.
- המשתמש סימן "not relevant" לאותו דפוס פעמים רבות.

## 6. מחזור חיים

```text
new → seen → planned → done
  ↘ dismissed
  ↘ snoozed → new
  ↘ expired
```

| מעבר | טריגר | לוג |
|---|---|---|
| new → seen | נפתח/נצפה | timestamp |
| new → planned | "אני מתכנן" | תאריך יעד |
| planned → done | "בוצע" | outcome |
| new/seen → dismissed | "לא רלוונטי" | סיבה אופציונלית |
| new/seen → snoozed | "אחר כך" | `snoozedUntil` |
| כל → expired | `expiresAt` | סיבה |

**אין מחיקה שקטה:** תובנה שנעלמה מופיעה ב"היסטוריה" עם סיבה.

## 7. הסבר

לכל תובנה, טקסט קצר וקבוע:

1. **למה זה מופיע:** "זיהינו חיוב חוזר שלא הופיע בחודשיים הקודמים."
2. **מה הנתון:** "₪89 בחודש, 12 חודשים = ₪1,068."
3. **מה יקרה אם לא:** "החיוב ימשיך; אין כיסוי."
4. **מה ישנה את המסקנה:** "אם השירות בשימוש — סמן כרלוונטי."
5. **מה הוודאות:** "גבוהה: 3 חיובים תואמים; מקור: תנועות."

## 8. דטרמיניזם ללא AI

| סיגנל | שיטה | דוגמה |
|---|---|---|
| חיוב חוזר | מחזוריות + merchant memory | מנוי שלא בוטל |
| חריגה | median/MAD, seasonal, payday | הוצאת קטגוריה חריגה |
| עמלה | השוואה למסלול/benchmark | דמי ניהול מעל חציון |
| כפילות ביטוח | overlap rules | שני כיסויי אובדן כושר |
| חוסן | חודשי מחיה | קרן חירום < 3 חודשים |
| יעד | פער ותאריך | יעד לא בקצב |
| זכויות | rules + מקור | נקודות זיכוי אפשריות |
| חוב | snowball/avalanche | כרטיס בריבית גבוהה |
| נזילות | תזרים חזוי | יתרה שלילית לפני משכורת |

**כלל:** כל חישוב משתמש בפונקציה קיימת או בפונקציה חדשה עם בדיקות; אין "ניחוש" בתוך LLM.

## 9. Feedback ולמידה

| Feedback | השפעה |
|---|---|
| `done` | מגדיל משקל דומיין דומה; שומר outcome |
| `dismissed` | מקטין משקל דפוס; לא מעניש |
| `snoozed` | מחזיר בתאריך; לא משנה משקל |
| `not relevant` | מקטין relevance של דפוס/קהל |
| `useful` | מגדיל quality score פנימי |

- למידה מוגבלת ל-±20% מהמשקל ההתחלתי; אין "מסנן בועה".
- אין streak, badge, נקודות או דירוג חברתי.
- משתמש יכול לאפס למידה.

## 10. Outcome

- `impactIls` צפוי נשמר לפני פעולה.
- אחרי 30/90 יום, המערכת מחפשת תנועה/שינוי תואם.
- אם אין מדידה — `unmeasurable`, לא "הצלחה".
- הדוח מציג: תובנות שהוצגו, בוצעו, נדחו, impact מצטבר, שיעור מדיד.

## 11. UI

| מסך | דרישה |
|---|---|
| כרטיס יומי | עד 3 תובנות; כל אחת עם כפתור evidence |
| מרכז תובנות | סינון לפי דומיין/סטטוס; היסטוריה |
| פירוט | 5 משפטי הסבר + evidence + alternatives + tradeoffs |
| התראות | opt-in per alert; quiet hours |
| נגישות | RTL, מקלדת, קורא מסך, ניגודיות |

## 12. API (מושגי)

```text
GET  /api/insights?status=&domain=&limit=
POST /api/insights/:id/feedback   { action, reason?, snoozedUntil? }
POST /api/insights/:id/plan       { targetDate? }
POST /api/insights/:id/done       { outcome? }
GET  /api/insights/:id/evidence
```

- כל route קורא דרך `workspaceId` ומחזיר 404 אם אין הרשאה.
- feedback ו-done הם idempotent.
- אין route שמבצע פעולה כספית.

## 13. Acceptance criteria

- [ ] כל תובנה כוללת ≥1 evidence עם `asOf` ו-confidence.
- [ ] תובנה ללא מקור לא מוצגת (verifier).
- [ ] cap 3/day ו-10/week נאכף.
- [ ] dedupe מונע חזרה על אותה תובנה.
- [ ] dismiss → לא חוזר אלא אם הנתון השתנה.
- [ ] snooze → חוזר בתאריך.
- [ ] done → outcome נשמר.
- [ ] כל תובנה ניתנת להסבר ב-5 משפטים.
- [ ] אין תובנה שמשתמשת בשפה שיפוטית.
- [ ] מסך היסטוריה מציג סיבת היעלמות.
- [ ] נגישות ומקלדת עוברות.

## 14. שאלות פתוחות

1. האם `impactIls` מחייב מספר, או גם טווח?
2. מהו סף `confidence` לתובנות סיכון?
3. האם מותרים 4 תובנות ביום בסטייה נדירה?
4. איך מודדים outcome של "מניעת נזק"?
5. האם feedback משפיע מיידית או בגלישה הבאה?
6. מי הבעלים של quality rubric — Product או Data?
