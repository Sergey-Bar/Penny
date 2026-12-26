// The help page: one place that points at everything a stuck or curious visitor needs. Each link is [href, title, text].
const GH = "https://github.com/Sergey-Bar/Penny";
const DOCS = `${GH}/blob/main/docs`;

const help = {
  he: {
    title: "עזרה ומשאבים",
    desc: "כל מה שצריך כדי להתחיל או לפתור תקלה: התקנה, מדריכים, מסמכים מפורטים, עדכוני גרסה ואיך לדווח על בעיה.",
    h1: "עזרה ומשאבים.",
    lead: "זה פרויקט קוד פתוח בלי מוקד תמיכה. במקום זה, הכול כתוב ופתוח: מדריכים, מסמכים, ומקום לשאול ולדווח.",
    groups: [
      {
        id: "deep",
        h: "תיעוד מעמיק",
        p: "שכבת האסמכתא: איך Penny עובדת, איך כל מספר מחושב, ומה כל מונח אומר.",
        links: [
          ["docs.html", "מרכז מידע", "36 עמודי עומק בשמונה נושאים, עם חיפוש, טבלאות ונוסחאות."],
          [
            "docs-how-numbers-are-calculated.html",
            "איך המספרים מחושבים",
            "יתרה מול תזרים, תחזית, קצב תקציב, ציון בריאות, שווי נקי ו-FI.",
          ],
          [
            "docs-privacy-and-security.html",
            "פרטיות ואבטחה",
            "הצפנה, מנעול, מצב פרטים, מה יוצא מהמחשב ומודל האיומים.",
          ],
        ],
      },
      {
        id: "start",
        h: "מתחילים",
        p: "מתחילים בהתקנה, וממשיכים לפי הצורך עם מדריך קצר ומעשי.",
        links: [
          [
            "install.html",
            "הורדה והתקנה",
            "הצעדים לכל מערכת, מה צריך לפני שמתחילים, ומה מגדירים אחרי.",
          ],
          [
            "guides.html",
            "מדריכים",
            "צעד אחר צעד: חיבור בנק ראשון, מעבר מ-Excel, תקציב, פנסיה, גיבוי וטלגרם.",
          ],
        ],
      },
      {
        id: "quick",
        h: "הדברים שעושים ראשונים",
        p: "חמישה מדריכים קצרים, כל אחד עם התחלה וסוף.",
        links: [
          [
            "guide-connect-your-first-bank.html",
            "חיבור הבנק הראשון",
            "מהתחברות ועד תנועות ראשונות, כולל קוד חד-פעמי, RiseUp וספקי BYOP.",
          ],
          [
            "guide-import-statements-and-smart-sheet.html",
            "ייבוא דף בנק או טבלה",
            "קובץ, תיקיית ייבוא או גיליון חכם, עם בדיקת כפילויות וביטול.",
          ],
          [
            "guide-lock-the-app-and-use-your-phone.html",
            "מנעול והטלפון",
            "סיסמה, PIN או passkey, וגישה מהטלפון ברשת הביתית.",
          ],
          [
            "guide-backup-and-move-computers.html",
            "גיבוי ומעבר מחשב",
            "גיבוי מוצפן, שחזור, וייצוא לפני שמחליפים מחשב.",
          ],
          [
            "guide-troubleshoot-install-and-sync.html",
            "פתרון תקלות התקנה וסנכרון",
            "פורט תפוס, סנכרון שנכשל, Docker ולוגים.",
          ],
        ],
      },
      {
        id: "trouble",
        h: "משהו לא עובד",
        p: "רוב התקלות הן בהתקנה או בסנכרון עם בנק, ולרובן יש פתרון כתוב.",
        links: [
          [
            "install.html#trouble",
            "תקלות נפוצות",
            "אזהרות של Windows ו-Mac, סנכרון שנכשל, Docker, פורט תפוס ועוד.",
          ],
          [
            `${DOCS}/install.md#troubleshooting`,
            "פתרון תקלות מלא",
            "הרשימה המלאה במדריך ההתקנה בגיטהאב (באנגלית).",
          ],
          [
            `${GH}/issues`,
            "דיווח על תקלה",
            "פותחים פנייה בגיטהאב. בלי פרטי חשבון, סיסמאות או צילומי מסך עם נתונים אמיתיים.",
          ],
        ],
      },
      {
        id: "community",
        h: "קהילה",
        p: "מקום משותף למשתמשים ולמפתחים לשאול, להציע רעיונות ולדבר על Penny.",
        links: [
          [
            "https://t.me/+BVmk9Ai6pwUxNGRk",
            "קבוצת טלגרם",
            "קבוצת המשתמשים והמפתחים של Penny בטלגרם.",
          ],
          ["https://discord.gg/uazs6VBD8", "שרת דיסקורד", "שרת הקהילה של Penny בדיסקורד."],
        ],
      },
      {
        id: "docs",
        h: "מסמכים מפורטים",
        p: "המסמכים המלאים נמצאים בגיטהאב, באנגלית.",
        links: [
          [
            `${DOCS}/features.md`,
            "כל היכולות בפירוט",
            "מה יש באפליקציה, למי היא מתאימה, ואילו מוסדות נתמכים.",
          ],
          [
            `${DOCS}/importing.md`,
            "ייבוא קבצים",
            "קובצי תנועות, תיקיית הייבוא, הגיליון החכם ודוח הפנסיה.",
          ],
          [
            `${DOCS}/mcp.md`,
            "חיבור סוכן AI ב-MCP",
            "איך נותנים לסוכן AI לקרוא את המספרים של הבית, ומה מאפשרות טיוטות הכתיבה.",
          ],
          [`${DOCS}/security.md`, "סקירת האבטחה", "מה מוגן, איך, ומה נשאר באחריותכם."],
          [
            `${DOCS}/pension-report.md`,
            "מבנה דוח הפנסיה",
            "קובץ ה-JSON שמייבאים מדוח הסוכן, שדה אחרי שדה.",
          ],
          [
            `${DOCS}/install.md`,
            "מדריך ההתקנה המלא",
            "כל אפשרות התקנה, פקודות השירות ואיפה הנתונים נשמרים.",
          ],
        ],
      },
      {
        id: "updates",
        h: "עדכוני הפרויקט",
        p: "השינויים, התוכניות והעדכונים מתועדים בפומבי.",
        links: [
          [`${GH}/releases`, "גרסאות ומה השתנה", "קובצי ההתקנה ורשימת השינויים של כל גרסה."],
          [`${DOCS}/features.md#roadmap`, "תוכנית העבודה", "מה כבר נעשה ומה עדיין פתוח."],
          ["features.html", "כל הפיצ'רים", "כל היכולות הזמינות לכם."],
        ],
      },
      {
        id: "security",
        h: "אבטחה ותרומה לפרויקט",
        p: "מצאתם בעיית אבטחה, או רוצים לעזור? כך עושים את זה נכון.",
        links: [
          [
            `${GH}/blob/main/SECURITY.md`,
            "דיווח על בעיית אבטחה",
            "מדיניות האבטחה, ואיך מדווחים באופן אחראי.",
          ],
          [
            `${GH}/blob/main/CONTRIBUTING.md`,
            "איך תורמים",
            "הקמת סביבת פיתוח, כללי הקוד ואיך פותחים בקשת מיזוג.",
          ],
          ["about.html#contributors", "התורמים לפרויקט", "האנשים שהפרויקט קיים בזכותם."],
        ],
      },
    ],
  },
  en: {
    title: "Help and resources",
    desc: "Everything you need to get started with Penny or fix a problem: installing, guides, detailed docs, release updates and how to report an issue.",
    h1: "Help and resources.",
    lead: "Penny is an open-source project with no support desk. Instead, everything is written down and open: guides, docs, and a place to ask and report.",
    groups: [
      {
        id: "deep",
        h: "Deep documentation",
        p: "The reference layer: how Penny works, how every number is calculated, and what each term means.",
        links: [
          [
            "docs.html",
            "Knowledge center",
            "36 deep pages in eight topics, with search, tables and formulas.",
          ],
          [
            "docs-how-numbers-are-calculated.html",
            "How the numbers are calculated",
            "Balance versus cash flow, forecast, budget pace, health score, net worth and FI.",
          ],
          [
            "docs-privacy-and-security.html",
            "Privacy and security",
            "Encryption, the lock, privacy mode, what leaves the computer and the threat model.",
          ],
        ],
      },
      {
        id: "start",
        h: "Getting started",
        p: "Start with the install steps, then use a practical guide if you need one.",
        links: [
          [
            "install.html",
            "Download and install",
            "The steps for each system, what you need first, and what to set up after.",
          ],
          [
            "guides.html",
            "Guides",
            "Step by step: your first bank, moving from Excel, a budget, pension, backup and Telegram.",
          ],
        ],
      },
      {
        id: "quick",
        h: "The first things to do",
        p: "Five short guides, each with a start and an end.",
        links: [
          [
            "guide-connect-your-first-bank.html",
            "Connect your first bank",
            "From signing in to the first transactions, including one-time codes, RiseUp and BYOP providers.",
          ],
          [
            "guide-import-statements-and-smart-sheet.html",
            "Import a statement or table",
            "A file, the import folder or the smart sheet, with duplicate checks and undo.",
          ],
          [
            "guide-lock-the-app-and-use-your-phone.html",
            "The lock and your phone",
            "A passphrase, PIN or passkey, and phone access on the home network.",
          ],
          [
            "guide-backup-and-move-computers.html",
            "Backup and move computers",
            "An encrypted backup, a restore, and an export before you switch computers.",
          ],
          [
            "guide-troubleshoot-install-and-sync.html",
            "Troubleshoot install and sync",
            "A busy port, a failed sync, Docker and logs.",
          ],
        ],
      },
      {
        id: "trouble",
        h: "Something isn't working",
        p: "Most problems are with installing or with a bank sync, and most have a written fix.",
        links: [
          [
            "install.html#trouble",
            "Common problems",
            "Windows and Mac warnings, a failed sync, Docker, a busy port and more.",
          ],
          [
            `${DOCS}/install.md#troubleshooting`,
            "Full troubleshooting",
            "The complete list in the install guide on GitHub.",
          ],
          [
            `${GH}/issues`,
            "Report a problem",
            "Open an issue on GitHub. Don't include account details, passwords or screenshots with real data.",
          ],
        ],
      },
      {
        id: "community",
        h: "Community",
        p: "A shared place for users and developers to ask questions, share ideas and talk about Penny.",
        links: [
          [
            "https://t.me/+BVmk9Ai6pwUxNGRk",
            "Telegram group",
            "The Penny users and developers group on Telegram.",
          ],
          [
            "https://discord.gg/uazs6VBD8",
            "Discord server",
            "The Penny community server on Discord.",
          ],
        ],
      },
      {
        id: "docs",
        h: "Detailed docs",
        p: "The full documents are on GitHub.",
        links: [
          [
            `${DOCS}/features.md`,
            "Every capability in detail",
            "What's in the app, who it suits, and which institutions are supported.",
          ],
          [
            `${DOCS}/importing.md`,
            "Importing files",
            "Statement files, the import folder, the smart sheet and the pension report.",
          ],
          [
            `${DOCS}/mcp.md`,
            "Connect an AI agent (MCP)",
            "How to let an AI agent read the household's numbers, and what the optional draft tools do.",
          ],
          [
            `${DOCS}/security.md`,
            "Security review",
            "What is protected, how, and what stays your responsibility.",
          ],
          [
            `${DOCS}/pension-report.md`,
            "Pension report format",
            "The JSON file you import from your agent's report, field by field.",
          ],
          [
            `${DOCS}/install.md`,
            "Full install guide",
            "Every install option, the service commands and where your data lives.",
          ],
        ],
      },
      {
        id: "updates",
        h: "Project updates",
        p: "Changes, plans and release notes are documented in public.",
        links: [
          [
            `${GH}/releases`,
            "Releases and changes",
            "The installers and the list of changes for each version.",
          ],
          [`${DOCS}/features.md#roadmap`, "Roadmap", "What is done and what is still open."],
          ["features.html", "All features", "Explore the features available in Penny."],
        ],
      },
      {
        id: "security",
        h: "Security and contributing",
        p: "Found a security problem, or want to help? Here is how to do it right.",
        links: [
          [
            `${GH}/blob/main/SECURITY.md`,
            "Report a security issue",
            "The security policy, and how to disclose responsibly.",
          ],
          [
            `${GH}/blob/main/CONTRIBUTING.md`,
            "How to contribute",
            "Setting up a dev environment, the coding conventions and how to open a pull request.",
          ],
          [
            "about.html#contributors",
            "Project contributors",
            "The people who make Penny possible.",
          ],
        ],
      },
    ],
  },
};

export default help;
