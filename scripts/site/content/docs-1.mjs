// Deep documentation, part 1: the eight topic sections, foundations, and data and transactions.
// Each page is written twice (he/en) and rendered by build-pages.mjs into docs.html and docs-<slug>.html.
// Facts come from docs/features.md, docs/importing.md, docs/connections.md, docs/security.md and the code.
export const SECTIONS = [
  {
    id: "basics",
    order: 1,
    he: { h: "יסודות", p: "מה Penny עושה, מה כל מונח אומר, ואיך כל מספר מחושב." },
    en: {
      h: "Foundations",
      p: "What Penny does, what each term means, and how every number is calculated.",
    },
  },
  {
    id: "data",
    order: 2,
    he: { h: "נתונים ותנועות", p: "חשבונות, תנועות, העברות, סיווג, סנכרון וייבוא קבצים." },
    en: {
      h: "Data and transactions",
      p: "Accounts, transactions, transfers, categorization, sync and file import.",
    },
  },
  {
    id: "planning",
    order: 3,
    he: { h: "תכנון", p: "תקציב, תחזית, תובנות ומעקב אחרי תקופה." },
    en: { h: "Planning", p: "Budgets, forecasts, insights and following a period." },
  },
  {
    id: "wealth",
    order: 4,
    he: { h: "שווי ועתיד", p: "שווי נקי, יעדים, פנסיה, השקעות, ביטוחים והטבות." },
    en: {
      h: "Net worth and the future",
      p: "Net worth, goals, pension, investments, insurance and benefits.",
    },
  },
  {
    id: "israeli",
    order: 5,
    he: { h: "כלים ישראליים", p: "מחשבונים וכלים למס, משכנתה, פרישה וזכויות." },
    en: {
      h: "Israeli tools",
      p: "Calculators and tools for tax, mortgages, retirement and rights.",
    },
  },
  {
    id: "household",
    order: 6,
    he: { h: "משק בית", p: "פרופילים, הרשאות, פיצול הוצאות וחלק עסקי." },
    en: { h: "Household", p: "Profiles, permissions, splitting expenses and the business share." },
  },
  {
    id: "automation",
    order: 7,
    he: { h: "אוטומציה ועוזרים", p: "סוכני AI, ‏MCP ובוט הטלגרם." },
    en: { h: "Automation and assistants", p: "AI agents, MCP and the Telegram bot." },
  },
  {
    id: "operations",
    order: 8,
    he: { h: "תפעול, פרטיות ותקלות", p: "אבטחה, גיבוי, התקנה, הגדרות, נגישות ופתרון תקלות." },
    en: {
      h: "Operations, privacy and troubleshooting",
      p: "Security, backup, install, settings, accessibility and fixes.",
    },
  },
];

export const PAGES = [
  {
    slug: "how-penny-works",
    section: "basics",
    order: 1,
    level: "start",
    related: ["key-concepts", "privacy-and-security", "runs-anywhere"],
    features: ["privacy", "anywhere", "banks"],
    guides: ["install-step-by-step", "connect-your-first-bank"],
    he: {
      title: "איך Penny עובדת",
      desc: "מודל local-first: מאיפה מגיעים הנתונים, איפה הם נשמרים, מה יוצא מהמחשב ומתי, ואיך רצים Desktop, שירות מקומי ו-Docker.",
      h1: "איך Penny עובדת, מלמטה למעלה.",
      lead: "Penny היא אפליקציה שרצה על המחשב שלכם ומחזיקה את כל נתוני הבית במסד PostgreSQL אחד. עמוד זה מסביר את הזרימה המלאה, מה יוצא מהמחשב ומתי, ומה הוא לא עושה.",
      sections: [
        {
          h: "מה זה Penny",
          p: "אפליקציה לניהול כסף של משק בית בישראל: היא מושכת תנועות מבנקים וכרטיסים או מייבאת קבצים, שומרת אותן במסד נתונים מקומי, ומציגה תקציב, תחזית, שווי נקי, פנסיה וכלים ישראליים. אין חשבון משתמש בענן ואין שרת שאוסף את הנתונים הפיננסיים; ספירת שימוש אקראית אפשר לכבות. כל עותק הוא התקנה עצמאית.",
        },
        {
          h: "local-first: הנתונים במחשב",
          p: "מסד הנתונים, קובץ ההצפנה, הגיבויים והגדרות החיבור יושבים בתיקיית הנתונים במחשב. האפליקציה מאזינה רק לכתובת המקומית 127.0.0.1, והטבלה מפרטת מתי היא יוצאת לאינטרנט.",
          table: {
            caption: "מה יוצא מהמחשב, ומתי",
            head: ["פעולה", "לאן", "מתי"],
            rows: [
              [
                "סנכרון בנק",
                "לאתר הבנק, ל-API של RiseUp או לספק BYOP חיצוני",
                "בסנכרון יזום או יומי",
              ],
              ["ספק AI בענן", "לספק שנבחר (למשל Anthropic)", "רק אם בחרתם ספק וחיברתם מפתח"],
              ["בוט טלגרם", "ל-Telegram", "רק אם הבוט הופעל"],
              ["גישה מרחוק", "דרך Tailscale או Cloudflare", "רק אם הופעלה, עם מנעול אפליקציה"],
              ["בדיקת עדכון", "ל-GitHub", "פעם ביום, ניתן לכיבוי בהגדרות"],
            ],
          },
        },
        {
          h: "זרימת הנתונים",
          p: "כל מקור נכנס לאותו מסלול, וכל שכבה ניתנת לבדיקה בנפרד.",
          list: [
            "מקור: סנכרון מבנק או כרטיס, קובץ שיובא, תנועה ידנית או ייצוא AI.",
            "נרמול וסיווג: כללים, זיכרון בתי עסק והמילון המובנה קובעים קטגוריה, תגיות ובעלים.",
            "שמירה: מסד PostgreSQL (מוטמע או מופע עצמאי), הצפנה לגיבויים ולסודות וגיבוי אוטומטי לפני מיגרציות.",
            "תצוגה: הדפדפן או האפליקציה קוראים מה-API המקומי; שום נתון לא נשלח לשירות צד שלישי כדי להציג מסך.",
          ],
        },
        {
          h: "איך זה רץ",
          p: "אותה אפליקציה רצה במספר אריזות. כולן משתמשות באותו קובץ נתונים ובאותו API מקומי.",
          table: {
            caption: "אפשרויות הרצה",
            head: ["אריזה", "מתאים ל", "כתובת"],
            rows: [
              [
                "אפליקציית Desktop",
                "מתקין דק ל-Windows, Linux ו-macOS עם עדכון עצמי; macOS דרך source/Docker עד חתימה/notarization ואימות של המתקין הדק",
                "127.0.0.1:41234",
              ],
              ["שירות מקומי", "מחשב ביתי דלוק תמיד", "penny.localhost:41234"],
              ["Docker", "Linux, שרת ביתי, בידוד", "127.0.0.1:41234"],
              ["טלפון ברשת הביתית", "קריאה בלבד ב-Wi-Fi עם קוד גישה", "כתובת ה-LAN של המחשב"],
            ],
          },
        },
        {
          h: "מה זה לא",
          p: "כדי למנוע אי-הבנות, אלה גבולות מוצר ולא תקלות.",
          list: [
            "לא שירות ענן: אין סנכרון בין מכשירים ואין גיבוי אוטומטי לשרת של Penny.",
            "לא ייעוץ פיננסי, מס או פנסיוני; המחשבונים והתובנות הם מידע כללי.",
            "לא מערכת הנהלת חשבונות עסקית; החלק העסקי הוא דיווח בתוך משק הבית.",
            "לא תומך בכל בנק אוטומטית: 18 גופים בסנכרון, והשאר דרך קבצים.",
          ],
        },
        {
          h: "מקרי קצה",
          p: "כשהמחשב כבוי אין סנכרון אוטומטי ואין תחזית שמתעדכנת. מיגרציה של מסד יוצרת גיבוי לפני שהיא נוגעת בנתונים. שני מחשבים עם שני עותקים הם שני משקים נפרדים עד שמעבירים את תיקיית הנתונים.",
          callout: {
            kind: "warn",
            text: "סנכרון הבנקים בבטא ואינו שירות רשמי של הבנק. משיכת נתונים מאתר הבנק עלולה להפר את תנאי השימוש שלו. ייבוא קבצים תמיד עובד.",
          },
        },
      ],
      faq: [
        [
          "צריך אינטרנט כדי להשתמש?",
          "רק לחיבור בנק, לספק AI בענן, לטלגרם ולעדכון. צפייה בתנועות, תקציב ודוחות עובדת מקומית.",
        ],
        [
          "איפה הנתונים נשמרים?",
          "בתיקיית הנתונים במחשב; במצב מקור data/penny.db, ובהתקנות ארוזות בתיקייה הייעודית של האפליקציה. ראו ״מיקומי נתונים ופורמטים״.",
        ],
        [
          "אפשר להשתמש בשני מחשבים?",
          "כן, אבל כל עותק הוא משק נפרד. מעבירים את תיקיית הנתונים או משחזרים מגיבוי.",
        ],
        [
          "Penny שולחת נתונים לשיווק?",
          "לא. הנתונים שלכם אינם נשלחים לשיווק או למכירה. יש ספירת שימוש אנונימית-למחצה (חמישה שדות, פעם ביום, אחרי הודעה חד-פעמית ואפשר לכבות), וקישורי שותפים באתר מסומנים. התאמת הטבות רצה מקומית.",
        ],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["סקירת אבטחה", "docs/security.md"],
        ["מדריך התקנה", "docs/install.md"],
      ],
    },
    en: {
      title: "How Penny works",
      desc: "The local-first model: where data comes from, where it is stored, what leaves the computer and when, and how Desktop, a local service and Docker run.",
      h1: "How Penny works, from the ground up.",
      lead: "Penny is an app that runs on your computer and keeps a household's data in one PostgreSQL database. This page explains the full flow, what leaves the machine and when, and what Penny is not.",
      sections: [
        {
          h: "What Penny is",
          p: "A personal finance app for Israeli households: it pulls transactions from banks and cards or imports files, stores them in a local database, and shows budgets, a forecast, net worth, pension and Israeli tools. There is no cloud account and no server that collects your financial data; the pseudonymous usage count can be turned off. Every copy is its own install.",
        },
        {
          h: "Local-first: the data stays on the machine",
          p: "The database, encryption key, backups and connection settings live in the data folder on the computer. The app listens only on 127.0.0.1, and the table lists every time it reaches the internet.",
          table: {
            caption: "What leaves the computer, and when",
            head: ["Action", "Destination", "When"],
            rows: [
              [
                "Bank sync",
                "The bank website, the RiseUp API or an external BYOP provider",
                "On a manual or daily sync",
              ],
              [
                "Cloud AI provider",
                "The provider you chose (for example Anthropic)",
                "Only if you picked one and added a key",
              ],
              ["Telegram bot", "Telegram", "Only if the bot is enabled"],
              [
                "Remote access",
                "Through Tailscale or Cloudflare",
                "Only if enabled, with the app lock on",
              ],
              ["Update check", "GitHub", "Once a day; can be turned off in Settings"],
            ],
          },
        },
        {
          h: "The data flow",
          p: "Every source enters the same path, and each layer can be checked on its own.",
          list: [
            "Source: a bank or card sync, an imported file, a manual transaction or an AI extraction.",
            "Normalize and categorize: rules, merchant memory and the built-in dictionary set category, tags and owner.",
            "Store: a PostgreSQL database (embedded or self-hosted), encrypted backups and secrets, and an automatic backup before migrations.",
            "Display: the browser or desktop app reads the local API; no data is sent to a third party to render a screen.",
          ],
        },
        {
          h: "How it runs",
          p: "The same app runs in several packages. All of them use the same data file and the same local API.",
          table: {
            caption: "Run options",
            head: ["Package", "Best for", "Address"],
            rows: [
              [
                "Desktop app",
                "Thin installer with self-update for Windows, Linux and macOS; on macOS use source or Docker until the installer is signed and notarized",
                "127.0.0.1:41234",
              ],
              ["Local service", "An always-on home computer", "penny.localhost:41234"],
              ["Docker", "Linux, a home server, isolation", "127.0.0.1:41234"],
              [
                "Phone on the home network",
                "Read-only over Wi-Fi with an access code",
                "The computer's LAN address",
              ],
            ],
          },
        },
        {
          h: "What it is not",
          p: "To avoid surprises, these are product boundaries, not bugs.",
          list: [
            "Not a cloud service: there is no sync between devices and no automatic backup to a Penny server.",
            "Not financial, tax or pension advice; the calculators and insights are general information.",
            "Not business bookkeeping; the business share is a report inside the household.",
            "Not every bank automatically: 18 institutions sync, the rest import files.",
          ],
        },
        {
          h: "Edge cases",
          p: "When the computer is off there is no automatic sync and no forecast refresh. A database migration makes a backup before touching data. Two computers with two copies are two separate households until the data folder is moved.",
          callout: {
            kind: "warn",
            text: "Bank sync is in beta and is not an official bank service. Pulling data from a bank website may break its terms of use. File import always works.",
          },
        },
      ],
      faq: [
        [
          "Does it need the internet?",
          "Only for bank connections, a cloud AI provider, Telegram and the update check. Viewing transactions, budgets and reports works locally.",
        ],
        [
          "Where is the data stored?",
          "In the data folder on the computer; data/penny.db for a source install, and the app's own folder for packaged installs. See “Data locations and formats”.",
        ],
        [
          "Can I use two computers?",
          "Yes, but each copy is a separate household. Move the data folder or restore a backup.",
        ],
        [
          "Does Penny send data for marketing?",
          "No. Your data is not sent for marketing or sold. There is a pseudonymous usage count (five fields, once a day, after a one-time notice, and it can be turned off), and website affiliate links are disclosed. Benefit matching runs locally.",
        ],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Security review", "docs/security.md"],
        ["Install guide", "docs/install.md"],
      ],
    },
  },
  {
    slug: "key-concepts",
    section: "basics",
    order: 2,
    level: "start",
    related: ["how-numbers-are-calculated", "transactions", "accounts"],
    features: ["transactions", "budgets", "networth"],
    guides: ["connect-your-first-bank", "monthly-family-budget"],
    he: {
      title: "מושגי יסוד",
      desc: "מילון העבודה של Penny: חשבון, יתרה, תנועה, העברה, זיכוי, פיצול, קטגוריה, תגית, בעלים, תקציב, תחזית, שווי נקי ויעד.",
      h1: "מושגי היסוד, בקצרה ובדיוק.",
      lead: "כל מסך ב-Penny בנוי מאותם מושגים. מי שמבין את ההבחנות כאן יבין גם למה מספר מסוים מופיע במקום אחד ולא באחר.",
      sections: [
        {
          h: "חשבון, יתרה ותנועה",
          p: "חשבון הוא מקור כסף בעל זהות: בנק, כרטיס אשראי, הלוואה, חשבון השקעות או פנסיה. יתרה היא מצב החשבון בנקודת זמן. תנועה היא שינוי ביתרה: קנייה, חיוב, הפקדה, משיכה או עמלה.",
          table: {
            caption: "ההבחנות שחוזרות בכל עמוד",
            head: ["מושג", "מה זה", "מה זה לא"],
            rows: [
              ["חשבון", "מקור בעל זהות ויתרה", "לא קטגוריה ולא תגית"],
              ["יתרה", "כמה יש בחשבון כרגע", "לא תזרים של החודש"],
              ["תנועה", "שינוי ביתרה בתאריך", "לא יתרה מצטברת"],
              ["תזרים", "כמה נכנס ומה יצא בתקופה", "לא שווי נקי"],
            ],
          },
        },
        {
          h: "העברה, זיכוי ופיצול",
          p: "העברה פנימית מעבירה כסף בין שני חשבונות שלכם, ולכן אינה הכנסה ואינה הוצאה. זיכוי הוא החזר של הוצאה קודמת. פיצול מחלק תנועה אחת לכמה קטגוריות או בעלים. שלושתם משפיעים ישירות על נכונות הסכומים.",
          example: {
            title: "העברה לא מגדילה הכנסה",
            p: "העברתם 2,000 ₪ מעובר ושב לחסכון. אם שתי השורות נספרות כתנועות רגילות, החודש יראה גם 2,000 ₪ הכנסה וגם 2,000 ₪ הוצאה. סימון ההעברה כפנימית מוציא אותה מהתזרים ומשאיר רק את השינוי בהרכב הנכסים.",
          },
        },
        {
          h: "קטגוריה, תגית ובעלים",
          p: "קטגוריה עונה על ״על מה יצא הכסף״, ויש לה היררכיה של קבוצה ותת-קטגוריה. תגית עונה על ״באיזו הקשר״ (למשל חופשה או שיפוץ). בעלים עונה על ״מי הוציא״ בפרופיל משק הבית. שלושת השדות בלתי תלויים, ואפשר להשתמש בכולם יחד.",
        },
        {
          h: "תקציב, תחזית ויתרה צפויה",
          p: "תקציב הוא יעד הוצאה לתקופה. תחזית היא הערכה מה יקרה ביתרה על בסיס תשלומים ידועים וחיובים חוזרים. יתרה צפויה היא המספר שיוצא מהתחזית לחשבון מסוים, ולא הבטחה.",
        },
        {
          h: "שווי נקי, יעד ו-FI",
          p: "שווי נקי הוא נכסים פחות התחייבויות במועד נתון. יעד הוא סכום או מצב שמנסים להגיע אליו. FI (עצמאות פיננסית) הוא המצב שבו תיק ההשקעות יכול לממן את ההוצאה השנתית לפי שיעור משיכה שנבחר; ב-4% נדרשים פי 25 מההוצאה השנתית.",
          table: {
            caption: "מי נכלל בשווי הנקי",
            head: ["נכלל", "לא נכלל אוטומטית"],
            rows: [
              ["עו״ש, חסכונות, קרנות, פנסיה, תיק השקעות", "חשבונות שמסומנים כמוחרגים"],
              ["שווי דירה פחות משכנתה", "נכס שלא הזנתם כלל"],
              ["הלוואות ויתרת כרטיס כהתחייבות", "יתרת מטבע זר בלי שער המרה"],
            ],
          },
        },
        {
          h: "מקרי קצה",
          p: "תנועה שהיא גם העברה וגם הוצאה (למשל תשלום כרטיס) מסווגת לפי ההקשר, לא לפי שם בית העסק. תנועה מפוצלת נספרת פעם אחת בסך הכולל, והחלקים רק מחלקים אותה. תנועה מוחרגת לא נכנסת לסכומים אבל נשארת ברשימה.",
          callout: {
            kind: "tip",
            text: "כשמספר לא מסתדר, בדקו בסדר הזה: האם החשבון מוחרג, האם התנועה העברה פנימית, האם יש פיצול, והאם המטבע מומר.",
          },
        },
      ],
      faq: [
        [
          "מה ההבדל בין תגית לקטגוריה?",
          "קטגוריה היא סוג ההוצאה; תגית היא הקשר חופשי שיכול לחצות קטגוריות. אפשר לסנן לפי שתיהן.",
        ],
        [
          "העברה בין חשבונות נחשבת הוצאה?",
          "לא, אם היא מסומנת כהעברה פנימית. היא מוצגת כתנועה אך מוחרגת מהתזרים.",
        ],
        ["שווי נקי כולל פנסיה?", "כן, לפי היתרה או השווי שהוזן או סונכרן, אלא אם החשבון הוחרג."],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["סכימת נתונים", "docs/schema.md"],
      ],
    },
    en: {
      title: "Key concepts",
      desc: "Penny's working vocabulary: account, balance, transaction, transfer, refund, split, category, tag, owner, budget, forecast, net worth and goal.",
      h1: "The key concepts, briefly and precisely.",
      lead: "Every screen in Penny is built from the same handful of ideas. Once the distinctions here are clear, it is clear why a number appears on one screen and not another.",
      sections: [
        {
          h: "Account, balance and transaction",
          p: "An account is a source of money with an identity: a bank, a credit card, a loan, an investment account or a pension. A balance is the state of an account at a point in time. A transaction is a change to that balance: a purchase, a charge, a deposit, a withdrawal or a fee.",
          table: {
            caption: "The distinctions that recur",
            head: ["Concept", "What it is", "What it is not"],
            rows: [
              ["Account", "A source with an identity and a balance", "Not a category or a tag"],
              ["Balance", "How much is in the account now", "Not the month's cash flow"],
              ["Transaction", "A change to a balance on a date", "Not a running total"],
              ["Cash flow", "What came in and went out over a period", "Not net worth"],
            ],
          },
        },
        {
          h: "Transfer, refund and split",
          p: "An internal transfer moves money between two of your own accounts, so it is neither income nor expense. A refund reverses an earlier expense. A split divides one transaction into several categories or owners. All three directly affect whether totals are right.",
          example: {
            title: "A transfer is not income",
            p: "You moved ₪2,000 from checking to savings. If both rows count as ordinary transactions, the month shows both ₪2,000 of income and ₪2,000 of spending. Marking the move as internal removes it from the cash flow and leaves only the change in the mix of assets.",
          },
        },
        {
          h: "Category, tag and owner",
          p: "The category answers 'what was the money for' and has a group and subcategory. A tag answers 'in what context' (a holiday, a renovation). The owner answers 'who spent it' within the household profiles. The three are independent and can be used together.",
        },
        {
          h: "Budget, forecast and expected balance",
          p: "A budget is a spending target for a period. A forecast estimates what will happen to a balance from known planned payments and recurring charges. The expected balance is the number the forecast produces for one account; it is an estimate, not a promise.",
        },
        {
          h: "Net worth, goal and FI",
          p: "Net worth is assets minus liabilities at a moment in time. A goal is a sum or state you are working toward. FI (financial independence) is the point where the investment portfolio can fund annual spending at a chosen withdrawal rate; at 4% that takes 25 times the annual spend.",
          table: {
            caption: "What counts in net worth",
            head: ["Included", "Not included automatically"],
            rows: [
              ["Checking, savings, funds, pension, a portfolio", "Accounts marked as excluded"],
              ["Home value minus the mortgage", "An asset you never entered"],
              [
                "Loans and card balances as liabilities",
                "A foreign-currency balance with no exchange rate",
              ],
            ],
          },
        },
        {
          h: "Edge cases",
          p: "A transaction that is both a transfer and an expense (a card bill, for example) is classified by context, not by the merchant name. A split transaction counts once in the overall total; the parts only divide it. An excluded transaction stays in the list but not in totals.",
          callout: {
            kind: "tip",
            text: "When a number looks wrong, check in this order: is the account excluded, is the transaction an internal transfer, is there a split, and was the currency converted.",
          },
        },
      ],
      faq: [
        [
          "What is the difference between a tag and a category?",
          "A category is the kind of expense; a tag is a free context that can cross categories. You can filter by either.",
        ],
        [
          "Is a transfer between accounts an expense?",
          "Not if it is marked as an internal transfer. It is shown as a transaction but excluded from cash flow.",
        ],
        [
          "Does net worth include pension?",
          "Yes, at the balance or value entered or synced, unless the account is excluded.",
        ],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Data schema", "docs/schema.md"],
      ],
    },
  },
  {
    slug: "how-numbers-are-calculated",
    section: "basics",
    order: 3,
    level: "mid",
    related: ["key-concepts", "forecast-and-insights", "net-worth-and-goals"],
    features: ["budgets", "forecasts", "table"],
    guides: ["monthly-family-budget", "plan-ahead-forecast"],
    he: {
      title: "איך המספרים מחושבים",
      desc: "עמוד האסמכתא: יתרה מול תזרים, מה נכלל ומה לא, העברות וזיכויים, פיצולים, מטבע, תחזית, קצב תקציב, ציון בריאות תזרים, שווי נקי ו-FI.",
      h1: "איך כל מספר מחושב.",
      lead: "זה עמוד האסמכתא של Penny. לכל מספר שמופיע במסך יש כאן הגדרה, נוסחה או טבלת החלטה, דוגמה מחושבת ומקרי קצה. המספרים מגיעים מהקוד המקומי, לא מהערכה כללית.",
      sections: [
        {
          h: "יתרה מול תזרים",
          p: "יתרה היא תמונת מצב: כמה כסף יש בחשבון ברגע נתון, כולל כל מה שכבר נכנס ויצא. תזרים הוא זרימה: כמה נכנס פחות כמה יצא בתקופה. השניים לא אמורים להשתוות, והכנסה לא מגדילה יתרה אם היא מיד יצאה.",
          table: {
            caption: "שאלה נפוצה, המספר הנכון",
            head: ["השאלה", "המספר"],
            rows: [
              ["כמה כסף יש לי?", "יתרה"],
              ["כמה חסכתי החודש?", "תזרים (הכנסות פחות הוצאות)"],
              ["האם אני במינוס?", "יתרה שלילית בחשבון"],
              ["האם החודש היה טוב?", "תזרים, ולא שווי נקי"],
            ],
          },
        },
        {
          h: "מה נכלל בתזרים ומה לא",
          p: "התזרים נבנה מתנועות שהוגדרו כהכנסה או הוצאה, לאחר החרגות. תנועה מוחרגת, תנועה שנמחקה ותנועה שאינה בשקלים מוציאות את עצמן מהסכום בשקלים.",
          table: {
            caption: "טבלת החלטה",
            head: ["סוג", "נכלל בתזרים", "הערה"],
            rows: [
              ["הוצאת קנייה", "כן", "בסכום החיוב בפועל"],
              ["הכנסה ממשכורת", "כן", "לפי תאריך הזיכוי"],
              ["העברה פנימית", "לא", "אינה הכנסה ואינה הוצאה"],
              ["זיכוי על הוצאה", "כן, כמקטין הוצאה", "באותה קטגוריה"],
              ["תנועה מוחרגת", "לא", "נשארת ברשימה"],
              ["מטבע זר", "לא בסכום השקלי", "אלא אם יש שער המרה"],
            ],
          },
        },
        {
          h: "העברות, זיכויים ופיצולים",
          p: "העברה פנימית מזוהה לפי שני הצדדים שלה או לפי סימון ידני, ומוצאת מהתזרים. זיכוי מקושר להוצאה המקורית ומקטין אותה. פיצול לא משנה את סכום התנועה: הוא מחלק אותו בין קטגוריות או בעלים, והסכום הכולל נספר פעם אחת.",
          example: {
            title: "פיצול לא מכפיל",
            p: "הוצאתם 300 ₪, מהם 200 ₪ מזון ו-100 ₪ בית. ההוצאה בתזרים גדלה ב-300 ₪, לא ב-300 ₪ ובנוסף 200 ₪. אם תסכמו את הקטגוריות תקבלו 300 ₪, כי הן רק מחלקות את אותה תנועה.",
          },
        },
        {
          h: "תחזית יתרה",
          p: "התחזית מתחילה מהיתרה המסונכרנת של היום, מוסיפה משכורת ביום המשכורת, מחסירה חיובי כרטיסים בתאריכים הצפויים ומחסירה חיובים חוזרים לפי הקצב שלהם. היא מחזירה נקודה לכל יום, את הנקודה הנמוכה ואת היום הראשון שבו היתרה שלילית.",
          example: {
            title: "דוגמה מחושבת",
            p: "יתרה 8,000 ₪, משכורת 12,000 ₪ בעוד 5 ימים, חיוב כרטיס 3,500 ₪ בעוד 10 ימים, חיוב חוזר 120 ₪ בעוד 20 ימים. לפני המשכורת: 8,000. אחריה: 20,000. אחרי הכרטיס: 16,500. אחרי החיוב החוזר: 16,380. הנקודה הנמוכה היא 8,000 ₪ ביום הראשון.",
          },
        },
        {
          h: "קצב תקציב",
          p: "קצב הוא היחס בין היום בחודש לאורך התקופה. ההוצאה הצפויה היא ההוצאה עד היום חלקי הקצב. אזהרה מוצגת כשההוצאה הצפויה עוברת את התקציב ביותר מ-10%.",
          callout: {
            kind: "note",
            text: "נוסחה: pace = day / daysInPeriod; projected = spent / pace; warning = projected > budget × 1.10. דוגמה: ביום 10 מתוך 30, pace = 0.333. הוצאתם 900 ₪, projected = 2,700 ₪. תקציב 2,000 ₪ — צפויה חריגה.",
          },
        },
        {
          h: "ציון בריאות תזרים",
          p: "הציון אינו ניקוד מלאכותי אלא ספירת אותות אזהרה. שלושה אותות או יותר פירושם בעיית תזרים, אות אחד או שניים מצביע על מעקב, ואפס הוא מצב בריא.",
          table: {
            caption: "ששת האותות והספים",
            head: ["אות", "הסף"],
            rows: [
              ["מינוס", "שני חודשים מתוך שלושה עם ריבית מינוס"],
              ["תשלומים", "מעל 15% מהוצאות הכרטיס ב-90 יום"],
              ["הלוואות", "הלוואה חדשה ב-6 חודשים"],
              ["עמלות איחור", "עמלת איחור או שיק חוזר ב-6 חודשים"],
              ["אין כרית", "נזילות מתחת ל-1,000 ₪"],
              ["גירעון", "שני חודשים מלאים שבהם הוצאה עברה הכנסה"],
            ],
          },
        },
        {
          h: "שווי נקי ו-FI",
          p: "שווי נקי הוא סכום הנכסים פחות ההתחייבויות, כשכל נכס נלקח לפי שווי בשקלים ואחוז הבעלות במשק הבית. מספר ה-FI הוא ההוצאה השנתית חלקי שיעור המשיכה; ב-4% יוצא פי 25. שנים ליעד מחושבות בהפקדה חודשית ובריבית שנתית, בחישוב חודשי.",
          example: {
            title: "FI בדוגמה",
            p: "הוצאה שנתית 180,000 ₪, שיעור משיכה 4%: FI = 180,000 / 0.04 = 4,500,000 ₪. יש 900,000 ₪, מפקידים 6,000 ₪ בחודש ומניחים תשואה 5% לשנה. היעד לא מושג בשנה הראשונה; החישוב מחזיר את מספר השנים המדויק עד 100 שנה.",
          },
        },
        {
          h: "מקרי קצה",
          p: "חיבור שנפל משאיר יתרה ישנה עד הסנכרון הבא. מטבע זר בלי שער לא נכנס לסכום השקלי. תנועה שמגיעה גם מסנכרון וגם מקובץ נשמרת פעם אחת, והעותק המסונכרן שומר על הקטגוריה, ההערות והתגיות. שינוי תקופת התקציב משנה את מספר הימים ולכן גם את הקצב.",
        },
      ],
      faq: [
        [
          "למה היתרה והתזרים לא מסתדרים?",
          "יתרה היא תמונת מצב כולל היסטוריה; תזרים הוא רק התקופה. בנוסף, העברות פנימיות ותנועות מוחרגות מוצאות מהתזרים.",
        ],
        [
          "למה הוצאה במטבע זר לא בסכום?",
          "בלי שער המרה אין דרך להמיר אותה לשקלים, והיא מוחרגת מהסכום השקלי עד שיהיה שער.",
        ],
        [
          "מה נחשב מינוס לצורך ציון הבריאות?",
          "חודש שבו נגבתה ריבית מינוס. שניים מתוך שלושת החודשים האחרונים מדליקים את האות.",
        ],
        [
          "התחזית מבטיחה את היתרה?",
          "לא. היא מניחה שהמשכורת, חיובי הכרטיס והחיובים החוזרים יגיעו במועד ובסכום הצפוי.",
        ],
      ],
      sources: [
        ["מנוע התחזית", "src/lib/balance-forecast.ts"],
        ["ציון תזרים", "src/lib/cashflow-health.ts"],
        ["קצב תקציב", "src/lib/budget-insights.ts"],
        ["חישוב FI", "src/lib/fi.ts"],
        ["סכימת נתונים", "docs/schema.md"],
      ],
    },
    en: {
      title: "How the numbers are calculated",
      desc: "The reference page: balance versus cash flow, what is included, transfers and refunds, splits, currency, forecast, budget pace, cash-flow health, net worth and FI.",
      h1: "How every number is calculated.",
      lead: "This is Penny's reference page. Every number on screen has a definition, formula or decision table here, with a worked example and its edge cases. The numbers come from the local code, not from a rough guess.",
      sections: [
        {
          h: "Balance versus cash flow",
          p: "A balance is a snapshot: how much money is in an account at a moment, after everything that has come in and gone out. Cash flow is movement: what came in minus what went out over a period. The two should not match, and income does not raise a balance if it leaves again immediately.",
          table: {
            caption: "A common question and the right number",
            head: ["Question", "The number"],
            rows: [
              ["How much money do I have?", "Balance"],
              ["How much did I save this month?", "Cash flow (income minus spending)"],
              ["Am I overdrawn?", "A negative account balance"],
              ["Was this a good month?", "Cash flow, not net worth"],
            ],
          },
        },
        {
          h: "What counts in cash flow",
          p: "Cash flow is built from transactions marked as income or expense, after exclusions. An excluded transaction, a deleted one and a non-shekel one all remove themselves from the shekel total.",
          table: {
            caption: "Decision table",
            head: ["Kind", "In cash flow", "Note"],
            rows: [
              ["A purchase", "Yes", "At the amount actually charged"],
              ["Salary income", "Yes", "On the credit date"],
              ["An internal transfer", "No", "Neither income nor expense"],
              ["A refund", "Yes, reduces spending", "In the same category"],
              ["An excluded transaction", "No", "Still in the list"],
              ["Foreign currency", "Not in the shekel total", "Unless an exchange rate exists"],
            ],
          },
        },
        {
          h: "Transfers, refunds and splits",
          p: "An internal transfer is recognized from its two sides or a manual mark, and leaves the cash flow. A refund links to the original expense and reduces it. A split does not change the transaction's amount: it divides it between categories or owners, and the overall total counts once.",
          example: {
            title: "A split does not multiply",
            p: "You spent ₪300, of which ₪200 was food and ₪100 was home. Spending in cash flow grows by ₪300, not by ₪300 plus ₪200. If you sum the categories you get ₪300, because they only divide the same transaction.",
          },
        },
        {
          h: "Balance forecast",
          p: "The forecast starts from today's synced balance, adds salary on payday, subtracts card bills on their expected dates and subtracts recurring charges at their cadence. It returns a point per day, the lowest point, and the first day the balance goes negative.",
          example: {
            title: "A worked example",
            p: "Balance ₪8,000, salary ₪12,000 in 5 days, a card bill ₪3,500 in 10 days, a recurring charge ₪120 in 20 days. Before payday: ₪8,000. After: ₪20,000. After the card: ₪16,500. After the recurring charge: ₪16,380. The lowest point is ₪8,000 on day one.",
          },
        },
        {
          h: "Budget pace",
          p: "Pace is the day of the period divided by its length. Projected spending is spending so far divided by pace. A warning appears when projected spending exceeds the budget by more than 10%.",
          callout: {
            kind: "note",
            text: "Formula: pace = day / daysInPeriod; projected = spent / pace; warning = projected > budget × 1.10. Example: day 10 of 30, pace = 0.333. You spent ₪900, so projected = ₪2,700. With a ₪2,000 budget, an overspend is expected.",
          },
        },
        {
          h: "Cash-flow health",
          p: "The score is not an invented grade but a count of warning signs. Three or more signs mean a real cash-flow problem, one or two mean watch, and zero is healthy.",
          table: {
            caption: "The six signs and their thresholds",
            head: ["Sign", "Threshold"],
            rows: [
              ["Overdraft", "Two of the last three months with overdraft interest"],
              ["Installments", "Over 15% of card spending in 90 days"],
              ["Loans", "A new loan in the last six months"],
              ["Late fees", "A late-payment or bounced-charge fee in six months"],
              ["No buffer", "Liquid assets below ₪1,000"],
              ["Deficit", "Two full months where spending beat income"],
            ],
          },
        },
        {
          h: "Net worth and FI",
          p: "Net worth is the sum of assets minus liabilities, with each asset at its shekel value and the household ownership share. The FI number is annual spending divided by the withdrawal rate; at 4% that is 25 times. Years to target are calculated from a monthly deposit and an annual return, compounded monthly.",
          example: {
            title: "FI in an example",
            p: "Annual spending ₪180,000 at a 4% withdrawal rate: FI = 180,000 / 0.04 = ₪4,500,000. You have ₪900,000, deposit ₪6,000 a month and assume a 5% annual return. You do not reach the target in the first year; the calculation returns the exact number of years up to 100.",
          },
        },
        {
          h: "Edge cases",
          p: "A failed connection leaves an old balance until the next sync. A foreign currency with no rate is not in the shekel total. A transaction arriving from both sync and a file is stored once, and the synced copy keeps its category, notes and tags. Changing the budget period changes the number of days, and so the pace.",
        },
      ],
      faq: [
        [
          "Why don't my balance and cash flow match?",
          "A balance is a snapshot including history; cash flow is only the period. Internal transfers and excluded transactions also leave the cash flow.",
        ],
        [
          "Why is a foreign-currency expense missing from the total?",
          "Without an exchange rate there is no way to convert it to shekels, so it stays out of the shekel total until a rate exists.",
        ],
        [
          "What counts as overdraft for the health score?",
          "A month where overdraft interest was charged. Two of the last three months raise the sign.",
        ],
        [
          "Does the forecast guarantee the balance?",
          "No. It assumes salary, card bills and recurring charges arrive on the expected date and amount.",
        ],
      ],
      sources: [
        ["Forecast engine", "src/lib/balance-forecast.ts"],
        ["Cash-flow score", "src/lib/cashflow-health.ts"],
        ["Budget pace", "src/lib/budget-insights.ts"],
        ["FI math", "src/lib/fi.ts"],
        ["Data schema", "docs/schema.md"],
      ],
    },
  },
  {
    slug: "glossary",
    section: "basics",
    order: 4,
    level: "start",
    related: ["key-concepts", "pension", "tax-and-benefits"],
    features: ["pension", "tools", "investments"],
    guides: ["import-your-pension-report", "monthly-family-budget"],
    he: {
      title: "מילון מונחים",
      desc: "מונחים פיננסיים ומוצריים בעברית ובאנגלית, עם ההגדרה שמשמשת את Penny והקישור לעמוד העמוק.",
      h1: "מילון מונחים.",
      lead: "אותו מונח יכול להיראות אחרת בכל מוצר. כאן מופיעה ההגדרה שבה Penny משתמשת, ומונחי החובה מהמילון הפנימי (פנסיה, קופת גמל, קרן השתלמות, נקודות זיכוי, מע״מ, משכנתה, פיצויי פיטורים).",
      sections: [
        {
          h: "מונחי ליבה",
          p: "המונחים שמופיעים בכל עמוד ובכל מסך.",
          table: {
            caption: "ליבה",
            head: ["מונח", "הגדרה"],
            rows: [
              ["חשבון", "מקור כסף בעל זהות ויתרה: בנק, כרטיס, הלוואה, השקעה או פנסיה."],
              ["יתרה", "מצב החשבון במועד נתון."],
              ["תנועה", "שינוי ביתרה בתאריך: חיוב, זיכוי, הפקדה או משיכה."],
              ["תזרים", "הכנסות פחות הוצאות בתקופה."],
              ["העברה פנימית", "תנועה בין שני חשבונות שלכם; אינה הכנסה ואינה הוצאה."],
              ["זיכוי", "החזר של הוצאה קודמת, מקושר אליה."],
              ["פיצול", "חלוקת תנועה אחת לכמה קטגוריות או בעלים."],
              ["קטגוריה", "סוג ההוצאה, עם קבוצה ותת-קטגוריה."],
              ["תגית", "הקשר חופשי שחוצה קטגוריות."],
              ["בעלים", "הפרופיל שהוציא את הכסף."],
              ["שווי נקי", "נכסים פחות התחייבויות."],
              ["FI", "עצמאות פיננסית: תיק שממן את ההוצאה השנתית לפי שיעור משיכה."],
            ],
          },
        },
        {
          h: "מונחים ישראליים",
          p: "מונחים שחייבים להופיע בדיוק בצורה הזאת, כי הם שמות רשמיים או מוצריים.",
          table: {
            caption: "ישראל",
            head: ["מונח", "הגדרה"],
            rows: [
              ["פנסיה", "חיסכון קצבאי או הוני לגיל פרישה; נכתב עם יו״ד אחת."],
              ["קופת גמל", "קרן חיסכון ארוכת טווח; אינה פנסיה."],
              ["קרן השתלמות", "חיסכון עובד-מעביד שנזיל לרוב לאחר שש שנים."],
              ["נקודות זיכוי", "הנחה במס הכנסה לפי מצב אישי."],
              ["מע״מ", "מס ערך מוסף, בגרשיים כפולים."],
              ["מס הכנסה", "המס על הכנסה אישית."],
              ["ביטוח לאומי", "דמי ביטוח לאומי."],
              ["פיצויי פיטורים", "תשלום פיצויים בעת סיום עבודה."],
              ["משכנתה", "הלוואה לרכישת דירה; הכתיב המקובל במוצר."],
            ],
          },
        },
        {
          h: "מונחי מוצר",
          p: "מושגים שקשורים לאופן שבו Penny עובדת.",
          table: {
            caption: "מוצר",
            head: ["מונח", "הגדרה"],
            rows: [
              ["סנכרון", "משיכת נתונים מבנק או כרטיס לחשבון."],
              ["ייבוא", "קליטת קובץ תנועות או טבלה."],
              ["גיליון חכם", "טבלה שמדביקים, ממפים ושומרים עם בדיקת כפילויות."],
              ["זיכרון בית עסק", "הקטגוריה האחרונה שתיקנתם לבית עסק."],
              ["כלל", "הגדרה קבועה של קטגוריה, תגיות ובעלים לבית עסק."],
              ["נכס", "דירה, קרן, תיק, פנסיה או מזומן."],
              ["התחייבות", "הלוואה, משכנתה או יתרת כרטיס."],
              ["יעד", "סכום שאליו חוסכים."],
            ],
          },
        },
        {
          h: "איך משתמשים במילון",
          p: "בכל עמוד תיעוד מופיעים המונחים לפי ההגדרה כאן. תרגום מכונה של מונח פיננסי יכול לשנות משמעות, ולכן אין לתרגם את המונחים האלה מילה במילה.",
          callout: {
            kind: "tip",
            text: "כשמונח חסר, הציעו אותו ב-GitHub Issues. המילון הפנימי נמצא ב-docs/i18n/glossary.md והוא מקור האמת לתרגום.",
          },
        },
      ],
      faq: [
        [
          "למה פנסיה עם יו״ד אחת?",
          "זו הצורה הקבועה במילון המוצר ובממשק; פנסייה היא שגיאת כתיב נפוצה.",
        ],
        [
          "מה ההבדל בין קופת גמל לקרן השתלמות?",
          "קופת גמל היא חיסכון ארוך טווח; קרן השתלמות היא חיסכון עובד-מעביד עם נזילות מוקדמת יותר.",
        ],
        ["מע״מ נכתב עם גרש?", "כן, מע״מ עם גרשיים כפולים (״), לא עם גרש בודד."],
        [
          "מי קובע את תרגום המונחים?",
          "docs/i18n/glossary.md; הבדיקה tests/i18n-glossary.test.ts נועלת את המונחים המרכזיים.",
        ],
      ],
      sources: [
        ["מילון המוצר", "docs/i18n/glossary.md"],
        ["מונחי מס וזכויות", "docs/features.md"],
      ],
    },
    en: {
      title: "Glossary",
      desc: "Financial and product terms in Hebrew and English, with Penny's own definition and a link to the deep page.",
      h1: "Glossary.",
      lead: "The same term can mean different things in different products. Here is the definition Penny uses, including the fixed Hebrew terms (pension, provident fund, study fund, credit points, VAT, mortgage, severance).",
      sections: [
        {
          h: "Core terms",
          p: "The terms that appear on every page and every screen.",
          table: {
            caption: "Core",
            head: ["Term", "Definition"],
            rows: [
              [
                "Account",
                "A source of money with an identity and a balance: a bank, card, loan, investment or pension.",
              ],
              ["Balance", "The state of an account at a moment in time."],
              [
                "Transaction",
                "A change to a balance on a date: a charge, refund, deposit or withdrawal.",
              ],
              ["Cash flow", "Income minus spending over a period."],
              [
                "Internal transfer",
                "A movement between two of your own accounts; neither income nor expense.",
              ],
              ["Refund", "A reversal of an earlier expense, linked to it."],
              ["Split", "One transaction divided between several categories or owners."],
              ["Category", "The kind of expense, with a group and subcategory."],
              ["Tag", "A free context that crosses categories."],
              ["Owner", "The profile that spent the money."],
              ["Net worth", "Assets minus liabilities."],
              [
                "FI",
                "Financial independence: a portfolio that funds annual spending at a chosen withdrawal rate.",
              ],
            ],
          },
        },
        {
          h: "Israeli terms",
          p: "Terms that must appear in their fixed form because they are official or product names.",
          table: {
            caption: "Israel",
            head: ["Term", "Definition"],
            rows: [
              ["Pension (פנסיה)", "Retirement savings, annuity or capital; one yod in Hebrew."],
              ["Provident fund (קופת גמל)", "A long-term savings fund; not a pension."],
              [
                "Study fund (קרן השתלמות)",
                "An employee-employer savings fund, usually liquid after six years.",
              ],
              ["Credit points (נקודות זיכוי)", "An income-tax discount based on personal status."],
              ["VAT (מע״מ)", "Value-added tax, written with a double gershayim."],
              ["Income tax (מס הכנסה)", "Tax on personal income."],
              ["National Insurance (ביטוח לאומי)", "National Insurance contributions."],
              ["Severance pay (פיצויי פיטורים)", "A payment when employment ends."],
              ["Mortgage (משכנתה)", "A loan to buy a home; the app's standard spelling."],
            ],
          },
        },
        {
          h: "Product terms",
          p: "Concepts tied to how Penny works.",
          table: {
            caption: "Product",
            head: ["Term", "Definition"],
            rows: [
              ["Sync", "Pulling data from a bank or card into an account."],
              ["Import", "Taking in a statement file or a table."],
              ["Smart sheet", "A pasted table you map, check for duplicates and save."],
              ["Merchant memory", "The last category you corrected for a merchant."],
              ["Rule", "A fixed category, tag and owner for a merchant."],
              ["Asset", "A home, fund, portfolio, pension or cash."],
              ["Liability", "A loan, mortgage or card balance."],
              ["Goal", "A sum you are saving toward."],
            ],
          },
        },
        {
          h: "How the glossary is used",
          p: "Every documentation page uses these definitions. Machine translation of a financial term can change its meaning, so these terms are never translated word for word.",
          callout: {
            kind: "tip",
            text: "When a term is missing, suggest it on GitHub Issues. The internal glossary lives in docs/i18n/glossary.md and is the source of truth for translation.",
          },
        },
      ],
      faq: [
        [
          "Why one yod in the Hebrew word for pension?",
          "That is the fixed spelling in the product glossary and the interface; the double-yod form is a common misspelling.",
        ],
        [
          "What is the difference between a provident fund and a study fund?",
          "A provident fund is long-term savings; a study fund is employee-employer savings that becomes liquid earlier.",
        ],
        [
          "Is VAT written with a gershayim?",
          "Yes, מע״מ with a double gershayim (״), not a straight quote.",
        ],
        [
          "Who decides the terminology?",
          "docs/i18n/glossary.md; tests/i18n-glossary.test.ts pins the main terms.",
        ],
      ],
      sources: [
        ["Product glossary", "docs/i18n/glossary.md"],
        ["Tax and rights terms", "docs/features.md"],
      ],
    },
  },
  {
    slug: "accounts",
    section: "data",
    order: 5,
    level: "start",
    related: ["transactions", "bank-sync", "net-worth-and-goals"],
    features: ["banks", "networth", "budgets"],
    guides: ["connect-your-first-bank", "net-worth-goals-and-fi"],
    he: {
      title: "חשבונות",
      desc: "עץ החשבונות, התאמת יתרה, כרטיסים והלוואות, ארכיון והחרגה, ודירוג אשראי.",
      h1: "חשבונות: כל מקור כסף, במקום אחד.",
      lead: "חשבון הוא היחידה שממנה נגזרים יתרות, תזרים ושווי נקי. כאן מוסברים סוגי החשבונות, איך יתרה מתעדכנת, ומתי מחריגים או מארכיונים חשבון.",
      sections: [
        {
          h: "עץ החשבונות",
          p: "המסך מציג עץ לפי קבוצות: עו״ש, חסכונות, כרטיסי אשראי, הלוואות, השקעות ופנסיה. לכל קבוצה סכום, ולכל חשבון יתרה ותנועות משלו. חשבון יכול להיות מסונכרן, מיובא או ידני.",
          list: [
            "חשבון מסונכרן מתעדכן מהבנק או מחברת הכרטיס.",
            "חשבון מיובא מקבל תנועות מקבצים.",
            "חשבון ידני (למשל מזומן או נכס) מתעדכן בעריכה ידנית.",
          ],
        },
        {
          h: "התאמת יתרה",
          p: "יתרת הבנק המסונכרנת היא מקור האמת. אם יש פער מול היתרה שאתם מכירים, בודקים אם חסרה תנועה, אם יש תנועה כפולה, ואם העברות פנימיות לא סומנו. אין ״תיקון״ אוטומטי של יתרה; כל שינוי מגיע מתנועה.",
          example: {
            title: "פער של 250 ₪",
            p: "היתרה במסך 4,250 ₪, ובבנק 4,000 ₪. נמצאה תנועה של 250 ₪ שמסומנת כהעברה פנימית ל״חסכון״, אבל חשבון החסכון לא קיים ב-Penny. מרגע שמוסיפים את חשבון החסכון או מבטלים את סימון ההעברה, הפער מוסבר.",
          },
        },
        {
          h: "כרטיסים והלוואות",
          p: "כרטיס אשראי הוא חשבון התחייבות, והיתרה שלו היא מה שצריך לשלם. תשלום הכרטיס הוא העברה פנימית מהעו״ש לחשבון הכרטיס. הלוואה היא התחייבות עם יתרה, ריבית ותשלומים; תשלום הלוואה אינו הוצאה אם הוא מחזיר קרן, אבל הריבית היא הוצאה.",
          callout: {
            kind: "note",
            text: "כשתשלום כרטיס לא מסומן כהעברה, הוא עלול להיספר פעמיים: פעם כחיוב הכרטיס ופעם כהוצאת העו״ש.",
          },
        },
        {
          h: "ארכיון והחרגה",
          p: "ארכיון מסתיר חשבון שהפסיק להיות פעיל בלי למחוק את ההיסטוריה. החרגה מוציאה חשבון מהתזרים ומהשווי הנקי, אבל משאירה אותו ברשימה ובתנועות. חשבון מוחרג שימושי לחשבון שמישהו אחר מנהל או לחשבון שאינו של משק הבית.",
          table: {
            caption: "הבדל בין ארכיון להחרגה",
            head: ["פעולה", "מופיע ברשימה", "נכלל בסכומים"],
            rows: [
              ["פעיל", "כן", "כן"],
              ["בארכיון", "מוסתר כברירת מחדל", "לא"],
              ["מוחרג", "כן", "לא"],
            ],
          },
        },
        {
          h: "דירוג אשראי",
          p: "אם מזינים דירוג אשראי, Penny שומרת היסטוריה ומציגה מגמה לאורך זמן. הדירוג הוא נתון חיצוני; Penny לא מחשבת אותו ולא מפרשת אותו כייעוץ.",
        },
        {
          h: "מקרי קצה",
          p: "חשבון שנסגר נשאר עם תנועות ההיסטוריה. שני חשבונות עם אותן ארבע ספרות אחרונות נשמרים בנפרד לפי זהות ספק וחשבון. חשבון במטבע זר מוצג במטבעו, ורק היתר שלו בשקלים נכנס לשווי הנקי כשקיים שער.",
        },
      ],
      faq: [
        [
          "אפשר למחוק חשבון?",
          "עדיף ארכיון. מחיקה מוציאה את החשבון ואת תנועותיו מהתצוגה, ולכן מאבדת היסטוריה.",
        ],
        ["למה חשבון לא מופיע בשווי הנקי?", "ייתכן שהוא מוחרג, או שאין לו יתרה בשקלים או שער המרה."],
        ["איך מוסיפים חשבון מזומן?", "כחשבון ידני; התנועות בו נרשמות ידנית ונערכות תמיד."],
        ["תשלום הלוואה נחשב הוצאה?", "רק החלק של הריבית. החזר קרן מקטין התחייבות ואינו הוצאה."],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["סכימת נתונים", "docs/schema.md"],
        ["סנכרון ובנקים", "docs/connections.md"],
      ],
    },
    en: {
      title: "Accounts",
      desc: "The account tree, balance reconciliation, cards and loans, archive and exclusion, and credit score.",
      h1: "Accounts: every source of money, in one place.",
      lead: "The account is the unit from which balances, cash flow and net worth follow. This page explains the kinds of accounts, how a balance updates, and when to archive or exclude one.",
      sections: [
        {
          h: "The account tree",
          p: "The screen shows a tree by group: checking, savings, credit cards, loans, investments and pension. Each group has a total, and each account has its own balance and transactions. An account can be synced, imported or manual.",
          list: [
            "A synced account updates from the bank or card company.",
            "An imported account receives transactions from files.",
            "A manual account (cash, for example, or an asset) updates by hand.",
          ],
        },
        {
          h: "Reconciling a balance",
          p: "The synced bank balance is the source of truth. If it differs from the balance you know, check whether a transaction is missing, duplicated, or an internal transfer is unmarked. There is no automatic balance 'fix'; every change comes from a transaction.",
          example: {
            title: "A ₪250 gap",
            p: "The screen shows ₪4,250 and the bank shows ₪4,000. A ₪250 transaction is marked as an internal transfer to a savings account that does not exist in Penny. Once the savings account is added, or the transfer mark removed, the gap is explained.",
          },
        },
        {
          h: "Cards and loans",
          p: "A credit card is a liability account, and its balance is what you have to pay. Paying the card is an internal transfer from checking to the card account. A loan is a liability with a balance, interest and payments; a loan payment is not an expense when it repays principal, but the interest is.",
          callout: {
            kind: "note",
            text: "When a card payment is not marked as a transfer it can be counted twice: once as the card charge and once as a checking expense.",
          },
        },
        {
          h: "Archive and exclusion",
          p: "Archiving hides an account that is no longer active without deleting its history. Excluding takes an account out of cash flow and net worth while leaving it in the list and in transactions. An excluded account suits one someone else manages, or one that is not the household's.",
          table: {
            caption: "Archive versus exclude",
            head: ["Action", "In the list", "In totals"],
            rows: [
              ["Active", "Yes", "Yes"],
              ["Archived", "Hidden by default", "No"],
              ["Excluded", "Yes", "No"],
            ],
          },
        },
        {
          h: "Credit score",
          p: "If you enter a credit score, Penny keeps the history and shows the trend over time. The score is external data; Penny does not compute or interpret it as advice.",
        },
        {
          h: "Edge cases",
          p: "A closed account keeps its historical transactions. Two accounts with the same last four digits are kept apart by provider and account identity. A foreign-currency account is shown in its own currency, and only its shekel value enters net worth when a rate exists.",
        },
      ],
      faq: [
        [
          "Can I delete an account?",
          "Prefer archiving. Deleting removes the account and its transactions from view, and loses history.",
        ],
        [
          "Why is an account missing from net worth?",
          "It may be excluded, or have no shekel balance or exchange rate.",
        ],
        [
          "How do I add a cash account?",
          "As a manual account; transactions in it are entered and edited by hand.",
        ],
        [
          "Is a loan payment an expense?",
          "Only the interest part. Repaying principal reduces a liability and is not an expense.",
        ],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Data schema", "docs/schema.md"],
        ["Connections", "docs/connections.md"],
      ],
    },
  },
  {
    slug: "transactions",
    section: "data",
    order: 6,
    level: "start",
    related: ["transfers-and-refunds", "rules-and-categorization", "import-files"],
    features: ["transactions", "import", "budgets"],
    guides: ["move-from-excel-or-another-app", "teach-penny-your-rules"],
    he: {
      title: "תנועות",
      desc: "רשימה, חיפוש וסינון, עריכה מרובה, מזומן וקבלות, תשלומים וממתין, וייצוא CSV או OFX.",
      h1: "תנועות: כל שקל, עם ההקשר שלו.",
      lead: "התנועה היא רשומה אחת של שינוי ביתרה. עמוד זה מסביר איך מוצאים, מסננים ועורכים תנועות, ואיך תנועה ידנית, תשלום או קבלה משתלבים בתמונה.",
      sections: [
        {
          h: "הרשימה והסינון",
          p: "התנועות מוצגות לפי שבוע עם סיכום לכל שבוע ולכל חודש. אפשר לחפש טקסט חופשי, לסנן לפי חשבון, קטגוריה, תגית, בעלים, סוג וטווח תאריכים, ולעבור לטבלת ציר חודשית.",
          list: [
            "חיפוש חופשי בשם בית העסק, בהערה ובסכום.",
            "סינון לפי קטגוריה, תגית, בעלים וסוג (הוצאה, הכנסה, העברה, זיכוי).",
            "עריכה של כמה תנועות יחד: קטגוריה, תגית, בעלים או החרגה.",
            "תור ״לבדיקה״ לתנועות שעוד לא סווגו.",
          ],
        },
        {
          h: "מזומן, קבלות ותנועות ידניות",
          p: "הוצאה במזומן נרשמת במסך קצר שמתחיל מהסכום. אפשר לצרף קבלה, להוסיף הערה, לבחור קטגוריה ובעלים. תנועה ידנית נשארת ניתנת לעריכה גם אחרי שנשמרה.",
        },
        {
          h: "תשלומים וממתין",
          p: "עסקה בתשלומים נשמרת עם מספר התשלומים והחיוב החודשי. Beta: יתרת התשלומים מוצגת בתובנות ובתחזית. תנועה שממתינה להשלמה (למשל חיוב שטרם נגבה) מוצגת בנפרד ולא נספרת פעמיים.",
          example: {
            title: "תשלומים בתזרים",
            p: "קנייה של 1,200 ₪ ב-12 תשלומים של 100 ₪. ההוצאה בתזרים החודשי גדלה ב-100 ₪ ולא ב-1,200 ₪; היתרה שנותרה לתשלום מוצגת כ-1,100 ₪ אחרי התשלום הראשון.",
          },
        },
        {
          h: "ייצוא",
          p: "כל התנועות מיוצאות ל-CSV או ל-OFX, כולל תאריך, תיאור, סכום, מטבע, חשבון, קטגוריה, תגיות ובעלים. הייצוא אינו מוצפן; אם צריך גיבוי מלא, משתמשים בגיבוי המוצפן.",
          callout: {
            kind: "warn",
            text: "קובץ CSV או OFX אינו מוצפן. אין לשלוח אותו במייל או להעלות אותו לשירות ציבורי בלי להגן עליו.",
          },
        },
        {
          h: "מקרי קצה",
          p: "תנועה כפולה שמגיעה גם מסנכרון וגם מקובץ נשמרת פעם אחת, והעותק המסונכרן זוכה. תנועה שנמחקה היא מחיקה רכה: היא יוצאת מהסכומים אבל נשמרת במסד. תנועה מוחרגת נשארת ברשימה ומוצאת מהתזרים בלבד.",
        },
      ],
      faq: [
        [
          "אפשר לערוך הרבה תנועות יחד?",
          "כן. בוחרים כמה תנועות ומשנים קטגוריה, תגית, בעלים או החרגה בפעולה אחת.",
        ],
        [
          "מה קורה לתנועה שנמחקה?",
          "היא מסומנת כמחוקה, יוצאת מהסכומים, ונשארת במסד לצורכי היסטוריה ובדיקות.",
        ],
        ["אפשר לייצא את הנתונים?", "כן, ל-CSV ול-OFX. הייצוא אינו מוצפן."],
        ["איך מוסיפים קבלה?", "מצרפים אותה לתנועה; הקבלה נשמרת עם התנועה."],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["ייבוא", "docs/importing.md"],
        ["סכימת נתונים", "docs/schema.md"],
      ],
    },
    en: {
      title: "Transactions",
      desc: "The list, search and filters, bulk edit, cash and receipts, installments and pending rows, and CSV or OFX export.",
      h1: "Transactions: every shekel, with its context.",
      lead: "A transaction is a single record of a change to a balance. This page explains how to find, filter and edit transactions, and how a manual row, an installment or a receipt fits the picture.",
      sections: [
        {
          h: "The list and filters",
          p: "Transactions are grouped by week with a total for each week and month. You can search free text, filter by account, category, tag, owner, kind and date range, and open a monthly pivot table.",
          list: [
            "Free search across merchant name, note and amount.",
            "Filters by category, tag, owner and kind (expense, income, transfer, refund).",
            "Bulk edit several transactions: category, tag, owner or exclusion.",
            "A review queue for rows that are not categorized yet.",
          ],
        },
        {
          h: "Cash, receipts and manual rows",
          p: "A cash expense is recorded in a short amount-first sheet. You can attach a receipt, add a note, and pick a category and owner. A manual transaction stays editable after it is saved.",
        },
        {
          h: "Installments and pending",
          p: "An installment purchase is stored with its number of payments and monthly charge. Beta: the remaining installments appear in insights and the forecast. A transaction waiting to settle (a charge not yet debited, for example) is shown separately and is not counted twice.",
          example: {
            title: "Installments in cash flow",
            p: "A ₪1,200 purchase in 12 payments of ₪100. This month's spending in cash flow grows by ₪100, not ₪1,200; the remaining balance shows as ₪1,100 after the first payment.",
          },
        },
        {
          h: "Export",
          p: "All transactions export to CSV or OFX, including date, description, amount, currency, account, category, tags and owner. The export is not encrypted; use the encrypted backup when you need a full backup.",
          callout: {
            kind: "warn",
            text: "A CSV or OFX file is not encrypted. Do not email it or upload it to a public service without protecting it.",
          },
        },
        {
          h: "Edge cases",
          p: "A duplicate arriving from both sync and a file is stored once, and the synced copy wins. A deleted transaction is soft-deleted: it leaves totals but stays in the database. An excluded transaction stays in the list and leaves only the cash flow.",
        },
      ],
      faq: [
        [
          "Can I edit many transactions at once?",
          "Yes. Select several and change category, tag, owner or exclusion in one action.",
        ],
        [
          "What happens to a deleted transaction?",
          "It is marked deleted, leaves totals, and remains in the database for history and checks.",
        ],
        ["Can I export the data?", "Yes, to CSV and OFX. The export is not encrypted."],
        [
          "How do I attach a receipt?",
          "Attach it to the transaction; the receipt is stored with the transaction.",
        ],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Importing", "docs/importing.md"],
        ["Data schema", "docs/schema.md"],
      ],
    },
  },
  {
    slug: "transfers-and-refunds",
    section: "data",
    order: 7,
    level: "mid",
    related: ["transactions", "accounts", "how-numbers-are-calculated"],
    features: ["transactions", "banks", "budgets"],
    guides: ["teach-penny-your-rules", "connect-your-first-bank"],
    he: {
      title: "העברות וזיכויים",
      desc: "העברות פנימיות, Out of wallet, תשלום הלוואה, קישור זיכוי להוצאה, ופיצול תנועה.",
      h1: "העברות וזיכויים: לא להכפיל, לא להחסיר.",
      lead: "שני סוגי תנועות גורמים לרוב אי-הדיוקים: העברה בין חשבונות וזיכוי על הוצאה. עמוד זה מסביר איך Penny מזהה אותם ואיך הסכומים נשארים נכונים.",
      sections: [
        {
          h: "העברה פנימית",
          p: "העברה בין שני חשבונות שלכם אינה הכנסה ואינה הוצאה. Penny מזהה אותה לפי סכום, תאריך וכיוון בשני חשבונות, או לפי סימון ידני. אם צד אחד חסר, ההעברה נשארת תנועה רגילה עד שמוסיפים את החשבון השני.",
          list: [
            "העברה מעו״ש לחסכון: מקטינה עו״ש ומגדילה חסכון, בלי לשנות את השווי הנקי.",
            "תשלום כרטיס: מעביר כסף לעו״ש אל חשבון הכרטיס.",
            "העברה בין בני משק בית: מסומנת כדי לא לספור אותה פעמיים.",
          ],
        },
        {
          h: "Out of wallet",
          p: "הוצאה ששולמה מחשבון שאינו מנוהל ב-Penny (למשל ארנק דיגיטלי או חשבון של צד שלישי) מסומנת כ-Out of wallet. היא נספרת כהוצאה בתזרים, אבל לא מקטינה יתרה של חשבון קיים.",
        },
        {
          h: "תשלום הלוואה",
          p: "תשלום הלוואה מתפצל לקרן ולריבית. הקרן מקטינה התחייבות, הריבית היא הוצאה. אם התשלום מוזן כתנועה אחת, Penny מציגה את שני החלקים לפי נתוני ההלוואה.",
          example: {
            title: "קרן מול ריבית",
            p: "תשלום חודשי 1,800 ₪ על הלוואה: 1,500 ₪ קרן ו-300 ₪ ריבית. ההוצאה בתזרים גדלה ב-300 ₪; היתרה שנותרה להחזיר קטנה ב-1,500 ₪.",
          },
        },
        {
          h: "קישור זיכוי",
          p: "זיכוי על קנייה מקושר לתנועה המקורית. אם הזיכוי מלא, ההוצאה מתבטלת; אם חלקי, היא מקטינה את ההוצאה. זיכוי בלי קישור נשאר הכנסה זמנית עד שמקשרים אותו.",
          callout: {
            kind: "tip",
            text: "זיכוי שלא קושר עלול להציג חודש רווחי מדי. חפשו זיכויים בתור ״לבדיקה״ וקשרו אותם להוצאה המקורית.",
          },
        },
        {
          h: "פיצול",
          p: "תנועה אחת יכולה להתחלק לכמה קטגוריות, בעלים או חלק עסקי. הפיצול לא משנה את הסכום הכולל; הוא רק מחלק אותו. סכום החלקים חייב להסתכם לסכום התנועה.",
        },
        {
          h: "מקרי קצה",
          p: "העברה ששני הצדדים שלה באותו חשבון היא כנראה כפילות. זיכוי חלקי שמגיע בשני תשלומים מקושר לשני החלקים. תשלום כרטיס שאינו מסומן כהעברה עלול להיספר פעמיים.",
        },
      ],
      faq: [
        [
          "למה ההעברה שלי נספרת כהוצאה?",
          "כנראה שהיא לא סומנה כהעברה פנימית, או שהחשבון השני חסר. בדקו את שני הצדדים.",
        ],
        [
          "אפשר לקשר זיכוי חלקי?",
          "כן. הזיכוי מקטין את ההוצאה בסכום הזיכוי, ולא בהכרח במלוא הסכום.",
        ],
        [
          "מה זה Out of wallet?",
          "הוצאה ששולמה מחשבון שאינו ב-Penny; היא נספרת בתזרים אבל לא מקטינה יתרה.",
        ],
        ["תשלום הלוואה הוא הוצאה?", "רק חלק הריבית. הקרן מקטינה התחייבות."],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["סכימת נתונים", "docs/schema.md"],
      ],
    },
    en: {
      title: "Transfers and refunds",
      desc: "Internal transfers, out-of-wallet spending, loan payments, linking a refund to an expense, and splitting a transaction.",
      h1: "Transfers and refunds: don't double it, don't drop it.",
      lead: "Two kinds of rows cause most inaccuracies: a move between accounts and a refund on an expense. This page explains how Penny recognizes them and keeps the totals right.",
      sections: [
        {
          h: "Internal transfer",
          p: "A move between two of your own accounts is neither income nor expense. Penny recognizes it from the amount, date and direction on two accounts, or from a manual mark. If one side is missing, the transfer stays an ordinary transaction until the other account is added.",
          list: [
            "Checking to savings: lowers checking and raises savings, without changing net worth.",
            "Card payment: moves money from checking to the card account.",
            "Between household members: marked so it is not counted twice.",
          ],
        },
        {
          h: "Out of wallet",
          p: "Spending paid from an account Penny does not manage (a digital wallet or a third party's account, for example) is marked out of wallet. It counts as an expense in cash flow but does not lower an existing account balance.",
        },
        {
          h: "Loan payment",
          p: "A loan payment splits into principal and interest. Principal reduces a liability; interest is an expense. When the payment is entered as one row, Penny shows the two parts from the loan data.",
          example: {
            title: "Principal versus interest",
            p: "A ₪1,800 monthly payment: ₪1,500 principal and ₪300 interest. Spending in cash flow grows by ₪300; the remaining balance falls by ₪1,500.",
          },
        },
        {
          h: "Linking a refund",
          p: "A refund on a purchase links to the original transaction. A full refund cancels the expense; a partial one reduces it. A refund with no link stays as temporary income until it is linked.",
          callout: {
            kind: "tip",
            text: "An unlinked refund can make a month look better than it was. Find refunds in the review queue and link them to the original expense.",
          },
        },
        {
          h: "Splitting",
          p: "One transaction can be divided between several categories, owners or a business share. A split does not change the overall amount; it only divides it. The parts must add up to the transaction amount.",
        },
        {
          h: "Edge cases",
          p: "A transfer whose two sides are on the same account is probably a duplicate. A partial refund arriving in two payments links to both parts. A card payment that is not marked as a transfer can be counted twice.",
        },
      ],
      faq: [
        [
          "Why is my transfer counted as an expense?",
          "It is probably not marked as an internal transfer, or the second account is missing. Check both sides.",
        ],
        [
          "Can I link a partial refund?",
          "Yes. The refund reduces the expense by the refunded amount, not necessarily the full amount.",
        ],
        [
          "What is out of wallet?",
          "An expense paid from an account not in Penny; it counts in cash flow but does not lower a balance.",
        ],
        ["Is a loan payment an expense?", "Only the interest part. Principal reduces a liability."],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Data schema", "docs/schema.md"],
      ],
    },
  },
  {
    slug: "rules-and-categorization",
    section: "data",
    order: 8,
    level: "mid",
    related: ["transactions", "ai-and-mcp", "import-files"],
    features: ["transactions", "ai", "budgets"],
    guides: ["teach-penny-your-rules", "move-from-excel-or-another-app"],
    he: {
      title: "כללים וסיווג",
      desc: "כללים, זיכרון בתי עסק, המילון המובנה, סדר הקדימות מול AI ומשפחות קטגוריות.",
      h1: "כללים וסיווג: פעם אחת, ואז אוטומטי.",
      lead: "רוב התנועות יכולות להסתדר בלי AI. עמוד זה מסביר איזה מקור סיווג קובע מתי, איך נשמר זיכרון בית עסק, ומה AI רואה רק בסוף.",
      sections: [
        {
          h: "סדר הקדימות",
          p: "כשתנועה חדשה מגיעה, Penny מנסה את המקורות לפי הסדר. הראשון שמוצא התאמה קובע, והבאים בתור לא דורסים אותו.",
          table: {
            caption: "מי קובע את הקטגוריה",
            head: ["סדר", "מקור", "מה הוא קובע"],
            rows: [
              ["1", "בחירה ידנית של המשתמש", "קטגוריה, תגיות ובעלים"],
              ["2", "כלל לבית עסק", "קטגוריה, תגיות ובעלים בכל סנכרון"],
              ["3", "זיכרון בית עסק", "הקטגוריה האחרונה שתוקנה"],
              ["4", "עמודת קטגוריה בקובץ", "קטגוריה מהייבוא"],
              ["5", "המילון המובנה", "כ-200 בתי עסק ישראליים"],
              ["6", "AI, אם הופעל", "רק את מה שנשאר"],
            ],
          },
        },
        {
          h: "כללים",
          p: "כלל קובע התנהגות קבועה לבית עסק חוזר: קטגוריה, תגיות ובעלים. כלל חל על סנכרון ועל ייבוא, וגובר על זיכרון בית עסק. אפשר לערוך או לכבות כלל בלי למחוק את התנועות שכבר סווגו.",
          example: {
            title: "כלל אחד חוסך עשרות תיקונים",
            p: "״סופר פארם״ חוזר כל שבוע. כלל שממפה אותו ל״בריאות וטיפוח״, תגית ״בית״ ובעלים ״דנה״ מסווג כל תנועה חדשה. בלי הכלל, כל תנועה הייתה מחכה בתור לבדיקה.",
          },
        },
        {
          h: "זיכרון בתי עסק",
          p: "כשמתקנים ידנית קטגוריה של בית עסק, Penny זוכרת את הבחירה לתנועות הבאות מאותו בית עסק. הזיכרון אינו כלל גורף; אפשר לשנות אותו בכל תנועה.",
        },
        {
          h: "המילון המובנה",
          p: "מילון של כ-200 בתי עסק ישראליים: סופרמרקטים, דלק, חשמל ומים, רשויות, קופות חולים, סלולר ועוד. המילון נותן קטגוריה התחלתית כשאין מידע אחר, ואינו מחליף כלל או תיקון שלכם.",
          callout: {
            kind: "note",
            text: "המילון משתמש במזהה קטגוריה יציב, ולכן קטגוריה משלכם באותו שם לא נדרסת. תיאור גנרי כמו ״עסקה״ לא מנוחש.",
          },
        },
        {
          h: "AI בסוף התור",
          p: "אם בחרתם ספק AI, הוא רואה רק תנועות שלא סווגו על ידי המקורות הקודמים. התשובה שלו נשמרת כקטגוריה רגילה שאפשר לתקן. בלי ספק AI, התנועות שנותרו מחכות בתור לבדיקה.",
        },
        {
          h: "משפחות קטגוריות",
          p: "קבוצה ותתי-קטגוריה חולקים משפחת צבעים, וכך אפשר לבחור קטגוריה לפי צבע, לפי א״ב או לפי קבוצה. אפשר ליצור קטגוריות משלכם; קטגוריה של הסוג הלא נכון (למשל קטגוריית הכנסה לתנועת הוצאה) נדחית.",
        },
        {
          h: "מקרי קצה",
          p: "תנועה עם שם בית עסק משתנה (למשל סניף אחר) יכולה שלא להתאים לכלל. תנועה שהועברה בין קטגוריות ידנית לא נדרסת בסנכרון הבא. תנועה מיובאת עם עמודת קטגוריה לא מחליפה כלל קיים.",
        },
      ],
      faq: [
        [
          "צריך AI כדי לסווג?",
          "לא. כללים, זיכרון והמילון מכסים את רוב התנועות; AI מטפל בשאר אם בחרתם בו.",
        ],
        ["כלל או זיכרון — מה קובע?", "כלל גובר. הזיכרון הוא ברירת מחדל לבית עסק שאין לו כלל."],
        ["אפשר לכבות כלל?", "כן, בלי למחוק את הסיווג שכבר נעשה."],
        ["AI רואה את כל התנועות?", "לא. הוא רואה רק את מה שלא סווג במקורות הקודמים."],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["ייבוא", "docs/importing.md"],
        ["מדיניות סיווג", "src/lib/import/categorize-policy.ts"],
      ],
    },
    en: {
      title: "Rules and categorization",
      desc: "Rules, merchant memory, the built-in dictionary, the priority order against AI, and category families.",
      h1: "Rules and categorization: once, then automatically.",
      lead: "Most transactions can be sorted without AI. This page explains which source decides, when, how merchant memory is kept, and what the AI only sees at the end.",
      sections: [
        {
          h: "The priority order",
          p: "When a new transaction arrives, Penny tries the sources in order. The first match decides, and later sources do not override it.",
          table: {
            caption: "Who sets the category",
            head: ["Order", "Source", "What it sets"],
            rows: [
              ["1", "A manual choice by the user", "Category, tags and owner"],
              ["2", "A rule for the merchant", "Category, tags and owner on every sync"],
              ["3", "Merchant memory", "The last category you corrected"],
              ["4", "A category column in the file", "A category from the import"],
              ["5", "The built-in dictionary", "About 200 Israeli merchants"],
              ["6", "AI, if enabled", "Only what is left"],
            ],
          },
        },
        {
          h: "Rules",
          p: "A rule fixes behavior for a recurring merchant: category, tags and owner. A rule applies to sync and import, and overrides merchant memory. You can edit or disable a rule without deleting transactions already categorized.",
          example: {
            title: "One rule saves dozens of fixes",
            p: "'Super-Pharm' recurs every week. A rule mapping it to 'Health and care', the tag 'home' and the owner 'Dana' sorts every new transaction. Without it, each one would wait in the review queue.",
          },
        },
        {
          h: "Merchant memory",
          p: "When you correct a merchant's category by hand, Penny remembers the choice for the next transactions from that merchant. The memory is not a global rule; you can change it on any transaction.",
        },
        {
          h: "The built-in dictionary",
          p: "A dictionary of about 200 Israeli merchants: supermarkets, fuel, electricity and water, municipalities, health funds, mobile and more. It gives a starting category when nothing else is known, and never replaces your rule or correction.",
          callout: {
            kind: "note",
            text: "The dictionary uses a stable category key, so your own category with the same name is not overwritten. A generic description such as 'transaction' is not guessed.",
          },
        },
        {
          h: "AI at the end of the queue",
          p: "If you chose an AI provider, it sees only transactions the earlier sources did not categorize. Its answer is stored as an ordinary category you can correct. With no AI, the remaining rows wait in the review queue.",
        },
        {
          h: "Category families",
          p: "A group and its subcategories share a color family, so you can pick a category by color, A-Z or group. You can create your own categories; a category of the wrong kind (an income category on an expense, for example) is rejected.",
        },
        {
          h: "Edge cases",
          p: "A merchant whose name changes (another branch, for example) may not match a rule. A transaction you moved by hand is not overwritten on the next sync. An imported row with a category column does not replace an existing rule.",
        },
      ],
      faq: [
        [
          "Do I need AI to categorize?",
          "No. Rules, memory and the dictionary cover most transactions; AI handles the rest if you chose one.",
        ],
        [
          "A rule or memory: which wins?",
          "The rule wins. Memory is the default for a merchant with no rule.",
        ],
        ["Can I turn a rule off?", "Yes, without deleting the categorization already done."],
        [
          "Does AI see every transaction?",
          "No. It sees only what the earlier sources did not categorize.",
        ],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Importing", "docs/importing.md"],
        ["Categorization policy", "src/lib/import/categorize-policy.ts"],
      ],
    },
  },
  {
    slug: "bank-sync",
    section: "data",
    order: 9,
    level: "mid",
    related: ["import-files", "accounts", "privacy-and-security"],
    features: ["banks", "import", "privacy"],
    guides: ["connect-your-first-bank", "troubleshoot-install-and-sync"],
    he: {
      title: "סנכרון בנקים",
      desc: "18 גופים, תזמון יומי, קוד חד-פעמי, RiseUp דרך API רשמי, ספקי BYOP חיצוניים, מצב בטא וכשלים, והגנת כפילויות.",
      h1: "סנכרון בנקים: אוטומטי, בתנאי שהוא עובד.",
      lead: "סנכרון מושך תנועות מבנק או מחברת כרטיס דרך הדפדפן, או דרך API של RiseUp או ספק BYOP חיצוני עם חשבון משלכם. הוא בבטא, תלוי באתר הבנק, ותמיד יש לו חלופה: קובץ.",
      sections: [
        {
          h: "מה נתמך",
          p: "18 גופים: 14 בנקים (פועלים, לאומי, דיסקונט, מזרחי טפחות, מרכנתיל, הבינלאומי, אוצר החייל, פאג״י, יהב, מסד, יוניון, One Zero, ביחד בשבילה, בתשדא״ה) ו-4 חברות כרטיסים (ישראכרט, ויזה כאל, מקס, אמריקן אקספרס). בנוסף, RiseUp דרך API רשמי וספקי BYOP חיצוניים (חשבון ואסימון משלכם).",
        },
        {
          h: "תזמון ו-OTP",
          p: "הסנכרון האוטומטי רץ פעם ביום כשהמחשב דלוק. סנכרון יזום זמין מחשבונות וייבוא. בנק שדורש קוד חד-פעמי מבקש אותו במהלך הסנכרון; לאחר אימות ראשון נשמר אסימון, ולכן בסנכרונים הבאים בדרך כלל אין צורך בקוד חדש.",
          callout: {
            kind: "warn",
            text: "זהו סנכרון בבטא ואינו שירות רשמי של הבנק. משיכת נתונים מאתר הבנק עלולה להפר את תנאי השימוש. אל תכבו אימות דו-שלבי כדי לחבר.",
          },
        },
        {
          h: "ספקי BYOP וחיבורים חיצוניים",
          p: "חיבורים פתוחים קיימים רק כספקי BYOP חיצוניים: אתם מביאים חשבון או אסימון משלכם והספק מחזיק בהם. Penny אינה ספק בנקאות פתוחה ואינה מתווכת בין הבנק לספק.",
        },
        {
          h: "RiseUp דרך ה-API הרשמי",
          p: "ל-RiseUp יש API רשמי לקריאה עם Personal Access Token (תוקף 30 יום, סקופי קריאה בלבד). Penny קוראת דרכו את כל סוגי הנתונים הנתמכים — תנועות, תקציב, תזרים, יתרות, משכנתאות, הלוואות, חיסכון והשקעות — בקריאה בלבד. סקופ budget:write או כלי MCP שאינם לקריאה אינם נשלחים. האסימון נשמר מוצפן, ואין כאן שותפות או אישור מטעם RiseUp.",
        },
        {
          h: "כשהסנכרון נכשל",
          p: "בנק יכול לשנות אתר ולשבור חיבור עד שמתקנים את הסקרייפר. Penny מציגה את השגיאה ומציעה קובץ. במקרים של דף חסימה של Cloudflare אפשר לנסות PENNY_DISABLE_CHROMIUM_SANDBOX=1, ולחלופין לייבא את החודש החסר.",
          list: [
            "בדקו ש-Chrome או Edge מותקן וכן שהמחשב מחובר.",
            "נסו סנכרון יזום אחד, וקראו את הודעת השגיאה.",
            "ייבאו קובץ תנועות לחודש החסר; הנתונים לא הולכים לאיבוד.",
            "אם הבנק שולח קוד, ודאו שהקוד הוזן בחלון הזמן.",
          ],
        },
        {
          h: "הגנת כפילויות",
          p: "תנועה שמגיעה גם מסנכרון וגם מקובץ נשמרת פעם אחת: אותו חשבון, אותו סכום, עד יום הפרש. העותק המסונכרן זוכה ושומר על קטגוריה, הערות ותגיות. ייבוא חוזר של אותו קובץ לא יוצר כפילויות נוספות.",
          example: {
            title: "אותו חיוב, שני מקורות",
            p: "חיוב של 89.90 ₪ ב״רמי לוי״ מגיע מהסנכרון בתאריך 3.3 ומקובץ כרטיס בתאריך 4.3. Penny שומרת שורה אחת, מסמנת אותה כמסונכרנת, ולא מכפילה את ההוצאה.",
          },
        },
        {
          h: "מקרי קצה",
          p: "סנכרון באמצע ריצה שמתנתק משלים חלקית; הריצה הבאה ממשיכה מהמקום שבו עצרה. חשבון שנסגר מפסיק להתעדכן. שני ספקים עם אותן ארבע ספרות נשמרים בנפרד לפי זהות ספק וחשבון.",
        },
      ],
      faq: [
        [
          "הבנק שלי לא ברשימה. מה עושים?",
          "מייבאים קובץ תנועות. כל קובץ עם תאריך, תיאור וסכום מתאים, וגם גיליון חכם.",
        ],
        [
          "למה מבקשים קוד חד-פעמי?",
          "הבנק דורש אימות. אחרי אימות ראשון נשמר אסימון, ולרוב אין צורך בקוד בכל סנכרון.",
        ],
        [
          "הסנכרון שבור אחרי עדכון של הבנק?",
          "זו מגבלה ידועה של בטא. מייבאים קובץ עד שהסקרייפר מתעדכן.",
        ],
        [
          "אפשר סנכרון בלי סיסמה?",
          "לא דרך Penny עצמה. חיבור בלי סיסמה לבנק זמין רק אם אתם משתמשים בספק BYOP חיצוני עם חשבון משלכם.",
        ],
        [
          "אפשר לקרוא נתונים מ-RiseUp?",
          "כן, דרך ה-MCP/API הרשמי שלה עם Personal Access Token שלכם, בקריאה בלבד. זו אינה שותפות או אישור מטעם RiseUp.",
        ],
      ],
      sources: [
        ["חיבורים", "docs/connections.md"],
        ["חיבורים וספריות", "docs/connections.md"],
        ["אבטחה", "docs/security.md"],
      ],
    },
    en: {
      title: "Bank sync",
      desc: "18 institutions, the daily schedule, one-time codes, RiseUp through its official API, external BYOP providers, beta status and failures, and duplicate protection.",
      h1: "Bank sync: automatic, as long as it works.",
      lead: "Sync pulls transactions from a bank or card company through the browser, or through the RiseUp API or an external BYOP provider with your own account. It is beta, it depends on the bank's website, and it always has a fallback: a file.",
      sections: [
        {
          h: "What is supported",
          p: "18 institutions: 14 banks (Hapoalim, Leumi, Discount, Mizrahi Tefahot, Mercantile, FIBI, Otsar Hahayal, Pagi, Yahav, Massad, Union, One Zero, Beyahad Bishvilha, Behatsdaa) and 4 card companies (Isracard, Visa Cal, Max, American Express). There is also RiseUp through its official API and external BYOP providers (your own account and token).",
        },
        {
          h: "Schedule and OTP",
          p: "Automatic sync runs once a day while the computer is on. A manual sync is available from Accounts and import. A bank that requires a one-time code asks for it during the sync; after the first verification a token is kept, so later syncs usually need no new code.",
          callout: {
            kind: "warn",
            text: "This is a beta sync and not an official bank service. Pulling data from a bank website may break its terms of use. Do not turn off two-factor authentication to connect.",
          },
        },
        {
          h: "BYOP providers and external connections",
          p: "Open-banking connections exist only as external BYOP providers: you bring your own account or token and the provider holds them. Penny is not an open-banking provider and does not mediate between your bank and the provider.",
        },
        {
          h: "RiseUp through its official API",
          p: "RiseUp publishes an official read-only API reached with a Personal Access Token (30 days, read scopes only). Penny reads every supported data type through it — transactions, budget, cashflow, balances, mortgages, loans, savings and investments — read-only. The budget:write scope and non-read MCP tools are never sent. The token is stored encrypted on your computer, and this is not a partnership or endorsement by RiseUp.",
        },
        {
          h: "When a sync fails",
          p: "A bank can change its site and break a connection until the scraper is fixed. Penny shows the error and offers a file. For a Cloudflare challenge page, try PENNY_DISABLE_CHROMIUM_SANDBOX=1, or import the missing month.",
          list: [
            "Check that Chrome or Edge is installed and the computer is online.",
            "Try one manual sync and read the error message.",
            "Import a statement file for the missing month; the data is not lost.",
            "If the bank sends a code, enter it within the time window.",
          ],
        },
        {
          h: "Duplicate protection",
          p: "A transaction arriving from both sync and a file is stored once: same account, same amount, up to a day apart. The synced copy wins and keeps its category, notes and tags. Importing the same file again does not create more duplicates.",
          example: {
            title: "The same charge, two sources",
            p: "An ₪89.90 charge at Rami Levy arrives from sync on 3 March and from a card file on 4 March. Penny keeps one row, marks it as synced, and does not double the expense.",
          },
        },
        {
          h: "Edge cases",
          p: "A sync that disconnects mid-run completes partially; the next run continues from where it stopped. A closed account stops updating. Two providers with the same last four digits are kept apart by provider and account identity.",
        },
      ],
      faq: [
        [
          "My bank isn't listed. What now?",
          "Import a statement file. Any file with a date, description and amount works, and so does the smart sheet.",
        ],
        [
          "Why does it ask for a one-time code?",
          "The bank requires verification. After the first one a token is kept, so most later syncs need no code.",
        ],
        [
          "Sync broke after the bank changed its site?",
          "That is a known beta limitation. Import a file until the scraper is updated.",
        ],
        [
          "Can I sync without a password?",
          "Not through Penny itself. Passwordless bank access exists only through an external BYOP provider with your own account.",
        ],
        [
          "Can I read data from RiseUp?",
          "Yes, through RiseUp's official MCP/API with your own Personal Access Token, read-only. This is not a partnership or endorsement by RiseUp.",
        ],
      ],
      sources: [
        ["Connections", "docs/connections.md"],
        ["Connections and libraries", "docs/connections.md"],
        ["Security", "docs/security.md"],
      ],
    },
  },
  {
    slug: "import-files",
    section: "data",
    order: 10,
    level: "mid",
    related: ["bank-sync", "transactions", "rules-and-categorization"],
    features: ["import", "banks", "transactions"],
    guides: ["import-statements-and-smart-sheet", "move-from-excel-or-another-app"],
    he: {
      title: "ייבוא קבצים",
      desc: "CSV, XLSX ו-XLS, תיקיית ייבוא, גיליון חכם, PDF וצילום, כפילויות לכל חשבון וביטול.",
      h1: "ייבוא קבצים: כשהבנק לא משתף פעולה.",
      lead: "ייבוא הוא הדרך הבטוחה והיציבה להכניס נתונים: קובץ מהבנק, טבלה מהאקסל או צילום. עמוד זה מסביר אילו פורמטים נתמכים, איך נבדקות כפילויות, ואיך מבטלים ייבוא.",
      sections: [
        {
          h: "פורמטים ומקורות",
          p: "אפשר להעלות CSV, XLSX, OFX/QFX או XLS אמיתי (שלפעמים הוא בעצם HTML), קובץ JSON שהוא מערך של תנועות, להדביק טבלה מהאקסל או מהגוגל שיטס, ולשלוח PDF או צילום דרך מסלול AI. קובץ ששמים בתיקיית הייבוא מיובא לבד.",
          table: {
            caption: "מה נתמך",
            head: ["פורמט", "מתאים ל", "הערה"],
            rows: [
              ["CSV / XLSX / XLS", "דפי בנק וכרטיס", "זיהוי כותרות אוטומטי"],
              ["גיליון חכם", "טבלה שהודבקה או הוקלדה", "כל תא ניתן לעריכה"],
              ["PDF / צילום", "קבלות ודוחות", "דרך מסלול AI, אם הופעל"],
              ["OFX / QFX", "חשבונות בנק", "נתמך בייבוא"],
              ["JSON", "ייצוא מאפליקציית סקרייפר", "preset עם העמודות המוכרות"],
            ],
          },
        },
        {
          h: "תיקיית ייבוא",
          p: "Penny עוקבת אחרי תיקיית ייבוא עם תת-תיקייה לכל חשבון, למשל max (1234). קובץ שנכנס מיובא ועובר ל-imported/, או ל-failed/ עם הערה שמסבירה למה. לחשבון שאינו מסונכרן יוצרים תיקייה בשמו.",
        },
        {
          h: "גיליון חכם",
          p: "מדביקים טבלה כמו שהיא. שורת כותרת מזוהה לבד (תאריך, תיאור, סכום, סוג, חשבון, קטגוריה, תגיות, בעלים, אחוז עסקי, הערה), ובלעדיה Penny מבקשת למפות עמודות. כל תא ניתן לעריכה; Enter יורד שורה ו-Ctrl+D מעתיק את התא שמעל.",
          list: [
            "החשבון שנבחר לכל שורה קובע איך היא נשמרת.",
            "תנועה קיימת באותו חשבון (אותו סכום, עד יום) מסומנת ומדולגת.",
            "אפשר להוריד תבנית CSV או להעתיק את שורת הכותרת.",
            "אחרי שמירה אפשר לבטל את כל הייבוא בבת אחת.",
          ],
        },
        {
          h: "כפילויות וביטול",
          p: "כפילויות מותאמות אחת לאחת לפי חשבון, סכום, תאריך ±1 יום, דמיון תיאור ומזהה. כפילות אפשרית לא מדולגת בשקט. ביטול ייבוא מוחק את השורות שיובאו, אבל שומר שורות שהסנכרון אימץ, כולל הקטגוריה, ההערות והתגיות שלכם.",
          example: {
            title: "ייבוא כפול",
            p: "מייבאים את אותו קובץ כרטיס פעמיים. בייבוא השני כל שורה מזוהה ככפילות לפי סכום ותאריך, מסומנת, ולא נשמרת. אם בכל זאת כוללים שורה, היא נשמרת בכוונה.",
          },
        },
        {
          h: "דוח פנסיה",
          p: "דוח סוכן או יועץ (פנסיה, קרן השתלמות, קופת גמל והביטוח שבתוכן) מיובא כ-JSON. כל מוצר נכנס לנכסים עם שווי מתאריך הדוח, דמי ניהול והפקדה חודשית, וכל פוליסה נכנסת לביטוחים. הדוח נבדק מול סכום הסיכום שלו; ייבוא חוזר מעדכן ולא מכפיל.",
          callout: {
            kind: "note",
            text: "Penny אינה קוראת PDF של דוח פנסיה. כל כלי שמפיק JSON לפי public/pension-report.example.json מתאים.",
          },
        },
        {
          h: "מקרי קצה",
          p: "קובץ שלא ניתן לפענח מופיע בתיבת ממתינים, ומשם אפשר לפתוח, לנסות שוב או להתעלם. תנועה שמגיעה גם מסנכרון וגם מקובץ נשמרת פעם אחת. ייבוא של קובץ זהה מחזיר 409 עם מזהה האצווה הקודמת, אלא אם מכריחים.",
        },
      ],
      faq: [
        [
          "אילו פורמטים נתמכים?",
          "CSV, XLSX, XLS אמיתי, JSON של ייצוא סקרייפר, גיליון חכם, OFX/QFX, ו-PDF או צילום דרך AI.",
        ],
        ["מה קורה לקובץ בתיקיית הייבוא?", "הוא מיובא ועובר ל-imported/, או ל-failed/ עם הערה."],
        ["אפשר לבטל ייבוא?", "כן, אצווה אחת או כל חלקי קובץ גדול. שורות שהסנכרון אימץ נשארות."],
        ["ייבוא כפול יוצר כפילויות?", "לא. אותו קובץ מזוהה, והשורות מסומנות כדפליקט."],
      ],
      sources: [
        ["ייבוא", "docs/importing.md"],
        ["דוח פנסיה", "docs/pension-report.md"],
        ["תכונות המוצר", "docs/features.md"],
      ],
    },
    en: {
      title: "Importing files",
      desc: "CSV, XLSX and XLS, the import folder, the smart sheet, PDF and photo, per-account duplicates, and undo.",
      h1: "Importing files: when the bank won't cooperate.",
      lead: "Import is the safe, stable way to get data in: a bank file, an Excel table or a photo. This page explains the supported formats, how duplicates are checked, and how to undo an import.",
      sections: [
        {
          h: "Formats and sources",
          p: "Upload CSV, XLSX, OFX/QFX, a real XLS (which is sometimes HTML) or a JSON array of transactions, paste a table from Excel or Google Sheets, or send a PDF or photo through the AI-assisted route. A file you put in the import folder is imported by itself.",
          table: {
            caption: "What is supported",
            head: ["Format", "Best for", "Note"],
            rows: [
              ["CSV / XLSX / XLS", "Bank and card statements", "Header detection is automatic"],
              ["Smart sheet", "A pasted or typed table", "Every cell is editable"],
              ["PDF / photo", "Receipts and reports", "Through the AI route, if enabled"],
              ["OFX / QFX", "Bank accounts", "Supported on import"],
              ["JSON", "Bank scraper app export", "Preset with the known columns"],
            ],
          },
        },
        {
          h: "The import folder",
          p: "Penny watches an import folder with one subfolder per account, such as max (1234). A file dropped there is imported and moved to imported/, or to failed/ with a note explaining why. For an account that does not sync, create a folder named after it.",
        },
        {
          h: "The smart sheet",
          p: "Paste a table as it is. A header row is detected on its own (date, description, amount, kind, account, category, tags, owner, business percentage, memo); without one, Penny asks you to map columns. Every cell is editable; Enter moves down and Ctrl+D copies the cell above.",
          list: [
            "The account chosen per row decides how it is stored.",
            "A transaction already on that account (same amount, within a day) is marked and skipped.",
            "You can download a CSV template or copy the header row.",
            "After saving, the whole import can be undone at once.",
          ],
        },
        {
          h: "Duplicates and undo",
          p: "Duplicates are matched one-to-one by account, amount, date ±1 day, description similarity and reference. A possible duplicate is never skipped silently. Undo removes imported rows but keeps rows a sync adopted, including your category, notes and tags.",
          example: {
            title: "Importing twice",
            p: "You import the same card file twice. On the second import every row is recognized as a duplicate by amount and date, marked, and not saved. If you include a row anyway, it is saved on purpose.",
          },
        },
        {
          h: "Pension report",
          p: "An agent's or advisor's report (pension, study fund, provident fund and the insurance in them) is imported as JSON. Each product lands in assets with its value from the report date, management fees and monthly deposit, and each policy lands in insurance. The report is validated against its own summary; importing it again updates instead of duplicating.",
          callout: {
            kind: "note",
            text: "Penny does not read a pension-report PDF. Any tool that produces JSON following public/pension-report.example.json works.",
          },
        },
        {
          h: "Edge cases",
          p: "A file that cannot be parsed appears in the pending inbox, where you can open, retry or ignore it. A transaction arriving from both sync and a file is stored once. Importing an identical file returns 409 with the previous batch id unless you force it.",
        },
      ],
      faq: [
        [
          "Which formats are supported?",
          "CSV, XLSX, real XLS, JSON from a scraper export, the smart sheet, OFX/QFX, and PDF or photo through AI.",
        ],
        [
          "What happens to a file in the import folder?",
          "It is imported and moved to imported/, or to failed/ with a note.",
        ],
        [
          "Can I undo an import?",
          "Yes, one batch or every chunk of a large file. Rows a sync adopted are kept.",
        ],
        [
          "Does importing twice create duplicates?",
          "No. The same file is recognized, and rows are marked as duplicates.",
        ],
      ],
      sources: [
        ["Importing", "docs/importing.md"],
        ["Pension report", "docs/pension-report.md"],
        ["Product features", "docs/features.md"],
      ],
    },
  },
];
