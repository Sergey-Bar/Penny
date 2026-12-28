// How-to guides for the website: website/guide-<slug>.html. Menu paths and button labels follow the app's own UI strings.
const DOCS = "https://github.com/Sergey-Bar/Penny/blob/main/docs";

const pages = [
  {
    slug: "connect-your-first-bank",
    group: "start",
    level: "start",
    related: ["banks", "import", "privacy"],
    he: {
      title: "חיבור בנק ראשון",
      time: "כ-10 דקות",
      needs: ["האפליקציה מותקנת במחשב", "פרטי הכניסה לאתר הבנק", "Chrome או Edge במחשב"],
      h1: "איך מחברים בנק ראשון ורואים את התנועות.",
      desc: "מהתקנה ועד סנכרון אוטומטי ראשון: בחירת בנק או חברת אשראי, הזנת פרטי הכניסה, קוד חד-פעמי, וסנכרון יומי. ומה עושים כשהחיבור לא עובד.",
      intro:
        "בסוף המדריך הזה התנועות והיתרות של חשבון אחד יופיעו אצלכם ויתעדכנו לבד פעם ביום. זה לוקח כמה דקות, ואפשר לעצור בכל שלב ולייבא קובץ במקום.",
      sections: [
        {
          h: "מתקינים ופותחים את האפליקציה",
          p: `אם עוד לא התקנתם, מתחילים ב<a href="install.html">דף ההתקנה</a>. בפתיחה הראשונה היכרות קצרה מלווה אתכם, ואחד השלבים שלה הוא <b>איך הנתונים יגיעו?</b>`,
        },
        {
          h: "מכינים את החשבון בבנק",
          p: "סנכרון מאתר הבנק משתמש בפרטי החשבון שלכם. האפליקציה יכולה לבקש קוד חד־פעמי בחיבורים נתמכים, והדרך משתנה בין בנקים.",
          list: [
            "אל תכבו אימות דו-שלבי כדי לחבר את הבנק",
            "בדקו אם יש ספק BYOP חיצוני עם חשבון משלכם, או ייבאו קובץ תנועות במקום",
            "מוודאים ש-Chrome או Edge מותקן במחשב. הסנכרון משתמש בו",
          ],
        },
        {
          h: "בוחרים בנק או חברת אשראי",
          p: "בהיכרות בוחרים <b>חיבור אוטומטי לבנק או לכרטיס</b>. אחרי ההיכרות מגיעים לאותו מקום דרך <b>הגדרות ← חשבונות וייבוא</b>, בשורה <b>אוטומטי: חיבור לבנק או לכרטיס</b>. בוחרים את הבנק מהרשימה וקוראים את <b>לפני שמתחברים</b>.",
          shot: "demo/accounts",
          alt: "עמוד כל החשבונות: השווי הנקי, החשבונות ורשימת חיבורי הבנקים",
        },
        {
          h: "מזינים את פרטי הכניסה",
          p: "מקלידים את אותם פרטים שמשמשים אתכם באתר הבנק ולוחצים <b>חיבור</b>. הפרטים נשמרים מוצפנים במחשב הזה בלבד, ולא נשלחים לשום שרת חיצוני.",
        },
        {
          h: "מריצים סנכרון ראשון",
          p: "בסנכרון רואים את ההתקדמות של כל חשבון. אם הבנק שולח קוד, מופיעה שורה <b>הזינו את הקוד החד-פעמי שנשלח אליכם</b>: מקלידים את הקוד ולוחצים <b>שליחה</b>. בסיום כתוב <b>הסנכרון הושלם</b>, עם מספר התנועות החדשות.",
        },
        {
          h: "נותנים לזה לרוץ כל יום",
          p: "מעכשיו התנועות מתעדכנות לבד פעם ביום, כשהמחשב דולק. כשרוצים עדכון מיידי לוחצים <b>סנכרון הכול</b> בעמוד <b>חשבונות וייבוא</b>.",
        },
        {
          h: "אם החיבור לא עובד, מייבאים קובץ",
          p: `בנק יכול לשנות את האתר שלו ולשבור חיבור עד שמתקנים. בינתיים מורידים מאתר הבנק קובץ Excel או CSV ומייבאים אותו, והנתונים לא הולכים לאיבוד. <a href="feature-import-files.html">כך עובד הייבוא</a>.`,
        },
      ],
      know: [
        {
          kind: "warn",
          text: "סנכרון הבנקים בבטא, והוא אינו שירות רשמי של הבנק. משיכת נתונים אוטומטית מאתר הבנק עלולה להפר את תנאי השימוש שלו.",
        },
        "לבנק ששולח קוד חד-פעמי בסנכרון הראשון נשמר אסימון אימות, כך שבסנכרונים הבאים לא צריך קוד חדש.",
        {
          kind: "tip",
          text: "חיבור בלי סיסמה לבנק קיים רק דרך ספק BYOP חיצוני עם חשבון משלכם.",
        },
      ],
      faq: [
        [
          "איפה נשמרת הסיסמה לבנק?",
          `מוצפנת, במחשב שלכם בלבד. היא נשלחת רק לאתר הבנק עצמו בזמן הסנכרון. <a href="feature-privacy-security.html">עוד על פרטיות ואבטחה</a>.`,
        ],
        [
          "הבנק שלי לא מופיע ברשימה. מה עושים?",
          "מייבאים את קובצי התנועות שלו. כל קובץ עם עמודות תאריך, תיאור וסכום מתאים.",
        ],
        [
          "חייבים לחבר סיסמה כדי להשתמש באפליקציה?",
          "לא. ייבוא קובץ עובד בלי סיסמאות ובלי גישה לחשבון, ואפשר לשלב בין השניים.",
        ],
      ],
    },
    en: {
      title: "Connect your first bank",
      time: "About 10 minutes",
      needs: [
        "Penny installed on your computer",
        "Sign-in details for your bank's website",
        "Chrome or Edge on the computer",
      ],
      h1: "How to connect your first bank and see your transactions.",
      desc: "From install to a first automatic sync: picking a bank or card company, entering your sign-in details, the one-time code, and daily sync. And what to do when a connection doesn't work.",
      intro:
        "By the end of this guide, one account's transactions and balances will show in Penny and refresh automatically once a day. It takes a few minutes, and at any step you can stop and import a file instead.",
      sections: [
        {
          h: "Install and open Penny",
          p: `If you haven't installed it yet, start on the <a href="install.html">install page</a>. The first time you open it, a short onboarding walks you through setup. One of its steps is <b>How should your data arrive?</b>`,
        },
        {
          h: "Get the bank account ready",
          p: "Bank-website sync uses your account details. Penny can request a one-time code on supported connections; the process varies by bank.",
          list: [
            "Do not turn off two-factor authentication to connect Penny",
            "Check whether an external BYOP provider supports your account with your own credentials, or import a statement file instead",
            "Make sure Chrome or Edge is installed. Sync uses it",
          ],
        },
        {
          h: "Pick a bank or card company",
          p: "In onboarding choose <b>Connect a bank or card automatically</b>. After onboarding the same place is under <b>Settings → Accounts & import</b>, in the row <b>Automatic: connect a bank or card</b>. Pick your bank from the list and read <b>Before you connect</b>.",
          shot: "demo/accounts",
          alt: "The all-accounts page: net worth, the accounts and the list of bank connections",
        },
        {
          h: "Enter your sign-in details",
          p: "Type the same details you use on the bank's website and press <b>Connect</b>. They are stored encrypted on this computer only, and are not sent to any external server.",
        },
        {
          h: "Run the first sync",
          p: "During a sync you see each account's progress. If the bank sends a code, a row says <b>Enter the one-time code we just sent you</b>: type the code and press <b>Submit</b>. When it finishes it says <b>Sync complete</b>, with the number of new transactions.",
        },
        {
          h: "Let it run every day",
          p: "From now on transactions update automatically once a day, while the computer is on. For an update right now, press <b>Sync all</b> on the <b>Accounts & import</b> page.",
        },
        {
          h: "If the connection doesn't work, import a file",
          p: `A bank can change its website and break a connection until it is fixed. In the meantime, download an Excel or CSV file from the bank's site and import it, so no data is lost. <a href="feature-import-files.html">How importing works</a>.`,
        },
      ],
      know: [
        {
          kind: "warn",
          text: "Bank sync is in beta and is not an official bank service. Pulling data automatically from a bank's site may violate its terms of service.",
        },
        "For a bank that sends a one-time code on the first sync, a long-term token is saved, so later syncs don't need a fresh code.",
        {
          kind: "tip",
          text: "Passwordless bank access exists only through an external BYOP provider with your own account.",
        },
      ],
      faq: [
        [
          "Where is my bank password stored?",
          `Encrypted, on your computer only. It is sent only to the bank's own site during a sync. <a href="feature-privacy-security.html">More on privacy and security</a>.`,
        ],
        [
          "My bank isn't in the list. What now?",
          "Import its statement files. Any file with date, description and amount columns works.",
        ],
        [
          "Do I have to give Penny my bank password?",
          "No. Importing a file works with no passwords and no access to the account, and you can mix the two.",
        ],
      ],
    },
  },
  {
    slug: "move-from-excel-or-another-app",
    group: "start",
    level: "start",
    related: ["import", "transactions", "budgets"],
    he: {
      title: "מעבר מ-Excel או מאפליקציה אחרת",
      time: "כ-20 דקות",
      needs: ["קובץ CSV או Excel, או טבלה להדבקה", "עמודות תאריך, תיאור וסכום"],
      h1: "איך עוברים מ-Excel או מאפליקציה אחרת בלי לאבד היסטוריה.",
      desc: "מייצאים את התנועות לקובץ, מייבאים אותו או מדביקים את הטבלה לגיליון החכם, משייכים עמודות, מאשרים את הכפילויות והקטגוריות שמוצעות לכם, ושומרים. אפשר לבטל.",
      intro:
        "ההיסטוריה שלכם לא צריכה להישאר מאחור. כל טבלה עם תאריך, תיאור וסכום יכולה להיכנס, מקובץ או בהדבקה, ואפשר לבדוק כל שורה לפני השמירה.",
      sections: [
        {
          h: "מייצאים את התנועות מהמקום הישן",
          p: "מהאפליקציה הקודמת מייצאים קובץ CSV או Excel. גיליון Excel שלכם אפשר להשאיר כמו שהוא. מה שחשוב הוא שיהיו בו עמודות תאריך, תיאור וסכום, או חובה וזכות.",
          list: [
            "CSV ו-xlsx נקראים ישר",
            "קובץ xls בינארי ישן: שומרים אותו מחדש כ-xlsx או כ-CSV",
            "תאריכים בצורת יום/חודש/שנה, שנה-חודש-יום, או תאריך של Excel",
          ],
        },
        {
          h: "דרך א׳: מייבאים קובץ",
          p: "ב<b>הגדרות ← חשבונות וייבוא</b> בוחרים <b>ידני: ייבוא קובץ</b>, בוחרים את המוסד או <b>מוסד אחר / ללא מוסד</b>, ואז <b>בחירת קובץ</b>. לפני השמירה מופיעה תצוגה מקדימה של עשר השורות הראשונות, ואפשר לתקן בה את העמודות.",
        },
        {
          h: "דרך ב׳: מדביקים לגיליון החכם",
          p: "ב<b>ייבוא חכם בגיליון</b> מעתיקים טבלה שלמה מ-Excel או מ-Google Sheets, מדביקים כמו שהיא ולוחצים <b>טעינת השורות</b>. כל תא ניתן לתיקון בגיליון עצמו.",
          list: [
            "שורת כותרת מזוהה לבד. בלי כותרת נפתח <b>שיוך עמודות</b>",
            "בוחרים <b>חשבון ברירת מחדל</b> ו<b>סדר תאריכים</b>",
            "קובעים אם סכום חיובי הוא הוצאה או הכנסה",
          ],
        },
        {
          h: "בודקים כפילויות",
          p: "תנועה שכבר שמורה באותו חשבון מסומנת <b>כבר קיימת</b> ומדולגת, כך שאפשר לייבא קבצים חופפים בלי חשש. אם זו באמת תנועה נפרדת, אפשר לכלול אותה בכל זאת.",
        },
        {
          h: "נותנים קטגוריות",
          p: "בגיליון החכם לוחצים <b>הצעת קטגוריות</b>, וההצעות מגיעות מבתי עסק שכבר לימדתם. מאשרים את כולן או בוחרים קטגוריה ידנית בכל שורה.",
        },
        {
          h: "שומרים, ואם צריך מבטלים",
          p: "לוחצים על כפתור השמירה, שמראה כמה תנועות ייכנסו. בסיום כתוב כמה נשמרו וכמה כפילויות דולגו. מיד אחרי השמירה אפשר ללחוץ <b>ביטול</b> ולבטל את כל הייבוא.",
          shot: "demo/transactions",
          alt: "עמוד התנועות: רשימה מקובצת לפי שבוע, עם קטגוריה, חשבון ובעלים לכל תנועה",
        },
      ],
      know: [
        "יש תקרה למספר השורות בייבוא אחד. קובץ גדול מאוד כדאי לפצל לפי תקופה.",
        "שורות על חשבון המזומן נשמרות כתנועות ידניות שאפשר לערוך תמיד. שורות על חשבון אמיתי נשמרות כמו ייבוא מקובץ, כך שהסנכרון הבא לא ישכפל אותן.",
        "הקובץ נקרא רק במחשב הזה ולא נשלח לשום מקום.",
      ],
      faq: [
        [
          "אפשר לייבא PDF?",
          "ייבוא הקובץ הרגיל לא קורא PDF. בגיליון החכם יש קריאה עם AI לדף חשבון, קבלה או טקסט חופשי, והיא דורשת ספק AI מחובר. הטקסט נשלח רק לספק שבחרתם.",
        ],
        [
          "מה קורה אם ייבאתי משהו שגוי?",
          "מיד אחרי השמירה אפשר לבטל את כל הייבוא בלחיצה אחת, ולנסות שוב.",
        ],
        [
          "אחרי שעברתי, צריך להמשיך לייבא ידנית?",
          `לא חייבים. אפשר לחבר את הבנק לסנכרון אוטומטי, והתנועות החדשות יגיעו לבד בלי לשכפל את מה שייבאתם. <a href="guide-connect-your-first-bank.html">איך מחברים בנק</a>.`,
        ],
      ],
    },
    en: {
      title: "Move from Excel or another app",
      time: "About 20 minutes",
      needs: ["A CSV or Excel file, or a table to paste", "Date, description and amount columns"],
      h1: "How to move from Excel or another app without losing your history.",
      desc: "Export your transactions to a file, import it or paste the table into the smart sheet, map the columns, let Penny spot duplicates and suggest categories, and save. You can undo.",
      intro:
        "Your history doesn't have to stay behind. Any table with a date, a description and an amount can come into Penny, from a file or by pasting, and you can check every row before saving.",
      sections: [
        {
          h: "Export your transactions from the old place",
          p: "From your previous app, export a CSV or Excel file. Your own Excel sheet can stay as it is. What matters is that it has date, description and amount columns, or debit and credit.",
          list: [
            "CSV and xlsx are read directly",
            "An old binary xls file: re-save it as xlsx or CSV",
            "Dates as day/month/year, year-month-day, or an Excel date",
          ],
        },
        {
          h: "Option A: import a file",
          p: "Under <b>Settings → Accounts & import</b> choose <b>Manual: import a file</b>, pick the institution or <b>Another institution / none</b>, then <b>Choose a file</b>. Before saving you get a preview of the first ten rows, where you can fix the columns.",
        },
        {
          h: "Option B: paste into the smart sheet",
          p: "In <b>Smart sheet import</b>, copy a whole table from Excel or Google Sheets, paste it as it is and press <b>Load rows</b>. Every cell can be fixed in the sheet itself.",
          list: [
            "A header row is detected automatically. Without one, <b>Column mapping</b> opens",
            "Choose a <b>Default account</b> and the <b>Date order</b>",
            "Set whether a positive amount is an expense or income",
          ],
        },
        {
          h: "Check the duplicates",
          p: "A transaction already saved on the same account is marked <b>Already saved</b> and skipped, so overlapping files are safe. If it really is a separate transaction, you can include it anyway.",
        },
        {
          h: "Give them categories",
          p: "In the smart sheet press <b>Suggest categories</b>, and suggestions come from merchants you've already taught. Accept them all, or pick a category by hand on any row.",
        },
        {
          h: "Save, and undo if you need to",
          p: "Press the save button, which shows how many transactions will go in. When it's done it tells you how many were saved and how many duplicates were skipped. Right after saving you can press <b>Undo</b> and take back the whole import.",
          shot: "demo/transactions",
          alt: "The transactions page: a list grouped by week, each row with its category, account and owner",
        },
      ],
      know: [
        "There is a cap on rows per import. Split a very large file by period.",
        "Rows on the cash wallet stay manual rows you can always edit. Rows on a real account are saved like a file import, so the next sync won't duplicate them.",
        "The file is read only on this computer and is sent nowhere.",
      ],
      faq: [
        [
          "Can I import a PDF?",
          "The regular file import doesn't read PDFs. The smart sheet can read a statement, a receipt or free text with AI, which needs a connected AI provider. The text goes only to the provider you chose.",
        ],
        [
          "What if I imported something wrong?",
          "Right after saving you can undo the whole import in one click, and try again.",
        ],
        [
          "After moving over, do I have to keep importing by hand?",
          `You don't have to. Connect your bank for automatic sync, and new transactions arrive on their own without duplicating what you imported. <a href="guide-connect-your-first-bank.html">How to connect a bank</a>.`,
        ],
      ],
    },
  },
  {
    slug: "monthly-family-budget",
    group: "daily",
    level: "mid",
    related: ["budgets", "forecasts", "telegram"],
    he: {
      title: "תקציב חודשי למשפחה",
      time: "כ-15 דקות",
      needs: ["חודש מלא אחד של תנועות לפחות"],
      h1: "איך בונים תקציב חודשי למשפחה, ונשארים בו.",
      desc: "בונים תקציב מהממוצע שלכם בלחיצה, עוקבים אחרי קצב ההוצאה, בודקים שכל שקל קיבל תפקיד, מוסיפים מעקב לתקופה, ומסכמים את החודש.",
      intro:
        "תקציב טוב מתחיל ממה שאתם באמת מוציאים, לא ממה שהייתם רוצים להוציא. בונים אותו מההיסטוריה שלכם, ואז תראו במהלך החודש אם אתם בקצב.",
      sections: [
        {
          h: "מוודאים שיש היסטוריה",
          p: `ההצעות לתקציב מחושבות מההוצאה הממוצעת בשלושת החודשים המלאים האחרונים, והן מופיעות אחרי חודש מלא אחד לפחות. אם התחלתם עכשיו, <a href="guide-move-from-excel-or-another-app.html">מייבאים כמה חודשים אחורה</a>.`,
        },
        {
          h: "בונים תקציב מהממוצע",
          p: "בעמוד <b>תקציב</b> לוחצים <b>לבנות תקציב מהממוצע שלך</b>. לכל קטגוריה מוצע סכום, מעוגל כלפי מעלה, ליד הממוצע שלה. משנים כל סכום שרוצים ולוחצים <b>שמירה</b>.",
          shot: "demo/budget",
          alt: "עמוד התקציב: כמה נשאר החודש, הכפתור לבניית תקציב מהממוצע, וטבלת הקטגוריות",
        },
        {
          h: "קובעים מסגרת חודשית",
          p: "בהגדרות הכלליות מגדירים את סכום ההוצאות המתוכנן לחודש. הוא משמש להשוואת קצב ההוצאות בעמוד התקציב. בלי מסגרת, ההשוואה לא מוצגת.",
        },
        {
          h: "קוראים את הקצב",
          p: "בכרטיס <b>קצב ההוצאה</b> מופיעים שני מספרים: כמה הוצא מהתקציב, וכמה עבר מהחודש. כשהראשון גדול מהשני, אתם מוציאים מהר מדי. לכל קטגוריה יש פס משלה, וחריגות מסומנות.",
        },
        {
          h: "בודקים שכל שקל קיבל תפקיד",
          p: "הכרטיס <b>כל שקל בתפקיד</b> משווה את הכנסות החודש למה ששובץ לתקציבים. אם נשארה הכנסה בלי תפקיד, מגדילים תקציב, חיסכון או יעד. אם התקציבים מבטיחים יותר ממה שנכנס, מקטינים אחד מהם.",
          list: ["בתצוגת 50/30/20 רואים את החלוקה בין צרכים, רצונות וחיסכון"],
        },
        {
          h: "מוסיפים מעקב לדבר אחד",
          p: "ב<b>מעקבים</b> לוחצים <b>מעקב חדש</b> ונותנים לו שם, תאריכי התחלה וסיום, תקרה בשקלים וקטגוריות. למשל מסעדות עד סוף החודש, חופשה או שיפוץ.",
        },
        {
          h: "מסכמים את החודש",
          p: `ב<b>סיכום תקופה</b> רואים את החודש בכמה כרטיסים: כמה נשאר בצד וכמה יצא לעומת החודש הקודם. מי שחיבר את <a href="feature-telegram-bot.html">בוט הטלגרם</a> מקבל גם אחרי כל סנכרון את ההוצאות החדשות, וכמה נשאר בתקציב של כל אחת.`,
          shot: "assets/shots/recap",
          alt: "סיכום תקופה: כמה נשאר בצד החודש וכמה יצא לעומת החודש הקודם",
        },
      ],
      know: [
        "כל הפרופילים חולקים משק בית אחד משותף, ולכל אחד סידור המסך שלו.",
        "התקציב נבנה מהתנועות שבאפליקציה, ולא משנה אם הגיעו מסנכרון, מקובץ או מהוספה ידנית.",
        "הוצאה גדולה שידועה מראש (טיול, מכשיר, תיקון) כדאי לרשום כהוצאה מתוכננת, כדי שתיכנס לתחזית.",
      ],
      faq: [
        [
          "אין לי עדיין היסטוריה. אפשר להתחיל?",
          "כן. אפשר להקליד תקציב לכל קטגוריה ידנית. ההצעות מהממוצע יופיעו אחרי חודש מלא אחד.",
        ],
        [
          "אפשר לבטל תקציב שנבנה מהממוצע?",
          "כן. אחרי השמירה יש <b>ביטול</b>, וכל סכום אפשר לשנות אחר כך.",
        ],
        [
          "איך יודעים שחורגים לפני סוף החודש?",
          `לפי הקצב: משווים את מה שהוצא מהתקציב לחלק של החודש שכבר עבר. <a href="feature-budgeting.html">עוד על התקציב</a>.`,
        ],
      ],
    },
    en: {
      title: "A monthly family budget",
      time: "About 15 minutes",
      needs: ["At least one full month of transactions"],
      h1: "How to build a monthly family budget, and stay in it.",
      desc: "Build a budget from your own average in one click, follow your spending pace, check that every shekel has a job, add a tracker for a period, and recap the month.",
      intro:
        "A good budget starts from what you really spend, not what you wish you spent. Penny builds it from your history, then shows through the month whether you're on pace.",
      sections: [
        {
          h: "Make sure there is history",
          p: `Budget suggestions are worked out from your average spend over the last three full months, and they appear after at least one full month. If you've only just started, <a href="guide-move-from-excel-or-another-app.html">import a few months back</a>.`,
        },
        {
          h: "Build a budget from your average",
          p: "On the <b>Budget</b> page press <b>Build a budget from your average</b>. Each category gets a suggested amount, rounded up, next to its average. Change any amount you like and press <b>Save</b>.",
          shot: "demo/budget",
          alt: "The budget page: what is left this month, the button to build a budget from your average, and the category table",
        },
        {
          h: "Set a monthly target",
          p: "In General settings, set your planned spending for the month. The Budget page uses it to compare your spending pace. Without a target, the comparison is hidden.",
        },
        {
          h: "Read the pace",
          p: "The <b>Spending pace</b> card shows two numbers: how much of the budget is spent, and how much of the month has passed. When the first is larger than the second, you're spending too fast. Each category has its own bar, and overspending is flagged.",
        },
        {
          h: "Check that every shekel has a job",
          p: "The <b>Every shekel a job</b> card compares this month's income with what is assigned to budgets. If income is left with no job, raise a budget, savings or a goal. If budgets promise more than came in, lower one of them.",
          list: ["The 50/30/20 view shows the split between needs, wants and savings"],
        },
        {
          h: "Add a tracker for one thing",
          p: "Under <b>Trackers</b> press <b>New tracker</b> and give it a name, from and to dates, a limit in shekels and categories. For example: eating out until the end of the month, a holiday or a renovation.",
        },
        {
          h: "Recap the month",
          p: `The <b>Period recap</b> shows the month in a few cards: how much was set aside, and how spending compares with the month before. If you've connected the <a href="feature-telegram-bot.html">Telegram bot</a>, you also get the new expenses after every sync, with what is left in each category's budget.`,
          shot: "assets/shots/recap",
          alt: "Period recap: how much was set aside this month, and spending against the month before",
        },
      ],
      know: [
        "All profiles share one household, and each person keeps their own screen layout.",
        "The budget is built from the transactions in the app, whether they came from sync, a file or manual entry.",
        "A large expense you know is coming (a trip, a device, a repair) is worth writing down as a planned expense, so it joins the forecast.",
      ],
      faq: [
        [
          "I have no history yet. Can I start?",
          "Yes. You can type a budget for each category by hand. Suggestions from your average appear after one full month.",
        ],
        [
          "Can I undo a budget built from my average?",
          "Yes. After saving there is an <b>Undo</b>, and any amount can be changed later.",
        ],
        [
          "How do I know I'm overspending before the month ends?",
          `By the pace: compare what is spent of the budget with the part of the month that has passed. <a href="feature-budgeting.html">More on budgeting</a>.`,
        ],
      ],
    },
  },
  {
    slug: "import-your-pension-report",
    group: "keep",
    level: "adv",
    related: ["pension", "table", "insurance"],
    he: {
      title: "ייבוא דוח הפנסיה",
      time: "כ-20 דקות",
      needs: ["הדוח התקופתי מהסוכן או מהיועץ", "כלי שממיר אותו לקובץ JSON"],
      h1: "איך מייבאים את דוח הפנסיה מהסוכן ובודקים את דמי הניהול.",
      desc: "ממירים את הדוח התקופתי של הסוכן לקובץ JSON, מייבאים אותו, ורואים כל מוצר בנכסים, כל פוליסה בביטוחים, ואת דמי הניהול שלכם מול השוק.",
      intro:
        "הדוח התקופתי שהסוכן או היועץ שולח מכיל את כל החיסכון לטווח ארוך במקום אחד. ייבוא אחד מכניס אותו, ומשם רואים מה שווה כל מוצר וכמה אתם משלמים עליו.",
      sections: [
        {
          h: "משיגים את הדוח התקופתי",
          p: "מבקשים מסוכן הביטוח או מהיועץ את הדוח התקופתי: פנסיה, קרן השתלמות, קופת גמל והביטוחים שבהם. זה דוח שונה מדוח המסלקה: מייבאים דוח סוכן כ-JSON, ולא ישירות את דוח המסלקה.",
        },
        {
          h: "ממירים אותו ל-JSON",
          p: `את קובץ ה-PDF עצמו אי אפשר לייבא. צריך להוציא ממנו את הנתונים לקובץ JSON במבנה של קובץ הדוגמה. כל כלי שמפיק את המבנה הזה מתאים. <a href="${DOCS}/pension-report.md">המבנה המלא</a>.`,
          list: [
            "תאריך הדוח, בצורה YYYY-MM-DD",
            "סך החיסכון, מתוך הסיכום של הדוח עצמו",
            "לכל מוצר: סוג, שם, חברה ויתרה",
            "אם רוצים: דמי ניהול, הפקדה חודשית והביטוחים שבדוח",
          ],
        },
        {
          h: "מייבאים את הקובץ",
          p: "ב<b>הגדרות ← חשבונות וייבוא</b>, בקבוצה <b>פנסיה, השתלמות ובתי השקעות</b>, מוצאים את <b>ייבוא דוח פנסיה</b>. יש שם קישור ל<b>קובץ דוגמה</b>. לוחצים <b>בחירת קובץ JSON</b> ובוחרים את הקובץ.",
        },
        {
          h: "בודקים מה נכנס",
          p: "בסיום כתוב כמה מוצרים וכמה פוליסות יובאו. כל מוצר נכנס לנכסים עם השווי שלו בתאריך הדוח, דמי הניהול וההפקדה החודשית. כל פוליסה נכנסת לביטוחים, עם פרמיה חודשית.",
          shot: "demo/accounts",
          alt: "רשימת החשבונות: פנסיה, קרן השתלמות ותיק השקעות תחת השקעות וחיסכון",
        },
        {
          h: "בודקים את דמי הניהול מול השוק",
          p: "ב<b>כסף על השולחן</b> מופיעים דמי ניהול שגבוהים מהמקובל בשוק, עם הסכום השנתי והצעד הבא. אחרי שטיפלתם, לוחצים <b>עשיתי</b>, והחיסכון נספר.",
          shot: "demo/savings",
          alt: "כסף על השולחן: דמי ניהול גבוהים בפנסיה ובקרן ההשתלמות, עם סכום שנתי לכל אחד",
        },
        {
          h: "מרעננים כשמגיע דוח חדש",
          p: "מייבאים את הדוח החדש באותה דרך. מוצר שכבר קיים מתעדכן ולא משוכפל, ומה ששיניתם בעצמכם, כמו שם הנכס או ההערות על פוליסה, נשמר.",
        },
      ],
      know: [
        "הייבוא נבדק מול הסיכום של הדוח עצמו: אם סכום המוצרים לא מתאים לסך החיסכון, הקובץ נדחה ושום דבר לא נכנס.",
        "אי אפשר לייבא ישירות דוח מהמסלקה הפנסיונית. אפשר לייבא דוח סוכן כקובץ JSON; יש מדריך נפרד לקריאת דוח המסלקה.",
        "ההשוואה לשוק היא הערכה, לא ייעוץ פנסיוני.",
        "הקובץ נקרא ונשמר על המחשב שלכם, ושום דבר ממנו לא יוצא החוצה.",
      ],
      faq: [
        [
          "הגוף שלי מסתנכרן ישירות. צריך בכל זאת את הדוח?",
          `לא חייבים. מיטב, אלטשולר שחם, הפניקס, אקסלנס טרייד, הראל, מגדל, כלל ומנורה מתחברים ישירות ומעדכנים את היתרות. הדוח מוסיף דמי ניהול, הפקדות וביטוחים. <a href="feature-pension-savings.html">עוד על פנסיה וחיסכון</a>.`,
        ],
        [
          "הייבוא נכשל. מה בודקים?",
          "שהקובץ הוא JSON תקין, שהוא מתאים לקובץ הדוגמה, ושסכום היתרות של המוצרים שווה לסך החיסכון שבסיכום.",
        ],
        [
          "מה קורה אם אייבא את אותו דוח פעמיים?",
          "הוא מתעדכן ולא משוכפל. אותו דוח מזוהה לפי התאריך, שם העמית והמקור.",
        ],
      ],
    },
    en: {
      title: "Import your pension report",
      time: "About 20 minutes",
      needs: [
        "The periodic report from your agent or advisor",
        "A tool that turns it into a JSON file",
      ],
      h1: "How to import your agent's pension report and check your fees.",
      desc: "Turn your agent's periodic report into a JSON file, import it, and see each product in assets, each policy in insurance, and your management fees against the market.",
      intro:
        "The periodic report your agent or advisor sends holds all your long-term savings in one place. One import brings it into Penny, and from there you see what each product is worth and what you pay for it.",
      sections: [
        {
          h: "Get the periodic report",
          p: "Ask your insurance agent or advisor for the periodic report: pension, study fund, provident fund and the insurance in them. This differs from the pension clearing-house report: Penny imports an agent's report as JSON, but does not read clearing-house reports directly.",
        },
        {
          h: "Turn it into JSON",
          p: `Penny doesn't read the PDF itself. The data has to be extracted into a JSON file shaped like the example file. Any tool that produces that shape works. <a href="${DOCS}/pension-report.md">The full format</a>.`,
          list: [
            "The report date, as YYYY-MM-DD",
            "Total savings, from the report's own summary",
            "For each product: type, name, provider and balance",
            "Optionally: management fees, the monthly deposit and the insurance in the report",
          ],
        },
        {
          h: "Import the file",
          p: "Under <b>Settings → Accounts & import</b>, in the group <b>Pension, study funds and investment houses</b>, find <b>Import a pension report</b>. There is a link to an <b>Example file</b> there. Press <b>Choose a JSON file</b> and pick your file.",
        },
        {
          h: "Check what came in",
          p: "When it finishes it tells you how many products and policies were imported. Each product lands in assets with its value on the report date, its management fees and its monthly deposit. Each policy lands in insurance, with a monthly premium.",
          shot: "demo/accounts",
          alt: "The accounts list: a pension, a study fund and an investment portfolio under investments and savings",
        },
        {
          h: "Check your fees against the market",
          p: "<b>Money on the table</b> lists management fees that are above what is typical in the market, with the yearly amount and the next step. Once you've dealt with one, press <b>Done it</b> and the saving counts.",
          shot: "demo/savings",
          alt: "Money on the table: high fees on a pension and a study fund, each with a yearly amount",
        },
        {
          h: "Refresh when a new report arrives",
          p: "Import the new report the same way. A product that already exists is updated, not duplicated, and what you changed yourself, such as an asset's name or the notes on a policy, is kept.",
        },
      ],
      know: [
        "The import is checked against the report's own summary: if the products don't add up to the total savings, the file is refused and nothing is imported.",
        "Penny does not import pension clearing-house reports directly. You can import an agent's report as JSON; a separate guide explains how to read a clearing-house report.",
        "The comparison with the market is an estimate, not pension advice.",
        "The file is read and stored on your computer, and none of it leaves.",
      ],
      faq: [
        [
          "My provider syncs directly. Do I still need the report?",
          `You don't have to. Meitav, Altshuler Shaham, Phoenix, Excellence Trade, Harel, Migdal, Clal and Menora connect directly and update your balances. The report adds fees, deposits and insurance. <a href="feature-pension-savings.html">More on pension and savings</a>.`,
        ],
        [
          "The import failed. What do I check?",
          "That the file is valid JSON, that it matches the example file, and that the products' balances add up to the total savings in the summary.",
        ],
        [
          "What if I import the same report twice?",
          "It is updated, not duplicated. The same report is recognized by its date, member and source.",
        ],
      ],
    },
  },
  {
    slug: "backup-and-move-computers",
    group: "keep",
    level: "start",
    related: ["privacy", "anywhere", "household"],
    he: {
      title: "גיבוי ומעבר למחשב חדש",
      time: "כ-10 דקות",
      needs: ["סיסמת גיבוי של 8 תווים לפחות", "תיקייה שהענן מסנכרן, לגיבוי האוטומטי"],
      h1: "איך מגבים את הנתונים ועוברים למחשב חדש.",
      desc: "יוצרים קובץ גיבוי מוצפן, מפעילים גיבוי אוטומטי לתיקייה שהענן שלכם מסנכרן, ומשחזרים הכול במחשב חדש, כולל הגישה לחשבונות הבנק.",
      intro:
        "כל הנתונים שלכם נמצאים על מחשב אחד, אז הגיבוי הוא באחריותכם. קובץ גיבוי אחד מכיל הכול, נפתח רק עם הסיסמה שלכם, ומספיק כדי לשחזר במחשב אחר.",
      sections: [
        {
          h: "יוצרים קובץ גיבוי מוצפן",
          p: "ב<b>הגדרות ← ייבוא וייצוא</b> מוצאים את <b>גיבוי ושחזור מלא</b>. מקלידים <b>סיסמה לקובץ הגיבוי</b>, לפחות 8 תווים, ולוחצים <b>הורדת קובץ גיבוי</b>. הקובץ מכיל את מסד הנתונים ואת מפתח ההצפנה של פרטי הבנק.",
        },
        {
          h: "שומרים את הסיסמה במקום בטוח",
          p: "בלי הסיסמה אין דרך לפתוח את הקובץ, גם לא אצלנו. שומרים אותה במנהל סיסמאות או במקום אחר שלא תלוי במחשב הזה.",
        },
        {
          h: "מפעילים גיבוי אוטומטי",
          p: "באותו עמוד, ב<b>גיבוי אוטומטי לענן</b>, עותק מוצפן של כל הנתונים נשמר לבד בתיקייה שתבחרו.",
          list: [
            "קודם שומרים <b>סיסמת גיבוי</b>",
            "ב<b>תיקיית הגיבוי</b> מקלידים נתיב מלא לתיקייה ש-Google Drive, ‏OneDrive, ‏Dropbox או iCloud מסנכרנים",
            "מפעילים את <b>גיבוי אוטומטי</b>",
            "נשמרים 7 הגיבויים האחרונים, והישנים נמחקים",
          ],
        },
        {
          h: "מתקינים את האפליקציה במחשב החדש",
          p: `מתקינים כרגיל לפי <a href="install.html">דף ההתקנה</a>, ומביאים את קובץ הגיבוי האחרון, מהתיקייה שבענן או על דיסק נייד.`,
        },
        {
          h: "משחזרים מהגיבוי",
          p: "ב<b>גיבוי ושחזור מלא</b>, תחת <b>שחזור מגיבוי</b>, לוחצים <b>בחירת קובץ גיבוי</b>, מקלידים את הסיסמה, מסמנים <b>אני מבין שהנתונים הנוכחיים יוחלפו</b> ולוחצים <b>שחזור</b>. בסיום כתוב כמה תנועות שוחזרו.",
          list: [
            "אם נעילת האפליקציה פעילה, מכבים אותה ב<b>פרטיות ואבטחה</b>, משחזרים, ומפעילים אותה מחדש",
          ],
        },
        {
          h: "בודקים שהכול חזר",
          p: "מריצים סנכרון כדי לוודא שהחיבורים לבנקים עובדים, ומגדירים במחשב החדש את תיקיית הגיבוי האוטומטי, כי הנתיב שלה יכול להיות שונה.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: "השחזור מחליף את כל הנתונים הקיימים. לפני כן נשמר עותק שלהם בתיקיית backups, וצריך לאשר במפורש.",
        },
        "הגיבוי האוטומטי לא רץ כשהאפליקציה נעולה. הוא מתבצע אחרי שפותחים אותה.",
        {
          kind: "warn",
          text: "ייצוא ה-CSV של התנועות אינו מוצפן: מי שמקבל את הקובץ יכול לקרוא הכול. לשמירת עותק משתמשים בגיבוי המוצפן.",
        },
        `בהתקנה מקוד המקור אפשר גם להעתיק את תיקיית data למחשב החדש. <a href="${DOCS}/install.md">הפרטים במדריך ההתקנה</a>.`,
      ],
      faq: [
        [
          "שכחתי את סיסמת הגיבוי. אפשר לשחזר?",
          "לא. בלי הסיסמה הקובץ לא נפתח. אם הנתונים עדיין במחשב הישן, יוצרים שם גיבוי חדש עם סיסמה חדשה.",
        ],
        [
          "הגיבוי כולל את הסיסמאות לבנק?",
          "הוא כולל את מפתח ההצפנה של פרטי הבנק, כך שאחרי שחזור החיבורים עובדים בלי להקליד אותם מחדש. לכן חשוב שהקובץ מוצפן בסיסמה חזקה.",
        ],
        [
          "זה בטוח לשים את הגיבוי בענן?",
          `הקובץ מוצפן ונפתח רק עם סיסמת הגיבוי, כך שספק הענן לא יכול לקרוא אותו. <a href="feature-privacy-security.html">עוד על פרטיות ואבטחה</a>.`,
        ],
      ],
    },
    en: {
      title: "Back up and move computers",
      time: "About 10 minutes",
      needs: [
        "A backup passphrase of at least 8 characters",
        "A folder your cloud syncs, for automatic backup",
      ],
      h1: "How to back up Penny and move to a new computer.",
      desc: "Create an encrypted backup file, turn on automatic backup to a folder your cloud syncs, and restore everything on a new computer, including access to your bank accounts.",
      intro:
        "All your data lives on one computer, so backing it up is up to you. One backup file holds everything, opens only with your passphrase, and is all you need to restore on another machine.",
      sections: [
        {
          h: "Create an encrypted backup file",
          p: "Under <b>Settings → Import/Export</b> find <b>Full backup and restore</b>. Type a <b>Backup passphrase</b> of at least 8 characters and press <b>Download backup</b>. The file holds the database and the key that decrypts your stored bank credentials.",
        },
        {
          h: "Keep the passphrase somewhere safe",
          p: "Without the passphrase the file cannot be opened, by us either. Keep it in a password manager or somewhere else that doesn't depend on this computer.",
        },
        {
          h: "Turn on automatic backup",
          p: "On the same page, under <b>Automatic cloud backup</b>, an encrypted copy of all your data is saved automatically to a folder you choose.",
          list: [
            "First save a <b>Backup passphrase</b>",
            "In <b>Backup folder</b>, type the full path of a folder that Google Drive, OneDrive, Dropbox or iCloud syncs",
            "Turn on <b>Automatic backup</b>",
            "The newest 7 backups are kept, and older ones are deleted",
          ],
        },
        {
          h: "Install Penny on the new computer",
          p: `Install as usual from the <a href="install.html">install page</a>, and bring the latest backup file, from the cloud folder or on a portable drive.`,
        },
        {
          h: "Restore from the backup",
          p: "In <b>Full backup and restore</b>, under <b>Restore from a backup</b>, press <b>Choose a backup file</b>, type the passphrase, tick <b>I understand the current data will be replaced</b> and press <b>Restore</b>. When it finishes it tells you how many transactions were restored.",
          list: [
            "If the app lock is on, turn it off under <b>Privacy & security</b>, restore, then turn it on again",
          ],
        },
        {
          h: "Check that everything is back",
          p: "Run a sync to make sure the bank connections work, and set the automatic backup folder on the new computer, because its path may be different.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: "Restoring replaces all current data. A copy of it is saved in the backups folder first, and you have to confirm explicitly.",
        },
        "Automatic backup doesn't run while the app is locked. It runs once you unlock it.",
        {
          kind: "warn",
          text: "The CSV export of transactions is not encrypted: anyone who gets the file can read everything. To keep a copy, use the encrypted backup.",
        },
        `On a source install you can also copy the data folder to the new computer. <a href="${DOCS}/install.md">Details in the install guide</a>.`,
      ],
      faq: [
        [
          "I forgot the backup passphrase. Can I restore?",
          "No. Without the passphrase the file does not open. If the data is still on the old computer, create a new backup there with a new passphrase.",
        ],
        [
          "Does the backup include my bank passwords?",
          "It includes the key that decrypts your bank credentials, so after a restore the connections work without typing them again. That is why the file should be protected by a strong passphrase.",
        ],
        [
          "Is it safe to put the backup in the cloud?",
          `The file is encrypted and opens only with the backup passphrase, so the cloud provider can't read it. <a href="feature-privacy-security.html">More on privacy and security</a>.`,
        ],
      ],
    },
  },
  {
    slug: "connect-the-telegram-bot",
    group: "daily",
    level: "start",
    related: ["telegram", "budgets", "privacy"],
    he: {
      title: "חיבור בוט הטלגרם",
      time: "כ-5 דקות",
      needs: ["חשבון טלגרם", "מחשב שהאפליקציה פועלת בו"],
      h1: "איך מחברים את בוט הטלגרם ומקבלים עדכונים לטלפון.",
      desc: "יוצרים בוט פרטי בטלגרם, מדביקים את הטוקן באפליקציה, מחברים את הצ׳אט בלחיצה על Start, ומקבלים סיכומים, תזכורות והתראות. אפשר להסתיר סכומים.",
      intro:
        "הבוט הוא שלכם: אתם יוצרים אותו בטלגרם, והוא מדבר רק עם האפליקציה שעל המחשב שלכם ורק עם הצ׳אט שלכם. ההגדרה לוקחת כמה דקות.",
      sections: [
        {
          h: "פותחים את הגדרות הטלגרם",
          p: "באפליקציה נכנסים ל<b>הגדרות ← טלגרם</b>. ההגדרה שם מחולקת לשני שלבים: יוצרים בוט, ואז מחברים את הצ׳אט.",
        },
        {
          h: "יוצרים בוט אצל BotFather",
          p: "זה <b>שלב 1: יוצרים בוט</b>. עושים אותו בטלגרם, בטלפון או במחשב.",
          list: [
            'פותחים בטלגרם את <bdi dir="ltr">@BotFather</bdi> ושולחים <bdi dir="ltr">/newbot</bdi>',
            "בוחרים שם ושם משתמש לבוט",
            "מעתיקים את הטוקן שהוא שולח",
          ],
          cmd: "/newbot",
        },
        {
          h: "מדביקים את הטוקן באפליקציה",
          p: "חוזרים לאפליקציה, מדביקים את הטוקן בשדה <b>טוקן הבוט</b> ולוחצים <b>חיבור</b>. הטוקן נשמר מוצפן במחשב הזה בלבד. אם טלגרם לא מאשרת אותו, בודקים שהעתקתם אותו במלואו ושיש חיבור לאינטרנט.",
        },
        {
          h: "מחברים את הצ׳אט",
          p: "ב<b>שלב 2: מחברים את הצ׳אט</b> לוחצים על הכפתור שפותח את הבוט בטלגרם, ושם לוחצים <b>Start</b>. זה מחבר את הצ׳אט שלכם, ורק אותו. באפליקציה מופיע שהבוט מחובר.",
        },
        {
          h: "מבקשים תמונת מצב ראשונה",
          p: 'בבוט יש שני כפתורים: תמונת מצב מצומצמת ותמונת מצב מלאה. אפשר גם לשלוח <bdi dir="ltr">/short</bdi> או <bdi dir="ltr">/full</bdi>. אם קיבלתם תשובה, הכול עובד.',
        },
        {
          h: "מחליטים אם להסתיר סכומים",
          p: "ב<b>הסתרת סכומים בטלגרם</b> מסתירים את הסכומים בהודעות. בהודעות לבחירת קטגוריה עדיין מופיעים שם בית העסק והתאריך.",
        },
        {
          h: "יודעים מה יגיע",
          p: "מעכשיו הבוט שולח לבד:",
          list: [
            "סיכום בימי ראשון, שלישי וחמישי בבוקר",
            "ההוצאות החדשות אחרי כל סנכרון, ומה נשאר בתקציב של כל אחת",
            "תזכורת לפני חיובים קרובים",
            "התראה כשחיבור לבנק מתחיל להיכשל, וכשהוא חוזר",
          ],
        },
      ],
      know: [
        "הבוט פועל כשהמחשב עם האפליקציה דולק, ושותק כשהאפליקציה נעולה.",
        "הסיכומים וההתראות עוברים דרך טלגרם. זה אחד הדברים היחידים שיוצאים מהמחשב, ורק כי חיברתם את הבוט.",
        "כדי להפסיק, לוחצים <b>ניתוק הבוט</b> באותו עמוד בהגדרות.",
      ],
      faq: [
        [
          "למה צריך ליצור בוט משלי?",
          "כי אין שרת שלנו באמצע. הבוט שייך לכם, והטוקן שלו נשמר מוצפן במחשב שלכם בלבד.",
        ],
        [
          "מישהו אחר יכול לדבר עם הבוט שלי?",
          "הבוט מחובר לצ׳אט אחד, זה שלחצתם בו Start מתוך האפליקציה, ועונה רק לו.",
        ],
        [
          "מה עוד אפשר לעשות מהצ׳אט?",
          `לסווג תנועות חדשות, להעביר לבוט הודעת SMS על חיוב בכרטיס כדי לשמור אותה, ולבקש סנכרון. <a href="feature-telegram-bot.html">כל מה שהבוט עושה</a>.`,
        ],
      ],
    },
    en: {
      title: "Connect the Telegram bot",
      time: "About 5 minutes",
      needs: ["A Telegram account", "The computer that runs Penny"],
      h1: "How to connect the Telegram bot and get updates on your phone.",
      desc: "Create a private bot in Telegram, paste its token into Penny, link your chat by pressing Start, and get summaries, reminders and alerts. Amounts can be hidden.",
      intro:
        "The bot is yours: you create it in Telegram, and it talks only to the Penny on your computer and only to your chat. Setting it up takes a few minutes.",
      sections: [
        {
          h: "Open the Telegram settings",
          p: "In Penny go to <b>Settings → Telegram</b>. The setup there has two steps: create a bot, then link your chat.",
        },
        {
          h: "Create a bot with BotFather",
          p: "This is <b>Step 1: Create a bot</b>. You do it in Telegram, on your phone or your computer.",
          list: [
            "In Telegram, open @BotFather and send /newbot",
            "Pick a name and a username for the bot",
            "Copy the token it sends",
          ],
          cmd: "/newbot",
        },
        {
          h: "Paste the token into Penny",
          p: "Back in Penny, paste the token into the <b>Bot token</b> field and press <b>Connect</b>. The token is stored encrypted on this computer only. If Telegram doesn't accept it, check that you copied all of it and that you're online.",
        },
        {
          h: "Link your chat",
          p: "Under <b>Step 2: Link your chat</b>, press the button that opens the bot in Telegram, and press <b>Start</b> there. That links your chat, and only yours. Penny then shows the bot as connected.",
        },
        {
          h: "Ask for a first snapshot",
          p: "The bot has two buttons: short snapshot and full snapshot. You can also send /short or /full. If you get an answer, everything works.",
        },
        {
          h: "Decide whether to hide amounts",
          p: "<b>Hide amounts in Telegram</b> hides the amounts in messages. Messages that ask you to pick a category still show the merchant name and the date.",
        },
        {
          h: "Know what will arrive",
          p: "From now on the bot sends, on its own:",
          list: [
            "A summary on Sunday, Tuesday and Thursday mornings",
            "New expenses after every sync, with what is left in each category's budget",
            "A reminder before upcoming charges",
            "An alert when a bank connection starts failing, and when it recovers",
          ],
        },
      ],
      know: [
        "The bot works while the computer running Penny is on, and stays quiet while the app is locked.",
        "Summaries and alerts pass through Telegram. It is one of the few things that leave your computer, and only because you connected the bot.",
        "To stop, press <b>Disconnect bot</b> on the same settings page.",
      ],
      faq: [
        [
          "Why do I have to create my own bot?",
          "Because there is no Penny server in between. The bot belongs to you, and its token is stored encrypted on your computer only.",
        ],
        [
          "Can someone else talk to my bot?",
          "The bot is linked to one chat, the one where you pressed Start from Penny, and it answers only that chat.",
        ],
        [
          "What else can I do from the chat?",
          `Categorize new transactions, forward the bot an SMS about a card charge so it saves it, and ask for a sync. <a href="feature-telegram-bot.html">Everything the bot does</a>.`,
        ],
      ],
    },
  },
  {
    slug: "install-step-by-step",
    group: "start",
    level: "start",
    related: ["anywhere", "privacy", "banks"],
    he: {
      title: "התקנה צעד אחר צעד",
      time: "כ-5 דקות",
      needs: ["מחשב Windows, או macOS/לינוקס עם Docker או source", "Chrome או Edge מותקן"],
      h1: "איך מתקינים ב-Windows, ב-Docker, וב-macOS דרך source.",
      desc: "הורדה, התקנה ופתיחה ראשונה, מה עושים עם אזהרת אפליקציה לא חתומה, ואיך מעדכנים בלי לאבד נתונים.",
      intro:
        "בסוף המדריך האפליקציה פתוחה אצלכם וההיכרות הראשונה מתחילה. ב-Windows לא צריך טרמינל; ב-macOS עובדים דרך source או Docker עד חתימה/notarization ואימות של המתקין הדק.",
      sections: [
        {
          h: "Windows: מורידים ומריצים",
          p: `מורידים את קובץ ההתקנה מ<a href="install.html">דף ההורדה</a> ומריצים אותו. לא צריך Node.js או שום דבר אחר. אם SmartScreen מזהיר על אפליקציה לא חתומה, לוחצים <b>מידע נוסף</b> ואז <b>הפעל בכל זאת</b>.`,
        },
        {
          h: "Mac: עדיין לא מאומת",
          p: "macOS עדיין לא אומת על חומרה אמיתית, ולכן המתקין הדק אינו הנתיב הנתמך. משתמשים ב-source או ב-Docker. אם אתם בודקים את המתקין הדק, התייחסו אליו כאפליקציה לא חתומה ולא נתמכת.",
          list: [
            "אם מנסים את המתקין הדק, בפתיחה הראשונה macOS חוסם אפליקציה לא חתומה: נכנסים ל<b>הגדרות המערכת ← פרטיות ואבטחה</b> ולוחצים <b>לפתוח בכל זאת</b>",
            "אם macOS אומר שהאפליקציה פגומה, מריצים בטרמינל <code>xattr -cr /Applications/Penny.app</code> ופותחים שוב",
          ],
        },
        {
          h: "לינוקס, שרת ביתי או נאס: Docker",
          p: `פקודה אחת בטרמינל בודקת ש-Docker מותקן ורץ, מורידה את הגרסה האחרונה ומפעילה אותה. כשהיא מוכנה נפתחת הכתובת <code>http://127.0.0.1:41234</code>. את הפקודה המדויקת מעתיקים מ<a href="install.html">דף ההתקנה</a>.`,
        },
        {
          h: "עוברים את ההיכרות",
          p: "בפתיחה הראשונה היכרות קצרה מלווה אתכם: פרופיל, בנק או קובץ, יעד חודשי ותקציבים. אפשר לדלג על כל שלב ולחזור אליו אחר כך מההגדרות.",
        },
        {
          h: "מעדכנים בלי לאבד נתונים",
          p: "האפליקציה מתעדכנת לבד ומבקשת הפעלה מחדש ב-Windows, Linux ו-macOS. ב-Docker מריצים שוב את אותה פקודה, והנתונים והמפתח מגובים לפני העדכון.",
        },
      ],
      know: [
        "הנתונים נשמרים ב-Windows בתיקייה ‎%APPDATA%\\Penny\\data, ב-Mac בתיקייה ‎~/Library/Application Support/Penny/data, וב-Docker ב-volume בשם penny-data.",
        {
          kind: "tip",
          text: "אחרי ההתקנה כדאי להגדיר גיבוי אוטומטי מוצפן, כך שגם מחשב שמתקלקל לא לוקח איתו את הנתונים.",
        },
      ],
      faq: [
        [
          "למה מופיעה אזהרה על אפליקציה לא חתומה?",
          "האפליקציה עדיין לא חתומה בתעודת מפתח. הקוד פתוח לבדיקה ב-GitHub, והאזהרה מופיעה רק בפתיחה הראשונה.",
        ],
        [
          "אפשר להתקין על כמה מחשבים?",
          `כן, אבל לכל מחשב יש נתונים משלו. כדי להעביר נתונים בין מחשבים משתמשים ב<a href="guide-backup-and-move-computers.html">גיבוי ושחזור</a>.`,
        ],
      ],
    },
    en: {
      title: "Install step by step",
      time: "About 5 minutes",
      needs: [
        "A Windows computer, or macOS/Linux with Docker or source",
        "Chrome or Edge installed",
      ],
      h1: "How to install on Windows, Docker, or macOS from source.",
      desc: "Download, install and first launch, what to do about the unsigned-app warning, and how to update without losing data.",
      intro:
        "By the end of this guide Penny is open and the first-run tour has started. On Windows you never need a terminal; on macOS use source or Docker until the thin installer is signed/notarized.",
      sections: [
        {
          h: "Windows: download and run",
          p: `Download the installer from the <a href="install.html">download page</a> and run it. No Node.js or anything else needed. If SmartScreen warns about an unsigned app, click <b>More info</b>, then <b>Run anyway</b>.`,
        },
        {
          h: "Mac: not yet verified",
          p: "macOS is not yet verified on real hardware, so the thin installer is not the supported path. Use source or Docker. If you test the thin installer, treat it as unsigned and unsupported.",
          list: [
            "If you test the thin installer, macOS blocks an unsigned app on first launch: open <b>System Settings → Privacy &amp; Security</b> and click <b>Open Anyway</b>",
            "If macOS says the app is damaged, run <code>xattr -cr /Applications/Penny.app</code> in Terminal and open it again",
          ],
        },
        {
          h: "Linux, home server or NAS: Docker",
          p: `One terminal command checks Docker is installed and running, downloads the latest version and starts it. When it is ready, <code>http://127.0.0.1:41234</code> opens. Copy the exact command from the <a href="install.html">install page</a>.`,
        },
        {
          h: "Go through the tour",
          p: "On first launch a short tour sets up your profile, a bank or file, a monthly goal and budgets. You can skip any step and come back to it from Settings.",
        },
        {
          h: "Update without losing data",
          p: "The desktop app updates itself and asks to restart on Windows, Linux and macOS. On Docker you rerun the same command, and your data and key are backed up before the update.",
        },
      ],
      know: [
        "Data lives in %APPDATA%\\Penny\\data on Windows, ~/Library/Application Support/Penny/data on Mac, and a volume named penny-data on Docker.",
        {
          kind: "tip",
          text: "After installing, set up an encrypted automatic backup, so a broken computer doesn't take your data with it.",
        },
      ],
      faq: [
        [
          "Why is there an unsigned-app warning?",
          "The app isn't signed with a developer certificate yet. The code is open to inspect on GitHub, and the warning only shows on first launch.",
        ],
        [
          "Can I install it on several computers?",
          `Yes, but each computer has its own data. To move data between them use <a href="guide-backup-and-move-computers.html">backup and restore</a>.`,
        ],
      ],
    },
  },
  {
    slug: "choose-an-ai-provider",
    group: "daily",
    level: "mid",
    related: ["ai", "privacy", "transactions"],
    he: {
      title: "בחירת ספק AI",
      time: "כ-10 דקות",
      needs: ["האפליקציה מותקנת", "מפתח API של Claude או OpenAI, או Ollama מותקן, אם בוחרים בהם"],
      h1: "איך בוחרים AI שמסווג תנועות ועונה על שאלות, או עובדים בלי AI.",
      desc: "ההבדל בין מודל מקומי ב-Ollama, ספק בענן עם מפתח משלכם, וכלי CLI. מה יוצא מהמחשב בכל אפשרות, ואיפה מגדירים.",
      intro:
        "AI הוא תוספת, לא חובה. האפליקציה עובדת מלא גם בלעדיו. המדריך עוזר לבחור לפי מה שחשוב לכם: פרטיות, איכות או עלות.",
      sections: [
        {
          h: "מחליטים מה חשוב לכם",
          p: "שלוש דרכים, ואפשר לשנות בכל רגע:",
          list: [
            "<b>בלי AI:</b> כללים וסיווג ידני. שום דבר לא יוצא מהמחשב",
            "<b>Ollama (מקומי):</b> מודל שרץ במחשב שלכם. פרטי לגמרי, איטי יותר במחשב חלש",
            "<b>ספק בענן עם מפתח API:</b> Claude או OpenAI. התשובות טובות יותר, והתעריף לפי הספק",
          ],
        },
        {
          h: "נכנסים להגדרות",
          p: "פותחים <b>הגדרות ← ספק AI</b>. שם בוחרים את הספק ורואים את המצב שלו.",
        },
        {
          h: "Ollama: מתקינים ומחברים",
          p: "מתקינים את Ollama מהאתר שלו ומפעילים אותו. האפליקציה מזהה אותו לבד ומציגה <b>Ollama רץ על</b> והכתובת. אם הוא לא זוהה, בודקים את <b>כתובת Ollama</b> בכרטיס <b>הגדרות Ollama</b>.",
        },
        {
          h: "ספק בענן: מדביקים מפתח",
          p: "יוצרים מפתח API אצל הספק ומדביקים אותו. המפתח נשמר מוצפן ב-AES-256-GCM במחשב שלכם, ונשלח רק לספק שבחרתם.",
        },
        {
          h: "בודקים שזה עובד",
          p: `מסווגים כמה תנועות או שואלים שאלה על ההוצאות. אם התוצאה לא מדויקת, מוסיפים <a href="feature-transactions-rules.html">כללים</a>, והם קודמים ל-AI.`,
        },
      ],
      know: [
        {
          kind: "warn",
          text: "עם ספק בענן, תיאורי התנועות שנשלחים לסיווג עוברים לספק. אם זה לא מתאים לכם, בחרו Ollama או עבדו בלי AI.",
        },
        "שימוש בספק בענן מחויב לפי התעריף של הספק, ולא דרכנו.",
      ],
      faq: [
        [
          "איזה ספק הכי מדויק?",
          "ספקי ענן בדרך כלל מדויקים יותר, ו-Ollama תלוי במודל ובמחשב. כללים קבועים מדויקים בכל מצב.",
        ],
        ["אפשר להחליף ספק בהמשך?", "כן, בכל רגע מאותו מסך. הנתונים לא משתנים."],
      ],
    },
    en: {
      title: "Choose an AI provider",
      time: "About 10 minutes",
      needs: [
        "Penny installed",
        "A Claude or OpenAI API key, or Ollama installed, if you pick them",
      ],
      h1: "How to pick an AI that sorts transactions and answers questions, or skip AI.",
      desc: "The difference between a local Ollama model, a cloud provider with your own key and CLI tools. What leaves your computer with each, and where to set it up.",
      intro:
        "AI is an extra, not a requirement. Penny works fully without it. This guide helps you choose by what matters to you: privacy, quality or cost.",
      sections: [
        {
          h: "Decide what matters to you",
          p: "Three ways, and you can switch any time:",
          list: [
            "<b>No AI:</b> rules and manual categories. Nothing leaves your computer",
            "<b>Ollama (Local):</b> a model running on your computer. Fully private, slower on a weak machine",
            "<b>Cloud provider with an API key:</b> Claude or OpenAI. Better answers, billed at the provider's rate",
          ],
        },
        {
          h: "Open Settings",
          p: "Go to <b>Settings → AI provider</b>. Pick the provider there and see its status.",
        },
        {
          h: "Ollama: install and connect",
          p: "Install Ollama from its website and start it. Penny detects it and shows <b>Ollama running on</b> with the address. If it isn't detected, check the <b>Ollama URL</b> in the <b>Ollama configuration</b> card.",
        },
        {
          h: "Cloud provider: paste a key",
          p: "Create an API key with the provider and paste it. The key is stored encrypted with AES-256-GCM on your computer, and sent only to the provider you chose.",
        },
        {
          h: "Check it works",
          p: `Categorize a few transactions or ask a question about your spending. If results are off, add <a href="feature-transactions-rules.html">rules</a>; they run before AI.`,
        },
      ],
      know: [
        {
          kind: "warn",
          text: "With a cloud provider, the transaction descriptions sent for categorizing go to that provider. If that doesn't suit you, pick Ollama or skip AI.",
        },
        "Cloud usage is billed by the provider at its rate, not through us.",
      ],
      faq: [
        [
          "Which provider is most accurate?",
          "Cloud providers are usually more accurate; Ollama depends on the model and the computer. Fixed rules are accurate either way.",
        ],
        [
          "Can I switch providers later?",
          "Yes, any time from the same screen. Your data doesn't change.",
        ],
      ],
    },
  },
  {
    slug: "lock-the-app-and-use-your-phone",
    group: "keep",
    level: "mid",
    related: ["privacy", "anywhere", "household"],
    he: {
      title: "נעילה וגישה מהטלפון",
      time: "כ-10 דקות",
      needs: ["האפליקציה מותקנת", "טלפון ומחשב באותה רשת ביתית"],
      h1: "איך נועלים את האפליקציה ופותחים אותה מהטלפון בבית.",
      desc: "סיסמה לאפליקציה, נעילה אחרי חוסר פעילות, הסתרת סכומים על המסך, ופתיחה מהטלפון ברשת הביתית בלבד.",
      intro:
        "אחרי המדריך האפליקציה ננעלת כשלא משתמשים בה, ואפשר לבדוק את המצב מהטלפון בסלון בלי להעלות שום דבר לענן.",
      sections: [
        {
          h: "מפעילים נעילה",
          p: "נכנסים ל<b>הגדרות ← פרטיות ואבטחה</b>, לכרטיס <b>נעילת האפליקציה</b>, ובוחרים סיסמה של לפחות 8 תווים: סיסמה, או קוד של 8 ספרות ומעלה. כשהאפליקציה נעולה, מפתח ההצפנה לא נשמר על הדיסק בלי הסיסמה.",
        },
        {
          h: "קובעים מתי לנעול",
          p: "באותו כרטיס בוחרים <b>נעילה אחרי חוסר פעילות</b>, כך שמחשב שנשאר פתוח לא חושף את הנתונים.",
        },
        {
          h: "מסתירים סכומים כשמישהו לידכם",
          p: "<b>מצב פרטיות</b> מסתיר סכומים על המסך. מפעילים אותו מאותו עמוד או בקיצור המקלדת שמוצג שם.",
        },
        {
          h: "פותחים גישה מהטלפון",
          p: "בכרטיס <b>גישה מהטלפון ברשת הביתית</b> מפעילים את הגישה במפורש. היא דורשת נעילה פעילה, ועובדת רק כשהטלפון מחובר לאותה רשת ביתית.",
        },
      ],
      know: [
        { kind: "warn", text: "אל תפתחו את הפורט לאינטרנט בנתב. הגישה מיועדת לרשת הביתית בלבד." },
        {
          kind: "tip",
          text: `מחוץ לבית, <a href="guide-connect-the-telegram-bot.html">בוט הטלגרם</a> שולח סיכומים והתראות.`,
        },
      ],
      faq: [
        [
          "שכחתי את הסיסמה. מה עושים?",
          `משחזרים מ<a href="guide-backup-and-move-computers.html">גיבוי מוצפן</a>. בלי הסיסמה אי אפשר לפתוח את מפתח ההצפנה, וזו בדיוק ההגנה.`,
        ],
        ["יש אפליקציה בחנות?", "לא. פותחים את האפליקציה בדפדפן של הטלפון, ברשת הביתית."],
      ],
    },
    en: {
      title: "Lock the app and use your phone",
      time: "About 10 minutes",
      needs: ["Penny installed", "Phone and computer on the same home network"],
      h1: "How to lock Penny and open it from your phone at home.",
      desc: "An app passphrase, lock after idle, hiding amounts on screen, and opening it from your phone on your home network only.",
      intro:
        "After this guide Penny locks when you're not using it, and you can check things from your phone on the couch without uploading anything to a cloud.",
      sections: [
        {
          h: "Turn on the lock",
          p: "Go to <b>Settings → Privacy &amp; security</b>, the <b>App lock</b> card, and pick a passphrase of at least 8 characters: a passphrase, or a PIN of 8 or more digits. While locked, the encryption key isn't kept on disk without it.",
        },
        {
          h: "Choose when to lock",
          p: "In the same card choose <b>Lock after idle</b>, so a computer left open doesn't expose your data.",
        },
        {
          h: "Hide amounts when someone's nearby",
          p: "<b>Privacy mode</b> hides amounts on screen. Turn it on from the same page or with the keyboard shortcut shown there.",
        },
        {
          h: "Turn on phone access",
          p: "In the <b>Phone access on your home network</b> card, turn access on explicitly. It needs the lock on, and works only while the phone is on the same home network.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: "Don't open the port to the internet on your router. Access is meant for the home network only.",
        },
        {
          kind: "tip",
          text: `Away from home, the <a href="guide-connect-the-telegram-bot.html">Telegram bot</a> sends summaries and alerts.`,
        },
      ],
      faq: [
        [
          "I forgot the passphrase. What now?",
          `Restore from an <a href="guide-backup-and-move-computers.html">encrypted backup</a>. Without the passphrase the encryption key can't be opened; that is the protection.`,
        ],
        [
          "Is there an app in the store?",
          "No. Open Penny in your phone's browser, on your home network.",
        ],
      ],
    },
  },
  {
    slug: "import-statements-and-smart-sheet",
    group: "start",
    level: "mid",
    related: ["import", "transactions", "banks"],
    he: {
      title: "ייבוא דפי בנק וגיליון חכם",
      time: "כ-15 דקות",
      needs: ["קובץ תנועות מהבנק או מהכרטיס", "חשבון שאליו מייבאים", "האפליקציה פתוחה"],
      h1: "איך מייבאים דף בנק, טבלה מהאקסל או צילום.",
      desc: "מהורדת הקובץ מהבנק ועד שמירה ובטיפול בכפילויות: קובץ, תיקיית ייבוא, גיליון חכם וביטול ייבוא.",
      intro:
        "בסוף המדריך הנתונים מהקובץ יופיעו בחשבון הנכון, בלי כפילויות, ואפשר יהיה לבטל את הייבוא אם משהו השתבש.",
      sections: [
        {
          h: "מורידים קובץ מהבנק או מהכרטיס",
          p: "באתר הבנק או חברת הכרטיס בוחרים ייצוא לתקופה, לרוב CSV או XLSX. שומרים את הקובץ במחשב. אם הבנק לא מציע ייצוא, אפשר להעתיק את הטבלה מהדף או להשתמש בצילום מסך.",
        },
        {
          h: "בוחרים איך מייבאים",
          p: "בהגדרות ← חשבונות וייבוא יש שלוש דרכים: העלאת קובץ, תיקיית ייבוא, או גיליון חכם. העלאה מתאימה לקובץ אחד; התיקייה מתאימה לקבצים חוזרים; הגיליון מתאים לטבלה שהודבקה או הוקלדה.",
          list: [
            "העלאת קובץ: בוחרים את החשבון ומעלים.",
            "תיקיית ייבוא: קובץ בתת-התיקייה של החשבון נכנס לבד.",
            "גיליון חכם: מדביקים טבלה וממפים עמודות.",
          ],
        },
        {
          h: "ממפים ובודקים את השורות",
          p: "שורת כותרת מזוהה לבד. אם לא, ממפים תאריך, תיאור, סכום וסוג. כל תא ניתן לעריכה, וסטטוס השורה מסביר אם היא מוכנה, כפילות, כפילות אפשרית או שגיאה.",
        },
        {
          h: "שומרים ומטפלים בכפילויות",
          p: "לפני השמירה Penny בודקת כפילות לפי חשבון, סכום ותאריך (±יום). כפילות מזוהה מסומנת ומדולגת. אם התנועה קיימת מסנכרון, הגרסה המסונכרנת נשמרת עם הקטגוריה וההערות שלכם.",
        },
        {
          h: "אם משהו השתבש, מבטלים",
          p: "אפשר לבטל אצווה אחת או את כל חלקי הקובץ. שורות שהסנכרון אימץ נשארות; שורות שיובאו נמחקות. אין צורך לשחזר גיבוי בשביל ייבוא שגוי.",
        },
      ],
      know: [
        {
          kind: "tip",
          text: "אפשר להוריד תבנית CSV או להעתיק את שורת הכותרת, כדי שהקובץ הבא יתמפה לבד.",
        },
        {
          kind: "warn",
          text: "קובץ CSV או OFX אינו מוצפן. אין לשלוח אותו במייל או להעלות לשירות ציבורי.",
        },
        `דוח פנסיה מיובא בנפרד, כ-JSON. <a href="docs-import-files.html">לעומק: ייבוא קבצים</a>.`,
      ],
      faq: [
        [
          "אילו פורמטים נתמכים?",
          "CSV, XLSX, XLS אמיתי, גיליון חכם, OFX/QFX, ו-PDF או צילום דרך AI.",
        ],
        ["ייבוא כפול יוצר כפילויות?", "לא. אותו קובץ מזוהה, והשורות מסומנות כדפליקט."],
      ],
    },
    en: {
      title: "Import statements and the smart sheet",
      time: "About 15 minutes",
      needs: [
        "A statement file from the bank or card",
        "An account to import into",
        "The app open",
      ],
      h1: "How to import a bank statement, an Excel table or a photo.",
      desc: "From downloading the file to saving and handling duplicates: a file, the import folder, the smart sheet and undo.",
      intro:
        "By the end of this guide the file's data will be on the right account, without duplicates, and the import can be undone if something went wrong.",
      sections: [
        {
          h: "Download a file from the bank or card",
          p: "On the bank or card website, choose an export for the period, usually CSV or XLSX. Save it on the computer. If the bank offers no export, copy the table from the page or take a screenshot.",
        },
        {
          h: "Choose how to import",
          p: "Under Settings → Accounts & import there are three ways: upload a file, use the import folder, or use the smart sheet. Upload suits one file; the folder suits recurring files; the sheet suits a pasted or typed table.",
          list: [
            "Upload: pick the account and upload.",
            "Import folder: a file in the account's subfolder goes in by itself.",
            "Smart sheet: paste a table and map columns.",
          ],
        },
        {
          h: "Map and check the rows",
          p: "A header row is detected on its own. If not, map date, description, amount and kind. Every cell is editable, and the row status says whether it is ready, a duplicate, a possible duplicate or an error.",
        },
        {
          h: "Save and handle duplicates",
          p: "Before saving, Penny checks for a duplicate by account, amount and date (±a day). A recognized duplicate is marked and skipped. If the transaction already exists from a sync, the synced copy keeps your category and notes.",
        },
        {
          h: "If something went wrong, undo",
          p: "Undo one batch or every chunk of the file. Rows a sync adopted stay; imported rows are removed. There is no need to restore a backup for a bad import.",
        },
      ],
      know: [
        {
          kind: "tip",
          text: "Download a CSV template or copy the header row, so the next file maps itself.",
        },
        {
          kind: "warn",
          text: "A CSV or OFX file is not encrypted. Do not email it or upload it to a public service.",
        },
        `A pension report is imported separately, as JSON. <a href="docs-import-files.html">Deeper: importing files</a>.`,
      ],
      faq: [
        [
          "Which formats are supported?",
          "CSV, XLSX, real XLS, the smart sheet, OFX/QFX, and PDF or photo through AI.",
        ],
        [
          "Does importing twice create duplicates?",
          "No. The same file is recognized, and rows are marked as duplicates.",
        ],
      ],
    },
  },
  {
    slug: "teach-penny-your-rules",
    group: "daily",
    level: "mid",
    related: ["transactions", "budgets", "ai"],
    he: {
      title: "ללמד את Penny את הכללים שלכם",
      time: "כ-10 דקות",
      needs: ["חשבון מחובר או מיובא", "כמה תנועות בנות שבוע"],
      h1: "איך מסדרים פעם אחת ונותנים לכללים לעבוד.",
      desc: "כלל לבית עסק, זיכרון בתי עסק, המילון המובנה וסדר העדיפויות מול AI — ואיך לתקן בלי לדרוס.",
      intro:
        "בסוף המדריך רוב התנועות החוזרות יסווגו לבד, ומה שנשאר ימתין בתור לבדיקה במקום להיערם.",
      sections: [
        {
          h: "מתחילים מהתנועות החוזרות",
          p: "מסתכלים על החודש האחרון ומזהים בתי עסק שמופיעים שוב ושוב: סופרמרקט, דלק, סלולר, גנים. אלה המועמדים לכלל.",
        },
        {
          h: "יוצרים כלל",
          p: "בתנועה של בית העסק בוחרים קטגוריה, תגיות ובעלים, ואז ״צור כלל״. הכלל חל על סנכרון ועל ייבוא, וגובר על זיכרון בית העסק.",
          list: ["קטגוריה: איפה ההוצאה נספרת.", "תגית: הקשר שחוצה קטגוריות.", "בעלים: מי הוציא."],
        },
        {
          h: "מתקנים ומלמדים את הזיכרון",
          p: "כשמתקנים קטגוריה של תנועה בלי כלל, Penny זוכרת את הבחירה לתנועות הבאות מאותו בית עסק. זו לא הגדרה גלובלית; אפשר לשנות בכל תנועה.",
        },
        {
          h: "נותנים למילון ולסיווג לעבוד",
          p: "בתי עסק מוכרים מקבלים קטגוריה מהמילון המובנה, ומה שנשאר מחכה בתור. אם הופעל ספק AI, הוא רואה רק את מה שלא סווג.",
        },
        {
          h: "בודקים שהתוצאה נכונה",
          p: "אחרי סנכרון או ייבוא, פותחים את תור הבדיקה ובודקים תנועות חדשות. תיקון אחד יכול להפוך לזיכרון, ואם הוא חוזר תמיד — לכלל.",
        },
      ],
      know: [
        {
          kind: "note",
          text: "כלל גובר על זיכרון. אפשר לכבות כלל בלי למחוק את הסיווג שכבר נעשה.",
        },
        `סדר העדיפויות המלא ותיאור המילון בעמוד <a href="docs-rules-and-categorization.html">כללים וסיווג</a>.`,
      ],
      faq: [
        ["צריך AI כדי לסווג?", "לא. כללים, זיכרון והמילון מכסים את רוב התנועות."],
        ["כלל או זיכרון — מה קובע?", "הכלל גובר; הזיכרון הוא ברירת מחדל לבית עסק בלי כלל."],
      ],
    },
    en: {
      title: "Teach Penny your rules",
      time: "About 10 minutes",
      needs: ["A connected or imported account", "A few weeks of transactions"],
      h1: "How to tidy up once and let the rules work.",
      desc: "A merchant rule, merchant memory, the built-in dictionary and the priority order against AI, and how to correct without overwriting.",
      intro:
        "By the end of this guide most recurring transactions will sort themselves, and the rest will wait in review instead of piling up.",
      sections: [
        {
          h: "Start with recurring merchants",
          p: "Look at the last month and find merchants that appear again and again: a supermarket, fuel, mobile, kindergarten. These are the candidates for a rule.",
        },
        {
          h: "Create a rule",
          p: "On the merchant's transaction, pick a category, tags and owner, then choose 'Create rule'. The rule applies to sync and import and overrides merchant memory.",
          list: [
            "Category: where the expense counts.",
            "Tag: a context that crosses categories.",
            "Owner: who spent it.",
          ],
        },
        {
          h: "Correct and teach the memory",
          p: "When you correct a transaction's category without a rule, Penny remembers the choice for the next transactions from that merchant. It is not a global setting; you can change it on any transaction.",
        },
        {
          h: "Let the dictionary and AI work",
          p: "Known merchants get a category from the built-in dictionary, and the rest wait in review. If an AI provider is on, it sees only what was not categorized.",
        },
        {
          h: "Check the result",
          p: "After a sync or import, open the review queue and check new transactions. One correction can become memory, and if it repeats, it becomes a rule.",
        },
      ],
      know: [
        {
          kind: "note",
          text: "A rule overrides memory. You can turn a rule off without deleting the categorization already done.",
        },
        `The full priority order and the dictionary are on <a href="docs-rules-and-categorization.html">Rules and categorization</a>.`,
      ],
      faq: [
        [
          "Do I need AI to categorize?",
          "No. Rules, memory and the dictionary cover most transactions.",
        ],
        [
          "A rule or memory: which wins?",
          "The rule wins; memory is the default for a merchant with no rule.",
        ],
      ],
    },
  },
  {
    slug: "plan-ahead-forecast",
    group: "daily",
    level: "mid",
    related: ["forecasts", "budgets", "table"],
    he: {
      title: "לתכנן קדימה עם תחזית",
      time: "כ-12 דקות",
      needs: ["חשבון בנק מסונכרן", "משכורת או הכנסה חודשית", "כרטיס אשראי מחובר"],
      h1: "איך רואים את היתרה לפני שהיא קורית.",
      desc: "מחיובים חוזרים והוצאות מתוכננות ועד יתרה צפויה, טווח, נקודה נמוכה והתראה לפני מינוס.",
      intro:
        "בסוף המדריך תראו יתרה צפויה ל-90 יום, תדעו מה הנקודה הנמוכה, ותוכלו להוסיף הוצאה מתוכננת שתיכנס לתחזית.",
      sections: [
        {
          h: "בודקים את הבסיס",
          p: "התחזית מתחילה מהיתרה המסונכרנת של היום. ודאו שהחשבון מסונכרן, שיש הכנסה מוגדרת ויום משכורת, ושאין חיוב כרטיס כפול.",
        },
        {
          h: "קוראים את היתרה הצפויה",
          p: "לכל חשבון מוצגת נקודה לכל יום, הנקודה הנמוכה והיום הראשון שבו היתרה שלילית. לכל כרטיס מחובר מוצג חיוב צפוי בנפרד.",
        },
        {
          h: "מוסיפים הוצאה מתוכננת",
          p: "הוצאה גדולה שידועה מראש (טיול, מכשיר, תיקון) נרשמת פעם אחת. היא נכנסת לתחזית, ומזוהה לבד כשהחיוב האמיתי מגיע.",
        },
        {
          h: "בודקים חיובים חוזרים",
          p: "Penny מזהה מנויים וחיובים חוזרים לפי בית עסק, סכום וקצב. אפשר להוסיף או לתקן ידנית. שינוי מחיר מוצג כשינוי.",
        },
        {
          h: "מגדירים התראה",
          p: "אם התחזית חוצה אפס, מוצגת התראת תזרים. אפשר לקבל אותה גם בטלגרם, כדי לדעת לפני שהמינוס קורה ולא אחריו.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: "התחזית מניחה שהמשכורת והחיובים יגיעו במועד ובסכום. היא אינה הבטחה.",
        },
        `הנוסחאות והקצב מוסברים ב<a href="docs-how-numbers-are-calculated.html">איך המספרים מחושבים</a>.`,
      ],
      faq: [
        [
          "למה התחזית שלילית למרות שיש כסף?",
          "ייתכן שחיוב כרטיס או חיוב חוזר צפוי לפני המשכורת. בדקו את הנקודה הנמוכה.",
        ],
        ["אפשר לתקן חיוב חוזר?", "כן, להוסיף, לערוך או להסיר חיוב שזוהה לא נכון."],
      ],
    },
    en: {
      title: "Plan ahead with the forecast",
      time: "About 12 minutes",
      needs: ["A synced bank account", "A salary or monthly income", "A connected credit card"],
      h1: "How to see the balance before it happens.",
      desc: "From recurring charges and planned expenses to the expected balance, the range, the low point and an overdraft alert.",
      intro:
        "By the end of this guide you will see a 90-day expected balance, know the low point, and be able to add a planned expense that joins the forecast.",
      sections: [
        {
          h: "Check the base",
          p: "The forecast starts from today's synced balance. Make sure the account is synced, income and payday are set, and there is no duplicate card charge.",
        },
        {
          h: "Read the expected balance",
          p: "Each account shows a point per day, the lowest point and the first day the balance goes negative. Each connected card shows its expected bill separately.",
        },
        {
          h: "Add a planned expense",
          p: "A large known expense (a trip, a device, a repair) is entered once. It joins the forecast and matches itself when the real charge arrives.",
        },
        {
          h: "Check recurring charges",
          p: "Penny recognizes subscriptions and recurring charges by merchant, amount and cadence. You can add or correct them by hand. A price change is shown as a change.",
        },
        {
          h: "Set an alert",
          p: "If the forecast crosses zero, a cash-flow alert appears. It can also arrive by Telegram, so you know before the overdraft rather than after.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: "The forecast assumes salary and charges arrive on time and at the expected amount. It is not a guarantee.",
        },
        `The formulas and pace are explained in <a href="docs-how-numbers-are-calculated.html">How the numbers are calculated</a>.`,
      ],
      faq: [
        [
          "Why is the forecast negative when I have money?",
          "A card bill or recurring charge may be due before payday. Check the low point.",
        ],
        ["Can I correct a recurring charge?", "Yes, add, edit or remove a wrong one."],
      ],
    },
  },
  {
    slug: "net-worth-goals-and-fi",
    group: "keep",
    level: "mid",
    related: ["networth", "investments", "pension"],
    he: {
      title: "שווי נקי, יעדים ו-FI",
      time: "כ-20 דקות",
      needs: ["חשבונות מחוברים או יתרות ידניות", "שווי דירה ומשכנתה, אם יש", "יעד או הוצאה שנתית"],
      h1: "איך מודדים את התמונה הגדולה ובונים יעד.",
      desc: "מה נכלל בשווי הנקי, איך נבנית היסטוריה, איך בודקים ישימות יעד ומהם מספר ה-FI ומודל החיים.",
      intro:
        "בסוף המדריך יהיה לכם שווי נקי מלא, יעד עם תאריך משוער, ומספר FI שמבוסס על ההוצאה שלכם ולא על כלל כללי.",
      sections: [
        {
          h: "משלימים נכסים והתחייבויות",
          p: "עוברים על החשבונות ומוסיפים מה שחסר: דירה, קרן, תיק, הלוואה, משכנתה. שווי נקי = נכסים פחות התחייבויות, לפי שווי בשקלים ואחוז בעלות.",
        },
        {
          h: "בודקים את ההיסטוריה",
          p: "Penny שומרת נקודת שווי לאורך זמן. קפיצה יכולה לנבוע מעדכון שווי נכס או שער המרה, ולא מתשואה. כדאי לבדוק לפני שמסיקים מסקנה.",
        },
        {
          h: "מגדירים יעד",
          p: "יעד יכול להיות סכום או FI. מגדירים סכום התחלתי, הפקדה חודשית ותשואה, ומקבלים זמן משוער. אם היעד לא מושג ב-100 שנה, מוצג ״לא בטווח״.",
        },
        {
          h: "מחשבים FI",
          p: "מספר ה-FI הוא ההוצאה השנתית חלקי שיעור המשיכה. ב-4% זה פי 25. אפשר לשנות את השיעור ולראות איך היעד משתנה.",
        },
        {
          h: "מריצים מודל חיים",
          p: "מודל החיים מציג את מסלול הנכסים עד גיל 90 עם אירועים כמו פרישה, ירושה או הוצאה גדולה. זה תרחיש, לא תחזית ודאית.",
        },
      ],
      know: [
        {
          kind: "tip",
          text: "התחילו מהוצאה שנתית אמיתית מהתנועות, ולא ממספר שהמצאתם. מספר FI טוב מתחיל מהוצאה טובה.",
        },
        `הנוסחאות המלאות ב<a href="docs-net-worth-and-goals.html">שווי נקי ויעדים</a>.`,
      ],
      faq: [
        ["שווי נקי כולל פנסיה?", "כן, אם היא מוזנת או מסונכרנת ולא הוחרגה."],
        ["למה היעד לא מושג?", "ייתכן שההפקדה נמוכה, התשואה נמוכה, או שההוצאה גדולה מהיעד."],
      ],
    },
    en: {
      title: "Net worth, goals and FI",
      time: "About 20 minutes",
      needs: [
        "Connected accounts or manual balances",
        "Home value and mortgage, if any",
        "A goal or annual spending",
      ],
      h1: "How to measure the big picture and build a goal.",
      desc: "What counts in net worth, how history is built, how to check goal feasibility, and what the FI number and lifetime model mean.",
      intro:
        "By the end of this guide you will have a complete net worth, a goal with an estimated date, and an FI number based on your spending rather than a general rule.",
      sections: [
        {
          h: "Complete assets and liabilities",
          p: "Go through the accounts and add what is missing: a home, a fund, a portfolio, a loan, a mortgage. Net worth = assets minus liabilities, at shekel value and ownership share.",
        },
        {
          h: "Check the history",
          p: "Penny keeps a value point over time. A jump can come from an asset revaluation or an exchange rate, not a return. Check before drawing a conclusion.",
        },
        {
          h: "Set a goal",
          p: "A goal can be a sum or FI. Set a starting amount, a monthly deposit and a return, and get an estimated time. If it is not reached within 100 years, it shows 'out of range'.",
        },
        {
          h: "Calculate FI",
          p: "The FI number is annual spending divided by the withdrawal rate. At 4% that is 25 times. Change the rate to see how the target changes.",
        },
        {
          h: "Run a lifetime model",
          p: "The lifetime model shows the path of assets to age 90 with events such as retirement, an inheritance or a large expense. It is a scenario, not a certain forecast.",
        },
      ],
      know: [
        {
          kind: "tip",
          text: "Start from real annual spending from transactions, not a number you invented. A good FI number starts with good spending.",
        },
        `The full formulas are in <a href="docs-net-worth-and-goals.html">Net worth and goals</a>.`,
      ],
      faq: [
        ["Does net worth include pension?", "Yes, if it is entered or synced and not excluded."],
        [
          "Why is the goal not reached?",
          "The deposit may be low, the return low, or spending higher than the target.",
        ],
      ],
    },
  },
  {
    slug: "insurance-and-family-document",
    group: "keep",
    level: "mid",
    related: ["insurance", "pension", "privacy"],
    he: {
      title: "ביטוחים ומסמך משפחתי",
      time: "כ-25 דקות",
      needs: ["פוליסות או דוח סוכן", "תשלומי ביטוח בבנק", "פרטי סוכן או איש קשר"],
      h1: "איך מרכזים ביטוחים ובונים מסמך משפחתי.",
      desc: "פוליסות, כיסוי, חידוש, התאמת תשלומים, זיהוי כפילות, ומסמך שמרכז היכן נמצא הכול.",
      intro:
        "בסוף המדריך יהיו לכם הפוליסות במקום אחד, תשלומים שמזוהים לפוליסה, ורשימה ברורה של מה שמישהו אחר יצטרך למצוא.",
      sections: [
        {
          h: "מוסיפים פוליסות",
          p: "לכל פוליסה מזינים סוג, מבטח, פרמיה, כיסוי, השתתפות עצמית, תאריך חידוש וסוכן. אם יש דוח סוכן ב-JSON, אפשר לייבא אותו ולקבל פוליסות אוטומטית.",
        },
        {
          h: "מצמידים תשלומים",
          p: "Penny מנסה להתאים תשלום מהבנק לפוליסה לפי סכום, תדירות ובית עסק. תשלום בלי פוליסה מסומן, כדי לבדוק אם חסרה פוליסה או שהחיוב שגוי.",
        },
        {
          h: "בודקים כפילות",
          p: "כששני כיסויים מגנים על אותו סיכון, הם מוצגים זה לצד זה. Penny אינה מבטלת; היא נותנת לכם שאלה מדויקת לסוכן.",
        },
        {
          h: "בונים מסמך משפחתי",
          p: "מרכזים היכן נמצאים החשבונות, הפוליסות, הפנסיה, הצוואה והמסמכים, ומי הסוכן. המסמך נשמר מקומית ואינו מחליף צוואה או ייפוי כוח.",
        },
        {
          h: "בודקים פעם בשנה",
          p: "לפני החידוש עוברים על הפוליסות, הפרמיות והכיסוי. Penny מציגה את התאריך ואת התשלום, אבל ההחלטה שלכם.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: "Penny אינה יועצת ביטוח. הכיסוי וההשתתפות העצמית הם לפי המסמך שהזנתם.",
        },
        `התאמת תשלומים וכפילות מוסברות ב<a href="docs-insurance-and-family-document.html">ביטוחים ומסמך משפחתי</a>.`,
      ],
      faq: [
        ["אפשר לייבא פוליסות מדוח סוכן?", "כן, סעיף insurance בדוח הופך לפוליסה עם פרמיה חודשית."],
        ["המסמך המשפחתי הוא צוואה?", "לא. הוא מאגר מידע; צוואה היא מסמך משפטי נפרד."],
      ],
    },
    en: {
      title: "Insurance and the family document",
      time: "About 25 minutes",
      needs: [
        "Policies or an agent report",
        "Insurance payments in the bank",
        "Agent or contact details",
      ],
      h1: "How to bring insurance together and build a family document.",
      desc: "Policies, cover, renewal, payment matching, overlap detection, and a document that gathers where everything is.",
      intro:
        "By the end of this guide the policies will be in one place, payments will be matched to policies, and there will be a clear list of what someone else would need to find.",
      sections: [
        {
          h: "Add policies",
          p: "For each policy enter type, insurer, premium, cover, excess, renewal date and agent. If you have an agent report as JSON, import it and get policies automatically.",
        },
        {
          h: "Match payments",
          p: "Penny tries to match a bank payment to a policy by amount, frequency and merchant. A payment with no policy is flagged, to check whether a policy is missing or the charge is wrong.",
        },
        {
          h: "Check overlap",
          p: "When two covers protect the same risk, they are shown side by side. Penny does not cancel; it gives you a precise question for the agent.",
        },
        {
          h: "Build a family document",
          p: "Gather where the accounts, policies, pension, will and papers are, and who the agent is. The document is stored locally and does not replace a will or power of attorney.",
        },
        {
          h: "Review once a year",
          p: "Before renewal, go over the policies, premiums and cover. Penny shows the date and the payment, but the decision is yours.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: "Penny is not an insurance adviser. Cover and excess follow the document you entered.",
        },
        `Payment matching and overlap are explained in <a href="docs-insurance-and-family-document.html">Insurance and the family document</a>.`,
      ],
      faq: [
        [
          "Can policies be imported from an agent report?",
          "Yes, the insurance section becomes a policy with a monthly premium.",
        ],
        [
          "Is the family document a will?",
          "No. It is an information store; a will is a separate legal document.",
        ],
      ],
    },
  },
  {
    slug: "remote-access-and-self-host",
    group: "keep",
    level: "adv",
    related: ["anywhere", "privacy", "telegram"],
    he: {
      title: "גישה מרחוק ושרת ביתי",
      time: "כ-30 דקות",
      needs: ["מנעול אפליקציה פעיל", "שרת או מחשב דלוק תמיד", "Tailscale או דומיין ב-Cloudflare"],
      h1: "איך נותנים גישה מרחוק בלי לפתוח את הבית.",
      desc: "Tailscale Serve, מנהרה עם Cloudflare Access, אישור משתמשים, מנעול וחזרה לאחור.",
      intro:
        "בסוף המדריך תהיה גישה מאובטחת מהטלפון או מהמחשב השני, עם אימות מעל המנעול, ובלי לפתוח פורט לאינטרנט.",
      sections: [
        {
          h: "מפעילים את המנעול",
          p: "אי אפשר להפעיל גישה מרחוק בלי מנעול אפליקציה. מגדירים סיסמה או PIN, ושומרים קוד שחזור במקום בטוח.",
        },
        {
          h: "בוחרים מסלול",
          p: "לשרת ביתי דלוק תמיד, Tailscale Serve הוא המסלול המומלץ. למשק בית עם דומיין, מנהרה בשם עם Cloudflare Access.",
          list: [
            "Tailscale: tailscale up ואז tailscale serve --bg 41234.",
            "Cloudflare: מנהרה בשם, hostname, ואפליקציית Access עם allow.",
          ],
        },
        {
          h: "מגדירים ב-Penny",
          p: "בהגדרות ← פרטיות ← גישה מרחוק בוחרים את המצב, מזינים hostname ומשתמשים מורשים, ושומרים. Penny דורשת את כותרות הזהות של Tailscale או JWT של Access.",
        },
        {
          h: "בודקים מהמכשיר השני",
          p: "פותחים את הכתובת מהטלפון או מהמחשב השני, מאמתים מול ספק הזהות, ומזינים את סיסמת המנעול. אם משהו נכשל, קוראים את השגיאה ולא מכבים את המנעול.",
        },
        {
          h: "יודעים לחזור לאחור",
          p: "מפסיקים את המנהרה ב-Cloudflare או מריצים tailscale serve reset, ומוחקים data/remote-access.json. אין לפתוח Funnel או port forwarding.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: "אין wildcard ואין 0.0.0.0. אסימון מנהרה ומפתח Tailscale הם סודות; אין לשמור אותם ב-repo.",
        },
        `המודל המלא ב<a href="docs-remote-access.html">גישה מרחוק</a>.`,
      ],
      faq: [
        ["אפשר להשתמש ב-Funnel?", "לא. Penny תומכת ב-Tailscale Serve בלבד."],
        ["מה קורה אם שוכחים סיסמה?", "קוד שחזור או גיבוי; גישה מרחוק אינה עוקפת את המנעול."],
      ],
    },
    en: {
      title: "Remote access and self-hosting",
      time: "About 30 minutes",
      needs: [
        "The app lock on",
        "An always-on server or computer",
        "Tailscale or a Cloudflare domain",
      ],
      h1: "How to allow remote access without opening the home.",
      desc: "Tailscale Serve, a tunnel with Cloudflare Access, user approval, the lock and rollback.",
      intro:
        "By the end of this guide there will be secure access from a phone or second computer, with authentication above the lock, and no port opened to the internet.",
      sections: [
        {
          h: "Turn on the lock",
          p: "Remote access cannot be enabled without the app lock. Set a passphrase or PIN, and keep a recovery code somewhere safe.",
        },
        {
          h: "Choose a path",
          p: "For an always-on home server, Tailscale Serve is the recommended path. For a household with a domain, a named tunnel with Cloudflare Access.",
          list: [
            "Tailscale: tailscale up, then tailscale serve --bg 41234.",
            "Cloudflare: a named tunnel, a hostname, and an Access application with allow.",
          ],
        },
        {
          h: "Configure Penny",
          p: "Under Settings → Privacy → Remote access, choose the mode, enter the hostname and allowed users, and save. Penny requires the Tailscale identity headers or the Access JWT.",
        },
        {
          h: "Test from the second device",
          p: "Open the address from the phone or second computer, authenticate with the identity provider, and enter the lock passphrase. If it fails, read the error rather than turning the lock off.",
        },
        {
          h: "Know how to roll back",
          p: "Disable the tunnel at Cloudflare or run tailscale serve reset, and delete data/remote-access.json. Never open Funnel or port forwarding.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: "No wildcards and no 0.0.0.0. The tunnel token and Tailscale key are secrets; never store them in the repo.",
        },
        `The full model is in <a href="docs-remote-access.html">Remote access</a>.`,
      ],
      faq: [
        ["Can I use Funnel?", "No. Penny supports Tailscale Serve only."],
        [
          "What if I forget the passphrase?",
          "The recovery code or a backup; remote access does not bypass the lock.",
        ],
      ],
    },
  },
  {
    slug: "connect-an-ai-agent-mcp",
    group: "daily",
    level: "adv",
    related: ["ai", "privacy", "transactions"],
    he: {
      title: "חיבור סוכן AI ב-MCP",
      time: "כ-10 דקות",
      needs: ["Penny פועלת", "סוכן AI שתומך ב-MCP", "נתיב מלא ל-scripts/mcp.mjs"],
      h1: "איך נותנים לסוכן לקרוא את המספרים, ואם רוצים גם להציע שינויים כטיוטה.",
      desc: "הפעלת שרת MCP, חיבור Claude Desktop או Code, 12 כלי הקריאה, חמישה כלי טיוטה אופציונליים, האסימון המקומי והגבולות.",
      intro:
        "בסוף המדריך הסוכן יוכל לשאול על תקציב, תחזית ושווי נקי, בלי לקבל סיסמאות. כברירת מחדל הוא קורא בלבד; אם תפעילו כתיבת MCP, הוא יוכל להציע שינוי כטיוטה שמחכה לאישורכם.",
      sections: [
        {
          h: "מפעילים את האפליקציה",
          p: "השרת קורא מה-API המקומי, ולכן Penny צריכה לרוץ. אפשר לנסות על מצב דמו בלי לגעת בנתונים אמיתיים.",
        },
        {
          h: "מחברים את הסוכן",
          p: "ב-Claude Desktop מוסיפים שרת בשם penny עם פקודה node והנתיב המלא ל-scripts/mcp.mjs. ב-Claude Code מריצים claude mcp add penny -- node /path/scripts/mcp.mjs.",
        },
        {
          h: "בודקים מה הסוכן רואה",
          p: "השרת חושף 12 כלים לקריאה: overview, transactions, budgets, net worth, upcoming, forecast, cash ahead, health, insights, pension, insurance ו-sync status. אין כלי שמזיז כסף, מוחק או משנה הגדרות.",
        },
        {
          h: "אם רוצים גם טיוטות",
          p: "כברירת מחדל כתיבת MCP כבויה. הפעלה בהגדרות → AI → כתיבת MCP חושפת כלי אחד (penny_suggest_write) שמציע חמישה סוגי שינוי כטיוטה בלבד: קטגוריה, הוצאה ידנית, כלל, הערה ותגיות. הטיוטה מחכה בתיבה עד שתאשרו או תדחו.",
        },
        {
          h: "מבינים את האסימון",
          p: "כשהמנעול פועל, Penny שומרת אסימון קריאה בקובץ mcp-token. השרת שולח אותו ומקבל רק את נתיבי הקריאה. מחיקת הקובץ יוצרת אסימון חדש.",
        },
        {
          h: "יודעים את הגבולות",
          p: "MCP אינו זמין כשקיימים חשבונות משתמש נפרדים, ואינו חושף סיסמאות בנק או מפתח הצפנה. הנתונים נשארים במחשב; הסוכן רואה רק את התשובות.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: "MCP הוא stdio, לא פורט. אין לחשוף אותו לאינטרנט או להריץ אותו על שרת ציבורי.",
        },
        `פירוט הכלים והמשתנים ב<a href="docs-ai-and-mcp.html">AI ו-MCP</a>.`,
      ],
      faq: [
        [
          "MCP יכול לשנות תנועה?",
          "כברירת מחדל לא: הכלים בקריאה בלבד. אם מפעילים כתיבת MCP, הסוכן יכול להציע טיוטת שינוי שמופיעה בתיבה, והיא מיושמת רק אחרי אישור.",
        ],
        ["צריך לפתוח פורט?", "לא. זה תהליך stdio שמדבר עם 127.0.0.1."],
      ],
    },
    en: {
      title: "Connect an AI agent with MCP",
      time: "About 10 minutes",
      needs: ["Penny running", "An MCP-capable AI agent", "The full path to scripts/mcp.mjs"],
      h1: "How to let an agent read the numbers, and optionally suggest drafts.",
      desc: "Run the MCP server, connect Claude Desktop or Code, the 12 read tools, five optional draft tools, the local token and the limits.",
      intro:
        "By the end of this guide the agent can ask about budgets, forecasts and net worth, without getting passwords. By default it only reads; if you turn on MCP write, it can propose a change as a draft that waits for your approval.",
      sections: [
        {
          h: "Start the app",
          p: "The server reads the local API, so Penny must be running. You can try it against demo mode without touching real data.",
        },
        {
          h: "Connect the agent",
          p: "In Claude Desktop add a server named penny with the node command and the full path to scripts/mcp.mjs. In Claude Code run claude mcp add penny -- node /path/scripts/mcp.mjs.",
        },
        {
          h: "Check what the agent sees",
          p: "The server exposes 12 read tools: overview, transactions, budgets, net worth, upcoming, forecast, cash ahead, health, insights, pension, insurance and sync status. No tool moves money, deletes or changes settings.",
        },
        {
          h: "If you want drafts too",
          p: "MCP write is off by default. Turning it on in Settings → AI → MCP write adds one tool (penny_suggest_write) that proposes five kinds of change as a draft only: category, manual cash expense, rule, note and tags. The draft waits in the Inbox until you approve or reject it.",
        },
        {
          h: "Understand the token",
          p: "With the lock on, Penny keeps a read token in the mcp-token file. The server sends it and gets only the read routes. Deleting the file creates a new token.",
        },
        {
          h: "Know the limits",
          p: "MCP is not available with separate user accounts, and it never exposes bank passwords or the encryption key. Data stays on the computer; the agent sees only the answers.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: "MCP is stdio, not a port. Do not expose it to the internet or run it on a public server.",
        },
        `The tools and environment variables are in <a href="docs-ai-and-mcp.html">AI and MCP</a>.`,
      ],
      faq: [
        [
          "Can MCP change a transaction?",
          "Not by default: the tools only read. If you turn on MCP write, the agent can propose a draft that appears in the Inbox, and it is applied only after you approve it.",
        ],
        ["Do I need to open a port?", "No. It is a stdio process talking to 127.0.0.1."],
      ],
    },
  },
  {
    slug: "troubleshoot-install-and-sync",
    group: "start",
    level: "start",
    related: ["anywhere", "banks", "privacy"],
    he: {
      title: "פתרון תקלות התקנה וסנכרון",
      time: "כ-15 דקות",
      needs: ["הודעת השגיאה", "גישה למחשב", "אפשרות לייבא קובץ"],
      h1: "מה עושים כשהאפליקציה לא עולה או שהבנק לא מתחבר.",
      desc: "פורט תפוס, הרשאות, Docker, סנכרון שנכשל, קוד חד-פעמי, לוגים וקובץ תמיכה.",
      intro:
        "בסוף המדריך תדעו לבודד את התקלה, לפתור את הנפוצות, ולדווח על השאר בלי לשלוח נתונים אישיים.",
      sections: [
        {
          h: "מתחילים מהסימן",
          p: "אם האפליקציה לא נפתחת, בודקים קודם את הפורט 41234 ואת הכתובת 127.0.0.1:41234. אם הכתובת penny.localhost לא נפתרת, זו לא תקלת נתונים.",
        },
        {
          h: "בודקים הרשאות והתקנה",
          p: "ב-Windows ייתכן שצריך לאשר את קובץ ההתקנה; ב-macOS לאשר פתיחה בהגדרות פרטיות ואבטחה. שגיאת הרשאות בקובץ מפתח מונעת עלייה, ולכן יש לבדוק הרשאות 0600.",
        },
        {
          h: "מטפלים בסנכרון",
          p: "קוראים את הודעת השגיאה, מנסים סנכרון אחד, ומוודאים ש-Chrome או Edge מותקן. בדף חסימה אפשר לנסות PENNY_DISABLE_CHROMIUM_SANDBOX=1. אם לא עובד, מייבאים קובץ לחודש החסר.",
        },
        {
          h: "בודקים Docker",
          p: "מוודאים ש-Docker רץ, שה-volume penny-data קיים ושה-port פנוי. אין להרוג תהליך לא מזוהה; מאתרים אותו קודם.",
        },
        {
          h: "אוספים מידע לדיווח",
          p: "קוראים את הלוג, אוספים קובץ תמיכה בלי נתוני תנועות, ומציינים את הגרסה. פותחים issue ב-GitHub בלי סיסמאות, קבצי מסד או צילומי מסך עם נתונים אמיתיים.",
        },
      ],
      know: [
        {
          kind: "tip",
          text: "רוב תקלות הסנכרון נפתרות בזמן שייבאתם את החודש החסר. הנתונים לא הולכים לאיבוד.",
        },
        `הרשימה המלאה ב<a href="docs-troubleshooting.html">פתרון תקלות</a>.`,
      ],
      faq: [
        [
          "הפורט תפוס. מה עושים?",
          "מאתרים את התהליך עם netstat או lsof, עוצרים אותו, ומפעילים שוב.",
        ],
        ["סנכרון נכשל שוב ושוב?", "ייבאו קובץ לחודש החסר ודווחו על השגיאה; זו מגבלת בטא."],
      ],
    },
    en: {
      title: "Troubleshoot install and sync",
      time: "About 15 minutes",
      needs: ["The error message", "Access to the computer", "A way to import a file"],
      h1: "What to do when the app won't open or the bank won't connect.",
      desc: "A busy port, permissions, Docker, a failed sync, a one-time code, logs and a support file.",
      intro:
        "By the end of this guide you will know how to isolate the problem, fix the common ones, and report the rest without sending personal data.",
      sections: [
        {
          h: "Start from the symptom",
          p: "If the app does not open, check port 41234 and the address 127.0.0.1:41234 first. If penny.localhost does not resolve, it is not a data problem.",
        },
        {
          h: "Check permissions and the install",
          p: "On Windows you may need to approve the installer; on macOS allow it in Privacy and Security. A key-file permission error blocks startup, so check mode 0600.",
        },
        {
          h: "Handle sync",
          p: "Read the error, try one sync, and confirm Chrome or Edge is installed. On a challenge page try PENNY_DISABLE_CHROMIUM_SANDBOX=1. If that fails, import a file for the missing month.",
        },
        {
          h: "Check Docker",
          p: "Confirm Docker is running, the penny-data volume exists and the port is free. Do not kill an unidentified process; find it first.",
        },
        {
          h: "Collect information to report",
          p: "Read the log, collect a support file without transaction data, and note the version. Open an issue on GitHub without passwords, database files or screenshots of real data.",
        },
      ],
      know: [
        {
          kind: "tip",
          text: "Most sync problems are covered while you import the missing month. The data is not lost.",
        },
        `The full list is in <a href="docs-troubleshooting.html">Troubleshooting</a>.`,
      ],
      faq: [
        [
          "The port is busy. What now?",
          "Find the process with netstat or lsof, stop it, and start again.",
        ],
        [
          "Sync keeps failing?",
          "Import a file for the missing month and report the error; it is a beta limitation.",
        ],
      ],
    },
  },
  {
    slug: "single-household-playbook",
    group: "daily",
    level: "start",
    related: [],
    he: {
      title: "משק בית יחיד",
      time: "5 דקות",
      needs: ["פרופיל במשק בית 360", "פרטי הכנסה והוצאות"],
      h1: "איך בונים תקציב, כרית ביטחון ובדיקת זכויות למשק בית יחיד.",
      desc: "צעדים קצרים למשק בית יחיד: מיפוי הכנסה, כרית ביטחון, הגנה וזכויות בסיס.",
      intro:
        "משק בית יחיד נושא את כל ההוצאות לבד. מתחילים בתמונת מצב פשוטה, ואז מסמנים את מה שחשוב לבדוק.",
      sections: [
        {
          h: "ממפים הכנסה והוצאות",
          p: "רשמו הכנסה נטו חודשית, הוצאות קבועות והוצאות משתנות. השתמשו במחשבון התקציב ובמחשבון קרן החירום.",
        },
        {
          h: "בונים כרית ביטחון",
          p: "יעד של 3 עד 6 חודשי הוצאות. אם היעד רחוק, הציגו לוח זמנים ברור ואל תיגעו בחסכון פנסיוני.",
        },
        {
          h: "בודקים זכויות והגנה",
          p: "עברו על עמוד הזכויות ועל ביטוח 360. כיסוי אובדן כושר עבודה נבדק אחרי כיסוי המעסיק והפנסיה.",
        },
        { h: "מסמכים", p: "שמרו תלוש שכר, טופס 106 ואישורי ביטוח בכספת. עדכנו מוטבים בהתאם." },
      ],
      know: [
        {
          kind: "tip",
          text: "אפשר להשאיר שדה 'לא ידוע'; ראו <a href=\"docs-household-360-and-profiles.html\">משק בית 360</a>.",
        },
        {
          kind: "warn",
          text: 'אין לראות בתוצאה קביעה; יש לאמת מול הגוף הרשמי, כמפורט ב<a href="docs-rights-and-national-insurance.html">עמוד הזכויות</a>.',
        },
      ],
      faq: [
        ["צריך חשבון בנק מחובר?", "לא. אפשר להתחיל בייצוא קבצים או החלפה ידנית."],
        [
          "מה קודם: חיסכון או פנסיה?",
          "אין המלצה אחידה; המנוע מציג עובדות הכיסוי והזכויות כדי שתחליטו.",
        ],
      ],
    },
    en: {
      title: "Single household playbook",
      time: "5 minutes",
      needs: ["A Household 360 profile", "Income and expense details"],
      h1: "How to build a budget, an emergency cushion and a rights check for a single household.",
      desc: "Short steps for a single household: income, safety buffer, protection and baseline rights.",
      intro:
        "A single household carries every cost alone. Start with a simple picture, then mark what is worth checking.",
      sections: [
        {
          h: "Map income and expenses",
          p: "Enter net monthly income, fixed costs and variable spending. Use the budget and emergency-fund calculators.",
        },
        {
          h: "Build a safety buffer",
          p: "Aim for 3 to 6 months of expenses. If the target is far, show a clear timeline and do not touch pension savings.",
        },
        {
          h: "Check rights and protection",
          p: "Review the rights page and Insurance 360. Disability cover is checked after employer and pension cover.",
        },
        {
          h: "Documents",
          p: "Keep payslips, Form 106 and policy confirmations in the vault, and update beneficiaries.",
        },
      ],
      know: [
        {
          kind: "tip",
          text: "You can answer 'unknown'; see <a href=\"docs-household-360-and-profiles.html\">Household 360</a>.",
        },
        {
          kind: "warn",
          text: 'Results are not a determination; confirm with the official body as described on the <a href="docs-rights-and-national-insurance.html">rights page</a>.',
        },
      ],
      faq: [
        [
          "Do I need a connected bank account?",
          "No. You can start with file import or manual entry.",
        ],
        [
          "What comes first: saving or pension?",
          "There is no single recommendation; the engine shows coverage and rights facts so you decide.",
        ],
      ],
    },
  },
  {
    slug: "parent-household-playbook",
    group: "daily",
    level: "start",
    related: [],
    he: {
      title: "הורים וילדים",
      time: "7 דקות",
      needs: ["פרופיל ילדים במשק בית", "נתוני הכנסה"],
      h1: "איך מסדרים קצבת ילדים, חיסכון לילד והגנה להורים.",
      desc: "צעדים להורים: קצבת ילדים, חיסכון לכל ילד, חינוך, ביטוח חיים ואובדן כושר עבודה.",
      intro: "ילדים משנים תקציב, הגנה וזכויות. מתחילים בזכויות שבשגרה, אחר כך חיסכון והגנה.",
      sections: [
        {
          h: "קצבת ילדים וחיסכון",
          p: "בדקו שקצבת הילדים וחיסכון לכל ילד נכנסים לחשבון. בחרו מסלול בקופת החיסכון והבינו את תנאי הנזילות.",
        },
        {
          h: "חינוך ומעונות",
          p: "בדקו סיוע במעונות ובחינוך לפי הכנסה ויישוב; המנוע מציג מה חסר לפני הערכה.",
        },
        {
          h: "הגנה להורים",
          p: "ביטוח חיים ואובדן כושר עבודה נבדקים אחרי כיסוי חיים בפנסיה וכיסוי המעסיק.",
        },
        { h: "מסמכים", p: "שמרו תעודות לידה, אישורי חינוך ופוליסות, ועדכנו מוטבים." },
      ],
      know: [
        {
          kind: "tip",
          text: 'המעקב אחר בקשות מוסבר ב<a href="docs-rights-and-national-insurance.html">עמוד הזכויות</a>.',
        },
        {
          kind: "warn",
          text: 'אין לקבוע מזונות או סכומי תמיכה באפליקציה; ראו <a href="docs-household-360-and-profiles.html">שני בתים ופרופילים</a>.',
        },
      ],
      faq: [
        ["מתי מתחילים לבדוק קצבת ילדים?", "מיד לאחר הלידה או האימוץ; המעקב עוזר לא לשכוח מסמכים."],
        ["האם חייבים לבטח את ההורים?", "לא. הבדיקה מציגה כיסוי קיים ופערים אפשריים בלי המלצה."],
      ],
    },
    en: {
      title: "Parent household playbook",
      time: "7 minutes",
      needs: ["Child profiles in the household", "Income details"],
      h1: "How to organize child allowance, child savings and parents' protection.",
      desc: "Steps for parents: child allowance, savings for every child, education, life and disability cover.",
      intro:
        "Children change the budget, protection and rights. Start with routine rights, then savings and protection.",
      sections: [
        {
          h: "Child allowance and savings",
          p: "Check that the child allowance and savings-for-every-child deposit arrive. Choose the fund track and understand liquidity.",
        },
        {
          h: "Education and childcare",
          p: "Check childcare and education support by income and locality; the engine shows what is missing first.",
        },
        {
          h: "Protecting parents",
          p: "Life and disability cover are checked after pension and employer life cover.",
        },
        {
          h: "Documents",
          p: "Keep birth certificates, education confirmations and policies, and update beneficiaries.",
        },
      ],
      know: [
        {
          kind: "tip",
          text: 'The application tracker is described on the <a href="docs-rights-and-national-insurance.html">rights page</a>.',
        },
        {
          kind: "warn",
          text: 'Penny does not set child support or support amounts; see <a href="docs-household-360-and-profiles.html">two households and profiles</a>.',
        },
      ],
      faq: [
        [
          "When do I start checking the child allowance?",
          "Right after birth or adoption; the tracker helps keep documents together.",
        ],
        [
          "Must parents buy insurance?",
          "No. The check shows existing cover and possible gaps without a recommendation.",
        ],
      ],
    },
  },
  {
    slug: "two-household-divorce-playbook",
    group: "daily",
    level: "mid",
    related: [],
    he: {
      title: "גירושין ושני בתים",
      time: "10 דקות",
      needs: ["שני פרופילי בתי אב", "מסמכי הסכם או צו"],
      h1: "איך מנהלים תקציב, ילדים ומסמכים בשני בתים.",
      desc: "מדריך עדין לפרידה וגירושין: בטיחות, תזרים, חלוקת פנסיה ומסמכים, בלי לקבוע מזונות.",
      intro: "מצב זה פותח מצב עדין: קודם בטיחות ותזרים, אחר כך מסמכים וזכויות.",
      sections: [
        {
          h: "בטיחות וגישה",
          p: "ודאו גישה לחשבון בנק, למסמכים ולמקום מגורים. אין צורך להחליט הכול ביום אחד.",
        },
        {
          h: "תקציב לשני בתים",
          p: "השתמשו במחשבון שני בתים כדי לחלק הוצאות משותפות וילדים לפי הכנסה ולראות כרית ביטחון כל בית.",
        },
        {
          h: "פנסיה וחיסכון",
          p: "אספו דוחות פנסיה ובדקו צו חלוקה או הסכם. Penny אינה קובעת חלוקה.",
        },
        { h: "מסמכים", p: "רכזו הסכם, צו, אישורי הכנסה וקבלות, ושמרו היסטוריה של תשלומים." },
      ],
      know: [
        {
          kind: "warn",
          text: 'זהו נושא רגיש; Penny אינה נותנת ייעוץ משפטי. ראו <a href="docs-household-360-and-profiles.html">משק בית 360</a>.',
        },
        {
          kind: "tip",
          text: 'המנוע מציג את הצעדים הבאים גם במצב עדין; ראו <a href="docs-rights-and-national-insurance.html">זכויות</a>.',
        },
      ],
      faq: [
        [
          "האם Penny קובעת מזונות?",
          "לא. היא מציגה הוצאות ילדים ותקציב, וההחלטה המשפטית נקבעת בהסכם או בבית משפט.",
        ],
        ["אפשר להחזיק שני בתי אב?", "כן. מצב שני בתים מחבר פרופילים נפרדים תחת משק בית אחד."],
      ],
    },
    en: {
      title: "Divorce and two households",
      time: "10 minutes",
      needs: ["Two household profiles", "Agreement or court documents"],
      h1: "How to manage budgets, children and documents across two households.",
      desc: "A gentle guide for separation and divorce: safety, cash flow, pension division and documents, without setting child support.",
      intro:
        "This situation opens gentle mode: safety and cash flow first, then documents and rights.",
      sections: [
        {
          h: "Safety and access",
          p: "Confirm access to a bank account, documents and housing. Not everything needs a decision today.",
        },
        {
          h: "Two-household budget",
          p: "Use the two-household calculator to split shared and child costs by income and see each home's cushion.",
        },
        {
          h: "Pension and savings",
          p: "Collect pension reports and check a division order or agreement. Penny does not decide the division.",
        },
        {
          h: "Documents",
          p: "Keep the agreement, order, income confirmations and receipts, and track payment history.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: 'This is sensitive; Penny does not give legal advice. See <a href="docs-household-360-and-profiles.html">Household 360</a>.',
        },
        {
          kind: "tip",
          text: 'The engine shows next steps in gentle mode too; see <a href="docs-rights-and-national-insurance.html">rights</a>.',
        },
      ],
      faq: [
        [
          "Does Penny determine child support?",
          "No. It shows child costs and a budget; the legal outcome is set by agreement or court.",
        ],
        [
          "Can I keep two households?",
          "Yes. Two-household mode links separate profiles under one workspace.",
        ],
      ],
    },
  },
  {
    slug: "pensioner-income-playbook",
    group: "daily",
    level: "mid",
    related: [],
    he: {
      title: "גמלאי ולוח הכנסות",
      time: "8 דקות",
      needs: ["נתוני קצבה וקצבאות", "הוצאות חודשיות"],
      h1: "איך בונים לוח הכנסות שנתי בגיל פרישה.",
      desc: "מדריך לגמלאים: קצבת זקנה, פנסיה, מס, הנחות וכיסוי סיעודי.",
      intro: "בגיל פרישה ההכנסה מגיעה ממקורות שונים. לוח אחד עוזר לראות מה מגיע ומתי.",
      sections: [
        {
          h: "מרכזים הכנסות",
          p: "רשמו קצבה, קצבאות, שכירות והכנסות נוספות במחשבון לוח ההכנסות לגמלאי.",
        },
        { h: "זכויות והנחות", p: "בדקו קצבת זקנה, תוספת ותק, הנחות ארנונה וסיוע בשכר דירה." },
        { h: "ביטוח וסיעוד", p: "ביטוח 360 בודק כיסוי סיעודי ובריאותי אחרי הגמלה הסטטוטורית." },
        { h: "מס וניכוי", p: "בדקו ניכוי מס במקור ונקודות זיכוי; Penny אינה מקיימת את ההחזר." },
      ],
      know: [
        {
          kind: "tip",
          text: 'פירוט ההערכות ב<a href="docs-rights-and-national-insurance.html">עמוד הזכויות</a>.',
        },
        {
          kind: "warn",
          text: 'אין לראות בתוצאות ייעוץ פנסיוני או מס; ראו <a href="docs-insurance-360.html">ביטוח 360</a>.',
        },
      ],
      faq: [
        ["אילו הכנסות נכללות?", "קצבה, קצבאות, שכירות והכנסות נוספות, כולל הכנסה חד־פעמית שנתית."],
        [
          "מה קורה אם ההוצאות גבוהות מההכנסה?",
          "המחשבון מציג נטו שלילי; זהו סימן לבדוק זכויות והנחות.",
        ],
      ],
    },
    en: {
      title: "Pensioner income calendar",
      time: "8 minutes",
      needs: ["Pension and allowance details", "Monthly expenses"],
      h1: "How to build an annual income calendar at retirement age.",
      desc: "A guide for pensioners: old-age pension, tax, discounts and long-term care cover.",
      intro:
        "At retirement, income comes from several sources. One calendar shows what arrives and when.",
      sections: [
        {
          h: "Gather income",
          p: "Enter pension, allowances, rent and other income in the pensioner income calendar calculator.",
        },
        {
          h: "Rights and discounts",
          p: "Check the old-age pension, seniority addition, arnona discount and rent assistance.",
        },
        {
          h: "Insurance and care",
          p: "Insurance 360 checks long-term care and health cover after statutory allowances.",
        },
        {
          h: "Tax and withholding",
          p: "Review withholding and credit points; Penny does not file the return.",
        },
      ],
      know: [
        {
          kind: "tip",
          text: 'Estimates are explained on the <a href="docs-rights-and-national-insurance.html">rights page</a>.',
        },
        {
          kind: "warn",
          text: 'Results are not pension or tax advice; see <a href="docs-insurance-360.html">Insurance 360</a>.',
        },
      ],
      faq: [
        [
          "Which income is included?",
          "Pension, allowances, rent and other income, including a one-off annual amount.",
        ],
        [
          "What if expenses exceed income?",
          "The calculator shows a negative net, a sign to check rights and discounts.",
        ],
      ],
    },
  },
  {
    slug: "reservist-pay-playbook",
    group: "daily",
    level: "mid",
    related: [],
    he: {
      title: "משרתי מילואים",
      time: "6 דקות",
      needs: ["אישורי מילואים", "תלושי שכר"],
      h1: "איך בודקים תגמולי מילואים, פער שכר והשלמת מעסיק.",
      desc: "מדריך למשרתים: ימי מילואים, תגמולים, פער מול השכר והשלמת מעסיק.",
      intro: "מילואים משפיעים על תזרים החודש. משווים בין תגמול לשכר ובודקים מה המעסיק חייב להשלים.",
      sections: [
        {
          h: "אוספים אישורים",
          p: "שמרו אישורי מילואים ותלושי שכר. השוו את הימים המדווחים לימים ששירתתם.",
        },
        {
          h: "מחשבים פער",
          p: "השתמשו במחשבון המילואים: תגמול לפי ימים, שכר שנחסך והשלמה שטרם שולמה.",
        },
        { h: "זכויות", p: "עברו על עמוד הזכויות לבדיקת תגמולי מילואים והגנת תעסוקה." },
        { h: "המשך", p: "אם חסר תשלום, פנו למעסיק ולגוף המטפל ושמרו את ההתכתבות." },
      ],
      know: [
        {
          kind: "tip",
          text: 'ראו גם <a href="docs-rights-and-national-insurance.html">זכויות וביטוח לאומי</a>.',
        },
        { kind: "warn", text: "ההערכה היא טווח בלבד; הסכום המדויק נקבע לפי מסלול הזכאות." },
      ],
      faq: [
        [
          "מה ההבדל בין תגמול להשלמה?",
          "התגמול מגיע מהגוף המבטח; ההשלמה היא מעבר לשכר שהמעסיק מחויב בו לפי דין או הסכם.",
        ],
        ["מה עושים אם המעסיק לא שילם?", "בודקים את ההשלמה שטרם שולמה ומתעדים פנייה בכתב."],
      ],
    },
    en: {
      title: "Reservist pay playbook",
      time: "6 minutes",
      needs: ["Reserve confirmations", "Payslips"],
      h1: "How to check reserve pay, the wage gap and an employer top-up.",
      desc: "A guide for reservists: reserve days, pay, the wage gap and employer top-up.",
      intro:
        "Reserve duty affects monthly cash flow. Compare pay with wages and check what the employer must top up.",
      sections: [
        {
          h: "Gather confirmations",
          p: "Keep reserve confirmations and payslips. Compare reported days with the days served.",
        },
        {
          h: "Compute the gap",
          p: "Use the reserve calculator: entitlement by days, wages lost and a top-up not yet paid.",
        },
        { h: "Rights", p: "Review the rights page for reserve pay and employment protection." },
        {
          h: "Follow up",
          p: "If a payment is missing, contact the employer and the handling body and keep the correspondence.",
        },
      ],
      know: [
        {
          kind: "tip",
          text: 'See also <a href="docs-rights-and-national-insurance.html">Rights and National Insurance</a>.',
        },
        {
          kind: "warn",
          text: "The estimate is a range only; the exact amount depends on the entitlement track.",
        },
      ],
      faq: [
        [
          "What is the difference between pay and a top-up?",
          "Benefits come from the statutory body; the top-up is above the wage the employer owes under law or agreement.",
        ],
        [
          "What if the employer did not pay?",
          "Review the unpaid top-up and document a written request.",
        ],
      ],
    },
  },
  {
    slug: "olim-absorption-playbook",
    group: "daily",
    level: "start",
    related: [],
    he: {
      title: "עולים חדשים",
      time: "8 דקות",
      needs: ["תעודת עולה", "פרטי הכנסה ודיור"],
      h1: "איך מתחילים את השנה הראשונה בישראל: קליטה, מס ודיור.",
      desc: "מדריך לעולים ולתושבים חוזרים: סל קליטה, נקודות זיכוי, שכר דירה ושירותים.",
      intro: "בשנה הראשונה הרבה זכויות מגיעות במקביל. כדאי לרשום אותן במקום אחד ולעקוב אחר מסמכים.",
      sections: [
        { h: "סל קליטה", p: "בדקו זכאות לסל הקליטה והטבות עולה בעמוד הזכויות." },
        { h: "מס", p: "בדקו נקודות זיכוי והטבות מס לשנה הראשונה." },
        { h: "דיור", p: "בדקו סיוע בשכר דירה ומשכנתא לעולים לפי תקופת העלייה." },
        { h: "מסמכים", p: "שמרו תעודת עולה ואישורי מגורים; המעקב עוזר לא לפספס מועדים." },
      ],
      know: [
        {
          kind: "tip",
          text: 'שדות חסרים מסומנים ב<a href="docs-rights-and-national-insurance.html">עמוד הזכויות</a>.',
        },
        {
          kind: "warn",
          text: 'הזנת תאריך עלייה נשמרת בפרופיל; ראו <a href="docs-household-360-and-profiles.html">משק בית 360</a>.',
        },
      ],
      faq: [
        [
          "האם תושב חוזר זכאי לאותן הטבות?",
          "המנוע מציג את שני המצבים; הזכאות המדויקת נקבעת על ידי הרשויות.",
        ],
        ["איפה מוסיפים את תאריך העלייה?", "בעובדות הפרופיל, בשדה aliyah.date."],
      ],
    },
    en: {
      title: "Olim absorption playbook",
      time: "8 minutes",
      needs: ["Immigrant certificate", "Income and housing details"],
      h1: "How to start the first year in Israel: absorption, tax and housing.",
      desc: "A guide for new immigrants and returning residents: absorption basket, credit points, rent and services.",
      intro:
        "In the first year several rights arrive at once. Record them in one place and track documents.",
      sections: [
        {
          h: "Absorption basket",
          p: "Check absorption basket eligibility and aliyah benefits on the rights page.",
        },
        { h: "Tax", p: "Check credit points and first-year tax benefits." },
        { h: "Housing", p: "Check rent assistance and immigrant mortgage support by aliyah date." },
        {
          h: "Documents",
          p: "Keep the immigrant certificate and residency confirmations; the tracker helps avoid missed dates.",
        },
      ],
      know: [
        {
          kind: "tip",
          text: 'Missing fields are listed on the <a href="docs-rights-and-national-insurance.html">rights page</a>.',
        },
        {
          kind: "warn",
          text: 'The aliyah date is stored in the profile; see <a href="docs-household-360-and-profiles.html">Household 360</a>.',
        },
      ],
      faq: [
        [
          "Does a returning resident get the same benefits?",
          "The engine shows both statuses; the exact entitlement is set by the authorities.",
        ],
        ["Where do I add the aliyah date?", "In the profile facts, under aliyah.date."],
      ],
    },
  },
  {
    slug: "self-employed-playbook",
    group: "daily",
    level: "mid",
    related: [],
    he: {
      title: "עצמאי",
      time: "8 דקות",
      needs: ["נתוני הכנסה משתנה", "הפרשות פנסיה"],
      h1: "איך עצמאי מסדר פנסיה, מס, ביטוח והכנסה משתנה.",
      desc: "מדריך לעצמאי: הפרשות פנסיה, נקודות זיכוי, כיסוי אובדן כושר עבודה וכרית ביטחון.",
      intro:
        "עצמאי נושא את הסיכונים בעצמו. מתחילים בהפרשות ובכיסויים, ואז בונים תקציב להכנסה משתנה.",
      sections: [
        {
          h: "פנסיה והשתלמות",
          p: "ודאו שההפקדות מתבצעות ושדמי הניהול ידועים; השוו בהתאם למטרה שבחרתם.",
        },
        { h: "מס", p: "בדקו נקודות זיכוי והטבות מס על הפקדות." },
        { h: "הגנה", p: "בדקו אובדן כושר עבודה, אחריות מקצועית ואחריות מעביד לפי הפעילות." },
        { h: "תזרים", p: "בנו כרית ביטחון מתאימה להכנסה משתנה ורשמו הפרשות קבועות." },
      ],
      know: [
        {
          kind: "tip",
          text: 'ראו <a href="docs-pension-and-savings-comparison.html">השוואת פנסיה</a>.',
        },
        {
          kind: "warn",
          text: 'אין כאן ייעוץ מס או פנסיה; ראו <a href="docs-insurance-360.html">ביטוח 360</a>.',
        },
      ],
      faq: [
        ["חייבים להפקיד לפנסיה?", "המנוע מציג את ההטבות והפערים; ההחלטה תלויה במצב האישי."],
        ["מה קורה בחודש חלש?", "כדאי לתכנן כרית ביטחון ולסמן הפקדות קבועות."],
      ],
    },
    en: {
      title: "Self-employed playbook",
      time: "8 minutes",
      needs: ["Variable income details", "Pension deposits"],
      h1: "How a self-employed person organizes pension, tax, cover and variable income.",
      desc: "A guide for the self-employed: pension deposits, credit points, disability cover and a safety cushion.",
      intro:
        "The self-employed carry the risk themselves. Start with deposits and cover, then build a budget for variable income.",
      sections: [
        {
          h: "Pension and study fund",
          p: "Confirm deposits are made and check management fees; compare by the objective you choose.",
        },
        { h: "Tax", p: "Check credit points and tax benefits on deposits." },
        {
          h: "Protection",
          p: "Review disability income, professional liability and employer liability for the activity.",
        },
        { h: "Cash flow", p: "Build a cushion for variable income and record regular deposits." },
      ],
      know: [
        {
          kind: "tip",
          text: 'See <a href="docs-pension-and-savings-comparison.html">pension comparison</a>.',
        },
        {
          kind: "warn",
          text: 'This is not tax or pension advice; see <a href="docs-insurance-360.html">Insurance 360</a>.',
        },
      ],
      faq: [
        [
          "Must I deposit to a pension?",
          "The engine shows benefits and gaps; the decision depends on your situation.",
        ],
        ["What about a weak month?", "Plan a safety cushion and mark regular deposits."],
      ],
    },
  },
  {
    slug: "caregiver-documents-playbook",
    group: "daily",
    level: "mid",
    related: [],
    he: {
      title: "מטפל ומטופל",
      time: "8 דקות",
      needs: ["אישורים רפואיים", "הוצאות טיפול"],
      h1: "איך מטפל מרכז מסמכים, תביעות ועלויות טיפול.",
      desc: "מדריך למטפלים: מסמכים רפואיים, גמלת סיעוד, עלות טיפול והגנה.",
      intro:
        "טיפול בבן משפחה דורש תיעוד מסודר. מתחילים בבטיחות ובטיפול הדחוף, אחר כך מסמכים וכספים.",
      sections: [
        { h: "בטיחות תחילה", p: "ודאו טיפול רפואי דחוף, תרופות וגורם מטפל לפני כל דבר אחר." },
        { h: "מסמכים", p: "רכזו אישורים רפואיים, הערכת סיעוד, חשבוניות והוצאות טיפול." },
        {
          h: "עלויות",
          p: "השתמשו במחשבון עלות טיפול כדי לראות עלות חודשית אחרי גמלת הסיעוד והחיסכון.",
        },
        { h: "זכויות", p: "בדקו גמלת סיעוד, שירותים מיוחדים וזכויות מטפל." },
      ],
      know: [
        {
          kind: "warn",
          text: 'אין זה ייעוץ רפואי או סיעודי; ראו <a href="docs-insurance-360.html">ביטוח 360</a>.',
        },
        {
          kind: "tip",
          text: 'פירוט המסמכים ב<a href="docs-rights-and-national-insurance.html">עמוד הזכויות</a>.',
        },
      ],
      faq: [
        [
          "מה נדרש לתביעת גמלת סיעוד?",
          "הערכה רפואית ותפקודית לפי כללי ביטוח לאומי; המעקב עוזר לשמור מסמכים.",
        ],
        ["איך מחשבים כיסוי חיסכון?", "מחלקים את החיסכון הפנוי בפער החודשי אחרי הגמלה."],
      ],
    },
    en: {
      title: "Caregiver and care documents",
      time: "8 minutes",
      needs: ["Medical confirmations", "Care costs"],
      h1: "How a caregiver organizes documents, claims and care costs.",
      desc: "A guide for caregivers: medical documents, long-term care allowance, care cost and protection.",
      intro:
        "Caring for a family member needs orderly records. Start with safety and urgent care, then documents and money.",
      sections: [
        {
          h: "Safety first",
          p: "Confirm urgent medical care, medication and a care contact before anything else.",
        },
        {
          h: "Documents",
          p: "Collect medical confirmations, a care assessment, invoices and care expenses.",
        },
        {
          h: "Costs",
          p: "Use the care-cost calculator to see the monthly cost after the care allowance and the savings cover.",
        },
        {
          h: "Rights",
          p: "Check the long-term care allowance, special services and caregiver rights.",
        },
      ],
      know: [
        {
          kind: "warn",
          text: 'This is not medical or care advice; see <a href="docs-insurance-360.html">Insurance 360</a>.',
        },
        {
          kind: "tip",
          text: 'Required documents are described on the <a href="docs-rights-and-national-insurance.html">rights page</a>.',
        },
      ],
      faq: [
        [
          "What is needed for a long-term care claim?",
          "A medical and functional assessment under National Insurance rules; the tracker helps keep the documents together.",
        ],
        [
          "How is savings cover calculated?",
          "Divide available savings by the monthly gap after the allowance.",
        ],
      ],
    },
  },
];

export default pages;
