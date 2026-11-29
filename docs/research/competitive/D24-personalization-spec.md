# D24 — Personalization & behavior spec

> **סטטוס:** מפרט טיוטה ל-G3H. **בעלים:** Product + UX + Data + Legal. **תלוי:** R-01, R-02, R-09, R-10.

## 1. מטרה

להתאים את Penny למשק הבית בלי לפלוש, בלי לשפוט ובלי לייצר בועת מידע. הפרסונליזציה משמשת **להפחתת רעש והתאמת הסבר**, לא להגדלת engagement.

## 2. עקרונות

1. **מפורש לפני מוסק.** העדפה נשמרת רק באישור משתמש; אין ניחוש שלב חיים.
2. **מינימום נתונים.** כל שדה פרופיל מוצדק ביכולת שהוא משפר.
3. **שליטה.** צפייה, עריכה, איפוס ומחיקה של כל פרופיל ולמידה.
4. **גיוון.** אין מנהרת תוכן; לפחות 3 דומיינים בשבוע.
5. **כבוד.** אין שיימינג, FOMO, streak, leaderboards או השוואה משפילה.
6. **נגישות ושפה.** עברית/אנגלית, RTL, קורא מסך, מצב רגוע.
7. **הסבר.** "למה אני רואה את זה" זמין בכל תובנה.

## 3. `PersonalizationProfile`

```ts
interface PersonalizationProfile {
  householdId: string;
  members: HouseholdMember[];
  goals: GoalPreference[];
  values: ValuePreference[];       // ביטחון, עצמאות, צמיחה, פשטות
  priorities: DomainL1[];          // סדר עדיפויות
  riskLiteracy: "beginner" | "intermediate" | "advanced";
  constraints: Constraint[];       // תקציב, זמן, נזילות, איסורים
  lifeStage: LifeStage | null;     // רק באישור
  householdRoles: HouseholdRole[];
  channels: ChannelPreference[];
  quietHours: QuietHours;
  detailLevel: "calm" | "standard" | "deep";
  language: "he" | "en";
  accessibility: AccessibilityPreference;
  hillOptIn: boolean;              // ברירת מחדל false
  updatedAt: string;
}
```

### 3.1 `HouseholdMember`

```ts
interface HouseholdMember {
  id: string;
  role: "owner" | "member" | "viewer" | "advisor";
  displayName: string;
  detailLevel?: "calm" | "standard" | "deep";
  accessibility?: AccessibilityPreference;
}
```

### 3.2 `GoalPreference`

```ts
interface GoalPreference {
  id: string;
  label: string;
  targetIls: number | null;
  targetDate: string | null;       // ISO
  why: string | null;              // אופציונלי, בשפה של המשתמש
  priority: 1 | 2 | 3;
  shared: boolean;
}
```

### 3.3 `Constraint`

```ts
type Constraint =
  | { kind: "no_debt"; note?: string }
  | { kind: "min_cash"; months: number }
  | { kind: "no_product"; product: string }
  | { kind: "time"; minutesPerWeek: number }
  | { kind: "other"; note: string };
```

### 3.4 `ChannelPreference`

```ts
interface ChannelPreference {
  channel: "in_app" | "email" | "telegram" | "push";
  enabled: boolean;
  categories: ("money" | "risk" | "growth" | "admin")[];
  frequency: "daily" | "weekly" | "monthly" | "never";
}
```

### 3.5 `QuietHours`

```ts
interface QuietHours {
  enabled: boolean;
  start: string;   // "22:00"
  end: string;     // "07:00"
  timezone: string;
  weekend: boolean;
}
```

## 4. איסוף העדפות

| מקור | דוגמה | אישור | הערה |
|---|---|---|---|
| שאלון onboarding | "מה חשוב לך?" | מפורש | אפשר לדלג |
| הגדרות | עדיפויות, מצב רגוע | מפורש | editable |
| feedback על תובנה | done/dismissed/not relevant | implicit | לא משנה זהות |
| התנהגות | מה נפתח/בוצע | implicit | רק אם הופעל |
| שלב חיים | "אני לקראת פרישה" | מפורש | אין ניחוש |
| משק בית | תפקידים והרשאות | מפורש | owner מאשר |

**אסור:** הסקת שלב חיים מנתוני תנועות בלי אישור; הסקת מצב בריאותי; הסקת דת/לאום; שימוש במיקום.

## 5. למידה מהתנהגות

### 5.1 אותות מותרים

- פתיחת תובנה (seen).
- ביצוע פעולה (done).
- דחייה (dismissed) וסיבה.
- snooze.
- שינוי העדפה מפורש.
- שימוש במחשבון/השוואה.

### 5.2 כללים

- משקל דומיין עולה/יורד ב-±20% לכל היותר.
- אין למידה על תוכן רגיש (בריאות, פוליטיקה, דת).
- אין שימוש באותות כדי לדחוף מוצר או שותף.
- משתמש יכול לאפס למידה; האיפוס מיידי.
- למידה נשמרת מקומית; אין שליחה לספק.

### 5.3 אנטי-דפוסים

- "אנחנו יודעים מה טוב בשבילך."
- "עוד 3 ימים תאבד את הרצף!"
- "אנשים כמוך משקיעים ב..."
- "השוואה לבדידות/לעמיתים" ללא opt-in.
- התראה בשעות שקט.

## 6. שלב חיים

| שלב | שימוש | הגבלה |
|---|---|---|
| סטודנט/משוחרר | תוכן, תקציב, חובות | לא להניח הכנסה |
| קריירה מוקדמת | פנסיה, ביטוח, תזרים | לא להניח משפחה |
| משפחות צעירות | משכנתא, חינוך, ביטוח | לא להניח מספר ילדים |
| עצמאים | מע"מ, רזרבה, דוחות | לא להניח מחזור |
| לקראת פרישה | קצבה/היוון, מסלולים | לא להניח תוחלת חיים |
| גמלאים | נזילות, בריאות, זכויות | לא להניח מצב בריאותי |

**כלל:** שלב חיים משפיע על תוכן, סדר תובנות וברירות מחדל — לא על מספרים.

## 7. Digest והתראות

### 7.1 ברירות מחדל

- ערוץ: in-app בלבד.
- תדירות: יומי, 07:30 מקומי.
- שעות שקט: 22:00-07:00, כולל סופ"ש.
- קטגוריות: money + risk; growth opt-in.
- מקסימום 3 פריטים ב-digest.

### 7.2 כללים

- כל התראה מקושרת לתובנה עם evidence.
- אין התראה על "אתה לא עומד ביעד" ללא פעולה אפשרית.
- אין התראה כפולה על אותו דבר.
- אין התראה על שינוי שוק יומי (אלא אם opt-in מפורש).
- quiet hours נאכפים גם ב-Telegram.
- "עצור הכל" זמין בכל התראה.

## 8. Hill — אימוץ אתי

"Think and Grow Rich" הוא מסגרת מוטיבציה, לא תורת השקעות. נאמץ **עקרונות התנהגותיים** בלבד, באישור מפורש (`hillOptIn`), עם הסתייגות שאין הבטחת עושר ואין ייעוץ.

| עקרון | תרגום | סייג |
|---|---|---|
| Desire | יעד ספציפי + "למה" + תאריך | לא הבטחת תשואה |
| Faith | ביטחון מבוסס ראיות וצעדים קטנים | לא "חשיבה חיובית" במקום נתונים |
| Auto-suggestion | תזכורת יומית אופציונלית | לא מניפולציה |
| Specialized knowledge | מסלול למידה לפי פער | לא תחליף לייעוץ |
| Imagination | תרחישים ו-what-if | לא תחזית |
| Organized planning | Next Best Action + אבני דרך | לא "תוכנית קסם" |
| Decision | יומן החלטות וחלופות | לא דחיפות מלאכותית |
| Persistence | מעקב עדין | לא streaks/שיימינג |
| Mastermind | משק בית/accountability | לא לחץ חברתי |
| Subconscious | סקירה שבועית/חודשית | לא טיפול נפשי |
| The brain | דיאטת תוכן איכותית | לא ספאם |
| Sixth sense | "גוט צ'ק" מתועד ומסומן כאינטואיציה | לא תחליף לניתוח |
| Transmutation | לא מאמצים | אין בסיס מדעי/אתי |

## 9. Guardrails

- אין הבטחת תשואה, עושר או "מסלול בטוח".
- אין ייעוץ השקעות/פנסיה/ביטוח/מס ללא רישוי.
- אין שיימינג, FOMO, leaderboards או gamification של הפסד.
- אין שימוש ב"יקום", "תדר", "משיכה" או טרנסמוטציה.
- פרטיות, נגישות, תרבות ושפה לפני מנועי צמיחה.
- כל תובנה חייבת מקור, confidence ו"מה ישנה את זה".

## 10. Acceptance criteria

- [ ] פרופיל ניתן לצפייה, עריכה, איפוס ומחיקה.
- [ ] כל שדה פרופיל מוסבר.
- [ ] שלב חיים לא מוסק ללא אישור.
- [ ] quiet hours נאכפים ב-in-app וב-Telegram.
- [ ] digest מוגבל ל-3 פריטים.
- [ ] כל התראה כוללת קישור ל-evidence.
- [ ] "עצור הכל" עובד.
- [ ] אין שיימינג/streak/FOMO.
- [ ] Hill כבוי כברירת מחדל; הדלקה מפורשת.
- [ ] למידה ניתנת לאיפוס מיידי.
- [ ] נגישות RTL ומקלדת עוברות.

## 11. שאלות פתוחות

1. האם digest יומי או שבועי כברירת מחדל?
2. האם Telegram הוא ערוץ ראשי או משני?
3. מהו המקסימום תובנות ב-digest — 3 או 5?
4. האם מותר "עדיין לא ענית" כתזכורת? (מוצע: לא)
5. איך מציגים "not relevant" בלי ענישה?
6. מי הבעלים של תוכן Hill — Content או Product?
