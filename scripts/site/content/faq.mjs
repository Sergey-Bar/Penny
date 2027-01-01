const faq = {
  he: {
    title: "שאלות נפוצות",
    desc: "תשובות ברורות על פרטיות, חיבור חשבונות, שימוש יומיומי והתקנה.",
    h1: "שאלות,<br>ותשובות.",
    search: "חפשו שאלה, למשל: התקנה, גיבוי, בנק",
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
      ["docs.html", "book", "תיעוד מעמיק", "איך כל מספר מחושב, כל מונח וכל כלל"],
    ],
    lead: "תשובות קצרות על התקנה, חיבור חשבונות, פרטיות, עלויות, תקלות והשימוש היומיומי.",
    topics: [
      {
        id: "install",
        h: "התקנה ועדכון",
        questions: [
          [
            "מה צריך לפני שמתחילים?",
            "מחשב Windows 10/11 או Linux x64 (למותקן הדק), או מכל מערכת עם Docker או source, ודפדפן Chrome או Edge מותקן, כי הסנכרון עם הבנק משתמש בו. צריך גם דרך לחבר חשבון: בנק נתמך, RiseUp, ספק BYOP חיצוני או קובץ תנועות.",
          ],
          [
            "איך מתקינים ב-Windows?",
            'מורידים את קובץ ההתקנה ומריצים אותו. לא צריך Node.js או שום דבר אחר. בפתיחה הראשונה היכרות קצרה מלווה אתכם: פרופיל, בנק או קובץ, יעד חודשי ותקציבים. <a href="install.html">לדף ההורדה</a>.',
          ],
          [
            "אפשר להתקין ב-macOS?",
            "המותקן הדק אינו נתמך ב-macOS. אפשר להשתמש ב-Docker או בהתקנה מ-source. ב-Windows 10/11 וב-Linux x64 המותקן הדק נתמך.",
          ],
          [
            "יש גרסה ללינוקס, לשרת ביתי או לנאס?",
            'כן, דרך Docker. פקודה אחת בטרמינל בודקת ש-Docker רץ, מורידה את הגרסה האחרונה ומפעילה אותה בכתובת http://127.0.0.1:41234. הפקודות המלאות ב<a href="install.html">דף ההתקנה</a>.',
          ],
          [
            "איך מעדכנים, והנתונים נשמרים?",
            "האפליקציה מתעדכנת לבד ומבקשת הפעלה מחדש ב-Windows 10/11 וב-Linux x64. ב-Docker מריצים שוב את אותה פקודה, וב-source מריצים git pull. בכל המקרים הנתונים נשארים.",
          ],
          [
            "איפה הנתונים נשמרים במחשב?",
            "ב-Windows בתיקייה ‎%APPDATA%\\Penny\\data, ב-Linux desktop בתיקייה ‎~/.local/share/Penny/data, וב-Docker ב-volume בשם penny-data.",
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
            "המתקין לא נפתח או מופיעה אזהרה של מערכת ההפעלה. מה עושים?",
            "ב-Windows מאשרים דרך More info ואז Run anyway. ב-Linux מאמתים את קובץ ההורדה מול SHA256SUMS.txt ומריצים את החבילה או הארכיון.",
          ],
          [
            "הסנכרון עם הבנק נכשל. מה בודקים?",
            'בודקים ש-Chrome או Edge מותקנים, שהסיסמה עדכנית ושהזנתם את הקוד החד־פעמי אם התבקש. אם הבנק שינה את מנגנון האימות, נסו ספק BYOP חיצוני או ייבאו קובץ תנועות. <a href="guide-connect-your-first-bank.html">המדריך לחיבור בנק</a>.',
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
            'התנועות, התקציבים והיתרות נשמרים במסד נתונים במחשב שלכם. מידע יוצא רק לפי חיבורים שתבחרו להפעיל, למשל RiseUp, ספק BYOP, AI בענן או טלגרם. <a href="privacy.html">מדיניות הפרטיות</a> מפרטת מה עובר בכל חיבור.',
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
            "סנכרון אוטומטי זמין ל-18 בנקים וחברות אשראי בישראל, וגם דרך RiseUp וספקי BYOP חיצוניים. יתרות פנסיה והשקעות מסתנכרנות מאלטשולר שחם, הפניקס, אקסלנס טרייד, כלל, הראל, מיטב, מנורה ומגדל. אפשר גם לייבא קובץ CSV או Excel, או להדביק טבלה.",
          ],
          [
            "צריך לכבות אימות דו־שלבי כדי לחבר בנק?",
            "לא. יש תמיכה בקוד חד־פעמי בחלק מהחיבורים, והדרך משתנה בין בנקים. אם הסנכרון לא מסתדר עם מנגנון האימות של הבנק, השאירו אותו פעיל ונסו ספק BYOP חיצוני, או ייבאו תנועות מקובץ CSV או Excel.",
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
            "לא. ב-Windows וב-Linux מורידים את קובץ ההתקנה ומפעילים אותו, בלי טרמינל. ב-macOS אפשר להשתמש ב-Docker או ב-source.",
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
      {
        id: "data",
        h: "נתונים וייבוא",
        questions: [
          [
            "איך מחברים בנק?",
            'בהגדרות ← חשבונות וייבוא, בשורה "אוטומטי: חיבור לבנק או לכרטיס", בוחרים בנק ומזינים פרטים. <a href="docs-bank-sync.html">סנכרון בנקים</a>.',
          ],
          [
            "איך מייבאים קובץ תנועות?",
            'מעלים CSV, XLSX או XLS, או מדביקים טבלה בגיליון חכם. <a href="docs-import-files.html">ייבוא קבצים</a>.',
          ],
          [
            "למה אותה תנועה מופיעה פעמיים?",
            'תנועה שמגיעה גם מסנכרון וגם מקובץ נשמרת פעם אחת לפי חשבון, סכום ותאריך. אם יש כפילות, סימנו אותה ידנית או שהיא בשני חשבונות. <a href="docs-how-numbers-are-calculated.html">איך המספרים מחושבים</a>.',
          ],
          [
            "איך משנים קטגוריה להרבה תנועות?",
            'בוחרים כמה תנועות ועורכים יחד, או יוצרים כלל לבית עסק. <a href="docs-rules-and-categorization.html">כללים וסיווג</a>.',
          ],
          [
            "למה היתרה לא מתעדכנת?",
            'סנכרון רץ פעם ביום כשהמחשב דלוק; אפשר ליזום אותו. אם החיבור נשבר, מייבאים קובץ. <a href="docs-bank-sync.html">סנכרון בנקים</a>.',
          ],
          [
            "אפשר להוציא את הנתונים?",
            'כן, ל-CSV ול-OFX, או לייצוא מלא. הגיבוי המוצפן הוא הכלי לשמירה. <a href="docs-backup-restore-export.html">גיבוי, שחזור וייצוא</a>.',
          ],
        ],
      },
      {
        id: "planning",
        h: "תקציב ותחזית",
        questions: [
          [
            "איך קובעים תקציב?",
            'בוחרים תקופה, מזינים יעד לכל קטגוריה, ואפשר לבנות מהממוצע. <a href="docs-budgets.html">תקציב</a>.',
          ],
          [
            "מה זה קצב?",
            'יחס בין היום בתקופה לאורכה; הוא מראה אם ההוצאה צפויה לעבור את התקציב. <a href="docs-how-numbers-are-calculated.html">איך המספרים מחושבים</a>.',
          ],
          [
            "למה התחזית שלילית למרות שיש כסף?",
            'ייתכן שחיוב כרטיס או חיוב חוזר צפוי לפני המשכורת. <a href="docs-forecast-and-insights.html">תחזית ותובנות</a>.',
          ],
          [
            "איך מוסיפים הוצאה מתוכננת?",
            'רושמים אותה פעם אחת והיא נכנסת לתחזית; כשהחיוב מגיע הוא מזוהה. <a href="docs-forecast-and-insights.html">תחזית ותובנות</a>.',
          ],
          [
            "למה ההוצאות השתנו?",
            'התובנה מפרקת מחיר, כמות, בית עסק חדש, בית עסק שנעלם והוצאה חד-פעמית. <a href="docs-forecast-and-insights.html">תחזית ותובנות</a>.',
          ],
          [
            "מה זה מעטפות?",
            'מבט שמראה כמה מההכנסה כבר יש לה תפקיד: הוצאות מתוכננות, תשלומים וחיובים חוזרים. <a href="docs-budgets.html">תקציב</a>.',
          ],
        ],
      },
      {
        id: "pension-investments",
        h: "פנסיה, השקעות וביטוח",
        questions: [
          [
            "איך מייבאים דוח פנסיה?",
            'דרך הגדרות ← חשבונות וייבוא, או API, עם JSON שמתאים לדוגמה. <a href="docs-pension.html">פנסיה</a>.',
          ],
          [
            "למה דמי הניהול לא מתעדכנים?",
            'הם מגיעים מהדוח או מהיתרה; דוח ישן משאיר מספר ישן. <a href="docs-pension.html">פנסיה</a>.',
          ],
          [
            "איך מחושב שווי תיק?",
            'מחיר שוק כפול כמות, או שווי ידני, כפול שער המרה לשקל. <a href="docs-investments-and-markets.html">השקעות ושווקים</a>.',
          ],
          [
            "למה החזקה לא מופיעה בשווי הנקי?",
            'אין מחיר או שער המרה זמין, ולכן אין שווי שקלי. <a href="docs-investments-and-markets.html">השקעות ושווקים</a>.',
          ],
          [
            "איך מתאימים תשלום ביטוח לפוליסה?",
            'לפי סכום, תדירות ובית עסק; תשלום בלי פוליסה מסומן. <a href="docs-insurance-and-family-document.html">ביטוחים ומסמך משפחתי</a>.',
          ],
          [
            "מה זה המסמך המשפחתי?",
            'מאגר שמרכז היכן נמצאים חשבונות, פוליסות, פנסיה ומסמכים, למי שיצטרך למצוא אותם. <a href="docs-insurance-and-family-document.html">ביטוחים ומסמך משפחתי</a>.',
          ],
        ],
      },
      {
        id: "tools-tax",
        h: "כלים, מס ומשכנתה",
        questions: [
          [
            "הכלים נותנים ייעוץ אישי?",
            'לא. הם מחשבונים עם מידע כללי והסתייגות. <a href="docs-israeli-tools.html">כלים ישראליים</a>.',
          ],
          [
            "מה שנת התוקף?",
            'השנה שאליה תקפים הפרמטרים; אם היא שונה, ייתכן שהמספרים לא עודכנו. <a href="docs-israeli-tools.html">כלים ישראליים</a>.',
          ],
          [
            "איך מחשבים נקודות זיכוי?",
            'לפי מצב אישי; המחשבון מציג השפעה משוערת, לא תחליף לטופס 135. <a href="docs-tax-and-benefits.html">מס וזכויות</a>.',
          ],
          [
            "Penny מגישה דוח מס?",
            'לא. היא מחשבת ומסדרת מסמכים; ההגשה ברשות המסים או אצל איש מקצוע. <a href="docs-tax-and-benefits.html">מס וזכויות</a>.',
          ],
          [
            "איך משווים מסלולי משכנתה?",
            'המחשבון מציג החזר, ריבית ויתרה, כולל כללי בנק ישראל. <a href="docs-mortgage-and-home.html">משכנתה ודיור</a>.',
          ],
          [
            "למה המחשבון לא כולל את כל הפרמטרים?",
            'הוא מציג תרחיש לפי מה שהזנתם; תנאים בפועל משתנים בין בנקים. <a href="docs-mortgage-and-home.html">משכנתה ודיור</a>.',
          ],
        ],
      },
      {
        id: "ai-mcp",
        h: "AI, ‏MCP וטלגרם",
        questions: [
          [
            "צריך AI כדי להשתמש ב-Penny?",
            'לא. כללים, זיכרון והמילון מכסים את רוב התנועות. <a href="docs-ai-and-mcp.html">AI ו-MCP</a>.',
          ],
          [
            "מה AI רואה?",
            'רק את הנתונים של אותה קריאה, לא את כל המסד ולא סיסמאות. <a href="docs-ai-and-mcp.html">AI ו-MCP</a>.',
          ],
          [
            "MCP יכול לשנות נתונים?",
            'כברירת מחדל לא: הכלים בקריאה בלבד. אפשר להפעיל בהגדרות כתיבת MCP, ואז הסוכן יכול ליצור טיוטה (קטגוריה, הוצאה ידנית, כלל, הערה או תגיות) שמופיעה בתיבה ומחכה לאישור; אין מחיקה ואין תנועת כסף. <a href="docs-ai-and-mcp.html">AI ו-MCP</a>.',
          ],
          [
            "מה בוט הטלגרם עושה?",
            'שולח תזכורות, סיכומים וערוץ העדפות בצ׳אט, בלי לתת לסוכן הרשאות כתיבה. <a href="docs-telegram.html">טלגרם</a>.',
          ],
          [
            "אפשר להריץ את Penny בלי AI?",
            'כן. כל היכולות הפיננסיות עובדות מקומית; AI הוא תוספת אופציונלית. <a href="docs-ai-and-mcp.html">AI ו-MCP</a>.',
          ],
        ],
      },
      {
        id: "cost-community",
        h: "עלות, קהילה ותרומה",
        questions: [
          [
            "Penny חינמית?",
            'כן, קוד פתוח וחינמית. ספק AI בענן או שירותים חיצוניים עשויים לעלות. <a href="docs-how-penny-works.html">איך Penny עובדת</a>.',
          ],
          [
            "יש מוקד תמיכה?",
            'אין מוקד, אבל יש תיעוד, מדריכים, FAQ ו-GitHub Discussions. <a href="docs-troubleshooting.html">פתרון תקלות</a>.',
          ],
          [
            "איך מדווחים על באג?",
            'פותחים issue ב-GitHub בלי סיסמאות, קבצי מסד או נתונים אמיתיים. <a href="docs-troubleshooting.html">פתרון תקלות</a>.',
          ],
          [
            "איך תורמים לפרויקט?",
            'קוראים את CONTRIBUTING.md, מרימים סביבת פיתוח ופותחים בקשת מיזוג. <a href="docs-how-penny-works.html">איך Penny עובדת</a>.',
          ],
          [
            "איפה שואלים שאלה?",
            'ב-GitHub Discussions, ולעיתים קרובות התשובה כבר נמצאת בתיעוד או במדריך. <a href="docs.html">מרכז מידע</a>.',
          ],
          [
            "איך מציעים תיקון לתיעוד?",
            'בתחתית כל עמוד תיעוד יש קישור "הצעת תיקון" ל-GitHub Issues. <a href="docs.html">מרכז מידע</a>.',
          ],
          [
            "יש אפליקציה בחנות?",
            'אין אפליקציית חנות; מריצים Desktop, שירות או Docker, וטלפון ברשת הביתית כ-PWA. <a href="docs-runs-anywhere.html">איפה Penny רצה</a>.',
          ],
        ],
      },
    ],
  },
  en: {
    title: "Frequently asked questions",
    desc: "Clear answers about privacy, account connections, using Penny and getting started.",
    h1: "Questions,<br>answered.",
    search: "Search a question, e.g. install, backup, bank",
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
      [
        "docs.html",
        "book",
        "Deep documentation",
        "How every number is calculated, every term and rule",
      ],
    ],
    lead: "Short answers on installing, connecting accounts, privacy, cost, troubleshooting and everyday use.",
    topics: [
      {
        id: "install",
        h: "Installing and updating",
        questions: [
          [
            "What do I need before I start?",
            "A Windows 10/11 or Linux x64 computer for the thin installer, or any system with Docker or source, plus Chrome or Edge installed since bank sync uses it. You also need a way to connect an account: a supported bank, RiseUp, an external BYOP provider or a transactions file.",
          ],
          [
            "How do I install on Windows?",
            'Download the installer and run it. No Node.js or anything else needed. On first launch a short tour sets up your profile, a bank or file, a monthly goal and budgets. <a href="install.html">Go to download</a>.',
          ],
          [
            "Can I install on macOS?",
            "The thin installer is not supported on macOS. Use Docker or the source install instead. On Windows 10/11 and Linux x64 the thin installer is supported.",
          ],
          [
            "Is there a version for Linux, a home server or a NAS?",
            'Yes. On Linux desktop use the thin installer (tar.gz); for a home server or NAS use Docker. Full commands are on the <a href="install.html">install page</a>.',
          ],
          [
            "How do I update, and is my data kept?",
            "The desktop app updates itself and asks to restart on Windows 10/11 and Linux x64. On Docker you rerun the same command, and on source you run git pull. Your data stays in every case.",
          ],
          [
            "Where is my data stored?",
            "On Windows in %APPDATA%\\Penny\\data, on Linux desktop in ~/.local/share/Penny/data, and on Docker in a volume named penny-data.",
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
            "The installer won't open or the system shows a warning. What do I do?",
            "On Windows approve it with More info, then Run anyway. On Linux verify the download against SHA256SUMS.txt and run the package or archive.",
          ],
          [
            "Bank sync failed. What should I check?",
            'Check that Chrome or Edge is installed, your password is current and you entered the one-time code if asked. If the bank changed its sign-in flow, try an external BYOP provider or import a transactions file. <a href="guide-connect-your-first-bank.html">The connect-a-bank guide</a>.',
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
            'Transactions, budgets and balances are stored in a database on your computer. Data leaves only through connections you choose to enable, such as RiseUp, a BYOP provider, cloud AI or Telegram. The <a href="privacy.html">privacy policy</a> lists what each connection transfers.',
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
            "Automatic sync is available for 18 Israeli banks and card companies, and through RiseUp and external BYOP providers. Pension and investment balances sync from Altshuler Shaham, Phoenix, Excellence Trade, Clal, Harel, Meitav, Menora and Migdal. You can also import a CSV or Excel file, or paste a table.",
          ],
          [
            "Do I need to turn off two-factor authentication to connect a bank?",
            "No. Penny supports one-time codes for some connections, and the process varies by bank. If sync cannot work with your bank's authentication method, keep it enabled and try an external BYOP provider, or import transactions from a CSV or Excel file.",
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
            "No. On Windows and Linux, download and run the thin installer; no terminal is needed. On macOS use Docker or the source install.",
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
      {
        id: "data",
        h: "Data and import",
        questions: [
          [
            "How do I connect a bank?",
            'Under Settings → Accounts & import, in the row "Automatic: connect a bank or card", pick a bank and enter the details. <a href="docs-bank-sync.html">Bank sync</a>.',
          ],
          [
            "How do I import a statement?",
            'Upload CSV, XLSX or XLS, or paste a table into the smart sheet. <a href="docs-import-files.html">Importing files</a>.',
          ],
          [
            "Why does the same transaction appear twice?",
            'A transaction from both sync and a file is stored once by account, amount and date. If there is a duplicate, it was marked by hand or is on two accounts. <a href="docs-how-numbers-are-calculated.html">How the numbers are calculated</a>.',
          ],
          [
            "How do I change the category for many transactions?",
            'Select several and edit together, or create a rule for the merchant. <a href="docs-rules-and-categorization.html">Rules and categorization</a>.',
          ],
          [
            "Why is the balance not updating?",
            'Sync runs once a day while the computer is on; you can start one. If the connection broke, import a file. <a href="docs-bank-sync.html">Bank sync</a>.',
          ],
          [
            "Can I get the data out?",
            'Yes, as CSV or OFX, or a full export. The encrypted backup is the tool for keeping it. <a href="docs-backup-restore-export.html">Backup, restore and export</a>.',
          ],
        ],
      },
      {
        id: "planning",
        h: "Budget and forecast",
        questions: [
          [
            "How do I set a budget?",
            'Pick a period, set a target per category, and optionally build from the average. <a href="docs-budgets.html">Budgets</a>.',
          ],
          [
            "What is pace?",
            'The day of the period divided by its length; it shows whether spending is likely to exceed the budget. <a href="docs-how-numbers-are-calculated.html">How the numbers are calculated</a>.',
          ],
          [
            "Why is the forecast negative when I have money?",
            'A card bill or recurring charge may be due before payday. <a href="docs-forecast-and-insights.html">Forecast and insights</a>.',
          ],
          [
            "How do I add a planned expense?",
            'Enter it once and it joins the forecast; when the charge arrives it matches. <a href="docs-forecast-and-insights.html">Forecast and insights</a>.',
          ],
          [
            "Why did my spending change?",
            'The insight separates price, volume, a new merchant, one that disappeared and a one-off. <a href="docs-forecast-and-insights.html">Forecast and insights</a>.',
          ],
          [
            "What are envelopes?",
            'A view of how much income already has a job: planned expenses, installments and recurring charges. <a href="docs-budgets.html">Budgets</a>.',
          ],
        ],
      },
      {
        id: "pension-investments",
        h: "Pension, investments and insurance",
        questions: [
          [
            "How do I import a pension report?",
            'Through Settings → Accounts & import, or the API, with JSON that follows the example. <a href="docs-pension.html">Pension</a>.',
          ],
          [
            "Why don't management fees update?",
            'They come from the report or the balance; an old report keeps an old number. <a href="docs-pension.html">Pension</a>.',
          ],
          [
            "How is a portfolio value calculated?",
            'Market price times quantity, or a manual value, times the exchange rate to shekels. <a href="docs-investments-and-markets.html">Investments and markets</a>.',
          ],
          [
            "Why is a holding missing from net worth?",
            'No price or exchange rate is available, so there is no shekel value. <a href="docs-investments-and-markets.html">Investments and markets</a>.',
          ],
          [
            "How is an insurance payment matched to a policy?",
            'By amount, frequency and merchant; a payment with no policy is flagged. <a href="docs-insurance-and-family-document.html">Insurance and the family document</a>.',
          ],
          [
            "What is the family document?",
            'A store that gathers where accounts, policies, pension and papers are, for whoever needs to find them. <a href="docs-insurance-and-family-document.html">Insurance and the family document</a>.',
          ],
        ],
      },
      {
        id: "tools-tax",
        h: "Tools, tax and mortgage",
        questions: [
          [
            "Do the tools give personal advice?",
            'No. They are calculators with general information and a disclaimer. <a href="docs-israeli-tools.html">Israeli tools</a>.',
          ],
          [
            "What is the valid year?",
            'The year the parameters apply to; if it differs, the numbers may not be updated. <a href="docs-israeli-tools.html">Israeli tools</a>.',
          ],
          [
            "How are credit points calculated?",
            'From personal status; the calculator shows an estimated effect, not a replacement for Form 135. <a href="docs-tax-and-benefits.html">Tax and benefits</a>.',
          ],
          [
            "Does Penny file a tax return?",
            'No. It calculates and organizes documents; filing is with the Israel Tax Authority or a professional. <a href="docs-tax-and-benefits.html">Tax and benefits</a>.',
          ],
          [
            "How do I compare mortgage tracks?",
            'The calculator shows payment, interest and balance, including Bank of Israel rules. <a href="docs-mortgage-and-home.html">Mortgage and home</a>.',
          ],
          [
            "Why doesn't the calculator include every parameter?",
            'It shows a scenario from what you entered; actual terms vary by bank. <a href="docs-mortgage-and-home.html">Mortgage and home</a>.',
          ],
        ],
      },
      {
        id: "ai-mcp",
        h: "AI, MCP and Telegram",
        questions: [
          [
            "Do I need AI to use Penny?",
            'No. Rules, memory and the dictionary cover most transactions. <a href="docs-ai-and-mcp.html">AI and MCP</a>.',
          ],
          [
            "What does the AI see?",
            'Only the data for that call, not the whole database or passwords. <a href="docs-ai-and-mcp.html">AI and MCP</a>.',
          ],
          [
            "Can MCP change data?",
            'Not by default: the tools only read. If you turn on MCP write in Settings, the assistant can create a draft (a category, a manual cash transaction, a rule, a note or tags) that waits in the Inbox for your approval; there is no delete and no money movement. <a href="docs-ai-and-mcp.html">AI and MCP</a>.',
          ],
          [
            "What does the Telegram bot do?",
            'It sends reminders, summaries and preference choices in chat without granting write access to an agent. <a href="docs-telegram.html">Telegram</a>.',
          ],
          [
            "Can Penny run without AI?",
            'Yes. Every financial feature works locally; AI is an optional extra. <a href="docs-ai-and-mcp.html">AI and MCP</a>.',
          ],
        ],
      },
      {
        id: "cost-community",
        h: "Cost, community and contributing",
        questions: [
          [
            "Is Penny free?",
            'Yes, open source and free. A cloud AI provider or external services may cost money. <a href="docs-how-penny-works.html">How Penny works</a>.',
          ],
          [
            "Is there a support desk?",
            'No, but there is documentation, guides, a FAQ and GitHub Discussions. <a href="docs-troubleshooting.html">Troubleshooting</a>.',
          ],
          [
            "How do I report a bug?",
            'Open an issue on GitHub without passwords, database files or real data. <a href="docs-troubleshooting.html">Troubleshooting</a>.',
          ],
          [
            "How do I contribute?",
            'Read CONTRIBUTING.md, set up a dev environment and open a pull request. <a href="docs-how-penny-works.html">How Penny works</a>.',
          ],
          [
            "Where can I ask a question?",
            'In GitHub Discussions, and the answer often already sits in the documentation or a guide. <a href="docs.html">Documentation</a>.',
          ],
          [
            "How do I suggest a documentation fix?",
            "Every documentation page ends with a 'Suggest a correction' link to GitHub Issues. <a href=\"docs.html\">Documentation</a>.",
          ],
          [
            "Is there an app store app?",
            'No app store app; run Desktop, a service or Docker, and a phone on the home network as a PWA. <a href="docs-runs-anywhere.html">Where Penny runs</a>.',
          ],
        ],
      },
    ],
  },
};

export default faq;
