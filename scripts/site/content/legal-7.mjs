// Combined Privacy & security page. Rendered by scripts/site/build-trust.mjs with the explainer layout.
// Facts come from docs/security.md, docs/adr/0008-encryption-and-keys.md,
// docs/architecture/key-management.md, docs/qa/data-retention.md and the published legal pages.
// Each answer opens with the answer itself; the disk-encryption advice is given once, under controls.
const PAGES = [
  {
    slug: "privacy-security",
    updated: "2026-12-23",
    version: "2.1",
    layout: "explainer",
    related: ["privacy", "security", "cookies", "privacy-rights", "subprocessors", "verify"],
    he: {
      title: "פרטיות ואבטחה",
      desc: "איפה הנתונים שלכם נשמרים, מה יוצא מהמחשב ולמי, איך Penny מגנה עליהם, ומה היא לא יכולה להבטיח.",
      h1: "פרטיות ואבטחה",
      lead: "הנתונים הפיננסיים שלכם נשמרים במחשב שלכם, ולנו אין עותק. כאן כתוב מה בכל זאת יוצא מהמחשב, למי, ואיך מכבים.",
      quick: [
        {
          icon: "device",
          h: "הכול אצלכם",
          p: "תנועות, יתרות, תקציב וקבצים נשמרים במחשב שלכם, או בשרת שאתם מריצים.",
        },
        {
          icon: "user",
          h: "בלי הרשמה",
          p: "לא פותחים אצלנו חשבון. אנחנו לא מקבלים את הנתונים הפיננסיים שלכם ולא יכולים לקרוא אותם.",
        },
        {
          icon: "lock",
          h: "סיסמאות מוצפנות",
          p: "סיסמאות הבנק ומפתחות ה-AI נשמרים מוצפנים. אפשר גם לנעול את האפליקציה בסיסמה.",
        },
        {
          icon: "sliders",
          h: "אתם מחברים",
          p: "בנק, AI בענן וטלגרם עובדים רק אחרי שחיברתם אותם. בדיקת עדכונים וספירת שימוש אפשר לכבות.",
        },
      ],
      motion: {
        eyebrow: "איך זה עובד",
        h: "הדרך שהנתונים עושים",
        intro: "הנתונים נכנסים למחשב שלכם ונשארים בו. החוצה יוצא רק מה שחיבור מסוים צריך.",
        sourceTitle: "בנק, קבצים והזנה ידנית",
        sourceSub: "נכנסים למחשב שלכם",
        localTitle: "המחשב שלכם",
        localSub: "כאן נשמרים כל הנתונים",
        lockChip1: "נעילה בסיסמה",
        lockChip2: "סיסמאות מוצפנות",
        lockNote: "אפשר להריץ גם על שרת ביתי משלכם.",
        gateTitle: "אתם מחליטים",
        gateSub: "מה לחבר ומה לכבות",
        outTitle: "שירותים חיצוניים",
        outSub: "מקבלים רק מה שהחיבור צריך",
        outItems: [
          "הבנק וחברת האשראי",
          "AI בענן, אם אישרתם",
          "טלגרם, אם חיברתם",
          "שערי מטבע ובדיקת עדכון",
        ],
        noServer: "אין לנו שרת עם הנתונים הפיננסיים שלכם.",
        caption: "זה המסלול הרגיל. בהמשך העמוד יש פירוט מלא, וגם מה שאי אפשר להבטיח.",
        play: "הפעלת האנימציה",
        pause: "עצירת האנימציה",
      },
      local: {
        h: "מה נשאר במחשב ומה יוצא",
        intro: "כמעט הכול נשאר אצלכם. מה שיוצא מופיע בטבלה, חיבור אחרי חיבור.",
        localTitle: "נשאר אצלכם",
        localItems: [
          { h: "תנועות, יתרות ותקציב", p: "נשמרים במחשב או בשרת שלכם, ולא נשלחים אלינו." },
          {
            h: "מפתחות ההצפנה",
            p: "נשמרים במאגר המאובטח של מערכת ההפעלה, או בקובץ שרק המשתמש שלכם יכול לפתוח.",
          },
          {
            h: "גיבויים",
            p: "הגיבוי האוטומטי נשמר בתיקייה שבחרתם, מוצפן בסיסמה שלכם.",
          },
          { h: "קבצים וקבלות", p: "קבלות, מסמכים ודואר שייבאתם נשמרים בתיקיית הנתונים שלכם." },
          {
            h: "ומה עם האתר הזה?",
            p: "אין בו עוגיות, פרסומות או מעקב. העדפות התצוגה נשמרות בדפדפן שלכם. האתר מתארח ב-GitHub Pages, ולכן חלה עליו גם מדיניות GitHub.",
          },
        ],
        outboundTitle: "יוצא מהמחשב",
        outboundColumns: ["חיבור", "מתי", "מה נשלח", "מה לא נשלח", "למי"],
        outboundRows: [
          {
            name: "בנק וכרטיסים",
            when: "כשרץ סנכרון, ידני או לפי לוח הזמנים שלכם.",
            sent: "פרטי הכניסה ששמרתם, ובקשה לתנועות וליתרות.",
            notSent: "שאר הנתונים במחשב.",
            party: "הבנק, חברת האשראי או ספק בנקאות פתוחה.",
          },
          {
            name: "AI בענן",
            when: "רק אחרי שאישרתם, כששואלים שאלה או מסווגים תנועות.",
            sent: "השאלה או הטקסט שנבחר. מספרי חשבון, כרטיס ותעודת זהות וכתובות מייל מוסתרים.",
            notSent: "כל שאר הנתונים, וגם שמות מתוך העברות בנקאיות.",
            party: "הספק שבחרתם, למשל OpenAI, Anthropic, Google או Azure.",
          },
          {
            name: "AI מקומי (Ollama)",
            when: "כשבחרתם מודל שרץ אצלכם.",
            sent: "שום דבר. הכול נשאר במחשב.",
            notSent: "הכול.",
            party: "אף אחד.",
          },
          {
            name: "טלגרם",
            when: "רק אם חיברתם את הבוט.",
            sent: "ההודעות של הבוט והתשובות שלכם.",
            notSent: "קבצים שלא שלחתם לבוט.",
            party: "Telegram, לפי התנאים שלה.",
          },
          {
            name: "בדיקת עדכון",
            when: "מדי פעם. פעילה מההתחלה, ואפשר לכבות בהגדרות ← פרטיות.",
            sent: "שאלה אחת: מה הגרסה האחרונה.",
            notSent: "נתונים פיננסיים.",
            party: "GitHub.",
          },
          {
            name: "שערי מטבע ונתוני שוק",
            when: "כשיש חיוב במטבע זר, או כשאתם פותחים נתוני שוק.",
            sent: "רק שם המטבע, המדד או נייר הערך.",
            notSent: "תנועות, יתרות, חשבונות ותיאורים.",
            party: "Yahoo Finance, data.gov.il והלשכה המרכזית לסטטיסטיקה.",
          },
          {
            name: "ספירת שימוש",
            when: "לכל היותר פעם ביום, ורק אחרי שהאפליקציה הודיעה לכם. אפשר לכבות.",
            sent: "חמישה שדות: גרסת מבנה, מזהה אקראי, גרסת האפליקציה, סוג ההתקנה והאם זו השליחה הראשונה.",
            notSent: "כתובת IP, שם, סכומים, חשבונות, שפה, אזור זמן ומערכת הפעלה.",
            party:
              "שירות ספירה של הפרויקט ב-Cloudflare. המזהה נשמר מוצפן (HMAC) ונמחק אחרי 400 יום.",
          },
        ],
      },
      protection: {
        h: "איך הנתונים מוגנים",
        intro: "כמה הגנות שעובדות יחד. מי שרוצה את הפרטים הטכניים ימצא אותם כאן.",
        items: [
          {
            h: "הצפנת מסד ושדות",
            p: "שדות סודיים — סיסמאות בנק, מפתחות AI ואסימון טלגרם — נשמרים מוצפנים ב-AES-256-GCM, והגיבויים של מסד PostgreSQL מוצפנים אף הם. מסד הנתונים עצמו (מוטמע או מופע עצמאי) יושב על הדיסק במחשב, ולכן כדאי להפעיל הצפנת דיסק מלאה (BitLocker ב-Windows, FileVault ב-Mac, LUKS ב-Linux) — במיוחד אם המחשב נייד או משותף — אבל זו המלצה, לא חובה: סיסמה חזקה לחשבון Windows, עדכוני מערכת וחשבון משתמש נפרד הם בסיס סביר.",
          },
          {
            h: "נעילת האפליקציה",
            p: "נועלים בסיסמה של 8 תווים לפחות, או בקוד של 8 ספרות לפחות. אפשר להוסיף מפתח גישה (passkey). אחרי טעויות, ההמתנה בין ניסיון לניסיון מתארכת.",
          },
          {
            h: "הסתרת סכומים",
            p: "כפתור העין מטשטש כל מספר, טבלה ותרשים על המסך. קורא מסך עדיין מקריא את הערכים.",
          },
          {
            h: "סגור לרשת",
            p: "האפליקציה עונה רק למחשב שלכם (127.0.0.1). גישה מהטלפון בבית כבויה, ואפשר להפעיל אותה רק עם נעילה.",
          },
          {
            h: "גישה מחוץ לבית",
            p: "רק דרך Tailscale Serve או Cloudflare Access, שבודקים מי נכנס. בחיבור לא מאובטח (HTTP) אי אפשר לפתוח את הנעילה מהטלפון.",
          },
          {
            h: "הורדות ועדכונים",
            p: "עדכון מותקן רק אם הקובץ מופיע ברשימה חתומה. עם כל גרסה מתפרסמים SHA256SUMS.txt, חתימה, תיעוד הבנייה (SLSA) ורשימת הרכיבים (SBOM).",
          },
        ],
      },
      scenarios: {
        h: "מה קורה אם…",
        intro: "שמונה מצבים נפוצים, והתשובה לכל אחד.",
        items: [
          {
            q: "המחשב נגנב או אבד",
            a: "אם הדיסק מוצפן והאפליקציה נעולה, הנתונים מוגנים היטב. בלי הצפנת דיסק, מי שמחזיק את המחשב עלול לקרוא את הקבצים. בכל מקרה כדאי להחליף את סיסמאות הבנק ששמרתם.",
          },
          {
            q: "שכחתי את הסיסמה",
            a: "קוד השחזור שקיבלתם כשהפעלתם את הנעילה מאפשר לקבוע סיסמה חדשה. בלי הסיסמה ובלי הקוד גם אנחנו לא יכולים לפתוח את הנתונים. נשאר לשחזר מגיבוי, אם יש לכם אחד ואתם זוכרים את הסיסמה שלו.",
          },
          {
            q: "אני רוצה לקחת את הנתונים או למחוק",
            a: 'שניהם בהגדרות ← נתונים. מייצאים ל-CSV, XLSX, JSON, OFX או לגיבוי מוצפן. "מחיקת כל הנתונים" מוחקת את המסד, המפתחות, היומנים והקבצים. עותקים ששמרתם במקום אחר מוחקים לבד.',
          },
          {
            q: "אני רוצה גיבוי מחוץ למחשב",
            a: "בחרו לגיבוי תיקייה שמסתנכרנת עם Google Drive, OneDrive, Dropbox או iCloud. הגיבוי נשמר בה מוצפן בסיסמה שלכם. בלי הסיסמה אף אחד לא יכול לפתוח אותו, גם לא אנחנו.",
          },
          {
            q: "אני לא רוצה להיכלל בספירת השימוש",
            a: "מכבים בהגדרות ← פרטיות, ואפשר גם לאפס שם את המזהה. מרגע הכיבוי לא נשלח דבר. מה שכבר נשלח נמחק אחרי 400 יום.",
          },
          {
            q: "אני רוצה לנתק חיבור",
            a: "בנקים מסירים בהגדרות ← חיבורים. AI בענן אפשר להחליף ב-Ollama מקומי, ואת הטלגרם מנתקים. בדיקת עדכון מכבים בהגדרות ← פרטיות. ב-Docker אפשר גם לחסום כל יציאה שלא אישרתם.",
          },
          {
            q: "מה הבנק רואה?",
            a: "הבנק או חברת האשראי רואים שנכנסתם לחשבון. בבנקאות פתוחה, מפתח הגישה עובר רק בחיבור מוצפן (HTTPS). כדאי לבדוק שהשימוש מתאים לתנאי הבנק שלכם, כי האחריות עליו היא שלכם.",
          },
          {
            q: "מה ה-AI רואה?",
            a: "מודל מקומי עובד במחשב שלכם, ושום דבר לא יוצא. לספק בענן נשלח רק מה שאישרתם, בלי מספרי חשבון, כרטיס ותעודת זהות. על מה שנשלח חלים התנאים של הספק.",
          },
        ],
      },
      limits: {
        h: "מה אנחנו לא יכולים להבטיח",
        intro: "חשוב לדעת גם את זה, לפני שמתקינים.",
        items: [
          "אין הגנה מושלמת. וירוס, מחשב פרוץ או סיסמה חלשה יכולים לעקוף את ההגנות.",
          "אנחנו לא יכולים לשחזר בשבילכם נתונים, סיסמה או גיבוי. אין לנו עותק ואין לנו מפתח.",
          "קובץ ההתקנה לא חתום בחתימת קוד, ולכן ייתכן שהמחשב יציג אזהרה. השוו את ה-SHA-256 שלו ל-SHA256SUMS.txt לפני ההרצה.",
          "הבנק, ספק ה-AI, טלגרם ושאר השירותים פועלים לפי התנאים שלהם.",
          "האתר, ההורדות וספירת השימוש נשענים על GitHub ועל Cloudflare. אנחנו לא שולטים בזמינות שלהם.",
          "Penny היא לא שירות פיננסי. היא לא מחזיקה כסף ולא נותנת ייעוץ. מספר חשוב כדאי לבדוק מול המקור הרשמי.",
        ],
      },
      controls: {
        h: "מה כדאי לעשות",
        intro: "חמישה צעדים קצרים, לפי סדר החשיבות.",
        items: [
          {
            h: "לנעול את האפליקציה",
            p: "הגדרות ← פרטיות ואבטחה. שמרו את קוד השחזור במקום בטוח, מחוץ למחשב.",
          },
          {
            h: "להצפין את הדיסק",
            p: "BitLocker ב-Windows, ‏FileVault ב-Mac או LUKS ב-Linux. לא חובה, אבל מומלץ מאוד במחשב נייד או משותף.",
          },
          {
            h: "להפעיל גיבוי",
            p: "הגדרות ← נתונים. בוחרים תיקייה וסיסמה, ושומרים את הסיסמה מחוץ למחשב.",
          },
          {
            h: "לנתק מה שלא צריך",
            p: "חיבורי בנק בהגדרות ← חיבורים. בדיקת עדכון וספירת שימוש בהגדרות ← פרטיות.",
          },
          {
            h: "למחוק כשמסיימים",
            p: 'הגדרות ← נתונים ← "מחיקת כל הנתונים". גיבויים שהעתקתם למקום אחר מוחקים בנפרד.',
          },
        ],
      },
      links: {
        h: "המסמכים המלאים",
        intro: "לפרטים המשפטיים והטכניים:",
        items: [
          { slug: "privacy", h: "מדיניות פרטיות", p: "אילו נתונים נשמרים, ומה הזכויות שלכם." },
          { slug: "security", h: "מדיניות אבטחה", p: "מפני מה אנחנו מגינים, ואיך מתקנים פרצות." },
          { slug: "cookies", h: "עוגיות ואחסון מקומי", p: "מה בדיוק נשמר בדפדפן ובאפליקציה." },
          {
            slug: "privacy-rights",
            h: "זכויות פרטיות",
            p: "איך לעיין בנתונים, לתקן, למחוק או להעביר אותם.",
          },
          { slug: "subprocessors", h: "ספקי משנה", p: "השירותים החיצוניים שעשויים לקבל מידע." },
          { slug: "verify", h: "אימות הורדה", p: "איך לוודא שהקובץ שהורדתם הוא המקורי." },
        ],
      },
      report: {
        h: "מצאתם פרצת אבטחה?",
        p: "ספרו לנו בפרטיות דרך GitHub, ואל תפרסמו פרטים לפני שתיאמנו.",
        cta: "דיווח פרטי ב-GitHub",
      },
    },
    en: {
      title: "Privacy & security",
      desc: "Where your data is stored, what leaves your computer and who gets it, how Penny protects it, and what it cannot promise.",
      h1: "Privacy & security",
      lead: "Your financial data is stored on your computer, and we have no copy. This page shows what does leave your computer, who gets it and how to turn it off.",
      quick: [
        {
          icon: "device",
          h: "It stays with you",
          p: "Transactions, balances, budgets and files are stored on your computer, or on a server you run.",
        },
        {
          icon: "user",
          h: "No sign-up",
          p: "You do not open an account with us. We do not receive your financial data and cannot read it.",
        },
        {
          icon: "lock",
          h: "Passwords are encrypted",
          p: "Bank passwords and AI keys are stored encrypted. You can also lock the app with a passphrase.",
        },
        {
          icon: "sliders",
          h: "You connect",
          p: "Banks, cloud AI and Telegram work only after you connect them. The update check and usage count can be turned off.",
        },
      ],
      motion: {
        eyebrow: "How it works",
        h: "The path your data takes",
        intro:
          "Data comes into your computer and stays there. Only what a given connection needs goes out.",
        sourceTitle: "Bank, files and manual entry",
        sourceSub: "Come into your computer",
        localTitle: "Your computer",
        localSub: "All your data is stored here",
        lockChip1: "Passphrase lock",
        lockChip2: "Encrypted passwords",
        lockNote: "You can also run it on your own home server.",
        gateTitle: "You decide",
        gateSub: "What to connect and what to turn off",
        outTitle: "Outside services",
        outSub: "Get only what the connection needs",
        outItems: [
          "Your bank and card company",
          "Cloud AI, if you agreed",
          "Telegram, if you connected it",
          "Exchange rates and update check",
        ],
        noServer: "We have no server with your financial data.",
        caption:
          "This is the normal path. The full detail is below, including what cannot be promised.",
        play: "Play the animation",
        pause: "Pause the animation",
      },
      local: {
        h: "What stays and what leaves",
        intro:
          "Almost everything stays with you. The table lists what leaves, one connection at a time.",
        localTitle: "Stays with you",
        localItems: [
          {
            h: "Transactions, balances and budgets",
            p: "Stored on your computer or server, and never sent to us.",
          },
          {
            h: "Encryption keys",
            p: "Stored in your operating system's secure store, or in a file only your user can open.",
          },
          {
            h: "Backups",
            p: "Automatic backup is saved in a folder you choose, encrypted with your passphrase.",
          },
          {
            h: "Files and receipts",
            p: "Receipts, documents and mail you imported are stored in your data folder.",
          },
          {
            h: "And this website?",
            p: "It has no cookies, ads or tracking. Display preferences are stored in your browser. The site is hosted on GitHub Pages, so GitHub's policy applies too.",
          },
        ],
        outboundTitle: "Leaves your computer",
        outboundColumns: ["Connection", "When", "What is sent", "What is not sent", "Who gets it"],
        outboundRows: [
          {
            name: "Bank and cards",
            when: "When a sync runs, by hand or on your schedule.",
            sent: "The sign-in details you saved, and a request for transactions and balances.",
            notSent: "The rest of the data on your computer.",
            party: "Your bank, card company or open-banking provider.",
          },
          {
            name: "Cloud AI",
            when: "Only after you agree, when you ask a question or categorize transactions.",
            sent: "The question or chosen text. Account, card and ID numbers and email addresses are hidden.",
            notSent: "All your other data, and names from bank transfers.",
            party: "The provider you chose, such as OpenAI, Anthropic, Google or Azure.",
          },
          {
            name: "Local AI (Ollama)",
            when: "When you choose a model that runs on your computer.",
            sent: "Nothing. It all stays on your computer.",
            notSent: "Everything.",
            party: "No one.",
          },
          {
            name: "Telegram",
            when: "Only if you connected the bot.",
            sent: "The bot's messages and your replies.",
            notSent: "Files you did not send to the bot.",
            party: "Telegram, under its own terms.",
          },
          {
            name: "Update check",
            when: "From time to time. On from the start; turn it off in Settings → Privacy.",
            sent: "One question: what is the latest version.",
            notSent: "Financial data.",
            party: "GitHub.",
          },
          {
            name: "Exchange rates and market data",
            when: "When you have a foreign-currency charge, or open market data.",
            sent: "Only the name of the currency, index or security.",
            notSent: "Transactions, balances, accounts and descriptions.",
            party: "Yahoo Finance, data.gov.il and Israel's Central Bureau of Statistics.",
          },
          {
            name: "Usage count",
            when: "At most once a day, and only after the app has told you. You can turn it off.",
            sent: "Five fields: format version, a random identifier, app version, install type and whether this is the first message.",
            notSent:
              "IP address, name, amounts, accounts, language, time zone and operating system.",
            party:
              "The project's counting service on Cloudflare. The identifier is stored as an HMAC and deleted after 400 days.",
          },
        ],
      },
      protection: {
        h: "How your data is protected",
        intro:
          "Several protections that work together. The technical details are here if you want them.",
        items: [
          {
            h: "Database and field encryption",
            p: "Secret fields — bank credentials, AI keys and the Telegram token — are stored encrypted with AES-256-GCM, and PostgreSQL backups are encrypted as well. The PostgreSQL database itself (embedded or self-hosted) lives on your computer's disk, so full-disk encryption (BitLocker on Windows, FileVault on Mac, LUKS on Linux) is a good recommendation — especially for a laptop or shared computer — but it is not mandatory: a strong Windows account password, OS updates and a separate user account are a reasonable baseline.",
          },
          {
            h: "App lock",
            p: "Lock it with a passphrase of at least 8 characters or a PIN of at least 8 digits. You can add a passkey. After wrong attempts, the wait between tries gets longer.",
          },
          {
            h: "Hiding amounts",
            p: "The eye button blurs every number, table and chart on the screen. A screen reader still reads the values.",
          },
          {
            h: "Closed to the network",
            p: "The app answers only your own computer (127.0.0.1). Access from a phone at home is off, and can be turned on only with the lock.",
          },
          {
            h: "Access away from home",
            p: "Only through Tailscale Serve or Cloudflare Access, which check who is signing in. Over an insecure connection (HTTP) the lock cannot be opened from a phone.",
          },
          {
            h: "Downloads and updates",
            p: "An update is installed only if the file appears in a signed list. Every release comes with SHA256SUMS.txt, a signature, a build record (SLSA) and a component list (SBOM).",
          },
        ],
      },
      scenarios: {
        h: "What happens if…",
        intro: "Eight common situations, and the answer to each.",
        items: [
          {
            q: "My computer is stolen or lost",
            a: "If the disk is encrypted and the app is locked, your data is well protected. Without disk encryption, whoever has the computer may be able to read the files. Either way, change the bank passwords you saved.",
          },
          {
            q: "I forgot my passphrase",
            a: "The recovery code you got when you turned on the lock lets you set a new one. Without the passphrase and the code, we cannot open the data either. You can then restore from a backup, if you have one and remember its passphrase.",
          },
          {
            q: "I want to take my data or delete it",
            a: 'Both are in Settings → Data. Export to CSV, XLSX, JSON, OFX or an encrypted backup. "Delete all data" removes the database, keys, logs and files. Copies you saved elsewhere are yours to delete.',
          },
          {
            q: "I want a backup off my computer",
            a: "Choose a backup folder that syncs with Google Drive, OneDrive, Dropbox or iCloud. The backup is saved there encrypted with your passphrase. Without the passphrase no one can open it, and that includes us.",
          },
          {
            q: "I do not want to be in the usage count",
            a: "Turn it off in Settings → Privacy, where you can also reset the identifier. Nothing is sent once it is off. What was already sent is deleted after 400 days.",
          },
          {
            q: "I want to disconnect something",
            a: "Remove banks in Settings → Connections. Swap cloud AI for a local Ollama model, and disconnect Telegram. Turn off the update check in Settings → Privacy. In Docker you can also block every outgoing address you did not allow.",
          },
          {
            q: "What does my bank see?",
            a: "The bank or card company sees a sign-in to your account. With open banking, the access key travels only over an encrypted connection (HTTPS). Check that this use fits your bank's terms, because you are responsible for it.",
          },
          {
            q: "What does the AI see?",
            a: "A local model works on your computer and nothing leaves. A cloud provider gets only what you agreed to, without account, card or ID numbers. The provider's terms apply to what is sent.",
          },
        ],
      },
      limits: {
        h: "What we cannot promise",
        intro: "Worth knowing before you install.",
        items: [
          "No protection is perfect. A virus, a hacked computer or a weak password can get around it.",
          "We cannot recover data, a passphrase or a backup for you. We have no copy and no key.",
          "The installer is not code-signed, so your computer may show a warning. Compare its SHA-256 with SHA256SUMS.txt before you run it.",
          "Your bank, the AI provider, Telegram and the other services follow their own terms.",
          "The site, the downloads and the usage count rely on GitHub and Cloudflare. We do not control their availability.",
          "Penny is not a financial service. It holds no money and gives no advice. Check an important number against the official source.",
        ],
      },
      controls: {
        h: "What you should do",
        intro: "Five short steps, most important first.",
        items: [
          {
            h: "Lock the app",
            p: "Settings → Privacy & security. Keep the recovery code somewhere safe, off your computer.",
          },
          {
            h: "Encrypt your disk",
            p: "BitLocker on Windows, FileVault on Mac or LUKS on Linux. It is optional, and strongly recommended on a laptop or a shared computer.",
          },
          {
            h: "Turn on backup",
            p: "Settings → Data. Choose a folder and a passphrase, and keep the passphrase off your computer.",
          },
          {
            h: "Disconnect what you do not need",
            p: "Bank connections in Settings → Connections. Update check and usage count in Settings → Privacy.",
          },
          {
            h: "Delete when you are done",
            p: 'Settings → Data → "Delete all data". Backups you copied elsewhere are deleted separately.',
          },
        ],
      },
      links: {
        h: "The full documents",
        intro: "For the legal and technical details:",
        items: [
          {
            slug: "privacy",
            h: "Privacy policy",
            p: "Which data is stored, and what your rights are.",
          },
          {
            slug: "security",
            h: "Security policy",
            p: "What we protect against, and how flaws are fixed.",
          },
          {
            slug: "cookies",
            h: "Cookies and local storage",
            p: "Exactly what is stored in the browser and the app.",
          },
          {
            slug: "privacy-rights",
            h: "Privacy rights",
            p: "How to see, correct, delete or move your data.",
          },
          {
            slug: "subprocessors",
            h: "Subprocessors",
            p: "Outside services that may receive data.",
          },
          {
            slug: "verify",
            h: "Verify a download",
            p: "How to check that your file is the original.",
          },
        ],
      },
      report: {
        h: "Found a security flaw?",
        p: "Tell us privately through GitHub, and please do not publish details before we have agreed on timing.",
        cta: "Report privately on GitHub",
      },
    },
    ru: {
      title: "Конфиденциальность и безопасность",
      desc: "Где хранятся ваши данные, что уходит с компьютера и кому, как Penny их защищает и чего не может обещать.",
      h1: "Конфиденциальность и безопасность",
      lead: "Ваши финансовые данные хранятся на вашем компьютере, копии у нас нет. Здесь написано, что всё же уходит с компьютера, кому и как это отключить.",
      quick: [
        {
          icon: "device",
          h: "Всё у вас",
          p: "Операции, балансы, бюджет и файлы хранятся на вашем компьютере или на вашем сервере.",
        },
        {
          icon: "user",
          h: "Без регистрации",
          p: "Учётная запись у нас не нужна. Мы не получаем ваши финансовые данные и не можем их прочитать.",
        },
        {
          icon: "lock",
          h: "Пароли зашифрованы",
          p: "Пароли от банков и ключи ИИ хранятся в зашифрованном виде. Приложение можно закрыть паролем.",
        },
        {
          icon: "sliders",
          h: "Подключаете вы",
          p: "Банк, облачный ИИ и Telegram работают, только когда вы их подключили. Проверку обновлений и счётчик можно отключить.",
        },
      ],
      motion: {
        eyebrow: "Как это работает",
        h: "Путь ваших данных",
        intro:
          "Данные приходят на ваш компьютер и остаются на нём. Наружу уходит только то, что нужно конкретному подключению.",
        sourceTitle: "Банк, файлы и ручной ввод",
        sourceSub: "Приходят на ваш компьютер",
        localTitle: "Ваш компьютер",
        localSub: "Здесь хранятся все данные",
        lockChip1: "Блокировка паролем",
        lockChip2: "Пароли зашифрованы",
        lockNote: "Можно запустить и на своём домашнем сервере.",
        gateTitle: "Решаете вы",
        gateSub: "Что подключить и что отключить",
        outTitle: "Внешние сервисы",
        outSub: "Получают только нужное для подключения",
        outItems: [
          "Банк и компания карты",
          "Облачный ИИ, если вы согласны",
          "Telegram, если подключён",
          "Курсы валют и проверка обновлений",
        ],
        noServer: "У нас нет сервера с вашими финансовыми данными.",
        caption: "Это обычный путь. Ниже — все подробности и то, чего обещать нельзя.",
        play: "Включить анимацию",
        pause: "Остановить анимацию",
      },
      local: {
        h: "Что остаётся и что уходит",
        intro: "Почти всё остаётся у вас. Что уходит, показано в таблице по каждому подключению.",
        localTitle: "Остаётся у вас",
        localItems: [
          {
            h: "Операции, балансы и бюджет",
            p: "Хранятся на вашем компьютере или сервере и нам не отправляются.",
          },
          {
            h: "Ключи шифрования",
            p: "Хранятся в защищённом хранилище системы или в файле, который открывает только ваш пользователь.",
          },
          {
            h: "Резервные копии",
            p: "Автоматическая копия сохраняется в выбранную папку и шифруется вашим паролем.",
          },
          {
            h: "Файлы и чеки",
            p: "Чеки, документы и загруженная почта хранятся в вашей папке данных.",
          },
          {
            h: "А этот сайт?",
            p: "На нём нет cookie, рекламы и слежения. Настройки вида хранятся в вашем браузере. Сайт размещён на GitHub Pages, поэтому действует и политика GitHub.",
          },
        ],
        outboundTitle: "Уходит с компьютера",
        outboundColumns: [
          "Подключение",
          "Когда",
          "Что отправляется",
          "Что не отправляется",
          "Кому",
        ],
        outboundRows: [
          {
            name: "Банк и карты",
            when: "Во время синхронизации: вручную или по вашему расписанию.",
            sent: "Сохранённые данные для входа и запрос операций и балансов.",
            notSent: "Остальные данные на компьютере.",
            party: "Ваш банк, компания карты или поставщик open banking.",
          },
          {
            name: "Облачный ИИ",
            when: "Только с вашего согласия, когда вы задаёте вопрос или распределяете операции.",
            sent: "Вопрос или выбранный текст. Номера счетов, карт и удостоверений и адреса почты скрыты.",
            notSent: "Все остальные данные и имена из банковских переводов.",
            party: "Выбранный вами сервис: например OpenAI, Anthropic, Google или Azure.",
          },
          {
            name: "Локальный ИИ (Ollama)",
            when: "Когда вы выбрали модель на своём компьютере.",
            sent: "Ничего. Всё остаётся на компьютере.",
            notSent: "Всё.",
            party: "Никому.",
          },
          {
            name: "Telegram",
            when: "Только если вы подключили бота.",
            sent: "Сообщения бота и ваши ответы.",
            notSent: "Файлы, которые вы боту не отправляли.",
            party: "Telegram, по его условиям.",
          },
          {
            name: "Проверка обновлений",
            when: "Время от времени. Включена сразу, отключается в «Настройки → Конфиденциальность».",
            sent: "Один вопрос: какая версия последняя.",
            notSent: "Финансовые данные.",
            party: "GitHub.",
          },
          {
            name: "Курсы валют и рынки",
            when: "Когда есть платёж в валюте или вы открываете рыночные данные.",
            sent: "Только название валюты, индекса или бумаги.",
            notSent: "Операции, балансы, счета и описания.",
            party: "Yahoo Finance, data.gov.il и Центральное статистическое бюро.",
          },
          {
            name: "Счётчик использования",
            when: "Не чаще раза в день и только после уведомления в приложении. Можно отключить.",
            sent: "Пять полей: версия формата, случайный идентификатор, версия приложения, тип установки и первая ли это отправка.",
            notSent: "IP-адрес, имя, суммы, счета, язык, часовой пояс и система.",
            party:
              "Счётчик проекта на Cloudflare. Идентификатор хранится как HMAC и удаляется через 400 дней.",
          },
        ],
      },
      protection: {
        h: "Как защищены данные",
        intro: "Несколько мер, которые работают вместе. Технические подробности — здесь.",
        items: [
          {
            h: "Шифрование базы и полей",
            p: "Секретные поля — банковские учётные данные, ключи AI и токен Telegram — хранятся зашифрованными AES-256-GCM, а резервные копии PostgreSQL также шифруются. Сама база PostgreSQL (встроенная или собственная) находится на диске компьютера, поэтому полное шифрование диска (BitLocker в Windows, FileVault на Mac, LUKS в Linux) — хорошая рекомендация, особенно для ноутбука или общего компьютера, но не обязанность: надёжный пароль Windows, обновления ОС и отдельная учётная запись — разумная основа.",
          },
          {
            h: "Блокировка приложения",
            p: "Пароль от 8 символов или код от 8 цифр. Можно добавить ключ доступа (passkey). После ошибок пауза между попытками растёт.",
          },
          {
            h: "Скрытие сумм",
            p: "Кнопка с глазом размывает все числа, таблицы и графики. Программа чтения с экрана по-прежнему озвучивает значения.",
          },
          {
            h: "Закрыто от сети",
            p: "Приложение отвечает только вашему компьютеру (127.0.0.1). Доступ с телефона дома выключен и включается только вместе с блокировкой.",
          },
          {
            h: "Доступ вне дома",
            p: "Только через Tailscale Serve или Cloudflare Access: они проверяют, кто входит. По незащищённому HTTP снять блокировку с телефона нельзя.",
          },
          {
            h: "Загрузки и обновления",
            p: "Обновление ставится, только если файл есть в подписанном списке. С каждым выпуском публикуются SHA256SUMS.txt, подпись, сведения о сборке (SLSA) и список компонентов (SBOM).",
          },
        ],
      },
      scenarios: {
        h: "Что будет, если…",
        intro: "Восемь частых ситуаций и ответ на каждую.",
        items: [
          {
            q: "Компьютер украли или он потерян",
            a: "Если диск зашифрован, а приложение заблокировано, данные хорошо защищены. Без шифрования диска файлы может прочитать тот, у кого компьютер. В любом случае смените сохранённые пароли от банков.",
          },
          {
            q: "Я не помню пароль",
            a: "Код восстановления, полученный при включении блокировки, позволяет задать новый пароль. Без пароля и кода открыть данные не можем и мы. Останется резервная копия, если она есть и вы помните её пароль.",
          },
          {
            q: "Хочу забрать данные или удалить их",
            a: "И то и другое — в «Настройки → Данные». Экспорт: CSV, XLSX, JSON, OFX или зашифрованная копия. «Удалить все данные» стирает базу, ключи, журналы и файлы. Копии в других местах удалите сами.",
          },
          {
            q: "Хочу копию вне компьютера",
            a: "Выберите папку, которая синхронизируется с Google Drive, OneDrive, Dropbox или iCloud. Копия хранится там зашифрованной вашим паролем. Без пароля её не откроет никто, включая нас.",
          },
          {
            q: "Не хочу участвовать в счётчике",
            a: "Отключите его в «Настройки → Конфиденциальность», там же можно сбросить идентификатор. После отключения ничего не отправляется. Уже отправленное удаляется через 400 дней.",
          },
          {
            q: "Хочу что-то отключить",
            a: "Банки — в «Настройки → Подключения». Облачный ИИ можно заменить локальным Ollama, Telegram — отключить. Проверка обновлений — в «Настройки → Конфиденциальность». В Docker можно закрыть все адреса, которые вы не разрешили.",
          },
          {
            q: "Что видит банк?",
            a: "Банк или компания карты видит вход в ваш счёт. В open banking ключ доступа передаётся только по HTTPS. Проверьте, что это не противоречит условиям банка: ответственность на вас.",
          },
          {
            q: "Что видит ИИ?",
            a: "Локальная модель работает на компьютере, и ничего не уходит. Облачный сервис получает только то, на что вы согласились, без номеров счетов, карт и удостоверений. К отправленному применяются условия сервиса.",
          },
        ],
      },
      limits: {
        h: "Чего мы не можем обещать",
        intro: "Это стоит знать до установки.",
        items: [
          "Идеальной защиты нет. Вирус, взломанный компьютер или слабый пароль могут её обойти.",
          "Мы не можем восстановить за вас данные, пароль или копию. У нас нет ни копии, ни ключа.",
          "Установщик не подписан цифровой подписью кода, поэтому компьютер может показать предупреждение. Сверьте его SHA-256 с SHA256SUMS.txt перед запуском.",
          "Банк, сервис ИИ, Telegram и другие работают по своим условиям.",
          "Сайт, загрузки и счётчик зависят от GitHub и Cloudflare. Их доступностью мы не управляем.",
          "Penny — не финансовая услуга. Она не хранит деньги и не даёт советов. Важную цифру сверяйте с официальным источником.",
        ],
      },
      controls: {
        h: "Что стоит сделать",
        intro: "Пять коротких шагов, от самого важного.",
        items: [
          {
            h: "Включить блокировку",
            p: "«Настройки → Конфиденциальность и безопасность». Код восстановления храните в надёжном месте вне компьютера.",
          },
          {
            h: "Зашифровать диск",
            p: "BitLocker в Windows, FileVault на Mac или LUKS в Linux. Необязательно, но очень желательно на ноутбуке или общем компьютере.",
          },
          {
            h: "Включить копии",
            p: "«Настройки → Данные». Выберите папку и пароль, пароль храните вне компьютера.",
          },
          {
            h: "Отключить лишнее",
            p: "Банки — в «Настройки → Подключения». Проверка обновлений и счётчик — в «Настройки → Конфиденциальность».",
          },
          {
            h: "Удалить, когда закончили",
            p: "«Настройки → Данные → Удалить все данные». Копии в других местах удаляются отдельно.",
          },
        ],
      },
      links: {
        h: "Полные документы",
        intro: "Юридические и технические подробности:",
        items: [
          {
            slug: "privacy",
            h: "Политика конфиденциальности",
            p: "Какие данные хранятся и какие у вас права.",
          },
          {
            slug: "security",
            h: "Политика безопасности",
            p: "От чего мы защищаем и как исправляем уязвимости.",
          },
          {
            slug: "cookies",
            h: "Cookie и локальное хранилище",
            p: "Что именно хранится в браузере и приложении.",
          },
          {
            slug: "privacy-rights",
            h: "Права на конфиденциальность",
            p: "Как посмотреть, исправить, удалить или перенести данные.",
          },
          {
            slug: "subprocessors",
            h: "Субпроцессоры",
            p: "Внешние сервисы, которые могут получить данные.",
          },
          { slug: "verify", h: "Проверка загрузки", p: "Как убедиться, что файл оригинальный." },
        ],
      },
      report: {
        h: "Нашли уязвимость?",
        p: "Сообщите нам конфиденциально через GitHub и не публикуйте подробности до согласования.",
        cta: "Сообщить приватно на GitHub",
      },
    },
  },
];

export default PAGES;
