// Extra depth for the 16 feature pages: how it works, the rules and edge cases, one worked example,
// and two more questions. Merged into features-*.mjs by build-pages.mjs, so the feature source files
// stay the place for the main story and this file holds the reference layer. Facts mirror docs-1..4.
const depth = {
  banks: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "הסנכרון פותח דפדפן Chromium ברקע, מתחבר לאתר הבנק או לחברת הכרטיס, קורא את התנועות והעו״ש, ומעביר אותן למסד המקומי. סיסמאות הבנק נשמרות מוצפנות, והדפדפן משמש רק לאותו חיבור.",
          list: [
            "תזמון יומי כשהמחשב דלוק, או סנכרון יזום.",
            "אסימון אחרי אימות ראשון חוסך קוד חד-פעמי בסנכרונים הבאים.",
            "חיבור בלי סיסמה זמין רק דרך ספק BYOP חיצוני עם חשבון משלכם; Penny אינה ספק בנקאות פתוחה.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "סנכרון הוא בבטא ותלוי באתר הבנק. הכללים למטה מונעים כפילות ושקטים שנשמעים כמו באג.",
          list: [
            "אותו חשבון, אותו סכום ועד יום הפרש = תנועה אחת; העותק המסונכרן זוכה ושומר קטגוריה והערות.",
            "כשל סנכרון אינו מוחק נתונים: מייבאים קובץ לחודש החסר וממשיכים.",
            "אין פעולת כתיבה או העברת כסף; Penny רק קוראת.",
            "חשבון שנסגר מפסיק להתעדכן, וההיסטוריה נשארת.",
          ],
        },
        {
          h: "דוגמה",
          p: 'חיוב של 89.90 ₪ ברמי לוי מגיע מהסנכרון ב-3.3 ומקובץ כרטיס ב-4.3. Penny שומרת שורה אחת, מסמנת אותה כמסונכרנת, ולא מכפילה את ההוצאה. <a href="docs-bank-sync.html">לעומק: סנכרון בנקים</a>.',
        },
      ],
      faq: [
        [
          "הבנק דורש קוד בכל סנכרון?",
          "אחרי אימות ראשון נשמר אסימון, ולרוב אין צורך בקוד חדש. אם האסימון פג, הבנק יבקש שוב.",
        ],
        ["אפשר לסנכרן בלי סיסמה?", "לא דרך Penny עצמה; רק דרך ספק BYOP חיצוני עם חשבון משלכם."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "Sync opens a background Chromium browser, signs in to the bank or card site, reads transactions and the balance, and stores them in the local database. Bank passwords are encrypted, and the browser is used only for that connection.",
          list: [
            "A daily schedule while the computer is on, or a manual sync.",
            "A token after the first verification saves the one-time code on later syncs.",
            "Passwordless access is available only through an external BYOP provider with your own account; Penny is not an open-banking provider.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "Sync is beta and depends on the bank's site. These rules prevent duplicates and quiet surprises.",
          list: [
            "Same account, same amount and up to a day apart = one transaction; the synced copy wins and keeps its category and notes.",
            "A failed sync never deletes data: import a file for the missing month and continue.",
            "There is no write action and no money movement; Penny only reads.",
            "A closed account stops updating, and its history remains.",
          ],
        },
        {
          h: "A worked example",
          p: 'An ₪89.90 charge at Rami Levy arrives from sync on 3 March and from a card file on 4 March. Penny keeps one row, marks it as synced, and does not double the expense. <a href="docs-bank-sync.html">Deeper: bank sync</a>.',
        },
      ],
      faq: [
        [
          "Does the bank ask for a code on every sync?",
          "After the first verification a token is kept, so usually no new code is needed. If the token expires, the bank asks again.",
        ],
        [
          "Can I sync without a password?",
          "Yes, through an open-banking path when it is available and approved at the bank.",
        ],
      ],
    },
  },

  import: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "המנוע מזהה קידוד, מפריד ושורת כותרת, ממפה עמודות לתאריך, תיאור, סכום, סוג וחשבון, ואז מנרמל סכומים ותאריכים לפני שמירה. כל שורה נבדקת מול תנועות קיימות באותו חשבון.",
          list: [
            "CSV, XLSX, XLS אמיתי, OFX/QFX וגיליון חכם.",
            "תיקיית ייבוא עם תת-תיקייה לכל חשבון.",
            "דוח פנסיה נקרא כ-JSON בלבד.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "ייבוא בטוח כי הוא ניתן לביטול, אבל יש כללים שמסבירים מה נשמר ומה מדולג.",
          list: [
            "כפילות: אותו חשבון, אותו סכום, עד יום הפרש, עם דמיון תיאור.",
            "תנועה שהסנכרון אימץ נשארת עם הקטגוריה וההערות שלכם גם אחרי ביטול ייבוא.",
            "קובץ שלא פוענח מחכה בתיבת ממתינים, לא נזרק ולא נכנס בשקט.",
            "ייבוא חוזר של אותו קובץ לא יוצר כפילויות.",
          ],
        },
        {
          h: "דוגמה",
          p: 'מייבאים את אותו קובץ כרטיס פעמיים. בייבוא השני כל שורה מזוהה ככפילות לפי סכום ותאריך, מסומנת ולא נשמרת. <a href="docs-import-files.html">לעומק: ייבוא קבצים</a>.',
        },
      ],
      faq: [
        ["אפשר לבטל ייבוא?", "כן, אצווה אחת או את כל חלקי הקובץ. שורות שהסנכרון אימץ נשארות."],
        [
          "מה קורה לקובץ בתיקיית הייבוא?",
          "הוא עובר ל-imported/, או ל-failed/ עם הערה שמסבירה למה.",
        ],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "The engine detects encoding, delimiter and header row, maps columns to date, description, amount, kind and account, then normalizes amounts and dates before saving. Every row is checked against existing transactions on that account.",
          list: [
            "CSV, XLSX, real XLS, OFX/QFX and the smart sheet.",
            "An import folder with a subfolder per account.",
            "A pension report is read as JSON only.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "Import is safe because it can be undone, but the rules explain what is kept and what is skipped.",
          list: [
            "Duplicate: same account, same amount, up to a day apart, with a similar description.",
            "A transaction a sync adopted keeps your category and notes even after an import is undone.",
            "A file that cannot be parsed waits in the pending inbox; it is neither dropped nor silently imported.",
            "Importing the same file again creates no duplicates.",
          ],
        },
        {
          h: "A worked example",
          p: 'The same card file is imported twice. On the second import every row is recognized as a duplicate by amount and date, marked, and not saved. <a href="docs-import-files.html">Deeper: importing files</a>.',
        },
      ],
      faq: [
        [
          "Can I undo an import?",
          "Yes, one batch or every chunk of the file. Rows a sync adopted stay.",
        ],
        [
          "What happens to a file in the import folder?",
          "It moves to imported/, or to failed/ with a note explaining why.",
        ],
      ],
    },
  },

  budgets: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "התקציב מחבר יעד לכל קטגוריה לתנועות בפועל באותה תקופה. ההוצאה נספרת רק אחרי החרגות, פיצולים וסיווג, והקצב נגזר מהיום בתקופה חלקי אורכה.",
          list: [
            "תקופה קלנדרית או חודש שמתחיל ביום אחר.",
            "השוואה מול החודש הקודם או הממוצע, לפי בחירה.",
            "מעטפות מפרידות הוצאות מתוכננות, תשלומים וחיובים חוזרים.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "המספרים בתקציב אינם אומדן נפרד; הם אותם מספרים שמגיעים מהתנועות.",
          list: [
            "תנועה מוחרגת לא נכנסת לתקציב; תנועה מפוצלת נכנסת לפי חלקיה.",
            "אזהרה מוצגת כשההוצאה הצפויה עוברת את התקציב ביותר מ-10%.",
            "שינוי יום ההתחלה משנה את מספר הימים, ולכן גם את הקצב.",
            "חודש בלי נתונים מציג תקציב בלי השוואה, ולא ממציא הוצאה.",
          ],
        },
        {
          h: "דוגמה",
          p: 'ביום 15 מתוך 30 הוצאתם 1,200 ₪ מתקציב 2,000 ₪. הקצב 0.5, ההוצאה הצפויה 2,400 ₪, כלומר 120% מהתקציב. <a href="docs-budgets.html">לעומק: תקציב</a>.',
        },
      ],
      faq: [
        [
          "אפשר להעביר תקציב בין קטגוריות?",
          "כן, עם פעולת העברה; היא משנה את היעד ולא את ההוצאה שכבר נרשמה.",
        ],
        ["התקציב כולל חיובים חוזרים?", "הם מוצגים במעטפות ובתחזית, אבל אינם הוצאה עד שהם נגבים."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "A budget joins a target per category with actual transactions in the same period. Spending counts only after exclusions, splits and categorization, and pace is the day of the period divided by its length.",
          list: [
            "A calendar period or a month that starts on another day.",
            "A comparison with last month or the average, by choice.",
            "Envelopes separate planned expenses, installments and recurring charges.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "The numbers in a budget are not a separate estimate; they are the same numbers that come from transactions.",
          list: [
            "An excluded transaction does not enter the budget; a split enters by its parts.",
            "A warning appears when projected spending exceeds the budget by more than 10%.",
            "Changing the start day changes the number of days, and therefore the pace.",
            "A month with no data shows a budget without a comparison rather than inventing spending.",
          ],
        },
        {
          h: "A worked example",
          p: 'On day 15 of 30 you spent ₪1,200 of a ₪2,000 budget. Pace is 0.5, projected spending is ₪2,400, or 120% of the budget. <a href="docs-budgets.html">Deeper: budgets</a>.',
        },
      ],
      faq: [
        [
          "Can I move budget between categories?",
          "Yes, with a move; it changes the target, not spending already recorded.",
        ],
        [
          "Does the budget include recurring charges?",
          "They appear in envelopes and the forecast, but are not an expense until charged.",
        ],
      ],
    },
  },

  pension: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "Penny מושכת יתרות מבתי הפנסיה הנתמכים או קוראת דוח סוכן ב-JSON. לכל מוצר נשמרים יתרה, תאריך שווי, דמי ניהול והפקדה חודשית, וכל פוליסה שבדוח נכנסת לביטוחים.",
          list: [
            "חמישה בתים בסנכרון: Clal, הראל, מיטב, מנורה ומגדל.",
            "דוח סוכן נבדק מול סכום הסיכום שלו (±2 ₪).",
            "מוצר שסונכרן בעבר מתעדכן ולא מוכפל.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "הנתונים הם תמונת מצב, לא ייעוץ פנסיוני. אלה הגבולות שמנהלים את הציפייה.",
          list: [
            "דוח PDF אינו נקרא; נדרש JSON שמתאים לדוגמה.",
            "דמי ניהול חסרים מוצגים כ״לא ידוע״, לא כאפס.",
            "יתרה מלפני כמה חודשים מסומנת בתאריך השווי שלה.",
            "השוואת דמי ניהול היא מידע, לא קביעה שהמוצר יקר.",
          ],
        },
        {
          h: "דוגמה",
          p: 'יתרה 200,000 ₪, דמי ניהול 0.8% מול 0.5% בשוק. ההפרש השנתי הוא 600 ₪ לפני תשואה, וגדל לאורך שנים. <a href="docs-pension.html">לעומק: פנסיה</a>.',
        },
      ],
      faq: [
        ["מאיפה מגיעות היתרות?", "מסנכרון בתים נתמכים או מייבוא דוח סוכן ב-JSON."],
        ["למה מוצר לא מתעדכן?", "ייתכן שהוא לא מסונכרן, או שהדוח שממנו יובא ישן."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "Penny pulls balances from supported pension houses or reads an agent report as JSON. Each product keeps a balance, value date, management fees and monthly deposit, and each policy in the report lands in insurance.",
          list: [
            "Five houses sync: Clal, Harel, Meitav, Menora and Migdal.",
            "An agent report is checked against its own summary (±₪2).",
            "A product synced before is updated, not duplicated.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "The data is a snapshot, not pension advice. These boundaries set expectations.",
          list: [
            "A PDF report is not read; JSON that follows the example is required.",
            "Missing management fees show as 'unknown', not zero.",
            "A balance from several months ago is marked with its value date.",
            "The fee comparison is information, not a ruling that a product is expensive.",
          ],
        },
        {
          h: "A worked example",
          p: 'A ₪200,000 balance at 0.8% fees versus 0.5% in the market. The yearly difference is ₪600 before returns, and grows over years. <a href="docs-pension.html">Deeper: pension</a>.',
        },
      ],
      faq: [
        [
          "Where do the balances come from?",
          "From supported-house syncs or an imported agent report in JSON.",
        ],
        [
          "Why is a product not updating?",
          "It may not be synced, or the report it came from is old.",
        ],
      ],
    },
  },

  telegram: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "הבוט רץ מקומית מול Telegram, שולח תקציר בשלוש בקרים בשבוע, מעדכן אחרי סנכרון ומעביר קוד חד-פעמי כשהבנק מבקש. האסימון נשמר מוצפן במחשב.",
          list: [
            "רק הצ׳אט שאישרתם מקבל הודעות.",
            "אפשר לבחור מה נשלח ומתי, ולכבות בכל רגע.",
            "הודעה שנחסמה לא נשלחת שוב עד אישור מחדש.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "הבוט נועד לתקצירים ולפקודות, לא להעברת סודות.",
          list: [
            "תוכן ההודעות עובר דרך Telegram; אין לשלוח בו פרטים רגישים.",
            "אין פעולה הרסנית ואין העברת כסף.",
            "קוד חד-פעמי נשלח רק לחשבון שאישרתם ולא נשמר אחרי השימוש.",
            "אם אין אינטרנט, ההודעות נשלחות כשהחיבור חוזר או לא נשלחות, לפי ההגדרה.",
          ],
        },
        {
          h: "דוגמה",
          p: 'הבנק מבקש קוד בזמן סנכרון. הבוט מעביר אותו לאפליקציה, הסנכרון ממשיך, והקוד לא נשמר. <a href="docs-telegram.html">לעומק: בוט טלגרם</a>.',
        },
      ],
      faq: [
        ["הבוט רואה את כל הנתונים?", "לא. הוא שולח רק את הסיכום שנבחר; הנתונים נשארים במחשב."],
        ["צריך לפתוח את האפליקציה?", "לא לצורך סיכום או פקודה בסיסית."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "The bot runs locally against Telegram, sends a summary on three mornings a week, updates after a sync, and relays a one-time code when the bank asks. The token is stored encrypted on the computer.",
          list: [
            "Only the chat you approved receives messages.",
            "You choose what is sent and when, and can turn it off at any moment.",
            "A blocked message is not retried until you approve it again.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "The bot is for summaries and commands, not for passing secrets.",
          list: [
            "Message content travels through Telegram; do not send sensitive details in it.",
            "There is no destructive action and no money movement.",
            "A one-time code goes only to the account you approved and is not kept after use.",
            "With no internet, messages are sent when the connection returns or not at all, depending on the setting.",
          ],
        },
        {
          h: "A worked example",
          p: 'The bank asks for a code during a sync. The bot passes it to the app, the sync continues, and the code is not stored. <a href="docs-telegram.html">Deeper: Telegram bot</a>.',
        },
      ],
      faq: [
        [
          "Does the bot see all the data?",
          "No. It sends only the chosen summary; the data stays on the computer.",
        ],
        ["Do I need to open the app?", "Not for a summary or a basic command."],
      ],
    },
  },

  privacy: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "סודות נשמרים ב-AES-256-GCM עם מפתח אקראי, והמסד מוצפן במפתח נפרד. האפליקציה מאזינה ל-127.0.0.1, בודקת Origin בכל בקשה, ומגישה רק קבצים מקומיים.",
          list: [
            "קובץ מפתח בהרשאות 0600; אחרת השרת מסרב לעלות.",
            "CSP מגביל לטעינה עצמית, X-Frame-Options הוא DENY.",
            "מנעול עוטף את מפתח הנתונים, לא מחליף הצפנת דיסק.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "ההגנות מניחות שהמחשב שלכם. מה שהן לא מכסות חשוב לא פחות ממה שהן מכסות.",
          list: [
            "תוכנה זדונית עם הרשאות המשתמש יכולה לקרוא את המסד.",
            "מחשב שנגנב דורש הצפנת כונן, לא רק מנעול.",
            "איבוד סיסמה ללא קוד שחזור מחייב שחזור מגיבוי.",
            "גישה מרחוק מוסיפה אימות, לא מחליפה את המנעול.",
          ],
        },
        {
          h: "דוגמה",
          p: 'מחשב נגנב. אם הכונן לא הוצפן, המנעול לבדו לא מגן על הקבצים; אם הוצפן, גם העתקת הכונן לא חושפת את המסד. <a href="docs-privacy-and-security.html">לעומק: פרטיות ואבטחה</a>.',
        },
      ],
      faq: [
        ["המנעול מצפין את המסד?", "המסד מוצפן בנפרד, והמנעול עוטף את מפתח הנתונים."],
        ["מה קורה אם שוכחים סיסמה?", "קוד שחזור או גיבוי; אין דרך לעקוף את המנעול."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "Secrets are stored with AES-256-GCM under a random key, and PostgreSQL backups are encrypted with a separate key. The app listens on 127.0.0.1, checks Origin on every request, and serves local files only.",
          list: [
            "A key file with mode 0600; otherwise the server refuses to start.",
            "CSP allows self only, and X-Frame-Options is DENY.",
            "The lock wraps the data key; it does not replace disk encryption.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "The defenses assume your computer. What they do not cover matters as much as what they do.",
          list: [
            "Malware with your user permissions can read the database.",
            "A stolen computer needs disk encryption, not only a lock.",
            "Losing the passphrase with no recovery code requires restoring from a backup.",
            "Remote access adds authentication; it does not replace the lock.",
          ],
        },
        {
          h: "A worked example",
          p: 'A computer is stolen. If the disk was not encrypted, the lock alone does not protect the files; if it was, copying the disk does not expose the database. <a href="docs-privacy-and-security.html">Deeper: privacy and security</a>.',
        },
      ],
      faq: [
        [
          "Does the lock encrypt the database?",
          "The database is encrypted separately, and the lock wraps the data key.",
        ],
        [
          "What if I forget the passphrase?",
          "The recovery code or a backup; there is no way around the lock.",
        ],
      ],
    },
  },

  transactions: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "תנועה נשמרת עם תאריך, תיאור, סכום, מטבע, חשבון, קטגוריה, תגיות ובעלים. הרשימה מקובצת לפי שבוע, והסינון והציר קוראים מאותם שדות. כלל חדש חל על התנועות הבאות, לא על העבר.",
          list: [
            "חיפוש חופשי, סינון לפי חשבון, קטגוריה, תגית, בעלים, סוג וטווח תאריכים.",
            "עריכה מרובה של קטגוריה, תגית, בעלים או החרגה.",
            "ייצוא CSV ו-OFX לכל התנועות.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "אלה הכללים שקובעים למה סכום מסוים נספר או לא.",
          list: [
            "מחיקה היא רכה: התנועה יוצאת מהסכומים ונשארת במסד.",
            "תנועה מוחרגת נשארת ברשימה ויוצאת מהתזרים.",
            "תנועה מפוצלת נספרת פעם אחת; החלקים רק מחלקים אותה.",
            "תנועה במטבע זר בלי שער אינה נכנסת לסכום השקלי.",
          ],
        },
        {
          h: "דוגמה",
          p: 'הוצאתם 300 ₪, מהם 200 ₪ מזון ו-100 ₪ בית. התזרים גדל ב-300 ₪, והקטגוריות מסתכמות ל-300 ₪. <a href="docs-transactions.html">לעומק: תנועות</a>.',
        },
      ],
      faq: [
        ["מה קורה לתנועה שנמחקה?", "היא מסומנת כמחוקה, יוצאת מהסכומים ונשארת במסד להיסטוריה."],
        ["אפשר לערוך הרבה תנועות יחד?", "כן, בחירה מרובה ושינוי קטגוריה, תגית, בעלים או החרגה."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "A transaction stores date, description, amount, currency, account, category, tags and owner. The list is grouped by week, and filters and the pivot read the same fields. A new rule applies to future transactions, not past ones.",
          list: [
            "Free search and filters by account, category, tag, owner, kind and date range.",
            "Bulk edit of category, tag, owner or exclusion.",
            "CSV and OFX export for all transactions.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "These rules decide why a number counts or does not.",
          list: [
            "Deletion is soft: the transaction leaves totals and remains in the database.",
            "An excluded transaction stays in the list and leaves the cash flow.",
            "A split transaction counts once; the parts only divide it.",
            "A foreign-currency transaction with no rate does not enter the shekel total.",
          ],
        },
        {
          h: "A worked example",
          p: 'You spent ₪300, of which ₪200 was food and ₪100 was home. Cash flow grows by ₪300, and the categories sum to ₪300. <a href="docs-transactions.html">Deeper: transactions</a>.',
        },
      ],
      faq: [
        [
          "What happens to a deleted transaction?",
          "It is marked deleted, leaves totals, and remains in the database for history.",
        ],
        [
          "Can I edit many transactions at once?",
          "Yes, select several and change category, tag, owner or exclusion.",
        ],
      ],
    },
  },

  forecasts: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "התחזית מתחילה מהיתרה המסונכרנת היום, מוסיפה משכורת ביום המשכורת, מחסירה חיובי כרטיסים בתאריכים הצפויים ומחסירה חיובים חוזרים לפי הקצב שלהם. היא מחזירה נקודה לכל יום, נקודה נמוכה ויום שלילי ראשון.",
          list: [
            "טווח ברירת מחדל של 90 יום.",
            "חיוב חוזר מזוהה לפי בית עסק, סכום וקצב.",
            "הוצאה מתוכננת נכנסת לתחזית ומזוהה כשהחיוב מגיע.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "התחזית היא תרחיש, לא הבטחה. הכללים כאן מונעים הפתעות.",
          list: [
            "משכורת שלא הגיעה במועד משאירה תחזית אופטימית מדי.",
            "חיבור שנפל משאיר יתרה ישנה, והתחזית מסומנת ככזו.",
            "חיוב חוזר ששינה סכום משנה את ההמשך מהחיוב הבא.",
            "הוצאה מתוכננת שלא נגבתה נשארת פתוחה.",
          ],
        },
        {
          h: "דוגמה",
          p: 'יתרה 3,000 ₪, משכורת 11,000 ₪ בעוד 6 ימים, כרטיס 4,200 ₪ בעוד 12 יום. הנקודה הנמוכה היא 3,000 ₪ היום, ואחרי הכרטיס 9,800 ₪. <a href="docs-forecast-and-insights.html">לעומק: תחזית ותובנות</a>.',
        },
      ],
      faq: [
        ["התחזית מדויקת?", "היא מדויקת ככל שהקלט מדויק; היא מניחה שהמשכורת והחיובים יגיעו במועד."],
        ["אפשר לקבל התראה לפני מינוס?", "כן, התראת תזרים מופיעה באפליקציה ויכולה להישלח בטלגרם."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "The forecast starts from today's synced balance, adds salary on payday, subtracts card bills on their expected dates and recurring charges at their cadence. It returns a point per day, a low point and the first negative day.",
          list: [
            "A default range of 90 days.",
            "A recurring charge is recognized by merchant, amount and cadence.",
            "A planned expense joins the forecast and matches when the charge arrives.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "The forecast is a scenario, not a guarantee. These rules prevent surprises.",
          list: [
            "A salary that does not arrive on time leaves the forecast too optimistic.",
            "A failed connection leaves an old balance, and the forecast is marked as such.",
            "A recurring charge that changed amount changes the rest from the next charge.",
            "A planned expense that was not charged stays open.",
          ],
        },
        {
          h: "A worked example",
          p: 'Balance ₪3,000, salary ₪11,000 in 6 days, a card bill ₪4,200 in 12 days. The low point is ₪3,000 today, and ₪9,800 after the card. <a href="docs-forecast-and-insights.html">Deeper: forecast and insights</a>.',
        },
      ],
      faq: [
        [
          "Is the forecast accurate?",
          "It is as accurate as its input; it assumes salary and charges arrive on time.",
        ],
        [
          "Can I be warned before an overdraft?",
          "Yes, a cash-flow alert appears in the app and can be sent by Telegram.",
        ],
      ],
    },
  },

  table: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "העמוד מריץ שמונת מזהים על התנועות, הנכסים והפוליסות. כל מזהה מחזיר סכום שנתי רק כשיש נתונים תומכים, והסכומים מוצגים לצד צעד הבא.",
          list: [
            "עמלות בנק, ריבית מינוס, פער המרה ודמי קרן מעל השוק.",
            "ביטוח חופף, מזומן לא מנוצל, זיכוי תרומות ומנוי לא בשימוש.",
            "ציון בריאות נפרד מבוסס אותות תזרים.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "זהו מידע כללי, לא ייעוץ. הכללים שומרים עליו מלהציג מספר מומצא.",
          list: [
            "מקור בלי נתונים לא מוצג ולא נספר כאפס.",
            "״נשמרתי״ מעביר סעיף למצב נשמר ומוצג בנפרד.",
            "פער המרה נמדד רק כששער ההמרה ידוע מול שער אמצע.",
            "זיכוי תרומות מחושב מתרומות שתועדו בלבד.",
          ],
        },
        {
          h: "דוגמה",
          p: 'החלפתם 5,000$ בשער 3.62 כששער האמצע 3.60. הפער 0.02 על 5,000$ הוא 100 ₪; אם הוא חוזר כל חודש, הסכום השנתי גדל. <a href="docs-money-on-the-table.html">לעומק: כסף על השולחן</a>.',
        },
      ],
      faq: [
        ["מאיפה מגיע הסכום?", "מהתנועות, הנכסים והפוליסות שלכם, לפי כללי הזיהוי של כל מקור."],
        ["אפשר לסמן סעיף כנשמר?", "כן; הוא עובר למצב נשמר ומוצג בנפרד מהסכום הכולל."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "The page runs eight detectors over transactions, assets and policies. Each returns a yearly amount only when supporting data exists, and amounts appear with a next step.",
          list: [
            "Bank fees, overdraft interest, FX markup and fund fees above the market.",
            "Overlapping insurance, idle cash, the donation credit and an unused subscription.",
            "A separate health score based on cash-flow signs.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "This is general information, not advice. The rules keep it from showing an invented number.",
          list: [
            "A source with no data is not shown and is not counted as zero.",
            "'Saved' moves an item to a saved state, shown separately.",
            "FX markup is measured only when the conversion rate is known against the mid rate.",
            "The donation credit is calculated only from recorded donations.",
          ],
        },
        {
          h: "A worked example",
          p: 'You exchanged $5,000 at 3.62 when the mid rate was 3.60. The 0.02 gap on $5,000 is ₪100; if it recurs monthly, the yearly amount grows. <a href="docs-money-on-the-table.html">Deeper: money on the table</a>.',
        },
      ],
      faq: [
        [
          "Where does the amount come from?",
          "From your transactions, assets and policies, under each source's rules.",
        ],
        [
          "Can I mark an item as saved?",
          "Yes; it moves to a saved state and is shown separately from the overall amount.",
        ],
      ],
    },
  },

  investments: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "שווי החזקה הוא מחיר שוק כפול כמות, או שווי ידני כשאין מחיר, כפול שער המרה לשקל. הרווח מחושב מול העלות בשקלים, כולל הפרש שער, ונשמרת נקודת שווי להיסטוריה.",
          list: [
            "החזקות, קרנות, מזומן ונכסים ידניים.",
            "מדדים, מטבעות, סחורות ומחירי קרנות.",
            "קרן השתלמות עם חודש פתיחה הופכת נזילה אחרי שש שנים.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "כשאין מחיר או שער, Penny לא ממציאה שווי.",
          list: [
            "בלי מחיר שוק — שווי ידני או null.",
            "בלי שער המרה — ההחזקה יוצאת מהשווי הנקי.",
            "מיסים נדחים מוצגים לפי רווח נומינלי ולא לפי מדד.",
            "השקעת venture אינה נסחרת ולכן מתעדכנת ידנית.",
          ],
        },
        {
          h: "דוגמה",
          p: 'קניתם 10 מניות ב-100$ (שער 3.5 = 3,500 ₪). השווי היום 1,300$ בשער 3.6 = 4,680 ₪. הרווח 1,180 ₪, כולל 100 ₪ הפרש שער. <a href="docs-investments-and-markets.html">לעומק: השקעות ושווקים</a>.',
        },
      ],
      faq: [
        ["הרווח כולל הפרש שער?", "כן; הרווח בשקלים כולל גם את שינוי המטבע."],
        ["למה החזקה לא בשווי הנקי?", "כנראה שאין מחיר או שער המרה זמינים."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "A holding's value is market price times quantity, or a manual value when no price exists, times the exchange rate to shekels. Gain is measured against the shekel cost, including the currency difference, and a value point is kept for history.",
          list: [
            "Holdings, funds, cash and manual assets.",
            "Indices, currencies, commodities and fund prices.",
            "A study fund with an opening month becomes liquid after six years.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "When there is no price or rate, Penny does not invent a value.",
          list: [
            "No market price — manual value or null.",
            "No exchange rate — the holding leaves net worth.",
            "Deferred tax is shown on a nominal gain, not an index-linked one.",
            "A venture does not trade and is updated by hand.",
          ],
        },
        {
          h: "A worked example",
          p: 'You bought 10 shares at $100 (rate 3.5 = ₪3,500). Today the value is $1,300 at 3.6 = ₪4,680. The gain is ₪1,180, including a ₪100 currency difference. <a href="docs-investments-and-markets.html">Deeper: investments and markets</a>.',
        },
      ],
      faq: [
        [
          "Does the gain include the currency difference?",
          "Yes; the shekel gain includes the currency movement too.",
        ],
        [
          "Why is a holding missing from net worth?",
          "Most likely no price or exchange rate is available.",
        ],
      ],
    },
  },

  networth: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "שווי נקי = נכסים פחות התחייבויות, כל נכס לפי שווי בשקלים ואחוז הבעלות במשק הבית. מספר ה-FI הוא ההוצאה השנתית חלקי שיעור המשיכה, והשנים ליעד מחושבות בהפקדה חודשית ובריבית שנתית.",
          list: [
            "נקודת שווי נשמרת לאורך זמן.",
            "יעד יכול להיות סכום או FI.",
            "מודל חיים מציג את המסלול עד גיל 90.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "השווי הנקי הוא תמונת מצב; הוא לא תזרים ולא תשואה.",
          list: [
            "חשבון או נכס מוחרג יוצא מהסכום ונשאר ברשימה.",
            "בלי שער המרה אין שווי שקלי, ולכן הנכס יוצא מהשווי.",
            "יעד שלא מושג בתוך 100 שנה מוצג ״לא בטווח״.",
            "מודל החיים הוא תרחיש, לא תחזית ודאית.",
          ],
        },
        {
          h: "דוגמה",
          p: 'הוצאה שנתית 180,000 ₪ בשיעור משיכה 4%: FI = 4,500,000 ₪. עם 900,000 ₪ והפקדה של 6,000 ₪ בחודש, היעד לא מושג בשנה הראשונה. <a href="docs-net-worth-and-goals.html">לעומק: שווי נקי ויעדים</a>.',
        },
      ],
      faq: [
        ["שווי נקי כולל פנסיה?", "כן, אם היא מוזנת או מסונכרנת ולא הוחרגה."],
        ["למה השווי הנקי קפץ?", "לרוב בגלל עדכון שווי נכס או שער המרה, לא בהכרח תשואה."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "Net worth = assets minus liabilities, with each asset at its shekel value and the household ownership share. The FI number is annual spending divided by the withdrawal rate, and years to target are calculated from a monthly deposit and an annual return.",
          list: [
            "A value point is kept over time.",
            "A goal can be a sum or FI.",
            "A lifetime model shows the path to age 90.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "Net worth is a snapshot; it is neither cash flow nor return.",
          list: [
            "An excluded account or asset leaves the total and stays in the list.",
            "With no exchange rate there is no shekel value, so the asset leaves net worth.",
            "A goal not reached within 100 years shows 'out of range'.",
            "The lifetime model is a scenario, not a certain forecast.",
          ],
        },
        {
          h: "A worked example",
          p: 'Annual spending ₪180,000 at a 4% withdrawal rate: FI = ₪4,500,000. With ₪900,000 and a ₪6,000 monthly deposit, the goal is not reached in the first year. <a href="docs-net-worth-and-goals.html">Deeper: net worth and goals</a>.',
        },
      ],
      faq: [
        ["Does net worth include pension?", "Yes, if it is entered or synced and not excluded."],
        [
          "Why did net worth jump?",
          "Usually because of an asset revaluation or an exchange rate, not necessarily a return.",
        ],
      ],
    },
  },

  ai: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "ספק AI הוא אופציונלי. אם הופעל, הוא מסווג רק תנועות שלא סווגו בכללים ובמילון, או מחלץ תנועות מטקסט. שרת MCP הוא תהליך stdio שקורא את ה-API המקומי; קריאה כברירת מחדל, וטיוטות שינוי רק אחרי הפעלה מפורשת ואישור.",
          list: [
            "Claude API, Ollama מקומי, CLI של סוכן, או בלי AI.",
            "12 כלי MCP לקריאה: overview, transactions, budgets, net worth, upcoming, forecast, cash ahead, health, insights, pension, insurance, sync status.",
            "חמישה כלי טיוטה (קטגוריה, הוצאה ידנית, כלל, הערה, תגיות) מופיעים רק כשמתג כתיבת ה-MCP דלוק.",
            "אסימון מקומי בקובץ mcp-token.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "ל-AI אין גישה לכתיבה ישירה, ולכן אינו יכול לשנות תנועה או להעביר כסף. טיוטת MCP מאושרת רק על ידי אדם בתיבה.",
          list: [
            "בספק ענן, רק נתוני אותה קריאה יוצאים מהמחשב.",
            "בלי ספק, העבודה ממשיכה בכללים ובמילון.",
            "MCP עובד כשהאפליקציה נעולה, אך לא עם חשבונות משתמש נפרדים.",
            "אין לחשוף את שרת MCP לאינטרנט; הוא stdio ולא פורט.",
          ],
        },
        {
          h: "דוגמה",
          p: 'שואלים את Claude Desktop על התחזית; הוא קורא את penny_balance_forecast ומקבל את המספרים, בלי סיסמאות. אינו יכול לשנות דבר בלי שתיצרו טיוטה במפורש ותאשרו אותה. <a href="docs-ai-and-mcp.html">לעומק: AI ו-MCP</a>.',
        },
      ],
      faq: [
        ["חייבים AI כדי להשתמש ב-Penny?", "לא; כללים, זיכרון והמילון מכסים את רוב התנועות."],
        [
          "MCP יכול לשנות נתונים?",
          "כברירת מחדל לא; הכלים לקריאה בלבד. אפשר להפעיל כתיבת טיוטות, ואז כל שינוי נשמר כטיוטה ומחכה לאישור בתיבה.",
        ],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "An AI provider is optional. If enabled, it categorizes only transactions the rules and dictionary did not sort, or extracts transactions from text. The MCP server is a stdio process that reads the local API; reads are the default, and change drafts require an explicit opt-in and approval.",
          list: [
            "Claude API, local Ollama, a coding-agent CLI, or no AI.",
            "12 MCP read tools: overview, transactions, budgets, net worth, upcoming, forecast, cash ahead, health, insights, pension, insurance, sync status.",
            "Five draft tools (category, manual transaction, rule, note, tags) appear only while the MCP write switch is on.",
            "A local token in the mcp-token file.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "AI has no direct write access, so it cannot change a transaction or move money. An MCP draft is applied only when a person approves it in the Inbox.",
          list: [
            "With a cloud provider, only that call's data leaves the computer.",
            "With no provider, work continues with rules and the dictionary.",
            "MCP works while the app is locked, but not with separate user accounts.",
            "Never expose the MCP server to the internet; it is stdio, not a port.",
          ],
        },
        {
          h: "A worked example",
          p: 'You ask Claude Desktop about the forecast; it calls penny_balance_forecast and gets the numbers, with no passwords. It cannot change anything unless you explicitly enable drafts and approve one. <a href="docs-ai-and-mcp.html">Deeper: AI and MCP</a>.',
        },
      ],
      faq: [
        [
          "Do I need AI to use Penny?",
          "No; rules, memory and the dictionary cover most transactions.",
        ],
        [
          "Can MCP change data?",
          "Not by default; the tools only read. You can turn on draft writes, and then every change becomes a draft waiting for approval in the Inbox.",
        ],
      ],
    },
  },

  insurance: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "לכל פוליסה נשמרים סוג, מבטח, פרמיה, כיסוי, השתתפות עצמית, חידוש וסוכן. תשלום מהבנק מוצמד לפוליסה לפי סכום, תדירות ובית עסק, ופוליסות מדוח הפנסיה נכנסות אוטומטית.",
          list: [
            "כיסוי, פרמיה ותאריך חידוש לכל פוליסה.",
            "התאמת תשלום חודשי, רבעוני או שנתי.",
            "מסמך משפחתי נשמר מקומית.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "Penny מציגה חפיפה, לא מבטלת פוליסה.",
          list: [
            "תשלום בלי פוליסה מסומן לבדיקה, לא נזרק.",
            "פוליסה שפגה נשארת עם תאריך החידוש שלה.",
            "שני כיסויים לאותו סיכון מוצגים זה לצד זה.",
            "אין ייעוץ ביטוח; הכיסוי לפי המסמך שהזנתם.",
          ],
        },
        {
          h: "דוגמה",
          p: 'פרמיה שנתית 3,600 ₪ מחויבת 900 ₪ כל רבעון. Penny מחלקת את הפרמיה ב-4 ומזהה את שלושת החיובים כאותה פוליסה. <a href="docs-insurance-and-family-document.html">לעומק: ביטוחים ומסמך משפחתי</a>.',
        },
      ],
      faq: [
        ["אפשר לייבא פוליסות מדוח סוכן?", "כן; סעיף insurance בדוח הופך לפוליסה עם פרמיה חודשית."],
        ["המסמך המשפחתי הוא צוואה?", "לא; הוא מאגר מידע, וצוואה היא מסמך משפטי נפרד."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "Each policy keeps type, insurer, premium, cover, excess, renewal and agent. A bank payment is matched to a policy by amount, frequency and merchant, and policies from the pension report are imported automatically.",
          list: [
            "Cover, premium and renewal date per policy.",
            "Matching a monthly, quarterly or yearly payment.",
            "The family document is stored locally.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "Penny shows overlap; it does not cancel a policy.",
          list: [
            "A payment with no policy is flagged for review, not dropped.",
            "An expired policy keeps its renewal date.",
            "Two covers for the same risk are shown side by side.",
            "There is no insurance advice; cover follows the document you entered.",
          ],
        },
        {
          h: "A worked example",
          p: 'A ₪3,600 yearly premium is charged ₪900 each quarter. Penny divides the premium by 4 and recognizes the three charges as the same policy. <a href="docs-insurance-and-family-document.html">Deeper: insurance and the family document</a>.',
        },
      ],
      faq: [
        [
          "Can policies be imported from an agent report?",
          "Yes; the insurance section becomes a policy with a monthly premium.",
        ],
        [
          "Is the family document a will?",
          "No; it is an information store, and a will is a separate legal document.",
        ],
      ],
    },
  },

  tools: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "המחשבונים מסודרים לפי שלב חיים ומקבלים נתונים ידניים או מנתוני משק הבית. לכל פרמטר רגולטורי יש שנת תוקף מפורשת, והתוצאה מוצגת כאומדן עם הסתייגות.",
          list: [
            "מס, פנסיה ופרישה, כרית ביטחון, החלטות גדולות ויומיום.",
            "כל כלי מסמן את השנה שאליה תקפים המספרים.",
            "אין הגשה או חישוב רשמי.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "הכלים הם מידע כללי, לא ייעוץ מס, פנסיה, משכנתה או השקעות.",
          list: [
            "כלי שמחייב נתון חסר מבקש השלמה ולא מנחש.",
            "שינוי שנה משנה את כל התוצאות.",
            "הכנסה שלא הוזנה לא נכללת, גם אם קיימת בתנועות.",
            "המחשבון אינו מגיש בקשה או דוח.",
          ],
        },
        {
          h: "דוגמה",
          p: 'שתי נקודות זיכוי נוספות מקטינות את המס השנתי לפי ערך הנקודה באותה שנה. המחשבון מציג את הסכום לפי שנת התוקף. <a href="docs-israeli-tools.html">לעומק: כלים ישראליים</a>.',
        },
      ],
      faq: [
        ["הכלים נותנים ייעוץ אישי?", "לא; הם מחשבונים עם מידע כללי והסתייגות."],
        ["למה המספרים לא מעודכנים?", "לכל כלי שנת תוקף; אם היא שונה, ייתכן שהפרמטרים טרם עודכנו."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "The calculators are ordered by life stage and take manual inputs or household data. Every regulatory parameter carries an explicit valid year, and the result is shown as an estimate with a disclaimer.",
          list: [
            "Tax, pension and retirement, safety net, big decisions and everyday.",
            "Each tool marks the year its figures are valid for.",
            "There is no filing or official calculation.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "The tools are general information, not tax, pension, mortgage or investment advice.",
          list: [
            "A tool that needs a missing input asks for it and does not guess.",
            "Changing the year changes all results.",
            "Income you did not enter is not included, even if it exists in transactions.",
            "The calculator does not submit an application or a return.",
          ],
        },
        {
          h: "A worked example",
          p: 'Two extra credit points reduce yearly tax at that year\'s point value. The calculator shows the amount at the valid year. <a href="docs-israeli-tools.html">Deeper: Israeli tools</a>.',
        },
      ],
      faq: [
        [
          "Do the tools give personal advice?",
          "No; they are calculators with general information and a disclaimer.",
        ],
        [
          "Why are the figures not current?",
          "Each tool has a valid year; if it differs, the parameters may not be updated yet.",
        ],
      ],
    },
  },

  household: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "משק בית הוא מכלול הנתונים המשותף. לכל פרופיל יש שם, תמונה, סידור בית והגדרות נגישות משלו, וכל תנועה נושאת בעלים. סביבת עבודה נפרדת היא מכלול נתונים אחר.",
          list: [
            "מי משתמש? טוען סידור ונגישות של הפרופיל.",
            "פיצול בין אנשים מציג יתרה לכל אדם.",
            "חלק עסקי נאסף לדוח נפרד.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "פרופיל אינו הרשאה ואינו מפריד נתונים.",
          list: [
            "כל פרופיל רואה את אותם חשבונות באותו משק בית.",
            "פרופיל שנמחק משאיר תנועות עם שם הבעלים ההיסטורי.",
            "חשבון יכול להיות מוחרג מהסכומים, אבל לא מוסתר מפרופיל.",
            "MCP אינו זמין כשקיימים חשבונות משתמש נפרדים.",
          ],
        },
        {
          h: "דוגמה",
          p: 'בני זוג חולקים חשבונות. כל אחד רואה את אותה יתרה, אבל בוחר סידור בית ונגישות משלו, וכל הוצאה מסומנת בבעלים שלה. <a href="docs-household-and-profiles.html">לעומק: משק בית ופרופילים</a>.',
        },
      ],
      faq: [
        ["אפשר להסתיר חשבון מפרופיל?", "לא באותו משק בית; אפשר להחריג אותו מהסכומים."],
        ["הגדרות נגישות משותפות?", "לא; הן נשמרות לכל פרופיל בנפרד."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "A household is the shared set of data. Each profile has its own name, picture, home layout and accessibility settings, and every transaction carries an owner. A separate workspace is a different set of data.",
          list: [
            "Who's using? loads the profile's layout and accessibility.",
            "Splitting between people shows a balance per person.",
            "The business share is collected into a separate report.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "A profile is not a permission and does not separate data.",
          list: [
            "Every profile sees the same accounts in the same household.",
            "A deleted profile leaves transactions with the historical owner name.",
            "An account can be excluded from totals, but not hidden from a profile.",
            "MCP is not available with separate user accounts.",
          ],
        },
        {
          h: "A worked example",
          p: 'A couple shares accounts. Each sees the same balance, but chooses a different home layout and accessibility, and every expense is marked with its owner. <a href="docs-household-and-profiles.html">Deeper: household and profiles</a>.',
        },
      ],
      faq: [
        [
          "Can I hide an account from a profile?",
          "Not in the same household; you can exclude it from totals.",
        ],
        ["Are accessibility settings shared?", "No; they are saved per profile."],
      ],
    },
  },

  anywhere: {
    he: {
      sections: [
        {
          h: "מתחת למכסה המנוע",
          p: "אותה אפליקציה רצה ב-Desktop, כשירות מקומי או ב-Docker, וכל אריזה משתמשת באותו API מקומי ובאותו מסד. הטלפון פותח את האתר ברשת הביתית, לא דרך האינטרנט.",
          list: [
            "מתקין דק ל-Windows, Linux ו-macOS עם עדכון עצמי; macOS דרך source/Docker עד חתימה/notarization ואימות של המתקין הדק.",
            "שירות עולה עם המחשב: LaunchAgent, systemd או Task Scheduler.",
            "Docker שומר את הנתונים ב-volume בשם penny-data.",
          ],
        },
        {
          h: "כללים ומקרי קצה",
          p: "הבחירה באריזה משנה איך הנתונים נשמרים ואיך מעדכנים, לא את הפיצ'רים.",
          list: [
            "המחשב כבוי = אין סנכרון אוטומטי ואין תחזית שמתעדכנת.",
            "פורט 41234 תפוס מונע עלייה.",
            "עדכון Docker לא מוחק את ה-volume; מחיקתו כן מוחקת נתונים.",
            "גישה מהאינטרנט היא remote access נפרד, עם מנעול.",
          ],
        },
        {
          h: "דוגמה",
          p: 'עוברים מ-Desktop ל-Docker: מעבירים את תיקיית הנתונים או משחזרים גיבוי מוצפן, ומריצים את השירות. הנתונים והמפתחות עוברים יחד. <a href="docs-runs-anywhere.html">לעומק: איפה Penny רצה</a>.',
        },
      ],
      faq: [
        ["Docker שומר נתונים אחרי עדכון?", "כן, ב-volume penny-data; מחיקת ה-volume מוחקת אותם."],
        ["אפשר להשתמש מהטלפון?", "כן, ברשת הביתית עם קוד גישה; לגישה מהאינטרנט יש remote access."],
      ],
    },
    en: {
      sections: [
        {
          h: "Under the hood",
          p: "The same app runs as Desktop, a local service or Docker, and every package uses the same local API and database. A phone opens the site on the home network, not over the internet.",
          list: [
            "Thin installer with self-update for Windows, Linux and macOS; on macOS use source/Docker while the thin installer is unsigned until the thin installer is signed/notarized.",
            "A service starts with the computer: LaunchAgent, systemd or Task Scheduler.",
            "Docker keeps data in a volume named penny-data.",
          ],
        },
        {
          h: "Rules and edge cases",
          p: "The package changes how data is stored and updated, not the features.",
          list: [
            "Computer off = no automatic sync and no forecast refresh.",
            "Port 41234 in use blocks startup.",
            "A Docker update keeps the volume; deleting it deletes the data.",
            "Internet access is separate remote access, with the lock on.",
          ],
        },
        {
          h: "A worked example",
          p: 'Moving from Desktop to Docker: copy the data folder or restore an encrypted backup, then run the service. The data and keys move together. <a href="docs-runs-anywhere.html">Deeper: where Penny runs</a>.',
        },
      ],
      faq: [
        [
          "Does Docker keep data after an update?",
          "Yes, in the penny-data volume; deleting the volume deletes it.",
        ],
        [
          "Can I use it from my phone?",
          "Yes, on the home network with an access code; for internet access there is remote access.",
        ],
      ],
    },
  },
};

export default depth;
