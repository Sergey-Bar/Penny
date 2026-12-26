// Deep documentation, part 2: planning, and net worth and the future.
export const PAGES = [
  {
    slug: "budgets",
    section: "planning",
    order: 11,
    level: "start",
    related: ["forecast-and-insights", "transactions", "how-numbers-are-calculated"],
    features: ["budgets", "forecasts", "transactions"],
    guides: ["monthly-family-budget", "plan-ahead-forecast"],
    he: {
      title: "תקציב",
      desc: "תקציב חודשי, קצב, מבט 50/30/20, מעטפות, פירוט קטגוריה, תקופות ובנייה מהממוצע.",
      h1: "תקציב: יעד, קצב ומעטפות.",
      lead: "תקציב ב-Penny אינו טבלה סטטית: הוא מחובר לתנועות, לקצב החודש ולחיובים החוזרים. עמוד זה מסביר איך קובעים תקציב, איך נקרא הקצב, ומה קורה כשהתקופה משתנה.",
      sections: [
        {
          h: "תקציב ותקופה",
          p: "תקציב הוא יעד הוצאה לתקופה. תקופת התקציב יכולה להיות חודש קלנדרי או חודש שמתחיל ביום אחר (למשל ב-10 לחודש, יום המשכורת). שינוי יום ההתחלה משנה את מספר הימים בתקופה ולכן גם את הקצב וההשוואה.",
        },
        {
          h: "קצב",
          p: "הקצב מראה אם ההוצאה עד היום עומדת בקצב שמוביל לתקציב בסוף התקופה. הוא מחושב כיחס בין היום בתקופה לאורכה, וההוצאה הצפויה היא ההוצאה חלקי הקצב. חריגה צפויה מסומנת כשההוצאה הצפויה עוברת את התקציב ביותר מ-10%.",
          callout: {
            kind: "note",
            text: "נוסחה: pace = day / daysInPeriod; projected = spent / pace. דוגמה: ביום 15 מתוך 30 הוצאתם 1,200 ₪ מתוך 2,000 ₪. projected = 2,400 ₪, כלומר 120% מהתקציב — צפויה חריגה.",
          },
        },
        {
          h: "50/30/20 ומעטפות",
          p: "מבט 50/30/20 מחלק את ההכנסה לצרכים (50%), רצונות (30%) וחיסכון (20%). מעטפות מראות כמה מההכנסה כבר ״יש לה תפקיד״: הוצאות מתוכננות, תשלומים וחיובים חוזרים. שני המבטים משתמשים באותן תנועות, ולכן אינם סותרים.",
          example: {
            title: "מעטפה שלא נסגרת",
            p: "הכנסה 15,000 ₪. צרכים 7,500 ₪, רצונות 4,500 ₪, חיסכון 3,000 ₪. אם ההוצאות המתוכננות והחיובים החוזרים כבר תופסים 8,200 ₪ בצרכים, המעטפה חורגת ב-700 ₪ לפני שהוצאה חדשה נרשמה.",
          },
        },
        {
          h: "פירוט קטגוריה ובנייה מהממוצע",
          p: "לכל קטגוריה אפשר לראות את ההוצאה בפועל, את התקציב ואת היתרה. ״בנייה מהממוצע״ מציעה תקציב לפי הממוצע של החודשים האחרונים, כדי לא להתחיל מאפס. אפשר לתקן את ההצעה ידנית.",
        },
        {
          h: "מקרי קצה",
          p: "תנועה מוחרגת אינה נכנסת לתקציב. תנועה מפוצלת נכנסת לחלקים לפי קטגוריות. תשלום בכרטיס נספר כחיוב בכרטיס ולא כהוצאה כפולה בעו״ש. חודש חסר נתונים מציג תקציב ללא השוואה, ולא ממציא הוצאה.",
        },
      ],
      faq: [
        [
          "אפשר לשנות את יום תחילת החודש?",
          "כן. התקציב, התחזית והדוחות משתמשים באותה תקופה, ולכן כולם זזים יחד.",
        ],
        [
          "מה קורה כשעוברים את התקציב?",
          "מוצגת חריגה, וגם הוצאה צפויה שגבוהה מהתקציב ביותר מ-10%. אפשר להעביר תקציב בין קטגוריות באמצעות ״העברה״.",
        ],
        [
          "תקציב נבנה מהממוצע או מאפס?",
          "שתי האפשרויות. בנייה מהממוצע מציעה מספר לפי ההיסטוריה, ואפשר לתקן.",
        ],
        ["התקציב כולל חיובים חוזרים?", "כן, דרך המעטפות והתחזית; הם אינם הוצאה עד שהם נגבים."],
      ],
      sources: [
        ["קצב תקציב", "src/lib/budget-insights.ts"],
        ["הצעות תקציב", "src/lib/budget-suggest.ts"],
        ["תכונות המוצר", "docs/features.md"],
      ],
    },
    en: {
      title: "Budgets",
      desc: "Monthly budgets, pace, the 50/30/20 view, envelopes, per-category detail, periods and building from the average.",
      h1: "Budgets: a target, a pace and envelopes.",
      lead: "A budget in Penny is not a static table: it is tied to transactions, the month's pace and recurring charges. This page explains how to set a budget, how to read the pace, and what changes when the period changes.",
      sections: [
        {
          h: "Budget and period",
          p: "A budget is a spending target for a period. The budget period can be a calendar month or a month that starts on another day (the 10th, payday, for example). Changing the start day changes the number of days in the period, and so the pace and the comparison.",
        },
        {
          h: "Pace",
          p: "Pace shows whether spending so far is on track for the budget by the end of the period. It is the day of the period divided by its length, and projected spending is spending divided by pace. An expected overspend is flagged when projected spending exceeds the budget by more than 10%.",
          callout: {
            kind: "note",
            text: "Formula: pace = day / daysInPeriod; projected = spent / pace. Example: on day 15 of 30 you spent ₪1,200 of a ₪2,000 budget. Projected = ₪2,400, or 120% of the budget, so an overspend is expected.",
          },
        },
        {
          h: "50/30/20 and envelopes",
          p: "The 50/30/20 view splits income into needs (50%), wants (30%) and saving (20%). Envelopes show how much of income already has a job: planned expenses, installments and recurring charges. Both views use the same transactions, so they do not contradict each other.",
          example: {
            title: "An envelope that won't close",
            p: "Income ₪15,000. Needs ₪7,500, wants ₪4,500, saving ₪3,000. If planned expenses and recurring charges already take ₪8,200 of needs, the envelope is ₪700 over before any new expense is recorded.",
          },
        },
        {
          h: "Category detail and building from the average",
          p: "For each category you can see actual spending, the budget and what is left. 'Build from the average' suggests a budget from the last months' average, so you do not start from zero. The suggestion can be corrected by hand.",
        },
        {
          h: "Edge cases",
          p: "An excluded transaction does not enter the budget. A split transaction enters its parts by category. A card payment counts as a card charge, not as a second expense in checking. A month with missing data shows a budget with no comparison rather than inventing spending.",
        },
      ],
      faq: [
        [
          "Can I change the start of the month?",
          "Yes. The budget, forecast and reports use the same period, so they all move together.",
        ],
        [
          "What happens when I overspend?",
          "Penny shows an overspend, and also a projected spend more than 10% above the budget. You can move budget between categories with 'Move'.",
        ],
        [
          "Is a budget built from the average or from zero?",
          "Both. Building from the average suggests a number from history, and you can correct it.",
        ],
        [
          "Does the budget include recurring charges?",
          "Yes, through envelopes and the forecast; they are not an expense until they are charged.",
        ],
      ],
      sources: [
        ["Budget pace", "src/lib/budget-insights.ts"],
        ["Budget suggestions", "src/lib/budget-suggest.ts"],
        ["Product features", "docs/features.md"],
      ],
    },
  },
  {
    slug: "forecast-and-insights",
    section: "planning",
    order: 12,
    level: "mid",
    related: ["budgets", "how-numbers-are-calculated", "ai-and-mcp"],
    features: ["forecasts", "budgets", "transactions"],
    guides: ["plan-ahead-forecast", "monthly-family-budget"],
    he: {
      title: "תחזית ותובנות",
      desc: "יתרה צפויה לכל חשבון ולטווח, חיובים חוזרים ומנויים, הוצאות מתוכננות, תשלומים, חריגות ו״למה ההוצאות השתנו״.",
      h1: "תחזית ותובנות: מה צפוי, ומה חריג.",
      lead: "תחזית אינה ניחוש. היא מחברת את היתרה היום עם מה שידוע: משכורת, חיובי כרטיסים, חיובים חוזרים והוצאות מתוכננות. התובנות מסבירות מה השתנה ולמה.",
      sections: [
        {
          h: "יתרה צפויה לכל חשבון",
          p: "לכל חשבון בנק מוצגת יתרה צפויה ל-90 יום, כולל נקודה יומית, הנקודה הנמוכה והיום הראשון שבו היתרה שלילית. לכל כרטיס אשראי שמחובר לחשבון משלם מוצג כרטיס נפרד עם החיוב הצפוי.",
          example: {
            title: "לפני ואחרי המשכורת",
            p: "יתרה 3,000 ₪ היום, משכורת 11,000 ₪ בעוד 6 ימים, חיוב כרטיס 4,200 ₪ בעוד 12 ימים. הנקודה הנמוכה היא 3,000 ₪ היום; אחרי המשכורת 14,000 ₪, ואחרי הכרטיס 9,800 ₪. התחזית אינה שלילית, ולכן אין התראת מינוס.",
          },
        },
        {
          h: "חיובים חוזרים ומנויים",
          p: "Penny מזהה חיוב חוזר לפי בית עסק, סכום וקצב (שבועי, חודשי או שנתי). היא מציגה את החיוב הבא, ואם המחיר עלה — את גובה השינוי. מנוי שלא זוהה אפשר להוסיף ידנית.",
          callout: {
            kind: "note",
            text: "חיוב חוזר מזוהה מהתנועות הקודמות; הוא אינו הוראה קבע בבנק. ביטול מנוי מתבצע אצל בית העסק, לא ב-Penny.",
          },
        },
        {
          h: "הוצאות מתוכננות ותשלומים",
          p: "הוצאה מתוכננת (טיול, מכשיר, תיקון) נרשמת פעם אחת, נכנסת לתחזית, ומזוהה לבד כשהחיוב האמיתי מגיע. יתרת תשלומים מוצגת בתובנות ובתחזית, כדי שלא תופיע כהוצאה חד-פעמית גדולה.",
        },
        {
          h: "למה ההוצאות השתנו",
          p: "ההשוואה היא מול אותם ימים בחודש הקודם או בשנה הקודמת, לפי בית עסק. Penny מפרטת שינוי מחיר, שינוי כמות, בית עסק חדש, בית עסק שנעלם והוצאה חד-פעמית. זה מסביר את ההפרש בלי לשפוט אותו.",
          table: {
            caption: "סיבת שינוי אפשרית",
            head: ["סיבה", "דוגמה"],
            rows: [
              ["מחיר", "אותו מוצר עלה ב-8%"],
              ["כמות", "קניתם פעמיים במקום פעם"],
              ["חדש", "מנוי שלא היה קודם"],
              ["נעלם", "בית עסק שסגרתם"],
              ["חד-פעמי", "תיקון גדול"],
            ],
          },
        },
        {
          h: "כסף פנוי עד המשכורת",
          p: "לצד התחזית מוצג מה שפנוי להוצאה עד המשכורת הבאה, לאחר חיובי הכרטיסים שצריכים להיגבות קודם. זה מספר תזרימי, לא יתרת בנק.",
        },
        {
          h: "מקרי קצה",
          p: "משכורת שלא הגיעה בתאריך הצפוי משאירה את התחזית אופטימית מדי. חיוב חוזר ששינה סכום משנה את ההמשך מהחיוב הבא. חיבור שנפל משאיר יתרה ישנה, והתחזית מסומנת ככזו. הוצאה מתוכננת שלא נגבתה נשארת פתוחה.",
        },
      ],
      faq: [
        [
          "התחזית מדויקת?",
          "היא מדויקת ככל שהקלט מדויק. היא מניחה שהמשכורת והחיובים יגיעו במועד ובסכום הצפוי.",
        ],
        [
          "מאיפה מגיעים החיובים החוזרים?",
          "מזיהוי תנועות קודמות לפי בית עסק, סכום וקצב. אפשר להוסיף או לתקן ידנית.",
        ],
        [
          "למה ההוצאות עלו?",
          "פותחים את ״למה ההוצאות השתנו״ ורואים אם זה מחיר, כמות, בית עסק חדש או הוצאה חד-פעמית.",
        ],
        [
          "אפשר לקבל התראה לפני מינוס?",
          "כן, התראות תזרים מופיעות באפליקציה ויכולות להישלח בטלגרם.",
        ],
      ],
      sources: [
        ["מנוע התחזית", "src/lib/balance-forecast.ts"],
        ["תובנות", "src/lib/budget-insights.ts"],
        ["תכונות המוצר", "docs/features.md"],
      ],
    },
    en: {
      title: "Forecast and insights",
      desc: "Expected balance per account and range, recurring charges and subscriptions, planned expenses, installments, anomalies and 'why spending changed'.",
      h1: "Forecast and insights: what is expected, and what is unusual.",
      lead: "A forecast is not a guess. It joins today's balance with what is known: salary, card bills, recurring charges and planned expenses. Insights explain what changed and why.",
      sections: [
        {
          h: "Expected balance per account",
          p: "Each bank account shows an expected balance for 90 days, including a daily point, the lowest point and the first day the balance goes negative. Each credit card attached to a paying account gets its own card with the expected bill.",
          example: {
            title: "Before and after payday",
            p: "Balance ₪3,000 today, salary ₪11,000 in 6 days, card bill ₪4,200 in 12 days. The low point is ₪3,000 today; after payday ₪14,000, and after the card ₪9,800. The forecast is not negative, so no overdraft alert.",
          },
        },
        {
          h: "Recurring charges and subscriptions",
          p: "Penny recognizes a recurring charge by merchant, amount and cadence (weekly, monthly or yearly). It shows the next charge, and if the price rose, by how much. A subscription it did not recognize can be added by hand.",
          callout: {
            kind: "note",
            text: "A recurring charge is recognized from past transactions; it is not a standing order at the bank. Cancelling a subscription happens with the merchant, not in Penny.",
          },
        },
        {
          h: "Planned expenses and installments",
          p: "A planned expense (a trip, a device, a repair) is written once, joins the forecast, and matches itself when the real charge arrives. Remaining installments appear in insights and the forecast, so they do not show up as one large one-off expense.",
        },
        {
          h: "Why spending changed",
          p: "The comparison is against the same days last month or last year, per merchant. Penny separates a price change, a volume change, a new merchant, a merchant that disappeared and a one-off expense. This explains the difference without judging it.",
          table: {
            caption: "A possible cause of a change",
            head: ["Cause", "Example"],
            rows: [
              ["Price", "The same product rose 8%"],
              ["Volume", "You bought twice instead of once"],
              ["New", "A subscription that did not exist before"],
              ["Gone", "A merchant you stopped using"],
              ["One-off", "A large repair"],
            ],
          },
        },
        {
          h: "Free cash until payday",
          p: "Next to the forecast, Penny shows what is free to spend until the next payday, after the card bills due first. It is a cash-flow number, not a bank balance.",
        },
        {
          h: "Edge cases",
          p: "A salary that does not arrive on the expected date leaves the forecast too optimistic. A recurring charge that changed amount changes the rest from the next charge. A failed connection leaves an old balance, and the forecast is marked as such. A planned expense that was not charged stays open.",
        },
      ],
      faq: [
        [
          "Is the forecast accurate?",
          "It is as accurate as its input. It assumes salary and charges arrive on the expected date and amount.",
        ],
        [
          "Where do recurring charges come from?",
          "From recognized past transactions by merchant, amount and cadence. You can add or correct them by hand.",
        ],
        [
          "Why did my spending rise?",
          "Open 'why spending changed' to see whether it was price, volume, a new merchant or a one-off.",
        ],
        [
          "Can I be warned before an overdraft?",
          "Yes. Cash-flow alerts appear in the app and can be sent by Telegram.",
        ],
      ],
      sources: [
        ["Forecast engine", "src/lib/balance-forecast.ts"],
        ["Insights", "src/lib/budget-insights.ts"],
        ["Product features", "docs/features.md"],
      ],
    },
  },
  {
    slug: "trackers-and-reviews",
    section: "planning",
    order: 13,
    level: "mid",
    related: ["budgets", "forecast-and-insights", "net-worth-and-goals"],
    features: ["budgets", "forecasts", "networth"],
    guides: ["monthly-family-budget", "plan-ahead-forecast"],
    he: {
      title: "מעקבים וסקירות",
      desc: "מעקב לתקופה, סקירה מודרכת בחמישה סבבים, סיכום חודשי ו״המסע״ של משק הבית.",
      h1: "מעקבים וסקירות: לעצור ולהסתכל.",
      lead: "תקציב עובד לאורך חודש; מעקב עובד על תקופה קצרה או נושאית, וסקירה מסדרת את התמונה. עמוד זה מסביר את הכלים שעוזרים לעצור, לבדוק ולהחליט.",
      sections: [
        {
          h: "מעקב לתקופה",
          p: "מעקב מגדיר תקופה ונושא (למשל ״אוכל בחוץ עד סוף החודש״) ומראה כמה יצא, כמה נשאר ומה הקצב. הוא אינו תקציב קבוע; הוא כלי זמני לבדיקה.",
        },
        {
          h: "סקירה מודרכת",
          p: "סקירה מודרכת מחלקת את הבדיקה לחמישה סבבים קצרים: תזרים, קטגוריות, התחייבויות, יעדים והחלטה. כל סבב מציג מספר אחד או שניים ומבקש החלטה, כדי שלא יוצפו בנתונים.",
          list: [
            "תזרים: הכנסה מול הוצאה בתקופה.",
            "קטגוריות: איפה החריגה או השינוי.",
            "התחייבויות: תשלומים והלוואות שממשיכים.",
            "יעדים: מה התקדם ומה נתקע.",
            "החלטה: פעולה אחת לשבוע הבא.",
          ],
        },
        {
          h: "סיכום חודשי",
          p: "הסיכום החודשי מציג את המספרים המרכזיים, את השינוי מול החודש הקודם ואת האירועים הגדולים. הוא נועד לחזור עליו פעם בחודש, לא כל יום.",
        },
        {
          h: "המסע",
          p: "״המסע״ מציג את הרגעים הגדולים של משק הבית לאורך זמן: יעד שהושג, הלוואה שנסגרה, שינוי בהרכב הנכסים. זה תיעוד היסטורי, לא מדד ביצועים.",
          callout: {
            kind: "tip",
            text: "סקירה קצרה פעם בחודש יעילה יותר מבדיקה יומית. בחרו יום קבוע, וסיימו בהחלטה אחת.",
          },
        },
        {
          h: "מקרי קצה",
          p: "תקופה חלקית (חודש שהתחיל באמצע) מציגה השוואה חלקית. מעקב על קטגוריה שבוטלה מפסיק להתעדכן. סיכום של חודש בלי תנועות מציג אפס, ולא ממציא נתונים.",
        },
      ],
      faq: [
        ["מעקב שונה מתקציב?", "כן. תקציב הוא יעד קבוע; מעקב הוא בדיקה זמנית של תקופה או נושא."],
        ["כמה זמן לוקחת סקירה?", "חמישה סבבים קצרים; בדרך כלל פחות מרבע שעה."],
        [
          "המסע מציג יעדים שנכשלו?",
          "הוא מציג אירועים שתועדו, כולל שינויי כיוון; הוא אינו מדד להצלחה.",
        ],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["סקירת מוצר", "docs/product-structure-2026-12.md"],
      ],
    },
    en: {
      title: "Trackers and reviews",
      desc: "A tracker for a period, a guided review in five short rounds, a monthly recap and the household's journey.",
      h1: "Trackers and reviews: stop and look.",
      lead: "A budget works across a month; a tracker works over a short or themed period, and a review organizes the picture. This page explains the tools that help you stop, check and decide.",
      sections: [
        {
          h: "A tracker for a period",
          p: "A tracker sets a period and a subject (say, 'eating out until month end') and shows what went out, what is left and the pace. It is not a fixed budget; it is a temporary check.",
        },
        {
          h: "A guided review",
          p: "A guided review splits the check into five short rounds: cash flow, categories, obligations, goals and a decision. Each round shows one or two numbers and asks for a decision, so you are not flooded with data.",
          list: [
            "Cash flow: income against spending in the period.",
            "Categories: where the overspend or change is.",
            "Obligations: installments and loans that continue.",
            "Goals: what moved and what stalled.",
            "Decision: one action for the coming week.",
          ],
        },
        {
          h: "Monthly recap",
          p: "The monthly recap shows the main numbers, the change from the previous month and the large events. It is meant to be revisited once a month, not every day.",
        },
        {
          h: "The journey",
          p: "'The journey' shows the household's big moments over time: a goal reached, a loan closed, a change in the mix of assets. It is a historical record, not a performance score.",
          callout: {
            kind: "tip",
            text: "A short monthly review is more useful than a daily check. Pick a fixed day and end with one decision.",
          },
        },
        {
          h: "Edge cases",
          p: "A partial period (a month that started mid-way) shows a partial comparison. A tracker on a deleted category stops updating. A recap of a month with no transactions shows zero rather than inventing data.",
        },
      ],
      faq: [
        [
          "How is a tracker different from a budget?",
          "A budget is a fixed target; a tracker is a temporary check of a period or subject.",
        ],
        ["How long does a review take?", "Five short rounds; usually under fifteen minutes."],
        [
          "Does the journey show failed goals?",
          "It shows recorded events, including changes of direction; it is not a success score.",
        ],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Product structure", "docs/product-structure-2026-12.md"],
      ],
    },
  },
  {
    slug: "net-worth-and-goals",
    section: "wealth",
    order: 14,
    level: "mid",
    related: ["accounts", "investments-and-markets", "how-numbers-are-calculated"],
    features: ["networth", "investments", "pension"],
    guides: ["net-worth-goals-and-fi", "backup-and-move-computers"],
    he: {
      title: "שווי נקי ויעדים",
      desc: "נכסים והתחייבויות, היסטוריה, הלוואות, ישימות יעדים, FI ומודל חיים עד גיל 90.",
      h1: "שווי נקי ויעדים: התמונה הגדולה.",
      lead: "שווי נקי עונה על ״מה שווה הבית״, ויעד עונה על ״לאן הולכים״. עמוד זה מסביר מה נכלל, איך נבנית היסטוריה, ואיך נבדקת ישימות של יעד.",
      sections: [
        {
          h: "מה נכלל בשווי הנקי",
          p: "שווי נקי = נכסים פחות התחייבויות. נכסים כוללים עו״ש, חסכונות, קרנות, פנסיה, תיק השקעות, נדל״ן ורכב. התחייבויות כוללות הלוואות, משכנתה ויתרות כרטיס. כל נכס נלקח לפי שווי בשקלים ואחוז הבעלות במשק הבית.",
          table: {
            caption: "נכלל / לא נכלל",
            head: ["נכלל", "לא נכלל"],
            rows: [
              ["יתרת עו״ש וחסכון", "חשבון מוחרג"],
              ["שווי תיק והחזקות", "נכס שלא הוזן"],
              ["שווי דירה פחות משכנתה", "מטבע זר בלי שער המרה"],
              ["פנסיה וקרן השתלמות", "תנועות עבר שלא נכללו ביתרה"],
            ],
          },
        },
        {
          h: "היסטוריה",
          p: "Penny שומרת נקודת שווי לאורך זמן ומציגה מגמה. ההיסטוריה נבנית מהשווי שנשמר בכל חישוב, ולכן שינוי בהערכת נכס מופיע כקפיצה, לא כתשואה.",
        },
        {
          h: "הלוואות",
          p: "לכל הלוואה מוצגת יתרה, ריבית והתקדמות. תשלום מתפצל לקרן ולריבית, ורק הריבית היא הוצאה. סגירת הלוואה מקטינה התחייבות ולא משנה את ההוצאה החודשית retrospectively.",
        },
        {
          h: "ישימות יעד",
          p: "יעד יכול להיות סכום (למשל 100,000 ₪) או מצב (FI). הישימות מחושבת מהסכום היום, מההפקדה החודשית ומה תשואה שנתית. אם היעד לא מושג בתוך 100 שנה, החישוב מחזיר ״לא בטווח״ ולא מספר מומצא.",
          example: {
            title: "יעד של 100,000 ₪",
            p: "יש 40,000 ₪, מפקידים 1,500 ₪ בחודש, תשואה 4% לשנה. היעד מושג בערך בעוד שלוש שנים. אם מגדילים את ההפקדה ל-2,500 ₪, הזמן מתקצר.",
          },
        },
        {
          h: "FI ומודל חיים עד 90",
          p: "מודל החיים מציג את מסלול הנכסים עד גיל 90 לפי הנחות של הכנסה, הוצאה, תשואה ואירועי חיים. מספר ה-FI הוא ההוצאה השנתית חלקי שיעור המשיכה. המודל הוא תרחיש, לא תחזית ודאית.",
          callout: {
            kind: "note",
            text: "שיעור משיכה 4% = פי 25 מההוצאה השנתית. שיעור 3% = פי 33. שינוי השיעור משנה את היעד, לא את ההוצאה.",
          },
        },
        {
          h: "מקרי קצה",
          p: "נכס שמחירו לא זמין נשאר לפי השווי הידני. משכנתה במטבע זר מומרת כשיש שער. נכס משותף נספר לפי אחוז הבעלות. שינוי אחוז בעלות משנה את השווי הנקי בלי תנועה בחשבון.",
        },
      ],
      faq: [
        ["שווי נקי כולל את הדירה?", "כן, אם הזנתם אותה כנכס ואת המשכנתה כהתחייבות."],
        ["למה השווי הנקי קפץ?", "לרוב בגלל עדכון שווי נכס או שער המרה, לא בהכרח תשואה."],
        ["ה-FI מבטיח פרישה?", "לא. זהו תרחיש לפי הנחות; המציאות תלויה בתשואה, באינפלציה ובהוצאה."],
        ["אפשר להחריג נכס מהשווי?", "כן, כמו חשבון מוחרג. הוא נשאר ברשימה אך לא בסכום."],
      ],
      sources: [
        ["חישוב FI", "src/lib/fi.ts"],
        ["היסטוריית שווי", "src/lib/net-worth-history.ts"],
        ["סכימת נתונים", "docs/schema.md"],
      ],
    },
    en: {
      title: "Net worth and goals",
      desc: "Assets and liabilities, history, loans, goal feasibility, FI and a lifetime model to age 90.",
      h1: "Net worth and goals: the big picture.",
      lead: "Net worth answers 'what is the household worth', and a goal answers 'where are we going'. This page explains what counts, how history is built, and how goal feasibility is checked.",
      sections: [
        {
          h: "What counts in net worth",
          p: "Net worth = assets minus liabilities. Assets include checking, savings, funds, pension, a portfolio, property and a car. Liabilities include loans, a mortgage and card balances. Each asset is taken at its shekel value and the household ownership share.",
          table: {
            caption: "Included / not included",
            head: ["Included", "Not included"],
            rows: [
              ["Checking and savings balances", "An excluded account"],
              ["Portfolio and holding value", "An asset never entered"],
              ["Home value minus the mortgage", "Foreign currency with no exchange rate"],
              ["Pension and study fund", "Past transactions not in a balance"],
            ],
          },
        },
        {
          h: "History",
          p: "Penny keeps a value point over time and shows the trend. History is built from the value saved on each calculation, so a change in an asset's valuation shows as a jump, not as a return.",
        },
        {
          h: "Loans",
          p: "Each loan shows its balance, interest and progress. A payment splits into principal and interest, and only the interest is an expense. Closing a loan reduces a liability without retroactively changing monthly spending.",
        },
        {
          h: "Goal feasibility",
          p: "A goal can be a sum (₪100,000, for example) or a state (FI). Feasibility is calculated from today's amount, the monthly deposit and an annual return. If the goal is not reached within 100 years, the calculation says 'out of range' rather than inventing a number.",
          example: {
            title: "A ₪100,000 goal",
            p: "You have ₪40,000, deposit ₪1,500 a month and assume a 4% annual return. The goal is reached in about three years. Raising the deposit to ₪2,500 shortens the time.",
          },
        },
        {
          h: "FI and a lifetime model to 90",
          p: "The lifetime model shows the path of assets to age 90 under assumptions of income, spending, return and life events. The FI number is annual spending divided by the withdrawal rate. The model is a scenario, not a certain forecast.",
          callout: {
            kind: "note",
            text: "A 4% withdrawal rate = 25 times annual spending. A 3% rate = 33 times. Changing the rate changes the target, not the spending.",
          },
        },
        {
          h: "Edge cases",
          p: "An asset with no available price stays at its manual value. A foreign-currency mortgage is converted when a rate exists. A shared asset counts by ownership percentage. Changing the ownership percentage changes net worth without a transaction.",
        },
      ],
      faq: [
        [
          "Does net worth include the home?",
          "Yes, if you entered it as an asset and the mortgage as a liability.",
        ],
        [
          "Why did net worth jump?",
          "Usually because of an asset revaluation or an exchange rate, not necessarily a return.",
        ],
        [
          "Does FI guarantee retirement?",
          "No. It is a scenario under assumptions; reality depends on returns, inflation and spending.",
        ],
        [
          "Can I exclude an asset from the total?",
          "Yes, like an excluded account. It stays in the list but not in the sum.",
        ],
      ],
      sources: [
        ["FI math", "src/lib/fi.ts"],
        ["Net-worth history", "src/lib/net-worth-history.ts"],
        ["Data schema", "docs/schema.md"],
      ],
    },
  },
  {
    slug: "pension",
    section: "wealth",
    order: 15,
    level: "mid",
    related: ["retirement-tools", "money-on-the-table", "insurance-and-family-document"],
    features: ["pension", "networth", "tools"],
    guides: ["import-your-pension-report", "net-worth-goals-and-fi"],
    he: {
      title: "פנסיה",
      desc: "בתי פנסיה, יתרות, דוח סוכן ב-JSON, דמי ניהול מול השוק, מסלולים, קצבה מול היוון ופיצויים.",
      h1: "פנסיה: מה יש, כמה זה עולה, ומה הצעד הבא.",
      lead: "Penny מרכזת יתרות פנסיה, קרנות השתלמות וקופות גמל, ומשווה דמי ניהול. היא אינה יועצת פנסיונית; היא מציגה את הנתונים ואת השאלות שכדאי לשאול.",
      sections: [
        {
          h: "בתי פנסיה ויתרות",
          p: "ניתן לחבר יתרות מבתי הפנסיה clal, הראל, מיטב, מנורה ומגדל (דרך israeli-pension-scrapers), או לייבא דוח סוכן. כל מוצר מוצג עם יתרה, תאריך שווי, דמי ניהול והפקדה חודשית.",
        },
        {
          h: "דוח סוכן",
          p: "דוח תקופתי של סוכן או יועץ מיובא כ-JSON: מוצרים (פנסיה, קרן השתלמות, קופת גמל) וביטוחים. הדוח נבדק מול סכום הסיכום שלו (±2 ₪), ולכן חילוץ שגוי נדחה ולא נכנס בשקט. ייבוא חוזר מעדכן מוצר קיים ולא מכפיל.",
          callout: {
            kind: "warn",
            text: "Penny אינה קוראת PDF של דוח פנסיה. צריך כלי שמפיק JSON לפי public/pension-report.example.json.",
          },
        },
        {
          h: "דמי ניהול מול השוק",
          p: "דמי הניהול מהדוח או מהיתרה מושווים לטווח המקובל בשוק, עם קישורים ל-Gemel-Net, Pensia-Net ו-Bituach-Net. ההשוואה היא כלי לשאלה, לא קביעה שהמוצר יקר או זול.",
          example: {
            title: "פער של 0.3%",
            p: "יתרה 200,000 ₪, דמי ניהול 0.8% לשנה מול 0.5% בשוק. ההפרש השנתי הוא 600 ₪ לפני תשואה. לאורך שנים, אותה הפרשה compounded הופכת להפרש גדול בהרבה.",
          },
        },
        {
          h: "מסלולים, קצבה והיוון",
          p: "לכל מוצר מוצגים המסלולים והרכיבים (תגמולים, פיצויים, הון). כלי ההשוואה מציג קצבה חודשית צפויה מול היוון, כדי להראות שהבחירה משנה את אופי התשלום ולא רק את הסכום.",
        },
        {
          h: "פיצויים",
          p: "פיצויי פיטורים מוצגים כרכיב נפרד. העברה או משיכה שלהם תלויה בהסכם ובמצב העבודה; Penny מציגה את הרכיב ואינה מחליטה במקומכם.",
        },
        {
          h: "מקרי קצה",
          p: "יתרה מלפני כמה חודשים מסומנת בתאריך השווי שלה. מוצר שאינו מדווח מוצג כלא מסונכרן. דמי ניהול חסרים מוצגים כ״לא ידוע״ ולא כאפס. כפילות בין סנכרון לדוח מעדכנת את אותו מוצר לפי המזהה הפנימי.",
        },
      ],
      faq: [
        ["מאיפה מגיעות היתרות?", "מסנכרון בתי פנסיה נתמכים או מייבוא דוח סוכן ב-JSON."],
        ["אפשר לייבא PDF?", "לא. Penny קוראת JSON; כלי חילוץ שמפיק JSON מתאים."],
        ["השוואת דמי הניהול היא ייעוץ?", "לא. היא מידע כללי עם קישורים לכלי השוואה רשמיים."],
        ["למה יתרה לא מתעדכנת?", "ייתכן שהמוצר לא מסונכרן, או שהדוח שממנו יובא ישן."],
      ],
      sources: [
        ["דוח פנסיה", "docs/pension-report.md"],
        ["תכונות המוצר", "docs/features.md"],
        ["חישובי פרישה", "src/lib/fi.ts"],
      ],
    },
    en: {
      title: "Pension",
      desc: "Pension houses, balances, the agent report as JSON, management fees against the market, tracks, annuity versus lump sum, and severance.",
      h1: "Pension: what you have, what it costs, and the next step.",
      lead: "Penny brings pension, study fund and provident fund balances together and compares management fees. It is not a pension adviser; it shows the data and the questions worth asking.",
      sections: [
        {
          h: "Pension houses and balances",
          p: "Balances can be connected from Clal, Harel, Meitav, Menora and Migdal (through israeli-pension-scrapers), or imported from an agent's report. Each product shows its balance, value date, management fees and monthly deposit.",
        },
        {
          h: "Agent report",
          p: "A periodic report from an agent or adviser is imported as JSON: products (pension, study fund, provident fund) and insurance. The report is checked against its own summary (±₪2), so a bad extraction is refused rather than quietly imported. Re-importing updates an existing product instead of duplicating it.",
          callout: {
            kind: "warn",
            text: "Penny does not read a pension-report PDF. You need a tool that produces JSON following public/pension-report.example.json.",
          },
        },
        {
          h: "Management fees against the market",
          p: "Management fees from the report or the balance are compared with the common market range, with links to Gemel-Net, Pensia-Net and Bituach-Net. The comparison is a question, not a ruling that a product is expensive or cheap.",
          example: {
            title: "A 0.3% gap",
            p: "A ₪200,000 balance at 0.8% a year versus 0.5% in the market. The yearly difference is ₪600 before returns. Over years, that same contribution compounded becomes a much larger difference.",
          },
        },
        {
          h: "Tracks, annuity and lump sum",
          p: "Each product shows its tracks and components (tagmulim, pitzuyim, capital). The comparison tool shows the expected monthly annuity against a lump sum, to show that the choice changes the nature of the payment, not just the amount.",
        },
        {
          h: "Severance",
          p: "Severance pay appears as a separate component. Moving or withdrawing it depends on the agreement and employment status; Penny shows the component and does not decide for you.",
        },
        {
          h: "Edge cases",
          p: "A balance from several months ago is marked with its value date. A product that does not report is shown as not synced. Missing management fees show as 'unknown', not zero. A duplicate between a sync and a report updates the same product by its internal marker.",
        },
      ],
      faq: [
        [
          "Where do the balances come from?",
          "From supported pension-house syncs or an imported agent report in JSON.",
        ],
        [
          "Can I import a PDF?",
          "No. Penny reads JSON; an extraction tool that produces JSON works.",
        ],
        [
          "Is the fee comparison advice?",
          "No. It is general information with links to official comparison tools.",
        ],
        [
          "Why is a balance not updating?",
          "The product may not be synced, or the report it came from is old.",
        ],
      ],
      sources: [
        ["Pension report", "docs/pension-report.md"],
        ["Product features", "docs/features.md"],
        ["Retirement math", "src/lib/fi.ts"],
      ],
    },
  },
  {
    slug: "investments-and-markets",
    section: "wealth",
    order: 16,
    level: "adv",
    related: ["net-worth-and-goals", "pension", "how-numbers-are-calculated"],
    features: ["investments", "networth", "pension"],
    guides: ["net-worth-goals-and-fi", "import-your-pension-report"],
    he: {
      title: "השקעות ושווקים",
      desc: "החזקות, שווי ומטבע, עלות ומיסים נדחים, מדדים ומטבעות, קרנות ו-ventures.",
      h1: "השקעות ושווקים: שווי, עלות ומטבע.",
      lead: "תיק השקעות מחבר בין שווי שוק, עלות מקורית ושער המרה. עמוד זה מסביר איך מחושב שווי החזקה, איך מטופלים מטבע ועלות, ואילו נתוני שוק Penny מציגה.",
      sections: [
        {
          h: "החזקות ושווי",
          p: "החזקה היא נייר, קרן או יתרה עם כמות, מטבע ועלות. השווי הוא מחיר שוק כפול כמות, או שווי ידני כשאין מחיר. שווי בשקלים מחושב לפי שער ההמרה של המטבע.",
          table: {
            caption: "מרכיבי שווי החזקה",
            head: ["מרכיב", "משמעות"],
            rows: [
              ["כמות", "יחידות או מניות"],
              ["מחיר", "מחיר שוק או שווי ידני"],
              ["מטבע", "מטבע התמחור"],
              ["עלות", "עלות מקורית כולל עמלות"],
              ["שער", "המרה לשקלים"],
            ],
          },
        },
        {
          h: "מטבע ועלות",
          p: "רווח מחושב בשווי בשקלים פחות העלות בשקלים, כולל הפרש שער. אם אין שער למטבע, השווי בשקלים חסר וההחזקה יוצאת מהשווי הנקי. מיסים נדחים מוצגים לפי רווח נומינלי, לא לפי מדד.",
          callout: {
            kind: "note",
            text: "החזקה שמחירה במטבע שאינו מופיע בשורה שלה מקבלת שער נוסף; אם אין שער, השווי שלה חסר ולא מוצג כמספר שגוי.",
          },
        },
        {
          h: "שווקים",
          p: "Penny מציגה מדדים, מטבעות וסחורות, שערי חוץ ומחירי קרנות להחזקות. הנתונים הם מידע שוק ציבורי, לא המלצה. קרן השתלמות עם חודש פתיחה הופכת נזילה מעצמה אחרי שש שנים.",
        },
        {
          h: "Ventures",
          p: "השקעה פרטית (venture) מנוהלת לפי סכום שהושקע, סכום שמגיע ורווח ממומש. היא אינה נסחרת בשוק, ולכן אינה מקבלת מחיר יומי; השווי מתעדכן ידנית.",
          example: {
            title: "רווח והפרש שער",
            p: "קניתם 10 מניות ב-100$ (1,000$, שער 3.5 = 3,500 ₪). השווי היום 1,300$ בשער 3.6 = 4,680 ₪. הרווח בשקלים הוא 1,180 ₪, והוא כולל 100 ₪ הפרש שער.",
          },
        },
        {
          h: "מקרי קצה",
          p: "מחיר שוק חסר מחזיר שווי ידני או null. מטבע בלי שער מוציא את ההחזקה מהשווי הנקי. קרן שלא נסחרת מקבלת שווי לפי מחיר קרן ציבורי. מיסים נדחים אינם תשלום בפועל.",
        },
      ],
      faq: [
        ["איך מחושב שווי בשקלים?", "שווי במטבע המקור כפול שער ההמרה. בלי שער, אין שווי שקלי."],
        ["הרווח כולל הפרש שער?", "כן. הרווח בשקלים כולל גם את שינוי המטבע."],
        [
          "Penny נותנת מחירי מניות?",
          "כן, למדדים, מטבעות, סחורות ולהחזקות מקושרות. הנתונים informational בלבד.",
        ],
        ["למה החזקה לא בשווי הנקי?", "כנראה שאין מחיר או שער המרה זמינים."],
      ],
      sources: [
        ["תיק השקעות", "src/server/markets/portfolio.ts"],
        ["תכונות המוצר", "docs/features.md"],
        ["אבטחה", "docs/security.md"],
      ],
    },
    en: {
      title: "Investments and markets",
      desc: "Holdings, value and currency, cost and deferred tax, indices and currencies, funds and ventures.",
      h1: "Investments and markets: value, cost and currency.",
      lead: "A portfolio joins market value, original cost and an exchange rate. This page explains how a holding's value is calculated, how currency and cost are handled, and which market data Penny shows.",
      sections: [
        {
          h: "Holdings and value",
          p: "A holding is a security, fund or balance with a quantity, currency and cost. Value is market price times quantity, or a manual value when no price exists. The shekel value is calculated at the currency's exchange rate.",
          table: {
            caption: "Parts of a holding's value",
            head: ["Part", "Meaning"],
            rows: [
              ["Quantity", "Units or shares"],
              ["Price", "Market price or manual value"],
              ["Currency", "The pricing currency"],
              ["Cost", "Original cost including fees"],
              ["Rate", "Conversion to shekels"],
            ],
          },
        },
        {
          h: "Currency and cost",
          p: "Gain is the shekel value minus the shekel cost, including the currency difference. Without an exchange rate the shekel value is missing and the holding leaves net worth. Deferred tax is shown on a nominal gain, not an index-linked one.",
          callout: {
            kind: "note",
            text: "A holding priced in a currency other than the one on its row gets an extra rate; with no rate its value is missing rather than a wrong number.",
          },
        },
        {
          h: "Markets",
          p: "Penny shows indices, currencies and commodities, FX rates and fund prices for holdings. The data is public market information, not a recommendation. A study fund with an opening month becomes liquid by itself after six years.",
        },
        {
          h: "Ventures",
          p: "A private investment (a venture) is managed by amount invested, amount outstanding and realized gain. It does not trade on a market, so it gets no daily price; its value updates by hand.",
          example: {
            title: "Gain and currency difference",
            p: "You bought 10 shares at $100 ($1,000, rate 3.5 = ₪3,500). Today the value is $1,300 at a rate of 3.6 = ₪4,680. The shekel gain is ₪1,180, which includes a ₪100 currency difference.",
          },
        },
        {
          h: "Edge cases",
          p: "A missing market price returns the manual value or null. A currency with no rate takes the holding out of net worth. A fund that does not trade gets a value from a public fund price. Deferred tax is not an actual payment.",
        },
      ],
      faq: [
        [
          "How is the shekel value calculated?",
          "The value in its own currency times the exchange rate. With no rate there is no shekel value.",
        ],
        [
          "Does the gain include the currency difference?",
          "Yes. The shekel gain includes the currency movement too.",
        ],
        [
          "Does Penny provide share prices?",
          "Yes, for indices, currencies, commodities and linked holdings. The data is informational only.",
        ],
        [
          "Why is a holding missing from net worth?",
          "Most likely no price or exchange rate is available.",
        ],
      ],
      sources: [
        ["Portfolio", "src/server/markets/portfolio.ts"],
        ["Product features", "docs/features.md"],
        ["Security", "docs/security.md"],
      ],
    },
  },
  {
    slug: "insurance-and-family-document",
    section: "wealth",
    order: 17,
    level: "mid",
    related: ["pension", "money-on-the-table", "backup-restore-export"],
    features: ["insurance", "networth", "privacy"],
    guides: ["insurance-and-family-document", "import-your-pension-report"],
    he: {
      title: "ביטוחים ומסמך משפחתי",
      desc: "פוליסות, כיסוי והשתתפות עצמית, חידוש, סוכן, מסמכים, התאמת תשלומים וכפילויות, ומסמך משפחתי.",
      h1: "ביטוחים ומסמך משפחתי: לדעת מה יש.",
      lead: "ביטוח מפוזר בין סוכנים, חברות וחשבונות בנק. Penny מרכזת פוליסות, מצמידה תשלומים ומזהה כפילות, ובונה מסמך משפחתי למי שיצטרך למצוא הכול.",
      sections: [
        {
          h: "פוליסות וכיסוי",
          p: "לכל פוליסה נשמרים סוג, מבטח, פרמיה, כיסוי, השתתפות עצמית, תאריך חידוש, סוכן ומסמכים. סוגים נתמכים כוללים בריאות, שיעבד, חיים, ביטוח משכנתה, אובדן כושר עבודה, סיעוד, דירה, רכב ונסיעות.",
        },
        {
          h: "התאמת תשלומים",
          p: "תשלום שמופיע בבנק ומתאים לפוליסה (לפי סכום, תדירות ובית עסק) מוצמד אליה. תשלום שאין לו פוליסה מסומן כ״חיוב דמוי ביטוח ללא פוליסה״, כדי לבדוק אם הפוליסה חסרה או שהחיוב שגוי.",
          example: {
            title: "פרמיה רבעונית",
            p: "פוליסה עם פרמיה שנתית 3,600 ₪ מחויבת 900 ₪ כל רבעון. Penny מחלקת את הפרמיה השנתית ב-4 ומצפה לחיוב רבעוני, ולכן כל תשלום של 900 ₪ משויך לאותה פוליסה.",
          },
        },
        {
          h: "כפילות",
          p: "כששני כיסויים מכסים את אותו סיכון (למשל שני ביטוחי אובדן כושר עבודה), Penny מציגה אותם זה לצד זה. היא אינה מבטלת פוליסה; היא מראה את החפיפה כדי שתשאלו את הסוכן.",
          callout: {
            kind: "warn",
            text: "Penny אינה יועצת ביטוח ואינה מחשבת כיסוי מדויק. הכיסוי וההשתתפות העצמית הם לפי המסמך שהזנתם.",
          },
        },
        {
          h: "מסמך משפחתי",
          p: "המסמך מרכז היכן נמצאים החשבונות, הפוליסות, הפנסיה, הצוואה והמסמכים החשובים, ומי הסוכן או איש הקשר. הוא מיועד למצב שבו מישהו אחר צריך למצוא את הכל, ואינו מחליף ייפוי כוח או צוואה.",
        },
        {
          h: "מקרי קצה",
          p: "פוליסה שפגה נשארת עם תאריך החידוש שלה. תשלום שמשולם מחשבון שאינו ב-Penny לא יוצמד אוטומטית. מסמך שהועלה נשמר מקומית; אין העלאה לשרת. פרמיה ששונתה באמצע שנה משנה את התחזית מהחיוב הבא.",
        },
      ],
      faq: [
        [
          "אפשר לייבא פוליסות מדוח סוכן?",
          "כן, סעיף insurance בדוח הפנסיה נכנס כפוליסה עם פרמיה חודשית.",
        ],
        ["איך מזוהה כפילות?", "לפי סוג כיסוי וסכום; Penny מציגה את החפיפה ולא מבטלת."],
        [
          "המסמך המשפחתי הוא צוואה?",
          "לא. הוא מאגר מידע; צוואה וייפוי כוח הם מסמכים משפטיים נפרדים.",
        ],
        [
          "התשלומים בביטוח מקטינים את התזרים?",
          "כן, פרמיה היא הוצאה. Penny רק מנסה לקשר אותה לפוליסה.",
        ],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["דוח פנסיה", "docs/pension-report.md"],
        ["אבטחה", "docs/security.md"],
      ],
    },
    en: {
      title: "Insurance and the family document",
      desc: "Policies, cover and excess, renewal, agent, documents, payment matching and duplicates, and the family document.",
      h1: "Insurance and the family document: know what you have.",
      lead: "Insurance is scattered across agents, companies and bank accounts. Penny brings policies together, matches payments and flags overlaps, and builds a family document for whoever will need to find everything.",
      sections: [
        {
          h: "Policies and cover",
          p: "Each policy keeps its type, insurer, premium, cover, excess, renewal date, agent and documents. Supported types include health, shaban, life, mortgage life, disability, long-term care, home, car and travel.",
        },
        {
          h: "Matching payments",
          p: "A payment in the bank that matches a policy (by amount, frequency and merchant) is attached to it. A payment with no policy is flagged as 'insurance-looking charge with no policy', to check whether a policy is missing or the charge is wrong.",
          example: {
            title: "A quarterly premium",
            p: "A policy with a ₪3,600 yearly premium is charged ₪900 each quarter. Penny divides the yearly premium by 4 and expects a quarterly charge, so each ₪900 payment is matched to the same policy.",
          },
        },
        {
          h: "Overlap",
          p: "When two covers protect the same risk (two disability policies, for example), Penny shows them side by side. It does not cancel a policy; it shows the overlap so you can ask the agent.",
          callout: {
            kind: "warn",
            text: "Penny is not an insurance adviser and does not calculate exact cover. Cover and excess follow the document you entered.",
          },
        },
        {
          h: "The family document",
          p: "The document gathers where the accounts, policies, pension, will and important papers are, and who the agent or contact is. It is meant for a situation where someone else has to find everything, and does not replace a power of attorney or a will.",
        },
        {
          h: "Edge cases",
          p: "An expired policy keeps its renewal date. A payment from an account not in Penny is not matched automatically. An uploaded document is stored locally; there is no upload to a server. A premium changed mid-year changes the forecast from the next charge.",
        },
      ],
      faq: [
        [
          "Can policies be imported from an agent report?",
          "Yes, the insurance section of the pension report becomes a policy with a monthly premium.",
        ],
        [
          "How is overlap detected?",
          "By cover type and amount; Penny shows the overlap and does not cancel.",
        ],
        [
          "Is the family document a will?",
          "No. It is an information store; a will and power of attorney are separate legal documents.",
        ],
        [
          "Do insurance payments reduce cash flow?",
          "Yes, a premium is an expense. Penny only tries to link it to a policy.",
        ],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Pension report", "docs/pension-report.md"],
        ["Security", "docs/security.md"],
      ],
    },
  },
  {
    slug: "money-on-the-table",
    section: "wealth",
    order: 18,
    level: "mid",
    related: ["benefits", "how-numbers-are-calculated", "budgets"],
    features: ["table", "privacy", "pension"],
    guides: ["insurance-and-family-document", "net-worth-goals-and-fi"],
    he: {
      title: "כסף על השולחן",
      desc: "שמונת מקורות החיסכון, כללי זיהוי וספים, הצעד הבא, מה שנשמר, וציון הבריאות.",
      h1: "כסף על השולחן: מה אפשר לחסוך, ואיך.",
      lead: "העמוד מרכז במקום אחד את הסכומים שאפשר לחסוך בשנה: עמלות, ריבית מינוס, פער המרה, דמי קרן מעל השוק, ביטוח חופף, מזומן לא מנוצל, זיכוי תרומות ומנויים לא בשימוש. לכל סעיף יש צעד הבא, ומה שסימנתם כנשמר נחשב כנשמר.",
      sections: [
        {
          h: "שמונת המקורות",
          p: "המקורות נגזרים מהנתונים שלכם, לא מקמפיין. כל מקור מוצג עם סכום שנתי, הסבר קצר וצעד הבא.",
          table: {
            caption: "המקורות",
            head: ["מקור", "מה נמדד"],
            rows: [
              ["עמלות בנק", "עמלות מעל המסלול הבסיסי"],
              ["ריבית מינוס", "ריבית ששולמה על יתרה שלילית"],
              ["פער המרה", "עלות המרת מטבע מעל שער אמצע"],
              ["דמי קרן מעל השוק", "פער דמי ניהול מהטווח המקובל"],
              ["ביטוח חופף", "כיסויים כפולים"],
              ["מזומן לא מנוצל", "יתרה גבוהה ללא תשואה"],
              ["זיכוי תרומות", "סעיף 46, לפי תרומות שתועדו"],
              ["מנוי לא בשימוש", "חיוב חוזר ללא שימוש מזוהה"],
            ],
          },
        },
        {
          h: "כללי זיהוי וספים",
          p: "כל מקור נדלק רק כשהנתונים תומכים בו. למשל, ריבית מינוס נספרת רק מחודש שבו נגבתה ריבית, ופער המרה רק כשיש תעריף המרה מול שער אמצע. אין אומדן גורף כשאין נתון.",
          callout: {
            kind: "note",
            text: "הסכומים שנתיים ומחושבים מהתנועות ומהנכסים. הם מידע כללי, לא ייעוץ פיננסי או מס.",
          },
        },
        {
          h: "הצעד הבא ונשמר",
          p: "לכל סעיף יש פעולה מומלצת: לפנות לבנק, להשוות דמי ניהול, לבטל כיסוי כפול או להעביר מזומן לפיקדון. כשמסמנים ״נשמרתי״, הסכום עובר למצב נשמר ומוצג בנפרד; Penny אינה מבטיחה שהחיסכון אכן הושג.",
          example: {
            title: "פער המרה",
            p: "החלפתם 5,000$ בשער 3.62, ושער האמצע היה 3.60. פער 0.02 על 5,000$ הוא 100 ₪. אם אותו פער חוזר כל חודש, הסכום השנתי גדל משמעותית.",
          },
        },
        {
          h: "ציון הבריאות",
          p: "ציון הבריאות הוא סיכום של אותות אזהרה מתזרים ומהתחייבויות, לא ניקוד תחרותי. הוא מוצג לצד ההסבר, וכל אות ניתן לפתוח ולראות מה עומד מאחוריו.",
        },
        {
          h: "מקרי קצה",
          p: "מקור בלי נתונים לא מוצג ולא נספר כאפס. זיכוי תרומות מחושב לפי תרומות שתועדו בלבד. ביטוח חופף מחייב לפחות שתי פוליסות עם אותו כיסוי. מזומן לא מנוצל נמדד מול צורך בכרית ביטחון.",
        },
      ],
      faq: [
        ["מאיפה מגיע הסכום?", "מהתנועות, הנכסים והפוליסות שלכם, לפי כללי הזיהוי של כל מקור."],
        ["אפשר לסמן סעיף כנשמר?", "כן. הוא עובר למצב נשמר ומוצג בנפרד מהסכום הכולל."],
        ["זה ייעוץ פיננסי?", "לא. זה מידע כללי עם צעד הבא; אין כאן המלצה אישית."],
        ["למה סעיף לא מופיע?", "אין מספיק נתונים כדי לזהות אותו, ולכן הוא לא מוצג ולא נספר."],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["סכימת נתונים", "docs/schema.md"],
        ["יתרונות והטבות", "docs/BENEFITS.md"],
      ],
    },
    en: {
      title: "Money on the table",
      desc: "The eight savings sources, identification rules and thresholds, the next step, what is marked saved, and the health score.",
      h1: "Money on the table: what can be saved, and how.",
      lead: "The page gathers the amounts that could be saved in a year: fees, overdraft interest, FX markup, fund fees above the market, overlapping insurance, idle cash, the donation tax credit and unused subscriptions. Each has a next step, and what you mark done counts as saved.",
      sections: [
        {
          h: "The eight sources",
          p: "The sources come from your own data, not a campaign. Each is shown with a yearly amount, a short explanation and a next step.",
          table: {
            caption: "The sources",
            head: ["Source", "What is measured"],
            rows: [
              ["Bank fees", "Fees above the basic track"],
              ["Overdraft interest", "Interest paid on a negative balance"],
              ["FX markup", "The cost of converting above the mid rate"],
              ["Fund fees above the market", "The fee gap from the common range"],
              ["Overlapping insurance", "Duplicate covers"],
              ["Idle cash", "A high balance earning no return"],
              ["Donation tax credit", "Section 46, from recorded donations"],
              ["Unused subscription", "A recurring charge with no recognized use"],
            ],
          },
        },
        {
          h: "Identification rules and thresholds",
          p: "A source appears only when the data supports it. Overdraft interest, for example, is counted only from a month where interest was charged, and FX markup only when a conversion rate is known against the mid rate. There is no blanket estimate without data.",
          callout: {
            kind: "note",
            text: "The amounts are yearly and calculated from transactions and assets. They are general information, not financial or tax advice.",
          },
        },
        {
          h: "The next step, and saved",
          p: "Each item has a recommended action: call the bank, compare management fees, cancel a duplicate cover or move idle cash to a deposit. When you mark 'saved', the amount moves to a saved state and is shown separately; Penny does not claim the saving was actually achieved.",
          example: {
            title: "FX markup",
            p: "You exchanged $5,000 at 3.62, and the mid rate was 3.60. The 0.02 gap on $5,000 is ₪100. If the same gap recurs monthly, the yearly amount grows substantially.",
          },
        },
        {
          h: "The health score",
          p: "The health score is a summary of warning signs from cash flow and obligations, not a competitive grade. It appears with its explanation, and each sign can be opened to see what stands behind it.",
        },
        {
          h: "Edge cases",
          p: "A source with no data is not shown and is not counted as zero. The donation tax credit is calculated only from recorded donations. Overlapping insurance needs at least two policies with the same cover. Idle cash is measured against the need for an emergency buffer.",
        },
      ],
      faq: [
        [
          "Where does the amount come from?",
          "From your transactions, assets and policies, under each source's identification rules.",
        ],
        [
          "Can I mark an item as saved?",
          "Yes. It moves to a saved state and is shown separately from the overall amount.",
        ],
        [
          "Is this financial advice?",
          "No. It is general information with a next step; there is no personal recommendation.",
        ],
        [
          "Why is an item missing?",
          "There is not enough data to identify it, so it is neither shown nor counted.",
        ],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Data schema", "docs/schema.md"],
        ["Benefits", "docs/BENEFITS.md"],
      ],
    },
  },
  {
    slug: "benefits",
    section: "wealth",
    order: 19,
    level: "mid",
    related: ["money-on-the-table", "privacy-and-security", "budgets"],
    features: ["table", "privacy", "pension"],
    guides: ["monthly-family-budget", "insurance-and-family-document"],
    he: {
      title: "הטבות",
      desc: "קטלוג שותפים מאושר, התאמה מקומית ודטרמיניסטית, סף 100 ₪, כלל 90 יום, לעולם לא להסיק לקוח חדש, הצעה ראשית אחת וגילוי שיווק.",
      h1: "הטבות: קטלוג קטן, כללים ברורים.",
      lead: "הטבות מציגה קטלוג מאושר של הצעות שותפים, ורק כשהנתונים של משק הבית תומכים בכך. זה אינו מנוע ייעוץ, לא מרקטפלייס לידים ולא מערכת המלצות שנייה.",
      sections: [
        {
          h: "הקטלוג",
          p: "data/benefits.json הוא מקור האמת לאפליקציה, לאתר ולבדיקות. כל הצעה כוללת ערך, זכאות, קישור, תאריכים ותרגומים. אין לקודד ערך או קישור ברכיב. הקטלוג הנוכחי קטן ומנוהל ידנית.",
        },
        {
          h: "התאמה מקומית",
          p: "ההתאמה רצה בשרת המקומי על נתוני PostgreSQL, בלי AI, בלי רשת ובלי שליחת נתוני משק בית לשותף. היא מחזירה התאמה רק כשההשפעה השנתית המוערכת היא לפחות 100 ₪.",
          list: [
            "סף: אין התאמה מותאמת מתחת ל-100 ₪ בשנה.",
            "הצעה ראשית אחת לכל הזדמנות; התאמות אינן מסוכמות.",
            "זכאות אינה מוסקת: הצעה ללקוח חדש תמיד מציגה ״בדקו תנאים״.",
            "פיקדון מינימלי מסומן כלא סביר רק כשהוא בבירור מעל יתרה או הכנסה ידועה.",
          ],
        },
        {
          h: "טריות וגילוי",
          p: "הצעה שלא אומתה 90 יום נחשבת ישנה ומוסתרת מ״בשבילך״. קישור שותפים נפתח בכרטיס חדש עם rel=sponsored, וקוד הפניה מוצג להעתקה ולא ממולא אוטומטית. תגמול (compensation) הוא מטא-דאטה לתצוגה בלבד ואינו משפיע על הכללה, סינון או סדר.",
          callout: {
            kind: "warn",
            text: "גילוי שיווק שותפים חובה. תגמול לעולם לא מדרג. אפשר לכבות התאמה אישית בהגדרות, והקטלוג הכללי נשאר זמין.",
          },
        },
        {
          h: "מה אפשר לכבות",
          p: "בהגדרות ← כללי יש מתג להתאמת הטבות. כיבויו שומר benefit_personalization=false; הפיד מפסיק להחזיר התאמות אישיות, אבל הקטלוג נשאר עם אותם תנאים, תאריכים וגילוי.",
        },
        {
          h: "מקרי קצה",
          p: "קטלוג לא תקין משמיט התאמות אך משאיר הצעות רגילות. הצעה שפג תוקפה לא מוצגת. אם אין נתונים על לקוח חדש, אין הסתברות ואין ניסוח שמרמז עליה. שינוי בקטלוג מחייב הרצת build-offers.py ובדיקות.",
        },
      ],
      faq: [
        [
          "מאיפה מגיעות ההצעות?",
          "מקטלוג שותפים מאושר ב-data/benefits.json, עם ערך, זכאות ותאריך בדיקה.",
        ],
        ["ההתאמה שולחת נתונים לשותף?", "לא. היא רצה מקומית; רק לחיצה על קישור שותפים יוצאת החוצה."],
        [
          "למה אני לא רואה התאמה?",
          "אולי ההשפעה השנתית מתחת ל-100 ₪, ההצעה ישנה, או שהתאמה אישית כבויה.",
        ],
        ["תגמול משפיע על הסדר?", "לא. הסדר הוא חיסכון, ביטחון, פחות צעדים וסדר הקטלוג."],
      ],
      sources: [
        ["מדיניות הטבות", "docs/BENEFITS.md"],
        ["קטלוג", "data/benefits.json"],
        ["מנוע התאמה", "src/lib/benefits.ts"],
      ],
    },
    en: {
      title: "Benefits",
      desc: "The approved partner catalogue, local deterministic matching, the ₪100 threshold, the 90-day rule, never inferring a new customer, one primary offer and affiliate disclosure.",
      h1: "Benefits: a small catalogue, clear rules.",
      lead: "Benefits shows an approved catalogue of partner offers, and only when the household's own data supports it. It is not an advice engine, a lead marketplace or a second recommendation system.",
      sections: [
        {
          h: "The catalogue",
          p: "data/benefits.json is the source of truth for the app, the website and the tests. Each offer includes a value, eligibility, a link, dates and translations. Never hardcode a value or link in a component. The current catalogue is small and manually curated.",
        },
        {
          h: "Local matching",
          p: "Matching runs in the local server on PostgreSQL data, with no AI, no network and no household data sent to a partner. It returns a match only when the estimated annual impact is at least ₪100.",
          list: [
            "Threshold: no personalized match below ₪100 a year.",
            "One primary offer per opportunity; matches are not summed.",
            "Eligibility is never inferred: a new-customer offer always shows 'check terms'.",
            "A minimum deposit is marked unlikely only when it clearly exceeds a known balance or income.",
          ],
        },
        {
          h: "Freshness and disclosure",
          p: "An offer not verified for 90 days is stale and hidden from 'For you'. An affiliate link opens in a new tab with rel=sponsored, and a referral code is shown for copying, never auto-filled. Compensation is display metadata only and never affects inclusion, filtering or order.",
          callout: {
            kind: "warn",
            text: "Affiliate disclosure is required. Compensation never ranks. Personalized matching can be turned off in Settings, and the general catalogue stays available.",
          },
        },
        {
          h: "What you can turn off",
          p: "Settings → General has a benefits-matching switch. Turning it off stores benefit_personalization=false; the feed stops returning personalized matches, but the catalogue remains with the same terms, dates and disclosure.",
        },
        {
          h: "Edge cases",
          p: "An invalid catalogue omits matches but keeps ordinary offers. An expired offer is not shown. With no data about new-customer status there is no probability and no wording that suggests one. A catalogue change requires running build-offers.py and the tests.",
        },
      ],
      faq: [
        [
          "Where do the offers come from?",
          "An approved partner catalogue in data/benefits.json, with value, eligibility and a checked date.",
        ],
        [
          "Does matching send data to a partner?",
          "No. It runs locally; only clicking a partner link goes outside.",
        ],
        [
          "Why don't I see a match?",
          "The yearly impact may be under ₪100, the offer may be stale, or personalization may be off.",
        ],
        [
          "Does compensation affect order?",
          "No. The order is saving, confidence, fewer steps and catalogue order.",
        ],
      ],
      sources: [
        ["Benefits policy", "docs/BENEFITS.md"],
        ["Catalogue", "data/benefits.json"],
        ["Matcher", "src/lib/benefits.ts"],
      ],
    },
  },
];
