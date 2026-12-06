const faq = {
  he: {
    title: "שאלות נפוצות",
    desc: "תשובות ברורות על פרטיות, חיבור חשבונות, שימוש יומיומי והתקנה.",
    h1: "שאלות,<br>ותשובות.",
    eyebrow: "שאלות נפוצות",
    search: "חפשו שאלה, למשל: Mac, גיבוי, בנק",
    empty: "לא מצאנו שאלה כזאת. נסו מילה אחרת, או שאלו בקהילה.",
    help: [
      [
        "https://github.com/Sergey-Bar/Penny/discussions",
        "chat",
        "שאלו את הקהילה",
        "שאלות וטיפים ב-GitHub Discussions",
      ],
      [
        "https://github.com/Sergey-Bar/Penny/issues/new/choose",
        "bulb",
        "בקשת פיצ'ר או דיווח על באג",
        "פותחים issue ועוקבים אחרי הטיפול",
      ],
      ["guides.html", "book", "מדריכים צעד אחר צעד", "מהחיבור הראשון לבנק ועד גיבוי"],
    ],
    lead: "תשובות קצרות על התקנה, חיבור חשבונות, פרטיות, עלויות, תקלות והשימוש היומיומי.",
    topics: [
      {
        id: "install",
        h: "התקנה ועדכון",
        questions: [
          [
            "מה צריך לפני שמתחילים?",
            "מחשב Windows או Mac, או לינוקס עם Docker, ודפדפן Chrome או Edge מותקן, כי הסנכרון עם הבנק משתמש בו. צריך גם דרך לחבר חשבון: בנק נתמך, בנקאות פתוחה או קובץ תנועות.",
          ],
          [
            "איך מתקינים ב-Windows?",
            'מורידים את קובץ ההתקנה ומריצים אותו. לא צריך Node.js או שום דבר אחר. בפתיחה הראשונה היכרות קצרה מלווה אתכם: פרופיל, בנק או קובץ, יעד חודשי ותקציבים. <a href="install.html">לדף ההורדה</a>.',
          ],
          [
            "איך מתקינים ב-Mac?",
            "מורידים את קובץ ה-dmg שמתאים למעבד (Apple silicon או Intel), פותחים וגוררים את האפליקציה ל-Applications. בפתיחה הראשונה נכנסים להגדרות המערכת, פרטיות ואבטחה, ולוחצים לפתוח בכל זאת.",
          ],
          [
            "יש גרסה ללינוקס, לשרת ביתי או לנאס?",
            'כן, דרך Docker. פקודה אחת בטרמינל בודקת ש-Docker רץ, מורידה את הגרסה האחרונה ומפעילה אותה בכתובת http://127.0.0.1:41234. הפקודות המלאות ב<a href="install.html">דף ההתקנה</a>.',
          ],
          [
            "איך מעדכנים, והנתונים נשמרים?",
            "ב-Windows העדכון יורד לבד ומבקש הפעלה מחדש. ב-Mac מופיע באנר, ומריצים את קובץ ההתקנה החדש מעל הישן. ב-Docker מריצים שוב את אותה פקודה. בכל המקרים הנתונים נשארים.",
          ],
          [
            "איפה הנתונים נשמרים במחשב?",
            "ב-Windows בתיקייה ‎%APPDATA%\\Penny\\data, ב-Mac בתיקייה ‎~/Library/Application Support/Penny/data, וב-Docker ב-volume בשם penny-data.",
          ],
        ],
      },
      {
        id: "troubleshooting",
        h: "תקלות ופתרונות",
        questions: [
          [
            "Windows מזהיר שהאפליקציה לא חתומה. מה עושים?",
            "זו אזהרת SmartScreen הרגילה לאפליקציה שאינה חתומה. לוחצים מידע נוסף ואז הפעל בכל זאת.",
          ],
          [
            "macOS אומר שהאפליקציה פגומה. מה עושים?",
            "מריצים בטרמינל את הפקודה xattr -cr /Applications/Penny.app ופותחים שוב.",
          ],
          [
            "הסנכרון עם הבנק נכשל. מה בודקים?",
            'בודקים ש-Chrome או Edge מותקנים, שהסיסמה עדכנית ושהזנתם את הקוד החד־פעמי אם התבקש. אם הבנק שינה את מנגנון האימות, השתמשו בבנקאות פתוחה או ייבאו קובץ תנועות. <a href="guide-connect-your-first-bank.html">המדריך לחיבור בנק</a>.',
          ],
          [
            "עברתי מחשב. איך מעבירים את הנתונים?",
            'יוצרים גיבוי מוצפן במחשב הישן ומשחזרים אותו בחדש, עם הנתונים וחיבורי החשבונות. <a href="guide-backup-and-move-computers.html">המדריך לגיבוי ולמעבר מחשב</a>.',
          ],
        ],
      },
      {
        id: "privacy",
        h: "פרטיות ואבטחה",
        questions: [
          [
            "זה בטוח לתת לאפליקציה את הסיסמה לבנק?",
            "הסיסמה נשמרת רק במחשב שלכם, מוצפנת ב-AES-256-GCM, ונשלחת רק לאתר הבנק בזמן הסנכרון. אין שרת שלנו שהיא עוברת דרכו. אפשר להפעיל נעילת אפליקציה עם סיסמה; כשהיא נעולה, מפתח ההצפנה לא נשמר על הדיסק בלי הסיסמה. הקוד פתוח לבדיקה.",
          ],
          [
            "לאן הנתונים שלי הולכים?",
            'התנועות, התקציבים והיתרות נשמרים במסד נתונים במחשב שלכם. מידע יוצא רק לפי חיבורים שתבחרו להפעיל, למשל בנקאות פתוחה, AI בענן או טלגרם. <a href="privacy.html">תרשים הפרטיות</a> מפרט מה עובר בכל חיבור.',
          ],
          [
            "מה קורה אם המחשב מתקלקל?",
            "אפשר להגדיר גיבוי אוטומטי מוצפן לתיקייה שמסונכרנת עם Google Drive, ‏OneDrive, ‏Dropbox או iCloud. הגיבוי נפתח רק עם סיסמת הגיבוי שלכם, ואפשר לשחזר ממנו את הנתונים ואת חיבורי החשבונות.",
          ],
          [
            "מותר לסנכרן נתונים מאתר הבנק?",
            "משיכת נתונים מאתר הבנק עלולה להיות כפופה לתנאי השימוש שלו. האפליקציה מיועדת לשימוש אישי בחשבונות שלכם, במחשב שלכם, ולא להפעלה כשירות עבור אחרים.",
          ],
        ],
      },
      {
        id: "accounts",
        h: "חיבור חשבונות",
        questions: [
          [
            "זה עובד עם הבנק שלי?",
            "סנכרון אוטומטי זמין ל-18 בנקים וחברות אשראי בישראל, וגם דרך בנקאות פתוחה. יתרות פנסיה והשקעות מסתנכרנות מאלטשולר שחם, הפניקס, אקסלנס טרייד, כלל, הראל, מיטב, מנורה ומגדל. אפשר גם לייבא קובץ CSV או Excel, או להדביק טבלה.",
          ],
          [
            "צריך לכבות אימות דו־שלבי כדי לחבר בנק?",
            "לא. יש תמיכה בקוד חד־פעמי בחלק מהחיבורים, והדרך משתנה בין בנקים. אם הסנכרון לא מסתדר עם מנגנון האימות של הבנק, השאירו אותו פעיל והשתמשו בבנקאות פתוחה כשהחשבון נתמך, או ייבאו תנועות מקובץ CSV או Excel.",
          ],
          [
            "אפשר לייבא נתונים מאקסל או מאפליקציה אחרת?",
            'כן. מייבאים דפי חשבון בקובצי CSV ו-Excel, מדביקים טבלה לגיליון חכם, או מגדירים תיקייה שמייבאת קבצים לבד. <a href="guide-move-from-excel-or-another-app.html">המדריך למעבר מאקסל</a> מסביר צעד אחר צעד.',
          ],
        ],
      },
      {
        id: "using-penny",
        h: "שימוש ועלות",
        questions: [
          [
            "כמה זה עולה?",
            "זה חינם וקוד פתוח ברישיון MIT, בלי מנוי ובלי פרסומות. שימוש ב-AI בענן, אם תבחרו בו, עשוי להיות מחויב בנפרד לפי התעריף של הספק או של כלי ה-AI.",
          ],
          [
            "יש אפליקציה לטלפון?",
            "אין אפליקציה בחנות. אפשר לפתוח את האפליקציה בטלפון דרך הרשת הביתית, לאחר שמפעילים את הגישה במפורש ומגדירים נעילה. מחוץ לבית, בוט הטלגרם יכול לשלוח עדכונים.",
          ],
          [
            "צריך להבין במחשבים?",
            "לא. ב-Windows וב-Mac מורידים קובץ התקנה ומפעילים אותו, בלי טרמינל. למערכות אחרות יש הוראות התקנה נפרדות.",
          ],
          [
            "במה זה שונה מ-RiseUp ומאפליקציות ניהול כסף אחרות?",
            'הנתונים נשארים במחשב שלכם ולא בשרת של חברה, אין מנוי ואין פרסומות, והקוד פתוח לבדיקה. <a href="compare.html">ההשוואות</a> מפרטות את ההבדלים מול כל אפליקציה.',
          ],
          [
            "אפשר לנהל את הכסף של כל המשפחה ביחד?",
            'כן. לכל בן בית יש פרופיל משלו על אותו משק בית, ואפשר לראות תמונה משותפת או אישית. <a href="feature-household-profiles.html">עוד על פרופילים</a>.',
          ],
          [
            "חייבים להשתמש ב-AI?",
            "לא. אפשר לעבוד בלי AI בכלל, להריץ מודל מקומי עם Ollama כך ששום דבר לא יוצא מהמחשב, או לחבר Claude או OpenAI עם מפתח API משלכם.",
          ],
        ],
      },
      {
        id: "telegram",
        h: "בוט הטלגרם",
        questions: [
          [
            "מה בוט הטלגרם עושה?",
            "הוא שולח סיכום בימי ראשון, שלישי וחמישי בבוקר, עדכון על הוצאות חדשות אחרי סנכרון, תזכורות לפני חיובים והתראה כשחיבור לבנק מפסיק לעבוד. אפשר גם לבקש תמונת מצב, לסווג תנועות, לשמור הודעת SMS על חיוב או להפעיל סנכרון. הבוט עונה רק לצ'אט שהוגדר.",
          ],
        ],
      },
    ],
  },
  en: {
    title: "Frequently asked questions",
    desc: "Clear answers about privacy, account connections, using Penny and getting started.",
    h1: "Questions,<br>answered.",
    eyebrow: "FAQ",
    search: "Search a question, e.g. Mac, backup, bank",
    empty: "No question matches that. Try another word, or ask the community.",
    help: [
      [
        "https://github.com/Sergey-Bar/Penny/discussions",
        "chat",
        "Ask the community",
        "Questions and tips on GitHub Discussions",
      ],
      [
        "https://github.com/Sergey-Bar/Penny/issues/new/choose",
        "bulb",
        "Request a feature or report a bug",
        "Open an issue and follow its progress",
      ],
      ["guides.html", "book", "Step-by-step guides", "From your first bank to backups"],
    ],
    lead: "Short answers on installing, connecting accounts, privacy, cost, troubleshooting and everyday use.",
    topics: [
      {
        id: "install",
        h: "Installing and updating",
        questions: [
          [
            "What do I need before I start?",
            "A Windows or Mac computer, or Linux with Docker, plus Chrome or Edge installed, since bank sync uses it. You also need a way to connect an account: a supported bank, open banking or a transactions file.",
          ],
          [
            "How do I install on Windows?",
            'Download the installer and run it. No Node.js or anything else needed. On first launch a short tour sets up your profile, a bank or file, a monthly goal and budgets. <a href="install.html">Go to download</a>.',
          ],
          [
            "How do I install on Mac?",
            "Download the dmg for your chip (Apple silicon or Intel), open it and drag the app to Applications. On first launch open System Settings, Privacy &amp; Security, and click Open Anyway.",
          ],
          [
            "Is there a version for Linux, a home server or a NAS?",
            'Yes, via Docker. One terminal command checks Docker is running, downloads the latest version and starts it at http://127.0.0.1:41234. Full commands are on the <a href="install.html">install page</a>.',
          ],
          [
            "How do I update, and is my data kept?",
            "On Windows the update downloads itself and asks to restart. On Mac a banner appears and you run the new installer over the old one. On Docker you rerun the same command. Your data stays in every case.",
          ],
          [
            "Where is my data stored?",
            "On Windows in %APPDATA%\\Penny\\data, on Mac in ~/Library/Application Support/Penny/data, and on Docker in a volume named penny-data.",
          ],
        ],
      },
      {
        id: "troubleshooting",
        h: "Troubleshooting",
        questions: [
          [
            "Windows warns the app is unsigned. What do I do?",
            "That is the standard SmartScreen warning for an unsigned app. Click More info, then Run anyway.",
          ],
          [
            "macOS says the app is damaged. What do I do?",
            "Run xattr -cr /Applications/Penny.app in Terminal and open it again.",
          ],
          [
            "Bank sync failed. What should I check?",
            'Check that Chrome or Edge is installed, your password is current and you entered the one-time code if asked. If the bank changed its sign-in flow, use open banking or import a transactions file. <a href="guide-connect-your-first-bank.html">The connect-a-bank guide</a>.',
          ],
          [
            "I moved to a new computer. How do I bring my data?",
            'Create an encrypted backup on the old computer and restore it on the new one, with your data and account connections. <a href="guide-backup-and-move-computers.html">The backup and move guide</a>.',
          ],
        ],
      },
      {
        id: "privacy",
        h: "Privacy and security",
        questions: [
          [
            "Is it safe to give the app my bank password?",
            "The password is stored only on your computer, encrypted with AES-256-GCM, and sent only to your bank's website during a sync. It never passes through a Penny server. You can enable an app lock; while it is locked, the encryption key is not stored on disk without your passphrase. The code is open for inspection.",
          ],
          [
            "Where does my data go?",
            'Transactions, budgets and balances are stored in a database on your computer. Data leaves only through connections you choose to enable, such as open banking, cloud AI or Telegram. The <a href="privacy.html">privacy diagram</a> shows what each connection transfers.',
          ],
          [
            "What if my computer breaks?",
            "You can set up an automatic encrypted backup to a folder synced by Google Drive, OneDrive, Dropbox or iCloud. It opens only with your backup passphrase, and you can restore your data and account connections from it.",
          ],
          [
            "Am I allowed to sync data from my bank's website?",
            "Collecting data from a bank's website may be subject to its terms of service. Penny is for personal use with your own accounts, on your own computer, and not for running as a service for others.",
          ],
        ],
      },
      {
        id: "accounts",
        h: "Connecting accounts",
        questions: [
          [
            "Does it work with my bank?",
            "Automatic sync is available for 18 Israeli banks and card companies, and through open banking. Pension and investment balances sync from Altshuler Shaham, Phoenix, Excellence Trade, Clal, Harel, Meitav, Menora and Migdal. You can also import a CSV or Excel file, or paste a table.",
          ],
          [
            "Do I need to turn off two-factor authentication to connect a bank?",
            "No. Penny supports one-time codes for some connections, and the process varies by bank. If sync cannot work with your bank's authentication method, keep it enabled and use open banking if your account is supported, or import transactions from a CSV or Excel file.",
          ],
          [
            "Can I import from Excel or another app?",
            'Yes. Import CSV and Excel statements, paste a table into the smart sheet, or set a folder that imports files on its own. <a href="guide-move-from-excel-or-another-app.html">The move-from-Excel guide</a> walks through it.',
          ],
        ],
      },
      {
        id: "using-penny",
        h: "Using Penny and cost",
        questions: [
          [
            "How much does it cost?",
            "Penny is free and open source under the MIT license, with no subscription or ads. Cloud AI, if you choose to use it, may be billed separately at the provider's or AI tool's rates.",
          ],
          [
            "Is there a phone app?",
            "There is no app-store app. You can open Penny on your phone over your home network after explicitly enabling access and setting a lock. Away from home, the Telegram bot can send updates.",
          ],
          [
            "Do I need to be technical?",
            "No. On Windows and Mac, download and run the installer; no terminal is needed. Other systems have separate install instructions.",
          ],
          [
            "How is it different from RiseUp and other money apps?",
            'Your data stays on your computer, not on a company server. No subscription, no ads, and the code is open to inspect. <a href="compare.html">The comparisons</a> go app by app.',
          ],
          [
            "Can the whole family use it together?",
            'Yes. Every household member gets a profile on the same household, with a shared or personal view. <a href="feature-household-profiles.html">More on profiles</a>.',
          ],
          [
            "Do I have to use AI?",
            "No. Use no AI at all, run a local model with Ollama so nothing leaves your computer, or connect Claude or OpenAI with your own API key.",
          ],
        ],
      },
      {
        id: "telegram",
        h: "Telegram bot",
        questions: [
          [
            "What does the Telegram bot do?",
            "It sends a summary on Sunday, Tuesday and Thursday mornings, updates about new expenses after a sync, reminders before bills and an alert if a bank connection stops working. You can also ask for a snapshot, sort transactions, save a forwarded card-charge SMS or start a sync. It answers only the chat you configured.",
          ],
        ],
      },
    ],
  },
};

export default faq;
