// Combined Privacy & security page. Rendered by scripts/site/build-trust.mjs with the explainer layout.
// Facts come from docs/security.md, docs/adr/0008-encryption-and-keys.md,
// docs/architecture/key-management.md, docs/qa/data-retention.md and the published legal pages.
const PAGES = [
  {
    slug: "privacy-security",
    updated: "2026-12-19",
    version: "2.0",
    layout: "explainer",
    related: ["privacy", "security", "cookies", "privacy-rights", "subprocessors", "verify"],
    he: {
      title: "פרטיות ואבטחה",
      desc: "מה נשאר במחשב שלכם, מה יוצא לרשת רק כשאתם מפעילים חיבור, איך Penny מגנה על הקבצים והמפתחות, מה קורה בתרחישים נפוצים ומה Penny לא מבטיחה.",
      h1: "פרטיות ואבטחה",
      lead: "הנתונים הפיננסיים שלכם נשמרים במחשב שלכם. אין חשבון משתמש אצל Penny, אין לנו עותק או שרת עם הנתונים, וכל חיבור יוצא — בנק, AI, טלגרם, נתוני שוק — הוא בחירה שלכם.",
      quick: [
        {
          icon: "user",
          h: "בלי חשבון משתמש אצל Penny",
          p: "אין הרשמה, אין סיסמה לשרת שלנו ואין מסד נתונים של משתמשים. הפרויקט לא מקבל את הנתונים הפיננסיים שלכם.",
        },
        {
          icon: "device",
          h: "הנתונים במחשב שלכם",
          p: "תנועות, יתרות, תקציב, קבצים וגיבויים נשמרים במחשב או בשרת שאתם מריצים. אנחנו לא יכולים לקרוא אותם.",
        },
        {
          icon: "lock",
          h: "הצפנה ומנעול",
          p: "סודות כמו סיסמאות בנק ומפתחות AI מוצפנים, ומנעול האפליקציה מגן על הפתיחה. הצפנת דיסק (BitLocker ב-Windows, FileVault ב-Mac או LUKS ב-Linux) היא המלצה טובה, אבל לא חובה: גם סיסמה חזקה לחשבון Windows ועדכוני מערכת הם בסיס סביר.",
        },
        {
          icon: "sliders",
          h: "שליטה בחיבורים",
          p: "סנכרון בנק, AI בענן, טלגרם, בדיקת עדכון וספירת שימוש נשלחים רק כשאתם מפעילים אותם, ואפשר לכבות אותם.",
        },
      ],
      motion: {
        eyebrow: "איך זה עובד",
        h: "המחשה פשוטה של איך שהאבטחה עובדת",
        intro:
          "שלוש שכבות, בלי קסם: הנתונים נשארים במחשב, סודות מוצפנים, ורק חיבור שהפעלתם יוצא החוצה.",
        sourceTitle: "דפי חשבון, קבצים והזנה ידנית",
        sourceSub: "נכנסים למחשב שלכם",
        localTitle: "מסד נתונים מקומי",
        localSub: "על המחשב או שרת שאתם מריצים",
        lockChip1: "מנעול אפליקציה",
        lockChip2: "שדות סודיים מוצפנים",
        lockNote: "הצפנת דיסק היא המלצה טובה, לא חובה; גם סיסמה חזקה לחשבון Windows בסדר.",
        gateTitle: "אתם מחליטים",
        gateSub: "ברירת מחדל: כבוי",
        outTitle: "צד שלישי",
        outSub: "רק המידע הנדרש לאותו חיבור",
        outItems: ["בנק ובנקאות פתוחה", "AI בענן, רק בהסכמה", "טלגרם", "נתוני שוק ובדיקת עדכון"],
        noServer: "אין שרת של Penny עם הנתונים הפיננסיים שלכם.",
        caption:
          "המחשה של הזרימה הרגילה, לא הבטחת אבטחה מוחלטת. סיסמה חזקה, מנעול אפליקציה והצפנת דיסק אם נוח לכם מקטינים סיכון בלי סיבוכים.",
        play: "הפעלת המחשה",
        pause: "עצירת המחשה",
      },
      local: {
        h: "מה נשאר במחשב ומה יוצא",
        intro:
          "רוב מה ש-Penny יודעת נמצא מקומית. הטבלאות מפרטות מה נשאר אצלכם ומה יוצא מהמחשב רק כשאתם מפעילים חיבור.",
        localTitle: "נשאר במחשב או בשרת שלכם",
        localItems: [
          {
            h: "תנועות, יתרות ותקציב",
            p: "נשמרים במסד הנתונים במחשב או בשרת שאתם מפעילים, ולא נשלחים לפרויקט.",
          },
          {
            h: "מפתחות הצפנה",
            p: "נשמרים במאגר המפתחות של מערכת ההפעלה או בקובץ מוגן להרשאות הבעלים בלבד.",
          },
          {
            h: "גיבויים מקומיים",
            p: "גיבוי אוטומטי נכתב לתיקייה שבחרתם, מוצפן בסיסמה שלכם; תמונות מצב מקומיות נשמרות במחשב.",
          },
          {
            h: "קבצים וקבלות",
            p: "קבלות, מסמכים ותיבות דואר מקומיות נשמרים בתיקיית הנתונים שלכם.",
          },
          {
            h: "האתר הזה",
            p: "בלי עוגיות, בלי כלי ניתוח תנועה ובלי פרסומות. העדפות תצוגה נשמרות בדפדפן. מספר הכוכבים והגרסה נטענים מ-GitHub API, ולכן GitHub רואה את כתובת ה-IP שלכם; אין לנו גישה ליומנים שלו. האתר מתארח ב-GitHub Pages, שחלה עליו מדיניות GitHub.",
          },
        ],
        outboundTitle: "יוצא מהמחשב רק כשאתם מפעילים חיבור",
        outboundColumns: ["חיבור", "מתי נשלח", "מה נשלח", "מה לא נשלח", "מי הצד השלישי"],
        outboundRows: [
          {
            name: "סנכרון בנק וכרטיסים",
            when: "כשאתם מפעילים סנכרון.",
            sent: "פרטי ההתחברות השמורים ובקשות לחשבון שלכם.",
            notSent: "שאר הנתונים במחשב.",
            party: "הבנק, חברת האשראי או ספק בנקאות פתוחה.",
          },
          {
            name: "ספק AI בענן",
            when: "רק לאחר הסכמה מפורשת, כששולחים שאלה או מריצים קטגוריזציה.",
            sent: "הטקסט או השאלה שנבחרו. מספרי חשבון, כרטיס ותעודת זהות וכתובות מייל מוסתרים, ושמות בהעברות בנקאיות אינם נשלחים.",
            notSent: "מסד הנתונים המלא, יתרות וחשבונות שלא נבחרו.",
            party: "הספק שבחרתם (למשל OpenAI, Anthropic, Google, Azure או ספק תואם).",
          },
          {
            name: "Ollama או מודל מקומי",
            when: "כשאתם משתמשים ב-AI מקומי.",
            sent: "הכול נשאר במחשב שלכם.",
            notSent: "שום דבר לא יוצא.",
            party: "אין.",
          },
          {
            name: "בוט טלגרם",
            when: "כשאתם משתמשים בבוט או מחברים אותו.",
            sent: "הודעות הבוט והתשובות, לפי Chat ID המקושר.",
            notSent: "קבצים שלא שלחתם לבוט.",
            party: "Telegram, לפי תנאיו ומדיניותו.",
          },
          {
            name: "בדיקת עדכון",
            when: "בדיקה תקופתית; אפשר לכבות בהגדרות → פרטיות.",
            sent: "בקשת הגרסה העדכנית.",
            notSent: "נתונים פיננסיים או תוכן.",
            party: "GitHub.",
          },
          {
            name: "נתוני שוק ושערי חליפין",
            when: "כשמבקשים נתון או כשצריך שער לחיוב במט״ח.",
            sent: "שם המכשיר, הסדרה או צמד המטבעות בלבד.",
            notSent: "תנועות, יתרות, חשבונות או תיאורים.",
            party: "Yahoo Finance, data.gov.il והלשכה המרכזית לסטטיסטיקה.",
          },
          {
            name: "ספירת שימוש פסבדונימית",
            when: "לכל היותר פעימה יומית אחת, אחרי הודעה חד-פעמית, ואפשר לכבות.",
            sent: "חמישה שדות: גרסת מבנה, מזהה התקנה אקראי, גרסה, סוג התקנה והאם זו הפעימה הראשונה.",
            notSent: "IP, שם, סכומים, חשבונות, שפה, אזור זמן, מערכת הפעלה או טקסט חופשי.",
            party:
              "קולקטור נפרד של הפרויקט ב-Cloudflare Worker ו-D1; שומר HMAC של המזהה ומוחק אחרי 400 יום.",
          },
        ],
      },
      protection: {
        h: "איך Penny מגנה על הנתונים",
        intro:
          "ההגנה בנויה משכבות פשוטות. כל שכבה מקטינה סיכון, ואף אחת מהן אינה חסינה או חובה: סיסמה חזקה לחשבון Windows, מנעול אפליקציה והצפנת דיסק אם נוח לכם הם שילוב סביר.",
        items: [
          {
            h: "הצפנת מסד ושדות",
            p: "בגרסה הנוכחית שדות סודיים — סיסמאות בנק, מפתחות AI ואסימון טלגרם — מוצפנים ב-AES-256-GCM. שאר מסד הנתונים יושב על הדיסק במחשב, ולכן כדאי להפעיל הצפנת דיסק מלאה (BitLocker ב-Windows, FileVault ב-Mac, LUKS ב-Linux) — במיוחד אם המחשב נייד או משותף — אבל זו המלצה, לא חובה: סיסמה חזקה לחשבון Windows, עדכוני מערכת וחשבון משתמש נפרד הם בסיס סביר. בגרסת ה-SQLite הישנה יותר מסד הנתונים מוצפן ב-SQLCipher עם מפתח נפרד.",
          },
          {
            h: "מנעול האפליקציה",
            p: "אפשר להפעיל מנעול עם סיסמה (8 תווים לפחות) או קוד בן 8 ספרות לפחות. אפשר גם קוד שחזור חד-פעמי ומפתח גישה (passkey). מנעול חוסם דפים ו-API עד פתיחה, ונכשל אחרי ניסיונות שגויים עם המתנה הולכת וגדלה.",
          },
          {
            h: "מצב פרטיות",
            p: "כפתור העין מחליף כל מספר, טבלה ותרשים בטשטוש חזותי. קורא מסך עדיין קורא את הערכים, והמצב נשמר בעוגייה חיונית.",
          },
          {
            h: "האזנה מקומית בלבד",
            p: "כברירת מחדל Penny מאזינה ל-127.0.0.1 במחשב שלכם. גישה מהטלפון או מהרשת הביתית כבויה כברירת מחדל ודורשת מנעול אפליקציה.",
          },
          {
            h: "גישה מרחוק כבחירה מודעת",
            p: "אם בוחרים גישה מרחוק, משתמשים ב-Tailscale Serve או ב-Cloudflare Access עם אימות. פרוקסי כללי או מנהרה מהירה אינם נאמנים לפתיחת המנעול. טלפון שיוצר קשר ב-HTTP פשוט ברשת הביתית אינו יכול לפתוח מנעול; פותחים במחשב ומשתמשים בטלפון רק דרך חיבור מאובטח.",
          },
          {
            h: "אימות גרסאות והורדות",
            p: "גרסאות מפורסמות עם SHA256SUMS.txt, חתימה, SLSA provenance ו-SBOM. עדכון במחשב מותקן רק אם סכום הביקורת נמצא ברשימה וחתימת הרשימה תקפה. קובץ ההתקנה עצמו אינו חתום בקוד — אמתו SHA-256 לפני ההרצה.",
          },
        ],
      },
      scenarios: {
        h: "מה קורה אם...",
        intro: "תרחישים נפוצים, ותשובה מעשית לכל אחד מהם.",
        items: [
          {
            q: "המחשב נגנב או אבד",
            a: "אם הופעלו הצפנת דיסק מלאה ומנעול אפליקציה, הנתונים בדיסק מוגנים היטב. סיסמה חזקה לחשבון Windows מקשה על גישה יומיומית, אבל בלי הצפנת דיסק מי שיש לו גישה פיזית לדיסק עשוי לקרוא את הקבצים. אם שמרתם סיסמאות בנק באפליקציה, כדאי להחליף אותן ולבטל חיבורים פתוחים.",
          },
          {
            q: "שכחתי סיסמה או קוד שחזור",
            a: "אם שמרתם את קוד השחזור, אפשר לאפס באמצעותו את הסיסמה. בלי הסיסמה ובלי קוד השחזור, Penny אינה יכולה לפתוח את הנתונים או לשחזר אותם — אין אצלנו עותק או מפתח חילופי. אפשר לשחזר מגיבוי מוצפן אם יש כזה ואם זוכרים את סיסמת הגיבוי.",
          },
          {
            q: "רוצה לייצא או למחוק",
            a: "בהגדרות → נתונים אפשר לייצא CSV, XLSX, JSON, OFX, נתוני Pip וגיבוי מוצפן מלא. אפשר למחוק תנועה בודדת, לרוקן את הסל, להסיר חיבור בנק, למחוק מרחב עבודה או לבחור „מחיקת כל הנתונים”. מחיקה מלאה מוחקת את מסד הנתונים, המפתחות, היומנים והקבצים בתיקיית הנתונים; גיבויים חיצוניים שהעתקתם למקום אחר נשארים באחריותכם.",
          },
          {
            q: "רוצה גיבוי מחוץ למחשב",
            a: "אפשר לבחור תיקייה לסנכרון אוטומטי — למשל תיקייה שמסונכרנת ל-Google Drive, OneDrive, Dropbox או iCloud — והגיבוי נשמר שם מוצפן בסיסמה שלכם. אפשר גם לייצא גיבוי מוצפן ידנית. בלי הסיסמה אי אפשר לשחזר את הגיבוי, גם לא אנחנו.",
          },
          {
            q: "רוצה לכבות את ספירת השימוש",
            a: "בהגדרות → פרטיות יש מתג לכיבוי הספירה וכפתור לאיפוס המזהה. כיבוי עוצר שליחות עתידיות. שורות שכבר נשלחו נמחקות אוטומטית אחרי 400 יום, ואין רישום של בקשות כבויות.",
          },
          {
            q: "רוצה לכבות חיבור יוצא",
            a: "מסירים חיבור בנק בהגדרות → חיבורים, מכבים ספק AI בענן ועוברים ל-Ollama מקומי, מנתקים את הבוט בטלגרם ומכבים בדיקת עדכונים בהגדרות → פרטיות. בדוקר אפשר להפעיל רשימת היתרים ליציאה החוצה כדי לחסום את כל השאר.",
          },
          {
            q: "משתמש בבנק או בבנקאות פתוחה",
            a: "בסנכרון בנק הבקשה נשלחת לשרת הבנק או לחברת האשראי שלכם, והם רואים אותה. בבנקאות פתוחה טוקן הגישה נשלח ב-HTTPS בלבד. השימוש בחשבונות שלכם ובהתאם לתנאי הבנק הוא באחריותכם.",
          },
          {
            q: "משתמש ב-AI מקומי או בענן",
            a: "Ollama מקומי שומר את הכול במחשב. ספק AI בענן דורש הסכמה מפורשת שמפרטת מה נשלח; מספרי חשבון, כרטיס, תעודת זהות וכתובות מייל מוסתרים לפני השליחה, ושמות בהעברות בנקאיות אינם נשלחים. תנאי הספק חלים על הנתונים שנשלחים אליו.",
          },
        ],
      },
      limits: {
        h: "מה Penny לא מבטחת",
        intro: "אבטחה טובה היא כנה לגבי גבולותיה. אלה הגבולות הידועים.",
        items: [
          "אין הגנה מוחלטת: מכשיר פרוץ, תוכנה זדונית, גישה לחשבון מערכת ההפעלה או סיסמה חלשה יכולים לעקוף את ההגנות המקומיות.",
          "אנחנו לא שולטים בצדדים שלישיים: הבנק, ספק ה-AI, טלגרם, ספקי נתוני השוק וספקי הבנקאות הפתוחה פועלים לפי תנאיהם ומדיניות הפרטיות שלהם.",
          "אין שחזור מידע בידי Penny: אין לנו עותק של הנתונים, מפתח או סיסמה, ואיננו יכולים לשחזר חשבון או לפתוח מנעול.",
          "גיבוי מוצפן תלוי בסיסמה: בלי סיסמת הגיבוי אי אפשר לשחזר אותו, גם לא אנחנו.",
          "קובץ ההתקנה אינו חתום בקוד. יש לאמת SHA-256 מול SHA256SUMS.txt לפני ההרצה.",
          "אחסון ואירוח של האתר, של איסוף ספירת השימוש ושל גרסאות ההורדה תלויים בשירותים חיצוניים (GitHub Pages, Cloudflare), ואיננו מבטיחים זמינות או מדיניות שלהם.",
          "Penny אינה שירות פיננסי, אינה שומרת כספים ואינה נותנת ייעוץ. בדקו מספרים מול המקור הרשמי.",
        ],
      },
      controls: {
        h: "השליטה שלכם",
        intro: "איפה מכבים, מה מוחקים ומה מגבים — צעדים מעשיים.",
        items: [
          {
            h: "מפעילים מנעול אפליקציה, ואם נוח — הצפנת דיסק",
            p: "מפעילים מנעול אפליקציה בהגדרות → פרטיות ואבטחה ושומרים את קוד השחזור במקום בטוח. הצפנת דיסק (BitLocker ב-Windows, FileVault ב-Mac, LUKS ב-Linux) היא המלצה טובה למחשב נייד או משותף, לא חובה. גם סיסמה חזקה לחשבון Windows ועדכוני מערכת עוזרים.",
          },
          {
            h: "מכבים חיבורים",
            p: "מסירים חיבורים בהגדרות → חיבורים, מכבים AI בענן, מנתקים טלגרם ומכבים בדיקת עדכונים בהגדרות → פרטיות.",
          },
          {
            h: "מכבים ואיפוס ספירת שימוש",
            p: "בהגדרות → פרטיות מכבים את הספירה ולוחצים על איפוס המזהה. השליחה הבאה לא תישלח.",
          },
          {
            h: "מייצאים ומגבים",
            p: "בהגדרות → נתונים מייצאים קובץ מוצפן או פורמטים אחרים, ובוחרים תיקייה לגיבוי אוטומטי מוצפן. שומרים את סיסמת הגיבוי מחוץ למחשב.",
          },
          {
            h: "מוחקים",
            p: "„מחיקת כל הנתונים” בהגדרות → פרטיות ואבטחה מוחקת את מסד הנתונים, המפתחות, היומנים והקבצים המקומיים. מוחקים גם עותקים חיצוניים בעצמכם.",
          },
        ],
      },
      links: {
        h: "המדיניות המלאה",
        intro: "לפרטים המשפטיים והטכניים המלאים:",
        items: [
          {
            slug: "privacy",
            h: "מדיניות פרטיות",
            p: "אילו נתונים נשמרים, מה האתר אוסף ומה הזכויות שלכם.",
          },
          {
            slug: "security",
            h: "מדיניות אבטחה",
            p: "מודל האיומים, דיווח פגיעויות ותהליך העדכון.",
          },
          { slug: "cookies", h: "עוגיות ואחסון מקומי", p: "כל מפתח נשמר בדפדפן ובאפליקציה." },
          {
            slug: "privacy-rights",
            h: "זכויות פרטיות",
            p: "גישה, תיקון, מחיקה, ניוד והתנגדות לספירת השימוש.",
          },
          { slug: "subprocessors", h: "ספקי משנה", p: "הצדדים השלישיים שאליהם עשוי לצאת מידע." },
          { slug: "verify", h: "אימות הורדה", p: "איך לאמת SHA-256, חתימה ו-SBOM לפני התקנה." },
        ],
      },
      report: {
        h: "דיווח על פגיעות",
        p: "מצאתם פרצה? דווחו בדיסקרטיות דרך GitHub Security Advisories. אין לפרסם פרטים לפני תיאום.",
        cta: "דיווח מאובטח ב-GitHub",
      },
    },
    en: {
      title: "Privacy & security",
      desc: "What stays on your computer, what leaves only when you enable a connection, how Penny protects files and keys, what happens in common scenarios and what Penny does not promise.",
      h1: "Privacy & security",
      lead: "Your financial data is stored on your computer. There is no user account at Penny, we have no copy or server with your data, and every outbound connection — bank, AI, Telegram, market data — is your choice.",
      quick: [
        {
          icon: "user",
          h: "No user account at Penny",
          p: "No sign-up, no password for our server and no user database. The project does not receive your financial data.",
        },
        {
          icon: "device",
          h: "Data stays on your computer",
          p: "Transactions, balances, budgets, files and backups live on your computer or on a server you run. We cannot read them.",
        },
        {
          icon: "lock",
          h: "Encryption and app lock",
          p: "Secrets such as bank passwords and AI keys are encrypted, and the app lock protects opening the app. Disk encryption (BitLocker on Windows, FileVault on Mac, LUKS on Linux) is a good recommendation, not a requirement: a strong Windows account password and system updates are a reasonable baseline too.",
        },
        {
          icon: "sliders",
          h: "Control of connections",
          p: "Bank sync, cloud AI, Telegram, update checks and the usage count are sent only when you enable them, and you can switch them off.",
        },
      ],
      motion: {
        eyebrow: "How it works",
        h: "A simple illustration of how security works",
        intro:
          "Three layers, no magic: data stays on your computer, secrets are encrypted, and only a connection you turn on leaves it.",
        sourceTitle: "Statements, files and manual entry",
        sourceSub: "Arrive on your computer",
        localTitle: "Local database",
        localSub: "On your computer or a server you run",
        lockChip1: "App lock",
        lockChip2: "Secret fields encrypted",
        lockNote:
          "Disk encryption is a good recommendation, not a requirement; a strong Windows password is a reasonable baseline too.",
        gateTitle: "You decide",
        gateSub: "Default: off",
        outTitle: "Third party",
        outSub: "Only what that connection needs",
        outItems: [
          "Bank and open banking",
          "Cloud AI, only with consent",
          "Telegram",
          "Market data and update checks",
        ],
        noServer: "There is no Penny server holding your financial data.",
        caption:
          "An illustration of the normal flow, not a promise of absolute security. A strong password, the app lock and disk encryption if you want it reduce risk without getting in the way.",
        play: "Play illustration",
        pause: "Pause illustration",
      },
      local: {
        h: "What stays on your computer and what leaves",
        intro:
          "Most of what Penny knows stays local. The tables list what remains with you and what leaves the computer only when you enable a connection.",
        localTitle: "Stays on your computer or server",
        localItems: [
          {
            h: "Transactions, balances and budgets",
            p: "Stored in the database on your computer or on a server you run, and not sent to the project.",
          },
          {
            h: "Encryption keys",
            p: "Kept in the operating system's credential store or in an owner-only file.",
          },
          {
            h: "Local backups",
            p: "Automatic backups are written to the folder you choose, encrypted with your password; local snapshots stay on the computer.",
          },
          {
            h: "Files and receipts",
            p: "Receipts, documents and local inbox files are stored in your data folder.",
          },
          {
            h: "This website",
            p: "No cookies, no analytics and no ads. Display preferences are stored in the browser. The star count and version are loaded from the GitHub API, so GitHub sees your IP address; we have no access to its logs. The site is hosted on GitHub Pages, which follows GitHub's policy.",
          },
        ],
        outboundTitle: "Leaves the computer only when you enable a connection",
        outboundColumns: [
          "Connection",
          "When it is sent",
          "What is sent",
          "What is not sent",
          "Third party",
        ],
        outboundRows: [
          {
            name: "Bank and card sync",
            when: "When you run a sync.",
            sent: "The stored sign-in details and requests for your account.",
            notSent: "The rest of the data on your computer.",
            party: "Your bank, card issuer or open-banking provider.",
          },
          {
            name: "Cloud AI provider",
            when: "Only after explicit consent, when you send a question or run categorisation.",
            sent: "The selected text or question. Account, card and ID digits and email addresses are redacted, and names in bank transfers are not sent.",
            notSent: "The full database, balances and accounts you did not select.",
            party:
              "The provider you chose (for example OpenAI, Anthropic, Google, Azure or a compatible provider).",
          },
          {
            name: "Ollama or a local model",
            when: "When you use local AI.",
            sent: "Everything stays on your computer.",
            notSent: "Nothing leaves.",
            party: "None.",
          },
          {
            name: "Telegram bot",
            when: "When you use or connect the bot.",
            sent: "Bot messages and replies, tied to the linked chat ID.",
            notSent: "Files you did not send to the bot.",
            party: "Telegram, under its terms and policy.",
          },
          {
            name: "Update check",
            when: "Periodically; can be switched off in Settings → Privacy.",
            sent: "A request for the latest version.",
            notSent: "Financial data or content.",
            party: "GitHub.",
          },
          {
            name: "Market data and exchange rates",
            when: "When you request a figure or need a rate for a foreign-currency charge.",
            sent: "Only the instrument, series or currency pair.",
            notSent: "Transactions, balances, accounts or descriptions.",
            party: "Yahoo Finance, data.gov.il and the Central Bureau of Statistics.",
          },
          {
            name: "Pseudonymous usage count",
            when: "At most one heartbeat per day, after a one-time notice, and you can turn it off.",
            sent: "Five fields: schema version, a random install ID, version, install type and whether this is the first heartbeat.",
            notSent:
              "IP, names, amounts, accounts, locale, timezone, operating system or free text.",
            party:
              "A separate project collector on a Cloudflare Worker with D1; it stores an HMAC of the ID and deletes rows after 400 days.",
          },
        ],
      },
      protection: {
        h: "How Penny protects your data",
        intro:
          "Protection is built in simple layers. Every layer lowers risk, and none is mandatory or absolute: a strong Windows account password, the app lock and disk encryption if you want it are a reasonable combination.",
        items: [
          {
            h: "Database and field encryption",
            p: "In the current runtime, secret fields — bank credentials, AI keys and the Telegram token — are encrypted with AES-256-GCM. The rest of the database lives on your computer's disk, so full-disk encryption (BitLocker on Windows, FileVault on Mac, LUKS on Linux) is a good recommendation — especially for a laptop or shared computer — but it is not mandatory: a strong Windows account password, OS updates and a separate user account are a reasonable baseline. In the older SQLite rollback runtime the database is encrypted with SQLCipher under a separate key.",
          },
          {
            h: "App lock",
            p: "You can turn on a passphrase (8+ characters) or a PIN of 8+ digits, a one-time recovery code and a passkey. The lock blocks pages and the API until you unlock it, and failed attempts back off with growing delays.",
          },
          {
            h: "Privacy mode",
            p: "The eye button blurs every number, table and chart label. Screen readers still read the values, and the state is stored in an essential cookie.",
          },
          {
            h: "Local-only binding",
            p: "By default Penny listens on 127.0.0.1 on your computer. Phone or home-network access is off by default and requires the app lock.",
          },
          {
            h: "Remote access is a deliberate choice",
            p: "For remote access, use Tailscale Serve or Cloudflare Access with authentication. A generic reverse proxy or quick tunnel is not trusted for unlocking. A phone over plain HTTP on the home network cannot unlock; unlock on the computer and use the phone only through a secure connection.",
          },
          {
            h: "Release and download verification",
            p: "Releases ship with SHA256SUMS.txt, a signature, SLSA provenance and an SBOM. The desktop updater installs only when the installer's checksum is in the signed list. The installer itself is not code-signed — verify its SHA-256 before running it.",
          },
        ],
      },
      scenarios: {
        h: "What happens if...",
        intro: "Common scenarios, with a practical answer for each.",
        items: [
          {
            q: "My computer is stolen or lost",
            a: "If full-disk encryption and the app lock were on, the data on disk is well protected. A strong Windows account password makes casual access harder, but without disk encryption someone with physical access to the disk may be able to read the files. If you saved bank passwords in the app, change them and revoke open connections.",
          },
          {
            q: "I forgot my passphrase or recovery code",
            a: "If you saved the recovery code, you can reset the passphrase with it. Without the passphrase and the recovery code, Penny cannot open or recover the data — we have no copy or spare key. You can restore from an encrypted backup if you have one and remember its passphrase.",
          },
          {
            q: "I want to export or delete",
            a: "In Settings → Data you can export CSV, XLSX, JSON, OFX, Pip data and a full encrypted backup. You can delete one transaction, empty the trash, remove a bank connection, delete a workspace or choose Delete everything. A full wipe removes the database, keys, logs and files in the data folder; external backups you copied elsewhere remain yours to delete.",
          },
          {
            q: "I want a backup off the computer",
            a: "Choose a backup folder — for example one synced to Google Drive, OneDrive, Dropbox or iCloud — and the backup is written there encrypted with your password. You can also export an encrypted backup manually. Without the password the backup cannot be restored, not even by us.",
          },
          {
            q: "I want to turn off the usage count",
            a: "Settings → Privacy has a switch to turn the count off and a button to reset the identifier. Turning it off stops future sends. Rows already sent are deleted automatically after 400 days, and no record of disabled requests is kept.",
          },
          {
            q: "I want to switch off an outbound connection",
            a: "Remove a bank connection in Settings → Connections, turn off cloud AI and use local Ollama, disconnect the Telegram bot, and switch off update checks in Settings → Privacy. On Docker, the optional egress allowlist can block everything else.",
          },
          {
            q: "I use a bank or open banking",
            a: "During bank sync the request goes to your bank's or card issuer's server, and they see it. For open banking the access token is sent over HTTPS only. Using your own accounts and following the bank's terms is your responsibility.",
          },
          {
            q: "I use local or cloud AI",
            a: "Local Ollama keeps everything on the computer. A cloud AI provider requires explicit consent that lists what is sent; account, card, ID digits and email addresses are redacted before sending, and names in bank transfers are not sent. The provider's terms apply to the data sent to it.",
          },
        ],
      },
      limits: {
        h: "What Penny does not promise",
        intro: "Good security is honest about its limits. These are the known ones.",
        items: [
          "No absolute protection: a compromised device, malware, access to your OS account or a weak password can bypass local protections.",
          "We do not control third parties: banks, AI providers, Telegram, market-data providers and open-banking providers follow their own terms and privacy policies.",
          "No recovery by Penny: we hold no copy of your data, key or password, and cannot recover an account or unlock the app.",
          "An encrypted backup depends on its passphrase: without it the backup cannot be restored, not even by us.",
          "The installer is not code-signed. Verify SHA-256 against SHA256SUMS.txt before running it.",
          "Hosting and delivery of the website, the usage-count collector and release downloads depend on external services (GitHub Pages, Cloudflare), and we do not guarantee their availability or policies.",
          "Penny is not a financial service, does not hold funds and does not give advice. Check figures against the official source.",
        ],
      },
      controls: {
        h: "Your controls",
        intro: "Where to switch it off, what deletes it and what backs it up — concrete steps.",
        items: [
          {
            h: "Turn on the app lock, and disk encryption if you want",
            p: "Turn on the app lock in Settings → Privacy & security and keep the recovery code somewhere safe. Disk encryption (BitLocker on Windows, FileVault on Mac, LUKS on Linux) is a good recommendation for a laptop or shared computer, not a requirement. A strong Windows password and updates help too.",
          },
          {
            h: "Switch off connections",
            p: "Remove connections in Settings → Connections, turn off cloud AI, disconnect Telegram and switch off update checks in Settings → Privacy.",
          },
          {
            h: "Turn off and reset the usage count",
            p: "In Settings → Privacy turn the count off and press Reset identifier. No further heartbeat is sent.",
          },
          {
            h: "Export and back up",
            p: "In Settings → Data export an encrypted backup or other formats, and choose a folder for automatic encrypted backups. Keep the backup passphrase off the computer.",
          },
          {
            h: "Delete",
            p: "Delete everything in Settings → Privacy & security removes the database, keys, logs and local files. Delete external copies yourself as well.",
          },
        ],
      },
      links: {
        h: "The full policies",
        intro: "For the complete legal and technical detail:",
        items: [
          {
            slug: "privacy",
            h: "Privacy policy",
            p: "What is stored, what the site collects and your rights.",
          },
          {
            slug: "security",
            h: "Security policy",
            p: "Threat model, vulnerability reporting and the update process.",
          },
          {
            slug: "cookies",
            h: "Cookies and local storage",
            p: "Every key stored in the browser and the app.",
          },
          {
            slug: "privacy-rights",
            h: "Privacy rights",
            p: "Access, correction, deletion, portability and objecting to the usage count.",
          },
          {
            slug: "subprocessors",
            h: "Subprocessors",
            p: "The third parties that may receive information.",
          },
          {
            slug: "verify",
            h: "Verify a download",
            p: "How to check SHA-256, the signature and the SBOM before installing.",
          },
        ],
      },
      report: {
        h: "Report a vulnerability",
        p: "Found a flaw? Report it privately through GitHub Security Advisories. Do not publish details before coordination.",
        cta: "Report privately on GitHub",
      },
    },
    ru: {
      title: "Конфиденциальность и безопасность",
      desc: "Что остаётся на вашем компьютере, что уходит только при включённом подключении, как Penny защищает файлы и ключи, что происходит в обычных ситуациях и что Penny не обещает.",
      h1: "Конфиденциальность и безопасность",
      lead: "Финансовые данные хранятся на вашем компьютере. Учётной записи Penny нет, у нас нет копии или сервера с вашими данными, а каждое исходящее подключение — банк, AI, Telegram, рыночные данные — ваш выбор.",
      quick: [
        {
          icon: "user",
          h: "Без учётной записи Penny",
          p: "Нет регистрации, пароля к нашему серверу и базы пользователей. Проект не получает ваши финансовые данные.",
        },
        {
          icon: "device",
          h: "Данные на вашем компьютере",
          p: "Транзакции, балансы, бюджеты, файлы и резервные копии живут на вашем компьютере или на сервере, который запускаете вы. Мы не можем их прочитать.",
        },
        {
          icon: "lock",
          h: "Шифрование и блокировка",
          p: "Секреты вроде банковских паролей и ключей AI зашифрованы, а блокировка приложения защищает вход. Шифрование диска (BitLocker в Windows, FileVault на Mac, LUKS в Linux) — хорошая рекомендация, но не обязанность: надёжный пароль Windows и обновления системы тоже разумная основа.",
        },
        {
          icon: "sliders",
          h: "Контроль подключений",
          p: "Синхронизация с банком, облачный AI, Telegram, проверка обновлений и счётчик использования отправляются только когда вы их включаете, и их можно отключить.",
        },
      ],
      motion: {
        eyebrow: "Как это работает",
        h: "Простая иллюстрация того, как работает защита",
        intro:
          "Три слоя без магии: данные остаются на компьютере, секреты зашифрованы, а наружу уходит только то подключение, которое включили вы.",
        sourceTitle: "Выписки, файлы и ручной ввод",
        sourceSub: "Поступают на ваш компьютер",
        localTitle: "Локальная база данных",
        localSub: "На вашем компьютере или сервере, который вы запускаете",
        lockChip1: "Блокировка приложения",
        lockChip2: "Секретные поля зашифрованы",
        lockNote:
          "Шифрование диска — хорошая рекомендация, но не обязанность; надёжный пароль Windows тоже разумная основа.",
        gateTitle: "Решаете вы",
        gateSub: "По умолчанию: выключено",
        outTitle: "Третья сторона",
        outSub: "Только то, что нужно этому подключению",
        outItems: [
          "Банк и open banking",
          "Облачный AI, только с согласия",
          "Telegram",
          "Рыночные данные и проверка обновлений",
        ],
        noServer: "У Penny нет сервера с вашими финансовыми данными.",
        caption:
          "Это иллюстрация обычного потока, а не обещание абсолютной защиты. Надёжный пароль, блокировка приложения и шифрование диска, если вам так удобнее, снижают риск без лишних сложностей.",
        play: "Показать иллюстрацию",
        pause: "Остановить иллюстрацию",
      },
      local: {
        h: "Что остаётся на компьютере и что уходит",
        intro:
          "Большая часть сведений Penny остаётся локально. В таблицах перечислено, что остаётся у вас и что уходит с компьютера только при включённом подключении.",
        localTitle: "Остаётся на вашем компьютере или сервере",
        localItems: [
          {
            h: "Транзакции, балансы и бюджеты",
            p: "Хранятся в базе данных на вашем компьютере или на сервере, который вы запускаете, и не отправляются проекту.",
          },
          {
            h: "Ключи шифрования",
            p: "Хранятся в хранилище учётных данных операционной системы или в файле, доступном только владельцу.",
          },
          {
            h: "Локальные копии",
            p: "Автоматические копии пишутся в выбранную вами папку и шифруются вашим паролем; локальные снимки остаются на компьютере.",
          },
          {
            h: "Файлы и квитанции",
            p: "Квитанции, документы и локальная почта хранятся в вашей папке данных.",
          },
          {
            h: "Этот сайт",
            p: "Без cookie, аналитики и рекламы. Настройки отображения хранятся в браузере. Число звёзд и версия загружаются из GitHub API, поэтому GitHub видит ваш IP-адрес; у нас нет доступа к его журналам. Сайт размещён на GitHub Pages, на него действует политика GitHub.",
          },
        ],
        outboundTitle: "Уходит с компьютера только при включённом подключении",
        outboundColumns: [
          "Подключение",
          "Когда отправляется",
          "Что отправляется",
          "Что не отправляется",
          "Сторонняя сторона",
        ],
        outboundRows: [
          {
            name: "Синхронизация с банком и картами",
            when: "Когда вы запускаете синхронизацию.",
            sent: "Сохранённые данные входа и запросы к вашему счёту.",
            notSent: "Остальные данные на компьютере.",
            party: "Ваш банк, эмитент карты или поставщик open banking.",
          },
          {
            name: "Облачный AI",
            when: "Только после явного согласия, при отправке вопроса или категоризации.",
            sent: "Выбранный текст или вопрос. Цифры счёта, карты и удостоверения и адреса почты скрываются, имена в банковских переводах не отправляются.",
            notSent: "Вся база данных, балансы и счета, которые вы не выбирали.",
            party:
              "Выбранный вами поставщик (например OpenAI, Anthropic, Google, Azure или совместимый).",
          },
          {
            name: "Ollama или локальная модель",
            when: "Когда вы используете локальный AI.",
            sent: "Всё остаётся на вашем компьютере.",
            notSent: "Ничего не уходит.",
            party: "Нет.",
          },
          {
            name: "Бот Telegram",
            when: "Когда вы пользуетесь ботом или подключаете его.",
            sent: "Сообщения бота и ответы, привязанные к Chat ID.",
            notSent: "Файлы, которые вы не отправляли боту.",
            party: "Telegram, по его условиям и политике.",
          },
          {
            name: "Проверка обновлений",
            when: "Периодически; можно отключить в «Настройки → Конфиденциальность».",
            sent: "Запрос последней версии.",
            notSent: "Финансовые данные и содержимое.",
            party: "GitHub.",
          },
          {
            name: "Рыночные данные и курсы валют",
            when: "Когда вы запрашиваете показатель или нужен курс для валютной операции.",
            sent: "Только инструмент, серию или валютную пару.",
            notSent: "Транзакции, балансы, счета и описания.",
            party: "Yahoo Finance, data.gov.il и Центральное статистическое бюро.",
          },
          {
            name: "Псевдонимный счётчик использования",
            when: "Не более одной отправки в день, после однократного уведомления; можно отключить.",
            sent: "Пять полей: версия структуры, случайный идентификатор установки, версия, тип установки и первая ли это отправка.",
            notSent: "IP, имена, суммы, счета, локаль, часовой пояс, ОС или свободный текст.",
            party:
              "Отдельный сборщик проекта на Cloudflare Worker с D1; хранит HMAC идентификатора и удаляет записи через 400 дней.",
          },
        ],
      },
      protection: {
        h: "Как Penny защищает данные",
        intro:
          "Защита построена из простых слоёв. Каждый слой снижает риск, и ни один не обязателен и не абсолютен: надёжный пароль Windows, блокировка приложения и шифрование диска, если вам так удобнее, — разумное сочетание.",
        items: [
          {
            h: "Шифрование базы и полей",
            p: "В текущей версии секретные поля — банковские учётные данные, ключи AI и токен Telegram — шифруются AES-256-GCM. Остальная база данных находится на диске компьютера, поэтому полное шифрование диска (BitLocker в Windows, FileVault на Mac, LUKS в Linux) — хорошая рекомендация, особенно для ноутбука или общего компьютера, но не обязанность: надёжный пароль Windows, обновления ОС и отдельная учётная запись — разумная основа. В прежней версии на SQLite база шифруется SQLCipher отдельным ключом.",
          },
          {
            h: "Блокировка приложения",
            p: "Можно включить парольную фразу (от 8 символов) или PIN из 8+ цифр, одноразовый код восстановления и passkey. Блокировка закрывает страницы и API до входа, а неудачные попытки получают растущую задержку.",
          },
          {
            h: "Режим конфиденциальности",
            p: "Кнопка с глазом размывает все числа, таблицы и подписи графиков. Программы чтения с экрана всё равно читают значения, а состояние хранится в необходимом cookie.",
          },
          {
            h: "Только локальная привязка",
            p: "По умолчанию Penny слушает 127.0.0.1 на вашем компьютере. Доступ с телефона или домашней сети выключен по умолчанию и требует блокировки приложения.",
          },
          {
            h: "Удалённый доступ — осознанный выбор",
            p: "Для удалённого доступа используйте Tailscale Serve или Cloudflare Access с аутентификацией. Обычный обратный прокси или быстрый туннель не считаются доверенными для разблокировки. Телефон по простому HTTP в домашней сети не может открыть замок; откройте на компьютере и пользуйтесь телефоном только через защищённое соединение.",
          },
          {
            h: "Проверка выпусков и загрузок",
            p: "Выпуски содержат SHA256SUMS.txt, подпись, SLSA provenance и SBOM. Обновление на компьютере ставится только если контрольная сумма установщика есть в подписанном списке. Сам установщик не подписан кодом — проверьте SHA-256 перед запуском.",
          },
        ],
      },
      scenarios: {
        h: "Что если...",
        intro: "Обычные ситуации и практический ответ на каждую.",
        items: [
          {
            q: "Компьютер украли или потеряли",
            a: "Если включены полное шифрование диска и блокировка приложения, данные на диске защищены. Без шифрования диска или блокировки тот, у кого компьютер, может прочитать файлы данных. Если вы сохраняли банковские пароли в приложении, смените их и отзовите открытые подключения.",
          },
          {
            q: "Забыл парольную фразу или код восстановления",
            a: "Если вы сохранили код восстановления, им можно сбросить парольную фразу. Без парольной фразы и кода восстановления Penny не может открыть или восстановить данные — у нас нет копии или запасного ключа. Можно восстановить из зашифрованной копии, если она есть и вы помните её пароль.",
          },
          {
            q: "Хочу экспортировать или удалить",
            a: "В «Настройки → Данные» можно экспортировать CSV, XLSX, JSON, OFX, данные Pip и полную зашифрованную копию. Можно удалить одну транзакцию, очистить корзину, убрать подключение банка, удалить рабочее пространство или выбрать «Удалить все данные». Полная очистка удаляет базу, ключи, журналы и файлы в папке данных; внешние копии, которые вы сохранили в другом месте, остаются на вашей ответственности.",
          },
          {
            q: "Хочу резервную копию вне компьютера",
            a: "Выберите папку для копий — например синхронизируемую с Google Drive, OneDrive, Dropbox или iCloud — и копия запишется туда зашифрованной вашим паролем. Можно также выгрузить зашифрованную копию вручную. Без пароля копию не восстановить, даже нам.",
          },
          {
            q: "Хочу отключить счётчик использования",
            a: "В «Настройки → Конфиденциальность» есть переключатель счётчика и кнопка сброса идентификатора. Отключение останавливает будущие отправки. Уже отправленные строки удаляются автоматически через 400 дней, а записей об отключённых запросах не хранится.",
          },
          {
            q: "Хочу отключить исходящее подключение",
            a: "Удалите подключение банка в «Настройки → Подключения», отключите облачный AI и перейдите на локальный Ollama, отключите бота Telegram и выключите проверку обновлений в «Настройки → Конфиденциальность». В Docker дополнительный список разрешённых доменов может заблокировать всё остальное.",
          },
          {
            q: "Пользуюсь банком или open banking",
            a: "При синхронизации запрос уходит на сервер вашего банка или эмитента карты, и они его видят. В open banking токен доступа передаётся только по HTTPS. Использование своих счетов и соблюдение условий банка — ваша ответственность.",
          },
          {
            q: "Использую локальный или облачный AI",
            a: "Локальный Ollama держит всё на компьютере. Облачный AI требует явного согласия со списком того, что отправляется; цифры счёта, карты, удостоверения и адреса почты скрываются перед отправкой, имена в банковских переводах не отправляются. К отправленным данным применяются условия поставщика.",
          },
        ],
      },
      limits: {
        h: "Чего Penny не обещает",
        intro: "Хорошая безопасность честна о своих границах. Вот известные ограничения.",
        items: [
          "Абсолютной защиты нет: взломанное устройство, вредоносное ПО, доступ к учётной записи ОС или слабый пароль могут обойти локальные меры.",
          "Мы не контролируем третьи стороны: банки, поставщики AI, Telegram, поставщики рыночных данных и open banking действуют по своим условиям и политикам.",
          "Восстановления силами Penny нет: у нас нет копии данных, ключа или пароля, и мы не можем восстановить учётную запись или открыть блокировку.",
          "Зашифрованная копия зависит от пароля: без него её не восстановить, даже нам.",
          "Установщик не подписан кодом. Проверьте SHA-256 по SHA256SUMS.txt перед запуском.",
          "Хостинг и доставка сайта, сборщика счётчика и загрузок зависят от внешних сервисов (GitHub Pages, Cloudflare), и мы не гарантируем их доступность или политики.",
          "Penny не финансовая услуга, не хранит средства и не даёт консультаций. Сверяйте цифры с официальным источником.",
        ],
      },
      controls: {
        h: "Ваш контроль",
        intro: "Где отключить, что удалить и что сохранить в копии — конкретные шаги.",
        items: [
          {
            h: "Включите шифрование диска и блокировку",
            p: "Включите блокировку приложения в «Настройки → Конфиденциальность и безопасность» и храните код восстановления в надёжном месте. Шифрование диска (BitLocker в Windows, FileVault на Mac, LUKS в Linux) — хорошая рекомендация для ноутбука или общего компьютера, не обязанность. Надёжный пароль Windows и обновления тоже помогают.",
          },
          {
            h: "Отключите подключения",
            p: "Удалите подключения в «Настройки → Подключения», отключите облачный AI, отключите Telegram и проверку обновлений в «Настройки → Конфиденциальность».",
          },
          {
            h: "Отключите и сбросьте счётчик",
            p: "В «Настройки → Конфиденциальность» выключите счётчик и нажмите сброс идентификатора. Следующая отправка не произойдёт.",
          },
          {
            h: "Экспорт и копии",
            p: "В «Настройки → Данные» выгрузите зашифрованную копию или другие форматы и выберите папку для автоматических зашифрованных копий. Храните пароль копии вне компьютера.",
          },
          {
            h: "Удаление",
            p: "«Удалить все данные» в «Настройки → Конфиденциальность и безопасность» удаляет базу, ключи, журналы и локальные файлы. Внешние копии удалите сами.",
          },
        ],
      },
      links: {
        h: "Полные политики",
        intro: "Подробные юридические и технические детали:",
        items: [
          {
            slug: "privacy",
            h: "Политика конфиденциальности",
            p: "Какие данные хранятся, что собирает сайт и какие у вас права.",
          },
          {
            slug: "security",
            h: "Политика безопасности",
            p: "Модель угроз, сообщение об уязвимостях и процесс обновлений.",
          },
          {
            slug: "cookies",
            h: "Cookie и локальное хранилище",
            p: "Все ключи, которые хранятся в браузере и приложении.",
          },
          {
            slug: "privacy-rights",
            h: "Права на конфиденциальность",
            p: "Доступ, исправление, удаление, переносимость и возражение против счётчика.",
          },
          {
            slug: "subprocessors",
            h: "Субпроцессоры",
            p: "Сторонние стороны, которые могут получать сведения.",
          },
          {
            slug: "verify",
            h: "Проверка загрузки",
            p: "Как проверить SHA-256, подпись и SBOM перед установкой.",
          },
        ],
      },
      report: {
        h: "Сообщить об уязвимости",
        p: "Нашли уязвимость? Сообщите конфиденциально через GitHub Security Advisories. Не публикуйте детали до согласования.",
        cta: "Сообщить приватно на GitHub",
      },
    },
  },
];

export default PAGES;
