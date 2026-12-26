// Deep documentation, part 4: operations, privacy and troubleshooting.
export const PAGES = [
  {
    slug: "privacy-and-security",
    section: "operations",
    order: 28,
    level: "mid",
    related: ["remote-access", "backup-restore-export", "data-locations-and-formats"],
    features: ["privacy", "anywhere", "ai"],
    guides: ["install-step-by-step", "lock-the-app-and-use-your-phone"],
    he: {
      title: "פרטיות ואבטחה",
      desc: "הצפנת סיסמאות ומסד, קובץ מפתח 0600, האזנה ל-127.0.0.1, CSRF ו-CSP, מנעול ופסקי, מצב פרטיות ומודל איומים.",
      h1: "פרטיות ואבטחה: מה מוגן, ואיך.",
      lead: "Penny נבנתה סביב הנחה אחת: הנתונים נשארים במחשב. עמוד זה מפרט את ההגנות, מה כל אחת מגנה עליו, ומה נשאר באחריותכם.",
      sections: [
        {
          h: "סודות במנוחה",
          p: "סיסמאות בנק, מפתח AI ואסימון טלגרם מוצפנים ב-AES-256-GCM עם מפתח אקראי של 32 בייט. קובץ המפתח חייב להיות בהרשאות 0600; אחרת השרת מסרב לעלות. מסד הנתונים עצמו מוצפן, עם מפתח נפרד.",
          table: {
            caption: "מה מוגן ואיך",
            head: ["פריט", "הגנה"],
            rows: [
              ["סיסמאות בנק ומפתחות", "AES-256-GCM, קובץ מפתח 0600"],
              ["מסד הנתונים", "הצפנת מסד עם .db-key"],
              ["גיבוי", "AES-256-GCM עם סיסמה (scrypt)"],
              ["רשת", "האזנה ל-127.0.0.1 בלבד"],
            ],
          },
        },
        {
          h: "רשת ו-CSRF",
          p: "האפליקציה מאזינה רק לכתובת המקומית. כל בקשת POST/PUT/PATCH/DELETE חייבת Origin או Referer תואם; Origin: null נדחה. ה-CSP מגביל לטעינה עצמית, X-Frame-Options הוא DENY, ו-Permissions-Policy מצומצם.",
        },
        {
          h: "מנעול אפליקציה",
          p: "מנעול אופציונלי עם סיסמה של 8 תווים ומעלה, קוד PIN, או passkey. Passkey דורש הקשר מאובטח ותומך ב-PRF, ולכן אינו מוצע על 127.0.0.1 או HTTP פשוט. יש קוד שחזור; איבוד הסיסמה ללא קוד שחזור מחייב שחזור מגיבוי.",
          callout: {
            kind: "warn",
            text: "המנעול אינו מחליף הצפנת דיסק. אם המחשב אבד, הצפנת כונן (BitLocker, FileVault, LUKS) היא קו ההגנה האחרון.",
          },
        },
        {
          h: "מצב פרטיות",
          p: "מצב פרטיות (Ctrl/⌘+Shift+P) מסתיר סכומים על המסך, לשימוש ליד אחרים. הוא אינו משנה את הנתונים ואינו מונע גישה; הוא רק מסתיר את התצוגה.",
        },
        {
          h: "מודל איומים",
          p: "ההגנות מניחות שהמחשב שלכם. הן אינן מגינות מפני תוכנה זדונית עם הרשאות משתמש, גישה פיזית לכונן לא מוצפן, או מי שקרא את תיקיית הנתונים. שרת MCP מקומי, למשל, יכול לקרוא כי הוא כבר נגיש למשתמש.",
          list: [
            "תוכנה זדונית עם הרשאות משתמש יכולה לקרוא את המסד.",
            "הצפנת דיסק מגנה על מחשב שנגנב או כונן שנותק.",
            "גישה מרחוק מוסיפה שכבת אימות, לא מחליפה את המנעול.",
            "גיבוי מוצפן מגן על קובץ שנשלח החוצה.",
          ],
        },
        {
          h: "מקרי קצה",
          p: "קובץ מפתח בהרשאות שגויות מונע עלייה ולא ממשיך בשקט. שינוי סיסמת מנעול שומר על מפתח הנתונים. כיבוי מנעול משמיד את עטיפת המפתח, לא את הנתונים. מחיקת אסימון MCP יוצרת אסימון חדש.",
        },
      ],
      faq: [
        [
          "Penny שולחת נתונים לשרת שלה?",
          "אין שרת שאוסף את הנתונים הפיננסיים. יש קריאות יזומות לבנק, לספק AI או לטלגרם, ורק אם הפעלתם אותן. בנוסף יש ספירת שימוש אנונימית-למחצה: פעימה יומית עם חמישה שדות, אחרי הודעה חד-פעמית, שאפשר לכבות.",
        ],
        [
          "המנעול מצפין את המסד?",
          "המסד מוצפן בנפרד. המנעול עוטף את מפתח הנתונים; הצפנת דיסק נדרשת להגנה פיזית.",
        ],
        ["מה קורה אם שוכחים סיסמה?", "קוד השחזור או גיבוי. אין דרך לעקוף את המנעול."],
        ["מצב פרטיות מסתיר נתונים?", "הוא מסתיר סכומים בתצוגה בלבד; הנתונים נשארים."],
      ],
      sources: [
        ["סקירת אבטחה", "docs/security.md"],
        ["מדיניות אבטחה", "SECURITY.md"],
        ["התקנה", "docs/install.md"],
      ],
    },
    en: {
      title: "Privacy and security",
      desc: "Password and database encryption, the 0600 key file, listening on 127.0.0.1, CSRF and CSP, the app lock and passkeys, privacy mode and the threat model.",
      h1: "Privacy and security: what is protected, and how.",
      lead: "Penny is built on one assumption: the data stays on the computer. This page lists the defenses, what each protects, and what remains your responsibility.",
      sections: [
        {
          h: "Secrets at rest",
          p: "Bank passwords, the AI key and the Telegram token are encrypted with AES-256-GCM under a random 32-byte key. The key file must be mode 0600; otherwise the server refuses to start. The database itself is encrypted, with a separate key.",
          table: {
            caption: "What is protected and how",
            head: ["Item", "Protection"],
            rows: [
              ["Bank passwords and keys", "AES-256-GCM, a 0600 key file"],
              ["Database", "Database encryption with .db-key"],
              ["Backup", "AES-256-GCM with a password (scrypt)"],
              ["Network", "Listens on 127.0.0.1 only"],
            ],
          },
        },
        {
          h: "Network and CSRF",
          p: "The app listens only on the local address. Every POST/PUT/PATCH/DELETE needs a matching Origin or Referer; Origin: null is rejected. The CSP allows self only, X-Frame-Options is DENY, and Permissions-Policy is locked down.",
        },
        {
          h: "App lock",
          p: "An optional lock with a passphrase of 8 characters or more, a PIN, or a passkey. A passkey needs a secure context and PRF support, so it is not offered on 127.0.0.1 or plain HTTP. There is a recovery code; losing the passphrase with no recovery code requires restoring from a backup.",
          callout: {
            kind: "warn",
            text: "The lock does not replace disk encryption. If the computer is lost, full-disk encryption (BitLocker, FileVault, LUKS) is the last line of defense.",
          },
        },
        {
          h: "Privacy mode",
          p: "Privacy mode (Ctrl/⌘+Shift+P) hides amounts on screen, for use near other people. It does not change data or block access; it only hides the display.",
        },
        {
          h: "Threat model",
          p: "The defenses assume your computer. They do not protect against malware running as your user, physical access to an unencrypted disk, or anyone who can read the data folder. A local MCP server can read because it is already reachable by the user.",
          list: [
            "Malware with your user permissions can read the database.",
            "Disk encryption protects a stolen computer or a removed disk.",
            "Remote access adds an authentication layer; it does not replace the lock.",
            "An encrypted backup protects a file sent elsewhere.",
          ],
        },
        {
          h: "Edge cases",
          p: "A key file with wrong permissions stops startup rather than continuing quietly. Changing the lock passphrase keeps the data key. Turning the lock off shreds the key wrap, not the data. Deleting the MCP token creates a new one.",
        },
      ],
      faq: [
        [
          "Does Penny send data to its server?",
          "There is no server that collects your financial data. There are calls you initiate to a bank, an AI provider or Telegram, and only if you turn them on. There is also a pseudonymous usage count: one daily heartbeat with five fields, after a one-time notice, and it can be turned off.",
        ],
        [
          "Does the lock encrypt the database?",
          "The database is encrypted separately. The lock wraps the data key; physical protection needs disk encryption.",
        ],
        [
          "What if I forget the passphrase?",
          "The recovery code or a backup. There is no way around the lock.",
        ],
        ["Does privacy mode hide data?", "It hides amounts on screen only; the data remains."],
      ],
      sources: [
        ["Security review", "docs/security.md"],
        ["Security policy", "SECURITY.md"],
        ["Install", "docs/install.md"],
      ],
    },
  },
  {
    slug: "remote-access",
    section: "operations",
    order: 29,
    level: "adv",
    related: ["privacy-and-security", "runs-anywhere", "settings"],
    features: ["anywhere", "privacy", "telegram"],
    guides: ["remote-access-and-self-host", "lock-the-app-and-use-your-phone"],
    he: {
      title: "גישה מרחוק",
      desc: "Tailscale Serve, מנהרה עם Cloudflare Access, מנהרה מהירה לפיתוח, אימות, מנעול וחזרה לאחור.",
      h1: "גישה מרחוק: לפתוח רק כשצריך.",
      lead: "גישה מרחוק כבויה כברירת מחדל, ואינה ניתנת להפעלה כשהמנעול כבוי. יש שתי דרכים נתמכות, ושתיהן מוסיפות אימות מעל המנעול.",
      sections: [
        {
          h: "Tailscale Serve",
          p: "לשרת ביתי דלוק תמיד. Tailscale Serve מאזין ב-HTTPS בתוך ה-tailnet ומעביר ל-127.0.0.1:41234. Penny דורשת את שני הכותרות ש-Serve מזריק: Tailscale-User-Login ו-Tailscale-Headers-Info, ובודקת שהמשתמש ברשימת המורשים.",
          list: [
            "מתקינים Tailscale ומריצים tailscale up.",
            "מריצים tailscale serve --bg 41234.",
            "מגדירים את hostname ואת המשתמשים המורשים.",
            "מוודאים שהמנעול פועל.",
          ],
        },
        {
          h: "Cloudflare Access",
          p: "למשק בית עם דומיין. יוצרים מנהרה בשם, מנתבים hostname לפורט המקומי, ויוצרים אפליקציית Access עם מדיניות allow. Penny מאמתת את JWT של Access, וממשיכה לדרוש את מנעול האפליקציה.",
          callout: {
            kind: "warn",
            text: "אין wildcard. hostname מרוחק מתווסף ל-host guard רק אחרי הגדרה, ובקשת זהות שנכשלת נדחית לפני כל route. Funnel, port forwarding ו-0.0.0.0 נדחים.",
          },
        },
        {
          h: "מנהרה מהירה",
          p: "מנהרה מהירה נותנת hostname ציבורי אקראי בלי ספק זהות. היא מיועדת לפיתוח בלבד, מחייבת מנעול ואישור מפורש, ואסור להשאיר אותה פועלת.",
        },
        {
          h: "חזרה לאחור",
          p: "מאבדים גישה? מפסיקים את המנהרה ב-Cloudflare או מריצים tailscale serve reset. מוחקים data/remote-access.json במחשב. שכחתם סיסמה? קוד שחזור או גיבוי; הגישה מרחוק אינה עוקפת את המנעול.",
        },
        {
          h: "מקרי קצה",
          p: "אסימון מנהרה ומפתח Tailscale הם סודות; אין לשמור אותם ב-repo או לשלוח ב-issue. כותרות Tailscale נמחקות לכל host שאינו ה-host המוגדר. סשן Access גנוב עדיין צריך את סשן המנעול. Cloudflare רואה מטא-דאטה ותוכן בתעבורה, לא את המסד.",
        },
      ],
      faq: [
        ["גישה מרחוק פועלת כברירת מחדל?", "לא. היא כבויה, ולא ניתן להפעיל אותה בלי מנעול."],
        ["אפשר להשתמש ב-Tailscale Funnel?", "לא. רק Serve; Funnel נדחה."],
        [
          "מה קורה אם מאבדים גישה?",
          "מפסיקים את המנהרה או מריצים tailscale serve reset, ומוחקים את קובץ ההגדרה.",
        ],
        [
          "Cloudflare רואה את הנתונים?",
          "הוא מסיים TLS בתעבורה ורואה מטא-דאטה ותוכן בבקשה, לא את המסד או המפתח.",
        ],
      ],
      sources: [
        ["גישה מרחוק", "docs/remote-access.md"],
        ["שרת ביתי", "docs/self-host-remote.md"],
        ["אבטחה", "docs/security.md"],
      ],
    },
    en: {
      title: "Remote access",
      desc: "Tailscale Serve, a tunnel with Cloudflare Access, a quick tunnel for development, identity, the lock and rollback.",
      h1: "Remote access: open it only when needed.",
      lead: "Remote access is off by default and cannot be enabled while the app lock is off. There are two supported paths, and both add authentication on top of the lock.",
      sections: [
        {
          h: "Tailscale Serve",
          p: "For an always-on home server. Tailscale Serve listens over HTTPS inside the tailnet and proxies to 127.0.0.1:41234. Penny requires both headers Serve injects: Tailscale-User-Login and Tailscale-Headers-Info, and checks that the user is on the allowlist.",
          list: [
            "Install Tailscale and run tailscale up.",
            "Run tailscale serve --bg 41234.",
            "Set the hostname and the allowed users.",
            "Confirm the app lock is on.",
          ],
        },
        {
          h: "Cloudflare Access",
          p: "For a household with a domain. Create a named tunnel, route a hostname to the local port, and create an Access application with an allow policy. Penny verifies the Access JWT and still requires the app lock.",
          callout: {
            kind: "warn",
            text: "No wildcards. A remote hostname is added to the host guard only after configuration, and a failed identity check is refused before any route. Funnel, port forwarding and 0.0.0.0 are refused.",
          },
        },
        {
          h: "Quick tunnel",
          p: "A quick tunnel gives a random public hostname with no identity provider. It is for development only, requires the lock and explicit acknowledgement, and must not be left running.",
        },
        {
          h: "Rollback",
          p: "Lost access? Disable the tunnel at Cloudflare or run tailscale serve reset. Delete data/remote-access.json on the machine. Forgot the passphrase? The recovery code or a backup; remote access does not bypass the lock.",
        },
        {
          h: "Edge cases",
          p: "The tunnel token and Tailscale key are secrets; never store them in the repo or paste them into an issue. Tailscale headers are deleted on any host other than the configured one. A stolen Access session still needs the lock session. Cloudflare sees metadata and request content in transit, not the database.",
        },
      ],
      faq: [
        [
          "Is remote access on by default?",
          "No. It is off, and cannot be enabled without the lock.",
        ],
        ["Can I use Tailscale Funnel?", "No. Serve only; Funnel is refused."],
        [
          "What if I lose access?",
          "Disable the tunnel or run tailscale serve reset, and delete the config file.",
        ],
        [
          "Does Cloudflare see the data?",
          "It terminates TLS in transit and sees metadata and request content, not the database or key.",
        ],
      ],
      sources: [
        ["Remote access", "docs/remote-access.md"],
        ["Self-hosting", "docs/self-host-remote.md"],
        ["Security", "docs/security.md"],
      ],
    },
  },
  {
    slug: "backup-restore-export",
    section: "operations",
    order: 30,
    level: "start",
    related: ["data-locations-and-formats", "privacy-and-security", "runs-anywhere"],
    features: ["privacy", "anywhere", "import"],
    guides: ["backup-and-move-computers", "install-step-by-step"],
    he: {
      title: "גיבוי, שחזור וייצוא",
      desc: "גיבוי אוטומטי לפני מיגרציה, גיבוי מוצפן, שחזור, ייצוא CSV/OFX, מחיקה ומעבר מחשב.",
      h1: "גיבוי, שחזור וייצוא: שהנתונים ישרדו.",
      lead: "גיבוי אינו קובץ CSV. Penny יוצרת גיבויים אוטומטיים לפני שינוי מסד, ומאפשרת גיבוי מוצפן אחד שמכיל את המסד ואת מפתח ההצפנה. שחזור בודק לפני שהוא נוגע במשהו.",
      sections: [
        {
          h: "גיבוי אוטומטי",
          p: "לפני כל מיגרציה או שחזור Penny שומרת עותק של המסד בתיקיית הנתונים. תיקיית backups שומרת את הגיבויים האחרונים. אלה גיבויים מקומיים; הם לא מגנים מפני אובדן המחשב.",
        },
        {
          h: "גיבוי מוצפן",
          p: "גיבוי ידני (הגדרות ← נתונים ← גיבוי ושחזור, או npm run backup) יוצר קובץ .pennybak מוצפן ב-AES-256-GCM עם סיסמה שיצרתם (scrypt). הקובץ מכיל את המסד ואת מפתח ההצפנה, ולכן סיסמה חזקה היא קריטית.",
          callout: {
            kind: "warn",
            text: "בלי הסיסמה אין דרך לשחזר את הגיבוי. שמרו אותה בנפרד מהגיבוי, למשל במנהל סיסמאות.",
          },
        },
        {
          h: "שחזור",
          p: "שחזור בודק את הסיסמה ואת תוכן הקובץ לפני שהוא נוגע במסד, שומר עותק של המסד הנוכחי ב-backups, ומבקש אישור מפורש. אפשר לשחזר מגיבוי מוצפן או מהעתק של תיקיית הנתונים.",
        },
        {
          h: "ייצוא",
          p: "כל התנועות מיוצאות ל-CSV או ל-OFX, ויש ייצוא נתונים מלא. הייצוא אינו מוצפן; אם הוא יוצא מהמחשב, יש להגן עליו או להעדיף את הגיבוי המוצפן.",
          table: {
            caption: "מה לבחור",
            head: ["צריך", "הכלי"],
            rows: [
              ["מעבר מחשב", "גיבוי מוצפן או העתקת data/"],
              ["דוח לאקסל", "ייצוא CSV/OFX"],
              ["שחזור אחרי טעות", "גיבוי אוטומטי ב-backups"],
              ["מחיקה מלאה", "מחיקת כל הנתונים"],
            ],
          },
        },
        {
          h: "מחיקה ומעבר מחשב",
          p: "מחיקת כל הנתונים דורשת הקלדת ״מחיקה״ ואישור, ואם יש מנעול גם את הסיסמה. מעבר מחשב: מעתיקים את תיקיית הנתונים או משחזרים מגיבוי, ומריצים שוב את התקנת השירות אם צריך.",
        },
        {
          h: "מקרי קצה",
          p: "גיבוי שנוצר לפני מיגרציה לא יכיל נתונים חדשים אחריה. שחזור של גיבוי ישן מחליף את המסד הנוכחי; העותק נשמר ב-backups. קובץ CSV שנשלח במייל אינו מוגן, גם אם המקור היה מוצפן.",
        },
      ],
      faq: [
        ["איפה הגיבויים?", "בתיקיית backups שבתיקיית הנתונים; הגיבוי הידני הוא קובץ .pennybak."],
        ["אפשר לשחזר בלי סיסמה?", "לא. הסיסמה נדרשת לפתיחת הגיבוי המוצפן."],
        ["CSV מספיק לגיבוי?", "לא. CSV אינו כולל את כל המסד, המפתח וההגדרות."],
        [
          "איך עוברים מחשב?",
          "מעתיקים את תיקיית הנתונים או משחזרים מגיבוי, ומתקינים את השירות מחדש.",
        ],
      ],
      sources: [
        ["התקנה ונתונים", "docs/install.md"],
        ["אבטחה", "docs/security.md"],
        ["תכונות המוצר", "docs/features.md"],
      ],
    },
    en: {
      title: "Backup, restore and export",
      desc: "Automatic backup before a migration, encrypted backup, restore, CSV/OFX export, deletion and moving computers.",
      h1: "Backup, restore and export: make the data survive.",
      lead: "A backup is not a CSV file. Penny makes automatic backups before a database change and offers one encrypted backup containing the database and the encryption key. A restore checks before touching anything.",
      sections: [
        {
          h: "Automatic backup",
          p: "Before every migration or restore, Penny saves a copy of the database in the data folder. The backups folder keeps the most recent ones. These are local backups; they do not protect against losing the computer.",
        },
        {
          h: "Encrypted backup",
          p: "A manual backup (Settings → Data → Backup and restore, or npm run backup) creates a .pennybak file encrypted with AES-256-GCM under a password you choose (scrypt). The file holds the database and the encryption key, so a strong password is critical.",
          callout: {
            kind: "warn",
            text: "Without the password there is no way to restore the backup. Keep it separate from the backup, for example in a password manager.",
          },
        },
        {
          h: "Restore",
          p: "A restore checks the password and the file's contents before touching the database, keeps a copy of the current database in backups, and asks for explicit confirmation. You can restore from an encrypted backup or from a copy of the data folder.",
        },
        {
          h: "Export",
          p: "All transactions export to CSV or OFX, and there is a full data export. The export is not encrypted; if it leaves the computer, protect it or prefer the encrypted backup.",
          table: {
            caption: "What to choose",
            head: ["You need", "The tool"],
            rows: [
              ["To move computers", "An encrypted backup or a copy of data/"],
              ["A report for Excel", "CSV/OFX export"],
              ["To undo a mistake", "An automatic backup in backups"],
              ["A full wipe", "Delete all data"],
            ],
          },
        },
        {
          h: "Deletion and moving computers",
          p: "Deleting all data requires typing 'delete' and confirming, plus the passphrase if a lock is on. To move computers, copy the data folder or restore a backup, and run the service install again if needed.",
        },
        {
          h: "Edge cases",
          p: "A backup made before a migration does not include data added after it. Restoring an old backup replaces the current database; the copy is kept in backups. A CSV emailed to someone is unprotected, even if the source was encrypted.",
        },
      ],
      faq: [
        [
          "Where are the backups?",
          "In the backups folder inside the data folder; a manual backup is a .pennybak file.",
        ],
        [
          "Can I restore without a password?",
          "No. The password is required to open the encrypted backup.",
        ],
        [
          "Is CSV enough for a backup?",
          "No. CSV does not include the whole database, the key or the settings.",
        ],
        [
          "How do I move computers?",
          "Copy the data folder or restore a backup, then install the service again.",
        ],
      ],
      sources: [
        ["Install and data", "docs/install.md"],
        ["Security", "docs/security.md"],
        ["Product features", "docs/features.md"],
      ],
    },
  },
  {
    slug: "runs-anywhere",
    section: "operations",
    order: 31,
    level: "start",
    related: ["troubleshooting", "backup-restore-export", "remote-access"],
    features: ["anywhere", "privacy", "banks"],
    guides: ["install-step-by-step", "remote-access-and-self-host"],
    he: {
      title: "איפה Penny רצה",
      desc: "מתקין דק ל-Windows, Linux ו-macOS עם עדכון עצמי, macOS דרך source או Docker עד חתימה/notarization ואימות של המתקין הדק, שירות הפעלה אוטומטית, Docker, וטלפון ברשת הביתית כ-PWA.",
      h1: "איפה Penny רצה: Desktop, שירות, Docker וטלפון.",
      lead: "אותה אפליקציה רצה במספר אריזות. הבחירה תלויה במערכת ההפעלה, בשאלה אם המחשב דלוק תמיד, ובמידת הבידוד שאתם רוצים.",
      sections: [
        {
          h: "אפליקציית Desktop",
          p: "ב-Windows מתקינים את קובץ ההתקנה ופותחים את האפליקציה; יש עדכון עצמי והנתונים נשמרים בתיקיית האפליקציה. ב-macOS עובדים דרך source או Docker עד שהמתקין הדק יחתם, יאושר ויעבור בדיקת חומרה אמיתית; הוא אינו חתום ואינו מאומת.",
        },
        {
          h: "שירות מקומי",
          p: "למחשב ביתי דלוק תמיד. npm run setup בונה את האפליקציה, מתקין שירות (LaunchAgent ב-macOS, systemd ב-Linux, Task Scheduler ב-Windows) ופותח את האפליקציה. ב-Windows נוסף גם הרשומה penny.localhost, ורק היא דורשת הרשאת מנהל.",
          table: {
            caption: "פקודות שירות",
            head: ["פקודה", "פעולה"],
            rows: [
              ["npm run service:start", "הפעלה"],
              ["npm run service:stop", "עצירה"],
              ["npm run service:status", "מצב"],
              ["npm run service:logs", "לוגים"],
            ],
          },
        },
        {
          h: "Docker",
          p: "Windows, Mac ו-Linux. סקריפט ההתקנה בודק ש-Docker רץ, מוריד את הגרסה האחרונה ל-~/Penny ומפעיל אותה על 127.0.0.1:41234. המסד והמפתח ב-volume בשם penny-data ושורדים עדכונים. קבצים לייבוא נכנסים ל-imports/.",
          callout: {
            kind: "note",
            text: "ב-Docker אפשר להגביל יציאה מהרשת עם egress allowlist אופציונלי; הוא כבוי כברירת מחדל.",
          },
        },
        {
          h: "טלפון ברשת הביתית",
          p: "אפשר לפתוח את Penny מהטלפון באותה רשת Wi-Fi, עם קוד גישה, ולהתקין כ-PWA. זו גישה מקומית ברשת הביתית, לא גישה מרחוק מהאינטרנט. היא כבויה עד שמפעילים אותה.",
        },
        {
          h: "מקרי קצה",
          p: "המחשב כבוי = אין סנכרון אוטומטי. שירות שלא הותקן לא עולה עם המחשב. פורט 41234 תפוס מונע עלייה. עדכון Docker לא מוחק את ה-volume, אבל מחיקת ה-volume כן מוחקת את הנתונים.",
        },
      ],
      faq: [
        [
          "מה מומלץ לרוב המשתמשים?",
          "מתקין דק ל-Windows, Linux ו-macOS; ב-macOS source או Docker עד חתימה/notarization ואימות של המתקין הדק.",
        ],
        ["Docker שומר נתונים אחרי עדכון?", "כן, ב-volume penny-data. מחיקת ה-volume מוחקת אותם."],
        ["אפשר להשתמש מהטלפון?", "כן, ברשת הביתית עם קוד גישה. לגישה מהאינטרנט יש remote access."],
        ["צריך Node.js להתקנה הרגילה?", "לא. רק להתקנה מהמקור או לשירות."],
      ],
      sources: [
        ["התקנה", "docs/install.md"],
        ["גישה מרחוק", "docs/remote-access.md"],
        ["Docker", "docker-compose.yml"],
      ],
    },
    en: {
      title: "Where Penny runs",
      desc: "Thin installer with self-update for Windows, Linux and macOS; on macOS use source or Docker while the thin installer is unsigned until the thin installer is signed/notarized, an auto-start service, Docker, and a phone on the home network as a PWA.",
      h1: "Where Penny runs: Desktop, service, Docker and phone.",
      lead: "The same app runs in several packages. The choice depends on the operating system, whether the computer is always on, and how much isolation you want.",
      sections: [
        {
          h: "Desktop app",
          p: "Download the thin installer for Windows, Linux or macOS, run it and open the app; it self-updates and the data stays in the app's folder. On macOS, use source or Docker until the thin installer is signed/notarized and passes a real-Mac smoke; it is unsigned and unverified.",
        },
        {
          h: "Local service",
          p: "For an always-on home computer. npm run setup builds the app, installs a service (LaunchAgent on macOS, systemd on Linux, Task Scheduler on Windows) and opens the app. On Windows it also adds the penny.localhost entry, the only step that needs Administrator.",
          table: {
            caption: "Service commands",
            head: ["Command", "Action"],
            rows: [
              ["npm run service:start", "Start"],
              ["npm run service:stop", "Stop"],
              ["npm run service:status", "Status"],
              ["npm run service:logs", "Logs"],
            ],
          },
        },
        {
          h: "Docker",
          p: "Windows, Mac and Linux. The installer checks that Docker is running, downloads the latest release to ~/Penny and runs it on 127.0.0.1:41234. The database and key live in a volume named penny-data and survive updates. Files for import go into imports/.",
          callout: {
            kind: "note",
            text: "In Docker you can restrict egress with an optional allowlist; it is off by default.",
          },
        },
        {
          h: "Phone on the home network",
          p: "You can open Penny from a phone on the same Wi-Fi with an access code, and install it as a PWA. This is local access on the home network, not remote access from the internet. It is off until enabled.",
        },
        {
          h: "Edge cases",
          p: "Computer off = no automatic sync. A service that was not installed does not start with the computer. Port 41234 in use blocks startup. A Docker update keeps the volume, but deleting the volume deletes the data.",
        },
      ],
      faq: [
        [
          "What is best for most people?",
          "The Windows desktop installer; on macOS use source or Docker until the thin installer is signed/notarized.",
        ],
        [
          "Does Docker keep data after an update?",
          "Yes, in the penny-data volume. Deleting the volume deletes it.",
        ],
        [
          "Can I use it from my phone?",
          "Yes, on the home network with an access code. For internet access there is remote access.",
        ],
        [
          "Do I need Node.js for the normal install?",
          "No. Only for a source install or the service.",
        ],
      ],
      sources: [
        ["Install", "docs/install.md"],
        ["Remote access", "docs/remote-access.md"],
        ["Docker", "docker-compose.yml"],
      ],
    },
  },
  {
    slug: "settings",
    section: "operations",
    order: 32,
    level: "start",
    related: ["privacy-and-security", "household-and-profiles", "troubleshooting"],
    features: ["privacy", "household", "ai"],
    guides: ["install-step-by-step", "choose-an-ai-provider"],
    he: {
      title: "הגדרות",
      desc: "מפת ההגדרות והשפעתן: חשבונות וייבוא, תקציב, AI, פרטיות, נתונים, מראה ונגישות.",
      h1: "הגדרות: מה כל מתג משנה.",
      lead: "ההגדרות מחולקות לפי נושא. כל שינוי נשמר מקומית ומשפיע על המשק או על הפרופיל, בהתאם לסוג ההגדרה.",
      sections: [
        {
          h: "חשבונות וייבוא",
          p: "כאן מחברים בנק או כרטיס, מייבאים קובץ, מגדירים תיקיית ייבוא ומנהלים חשבונות. גם ייבוא דוח פנסיה נמצא כאן. שינוי כאן משפיע על כל המשק.",
        },
        {
          h: "תקציב ותכנון",
          p: "תקופת התקציב, יום ההתחלה, יעדים, חיובים חוזרים והוצאות מתוכננות. שינוי תקופה משנה את הקצב ואת הדוחות, ולכן כדאי לשנות אותו פעם אחת בכוונה.",
        },
        {
          h: "AI",
          p: "בחירת ספק, מפתח API, מודל ומה נשלח. בלי ספק, סיווג וחילוץ עובדים בכללים ובמילון בלבד. כיבוי הספק אינו מוחק תנועות או קטגוריות.",
          table: {
            caption: "הגדרות נפוצות והשפעתן",
            head: ["הגדרה", "משפיעה על"],
            rows: [
              ["ספק AI", "סיווג שנותר וחילוץ מטקסט"],
              ["התאמת הטבות", "הצגת התאמות אישיות"],
              ["מצב פרטיות", "הצגת סכומים"],
              ["גודל טקסט", "התצוגה בפרופיל"],
            ],
          },
        },
        {
          h: "פרטיות ונתונים",
          p: "מנעול, מצב פרטיות, גישה מרחוק, גיבוי ושחזור, ייצוא ומחיקה. הגדרות אלה הן הרגישות ביותר; שינוי בהן דורש אישור או סיסמה.",
          callout: {
            kind: "warn",
            text: "מחיקת כל הנתונים ומחיקת חשבון אינן ניתנות לביטול. גיבוי מוצפן לפני פעולה כזאת הוא הגנה זולה.",
          },
        },
        {
          h: "מראה ונגישות",
          p: "ערכת נושא, גודל טקסט, ניגודיות, עצירת אנימציות ופונט קריא. הגדרות נגישות נשמרות לכל פרופיל, והן אינן משנות נתונים.",
        },
        {
          h: "מקרי קצה",
          p: "הגדרה שמסומנת כלא זמינה תלויה במנעול או בסביבת עבודה. שינוי שם סביבת עבודה אינו מעביר נתונים. הגדרה גלובלית משפיעה על כל הפרופילים; הגדרה אישית רק על הפרופיל הנוכחי.",
        },
      ],
      faq: [
        ["איפה מגדירים ספק AI?", "בהגדרות ← AI. בלי ספק, העבודה ממשיכה בכללים ובמילון."],
        ["הגדרות נגישות משותפות?", "לא. הן נשמרות לכל פרופיל."],
        ["שינוי תקופת תקציב משנה היסטוריה?", "הוא משנה את החישוב וההשוואה, לא את התנועות."],
        ["מחיקת נתונים הפיכה?", "לא. יש ליצור גיבוי מוצפן לפני."],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["אבטחה", "docs/security.md"],
        ["התקנה", "docs/install.md"],
      ],
    },
    en: {
      title: "Settings",
      desc: "A map of the settings and what they affect: accounts and import, budget, AI, privacy, data, appearance and accessibility.",
      h1: "Settings: what each switch changes.",
      lead: "Settings are grouped by topic. Every change is saved locally and affects the household or the profile, depending on the kind of setting.",
      sections: [
        {
          h: "Accounts and import",
          p: "Connect a bank or card, import a file, set the import folder and manage accounts here. Pension report import is here too. A change affects the whole household.",
        },
        {
          h: "Budget and planning",
          p: "The budget period, start day, goals, recurring charges and planned expenses. Changing the period changes the pace and reports, so change it once and on purpose.",
        },
        {
          h: "AI",
          p: "Provider, API key, model and what is sent. With no provider, categorization and extraction work with rules and the dictionary only. Turning the provider off does not delete transactions or categories.",
          table: {
            caption: "Common settings and their effect",
            head: ["Setting", "Affects"],
            rows: [
              ["AI provider", "The remaining categorization and text extraction"],
              ["Benefits matching", "Whether personalized matches appear"],
              ["Privacy mode", "Whether amounts are shown"],
              ["Text size", "The profile's display"],
            ],
          },
        },
        {
          h: "Privacy and data",
          p: "Lock, privacy mode, remote access, backup and restore, export and deletion. These are the most sensitive settings; a change needs confirmation or a password.",
          callout: {
            kind: "warn",
            text: "Deleting all data and deleting an account cannot be undone. An encrypted backup before such an action is cheap insurance.",
          },
        },
        {
          h: "Appearance and accessibility",
          p: "Theme, text size, contrast, stopping animations and a readable font. Accessibility settings are saved per profile and do not change data.",
        },
        {
          h: "Edge cases",
          p: "A setting marked unavailable depends on the lock or the workspace. Renaming a workspace does not move data. A global setting affects every profile; a personal one only the current profile.",
        },
      ],
      faq: [
        [
          "Where do I set the AI provider?",
          "Settings → AI. With no provider, work continues with rules and the dictionary.",
        ],
        ["Are accessibility settings shared?", "No. They are saved per profile."],
        [
          "Does changing the budget period change history?",
          "It changes the calculation and comparison, not the transactions.",
        ],
        ["Is deleting data reversible?", "No. Make an encrypted backup first."],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Security", "docs/security.md"],
        ["Install", "docs/install.md"],
      ],
    },
  },
  {
    slug: "accessibility",
    section: "operations",
    order: 33,
    level: "start",
    related: ["settings", "runs-anywhere", "privacy-and-security"],
    features: ["privacy", "household", "anywhere"],
    guides: ["lock-the-app-and-use-your-phone", "install-step-by-step"],
    he: {
      title: "נגישות",
      desc: "תפריט נגישות (Alt+A), גודל טקסט, ניגודיות, עצירת אנימציות, פונט קריא, הדגשת קישורים, IS 5568 ו-WCAG 2.2 AA.",
      h1: "נגישות: להתאים את המסך למי שקורא.",
      lead: "תפריט הנגישות זמין בכל מסך ונשמר לכל פרופיל. הוא משנה את התצוגה, לא את הנתונים, ומלווה בהצהרת נגישות לפי IS 5568 ו-WCAG 2.2 AA.",
      sections: [
        {
          h: "תפריט הנגישות",
          p: "Alt+A פותח את התפריט. אפשר להגדיל טקסט, להגביר ניגודיות, לעצור אנימציות, לבחור פונט קריא ולהדגיש קישורים. השינויים חלים מיד ונשמרים בפרופיל.",
          list: [
            "גודל טקסט מוגדל.",
            "ניגודיות גבוהה.",
            "עצירת אנימציות ומעברים.",
            "פונט קריא והדגשת קישורים.",
          ],
        },
        {
          h: "מקלדת וקישור דילוג",
          p: "אפשר לנווט במקלדת, והעמוד כולל קישור דילוג לתוכן. חיפוש, תפריטים וטבלאות נגישים גם בלי עכבר. מיקוד נראה בבירור.",
        },
        {
          h: "טבלאות ו-RTL",
          p: "טבלאות משתמשות ב-caption וב-th scope, וגוללות אופקית כשהן רחבות. הממשק תומך מלא ב-RTL בעברית וב-LTR באנגלית, כולל מספרים ותאריכים.",
          callout: {
            kind: "note",
            text: 'הצהרת הנגישות כוללת את רמת התאימות. אם נתקלתם בבעיה, אפשר לדווח ב-<a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>.',
          },
        },
        {
          h: "מצב פרטיות",
          p: "מצב פרטיות מסתיר סכומים ומסייע לפרטיות מול אחרים, אבל אינו תחליף להגנת מסך. הוא נשלט בקיצור Ctrl/⌘+Shift+P ובהגדרות.",
        },
        {
          h: "מקרי קצה",
          p: "הגדרות נגישות שונות לכל פרופיל, ולכן מעבר פרופיל משנה את התצוגה. אנימציה שמושבתת נשארת מושבתת גם אחרי רענון. ניגודיות גבוהה משנה צבעים אך לא מסתירה מידע.",
        },
      ],
      faq: [
        ["איך פותחים את תפריט הנגישות?", "Alt+A, או מההגדרות."],
        ["ההגדרות חלות על כולם?", "לא. הן נשמרות לכל פרופיל בנפרד."],
        [
          "יש הצהרת נגישות?",
          'כן, לפי IS 5568 ו-WCAG 2.2 AA, עם <a href="accessibility.html">הצהרת נגישות</a> ודרך לדווח על בעיה.',
        ],
        ["מצב פרטיות נגיש?", "הוא מסתיר סכומים; הוא אינו מבטל נגישות."],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["בדיקות נגישות", "e2e/a11y.spec.ts"],
      ],
    },
    en: {
      title: "Accessibility",
      desc: "The accessibility menu (Alt+A), text size, contrast, stopping animations, a readable font, link highlighting, IS 5568 and WCAG 2.2 AA.",
      h1: "Accessibility: fit the screen to the reader.",
      lead: "The accessibility menu is available on every screen and saved per profile. It changes the display, not the data, and comes with an accessibility statement under IS 5568 and WCAG 2.2 AA.",
      sections: [
        {
          h: "The accessibility menu",
          p: "Alt+A opens the menu. Enlarge text, raise contrast, stop animations, choose a readable font and highlight links. Changes apply immediately and are saved to the profile.",
          list: [
            "Larger text.",
            "High contrast.",
            "Stopped animations and transitions.",
            "A readable font and highlighted links.",
          ],
        },
        {
          h: "Keyboard and a skip link",
          p: "You can navigate by keyboard, and the page has a skip link to the content. Search, menus and tables work without a mouse. Focus is clearly visible.",
        },
        {
          h: "Tables and RTL",
          p: "Tables use a caption and th scope, and scroll horizontally when wide. The interface fully supports RTL in Hebrew and LTR in English, including numbers and dates.",
          callout: {
            kind: "note",
            text: 'The accessibility statement includes the conformance level. If you find a problem, report it on <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>.',
          },
        },
        {
          h: "Privacy mode",
          p: "Privacy mode hides amounts and helps privacy near others, but it is not a screen protector. It is controlled with Ctrl/⌘+Shift+P and in Settings.",
        },
        {
          h: "Edge cases",
          p: "Accessibility settings differ per profile, so switching profiles changes the display. A disabled animation stays disabled after a refresh. High contrast changes colors but does not hide information.",
        },
      ],
      faq: [
        ["How do I open the accessibility menu?", "Alt+A, or from Settings."],
        ["Do the settings apply to everyone?", "No. They are saved per profile."],
        [
          "Is there an accessibility statement?",
          'Yes, under IS 5568 and WCAG 2.2 AA, with an <a href="accessibility.html">accessibility statement</a> and a way to report a problem.',
        ],
        ["Is privacy mode accessible?", "It hides amounts; it does not disable accessibility."],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Accessibility tests", "e2e/a11y.spec.ts"],
      ],
    },
  },
  {
    slug: "troubleshooting",
    section: "operations",
    order: 34,
    level: "start",
    related: ["runs-anywhere", "bank-sync", "data-locations-and-formats"],
    features: ["anywhere", "banks", "privacy"],
    guides: ["troubleshoot-install-and-sync", "connect-your-first-bank"],
    he: {
      title: "פתרון תקלות",
      desc: "התקנה, סנכרון ו-OTP, Docker, פורט תפוס, עדכון, מיקומי נתונים, גיבוי ושחזור, לוגים וקובץ תמיכה.",
      h1: "פתרון תקלות: מסודר, לפי סימן.",
      lead: "רוב התקלות חוזרות על עצמן: התקנה, סנכרון בנק או פורט תפוס. עמוד זה מסדר אותן לפי הסימן, עם הפעולה הבאה. אין לשלוח פרטי חשבון או סיסמאות.",
      sections: [
        {
          h: "התקנה ופתיחה",
          p: "אם האפליקציה לא נפתחת, בדקו שההתקנה הושלמה ושאין אזהרת מערכת. ב-Windows ייתכן שצריך לאשר את קובץ ההתקנה; ב-macOS יש לאשר פתיחה בהגדרות פרטיות ואבטחה. אם penny.localhost לא נפתר, השתמשו ב-127.0.0.1:41234.",
          list: [
            "לבדוק שהפורט 41234 פנוי.",
            "לנסות 127.0.0.1:41234 במקום penny.localhost.",
            "לבדוק את הלוגים של השירות.",
          ],
        },
        {
          h: "סנכרון וקוד חד-פעמי",
          p: "סנכרון נכשל בגלל אתר בנק שהשתנה, דף חסימה של Cloudflare, חיבור איטי או קוד שפג. קראו את הודעת השגיאה, נסו סנכרון אחד, וייבאו קובץ אם צריך. אל תכבו אימות דו-שלבי.",
          table: {
            caption: "סימן וצעד",
            head: ["סימן", "צעד"],
            rows: [
              ["הבנק דורש קוד", "הזינו את הקוד בחלון הזמן"],
              ["דף חסימה", "נסו PENNY_DISABLE_CHROMIUM_SANDBOX=1 או ייבאו קובץ"],
              ["אין התקדמות", "בדקו שהמחשב מחובר ושהדפדפן מותקן"],
              ["כשל חוזר", "ייבאו את החודש החסר ודווחו"],
            ],
          },
        },
        {
          h: "Docker ופורט",
          p: "אם Docker לא רץ, הפעילו את Docker Desktop (או systemctl start docker). אם הפורט תפוס, אתרו את התהליך (netstat או lsof), עצרו אותו ונסו שוב. אין להרוג תהליך לא מזוהה בלי לבדוק.",
          callout: {
            kind: "warn",
            text: "אין לשלוח בגיטהאב סיסמאות, קבצי מסד או צילומי מסך עם נתונים אמיתיים. קובץ תמיכה צריך להיות נקי מפרטים אישיים.",
          },
        },
        {
          h: "עדכון, גיבוי ושחזור",
          p: "עדכון לא מוחק נתונים; לפניו נוצר גיבוי. אם עדכון נכשל, אפשר לחזור לגרסה קודמת ב-Docker או להתקין מחדש מעל. שחזור מגיבוי בודק סיסמה ותוכן לפני שינוי.",
        },
        {
          h: "לוגים וקובץ תמיכה",
          p: "לוגים נמצאים בתיקיית הלוגים של השירות או ב-Docker. קובץ תמיכה אוסף מידע אבחוני בלי נתוני תנועות. צרפו אותו ואת הודעת השגיאה לפנייה.",
        },
        {
          h: "מקרי קצה",
          p: "שגיאה שמופיעה רק בסנכרון מסוים אינה מעידה על המסד. מחיקת תיקיית הנתונים מוחקת הכול; עדיף גיבוי. תקלת הרשאות בקובץ מפתח מונעת עלייה, ולכן כדאי לבדוק הרשאות לפני שינוי.",
        },
      ],
      faq: [
        ["האפליקציה לא נפתחת. מה ראשון?", "בדקו את הפורט, נסו 127.0.0.1:41234, וקראו את הלוג."],
        [
          "סנכרון נכשל שוב ושוב. מה עושים?",
          "ייבאו קובץ לחודש החסר ודווחו על השגיאה; זו מגבלת בטא.",
        ],
        ["Docker לא עולה. מה בודקים?", "ש-Docker רץ, שה-volume קיים ושה-port פנוי."],
        ["איך שולחים קובץ תמיכה?", "דרך GitHub Issues, בלי סיסמאות או נתונים אישיים."],
      ],
      sources: [
        ["התקנה", "docs/install.md"],
        ["חיבורים", "docs/connections.md"],
        ["אבטחה", "docs/security.md"],
      ],
    },
    en: {
      title: "Troubleshooting",
      desc: "Install, sync and OTP, Docker, a busy port, updating, data locations, backup and restore, logs and a support file.",
      h1: "Troubleshooting: organized by symptom.",
      lead: "Most problems repeat: install, bank sync or a busy port. This page orders them by symptom, with the next action. Never send account details or passwords.",
      sections: [
        {
          h: "Install and startup",
          p: "If the app does not open, check that the install finished and there is no system warning. On Windows you may need to approve the installer; on macOS allow it in Privacy and Security. If penny.localhost does not resolve, use 127.0.0.1:41234.",
          list: [
            "Check that port 41234 is free.",
            "Try 127.0.0.1:41234 instead of penny.localhost.",
            "Read the service log.",
          ],
        },
        {
          h: "Sync and one-time code",
          p: "A sync fails because a bank site changed, a Cloudflare challenge, a slow connection or an expired code. Read the error, try one sync, and import a file if needed. Do not turn off two-factor authentication.",
          table: {
            caption: "Symptom and step",
            head: ["Symptom", "Step"],
            rows: [
              ["The bank asks for a code", "Enter the code within the time window"],
              ["A challenge page", "Try PENNY_DISABLE_CHROMIUM_SANDBOX=1 or import a file"],
              ["No progress", "Check the computer is online and a browser is installed"],
              ["Repeated failure", "Import the missing month and report it"],
            ],
          },
        },
        {
          h: "Docker and ports",
          p: "If Docker is not running, start Docker Desktop (or systemctl start docker). If the port is busy, find the process (netstat or lsof), stop it and retry. Do not kill an unidentified process without checking.",
          callout: {
            kind: "warn",
            text: "Do not post passwords, database files or screenshots with real data on GitHub. A support file must be free of personal details.",
          },
        },
        {
          h: "Updating, backup and restore",
          p: "An update does not delete data; a backup is made first. If an update fails, roll back in Docker or install over the existing copy. A restore checks the password and contents before changing anything.",
        },
        {
          h: "Logs and a support file",
          p: "Logs live in the service log folder or in Docker. A support file collects diagnostic information without transaction data. Attach it and the error message to an issue.",
        },
        {
          h: "Edge cases",
          p: "An error that appears only in one sync does not imply a database problem. Deleting the data folder deletes everything; prefer a backup. A key-file permission error blocks startup, so check permissions before changing them.",
        },
      ],
      faq: [
        [
          "The app won't open. What first?",
          "Check the port, try 127.0.0.1:41234, and read the log.",
        ],
        [
          "Sync keeps failing. What now?",
          "Import a file for the missing month and report the error; it is a beta limitation.",
        ],
        [
          "Docker won't start. What do I check?",
          "That Docker is running, the volume exists and the port is free.",
        ],
        [
          "How do I send a support file?",
          "Through GitHub Issues, without passwords or personal data.",
        ],
      ],
      sources: [
        ["Install", "docs/install.md"],
        ["Connections", "docs/connections.md"],
        ["Security", "docs/security.md"],
      ],
    },
  },
  {
    slug: "data-locations-and-formats",
    section: "operations",
    order: 35,
    level: "mid",
    related: ["backup-restore-export", "privacy-and-security", "troubleshooting"],
    features: ["privacy", "anywhere", "import"],
    guides: ["backup-and-move-computers", "import-statements-and-smart-sheet"],
    he: {
      title: "מיקומי נתונים ופורמטים",
      desc: "PostgreSQL (מוטמע או עצמאי), מפתחות הצפנה, backups, imports, לוגים, נתיבים בכל התקנה ופורמטי ייצוא.",
      h1: "מיקומי נתונים ופורמטים: לדעת איפה הכול.",
      lead: "הנתונים יושבים במסד PostgreSQL אחד, עם תיקיית נתונים למפתחות, לוגים וגיבויים. עמוד זה ממפה אותם ומפרט את הפורמטים שאיתם Penny עובדת.",
      sections: [
        {
          h: "תיקיית הנתונים",
          p: "בהתקנה מהמקור התיקייה היא data/ ליד scripts/. ב-Desktop היא בתיקיית האפליקציה, ב-Docker ב-volume בשם penny-data, ואפשר לשנות אותה עם PENNY_DATA_DIR.",
          table: {
            caption: "מה יש בתיקייה",
            head: ["קובץ", "תפקיד"],
            rows: [
              ["PostgreSQL", "מסד הנתונים הראשי (מוטמע או מופע עצמאי)"],
              [".encryption-key", "מפתח AES לסודות, הרשאות 0600"],
              [".db-key", "מפתח הצפנת המסד"],
              ["backups/", "קובצי dump מוצפנים של PostgreSQL"],
              ["imports/", "תיקיית ייבוא (ב-Docker)"],
              ["mcp-token", "אסימון קריאה ל-MCP"],
            ],
          },
        },
        {
          h: "נתיבים לפי התקנה",
          p: "Windows: %APPDATA%\\Penny\\data. macOS: ~/Library/Application Support/Penny/data. Linux שירות: data/ או PENNY_DATA_DIR. Docker: volume penny-data. בכל מקרה, התיקייה מכילה את המסד ואת המפתחות, ולכן יש לגבות ולהגן עליה כמו על כל סוד.",
        },
        {
          h: "פורמטי קלט ופלט",
          p: "קלט: CSV, XLSX, XLS, OFX/QFX, JSON לדוח פנסיה, ו-PDF או צילום דרך AI. פלט: CSV, OFX, ייצוא מלא, וגיבוי .pennybak מוצפן.",
          list: [
            "CSV/OFX: נתונים גלויים, מתאימים לדוחות.",
            "JSON: דוח פנסיה מובנה.",
            ".pennybak: גיבוי מוצפן עם המסד והמפתח.",
            "PostgreSQL dump: קובץ גיבוי מוצפן של המסד.",
          ],
        },
        {
          h: "לוגים",
          p: "לוגים של השירות נמצאים ב-~/Library/Logs/Penny/ ב-macOS, ב-~/.local/state/penny/log/ ב-Linux, ובלוג של Docker. הם אינם מכילים את המסד, אבל עלולים להכיל פרטים; יש לבדוק לפני שיתוף.",
          callout: {
            kind: "warn",
            text: "אין להעלות קובץ dump, ‎.encryption-key או מפתח הצפנה לשירות ציבורי. מי שמשיג אותם משיג את הנתונים.",
          },
        },
        {
          h: "מקרי קצה",
          p: "העברת data/ בין מחשבים עובדת אם ההרשאות נשמרות והמפתחות מועתקים. שינוי PENNY_DATA_DIR בלי להעביר את התיקייה יוצר משק ריק. גיבוי .pennybak לא נפתח בלי הסיסמה. מחיקת .db-key מונעת פתיחת המסד.",
        },
      ],
      faq: [
        [
          "איפה המסד?",
          "ב-PostgreSQL המוטמע בתיקיית הנתונים, או במופע חיצוני דרך PENNY_DATABASE_URL.",
        ],
        ["אפשר להעביר את data/ ידנית?", "כן, עם המפתחות והרשאות; עדיף גיבוי מוצפן."],
        ["מהו .pennybak?", "גיבוי מוצפן אחד עם המסד ומפתח ההצפנה."],
        ["הלוגים מכילים נתונים?", "לא את המסד, אבל ייתכן שפרטים; בדקו לפני שיתוף."],
      ],
      sources: [
        ["התקנה", "docs/install.md"],
        ["סכימת נתונים", "docs/schema-reference.md"],
        ["אבטחה", "docs/security.md"],
      ],
    },
    en: {
      title: "Data locations and formats",
      desc: "PostgreSQL (embedded or self-hosted), encryption keys, backups, imports, logs, paths per install, and input and output formats.",
      h1: "Data locations and formats: know where everything is.",
      lead: "The data lives in one PostgreSQL database, with a data folder for keys, logs and backups. This page maps it and lists the formats Penny works with.",
      sections: [
        {
          h: "The data folder",
          p: "For a source install the folder is data/ next to scripts/. With Desktop it is in the app's folder, in Docker it is the penny-data volume, and it can be changed with PENNY_DATA_DIR.",
          table: {
            caption: "What is in the folder",
            head: ["File", "Role"],
            rows: [
              ["PostgreSQL", "The main database (embedded or self-hosted)"],
              [".encryption-key", "The AES key for secrets, mode 0600"],
              [".db-key", "The database encryption key"],
              ["backups/", "Encrypted PostgreSQL dump files"],
              ["imports/", "The import folder (in Docker)"],
              ["mcp-token", "The read token for MCP"],
            ],
          },
        },
        {
          h: "Paths by install",
          p: "Windows: %APPDATA%\\Penny\\data. macOS: ~/Library/Application Support/Penny/data. Linux service: data/ or PENNY_DATA_DIR. Docker: the penny-data volume. In every case the folder holds the database and the keys, so back it up and protect it like any secret.",
        },
        {
          h: "Input and output formats",
          p: "Input: CSV, XLSX, XLS, OFX/QFX, JSON for a pension report, and PDF or photo through AI. Output: CSV, OFX, a full export, and an encrypted .pennybak backup.",
          list: [
            "CSV/OFX: plaintext data, suited to reports.",
            "JSON: a structured pension report.",
            ".pennybak: an encrypted backup with the database and key.",
            "PostgreSQL dump: an encrypted backup file of the database.",
          ],
        },
        {
          h: "Logs",
          p: "Service logs are in ~/Library/Logs/Penny/ on macOS, ~/.local/state/penny/log/ on Linux, and in the Docker log. They do not contain the database, but may contain details; check before sharing.",
          callout: {
            kind: "warn",
            text: "Never upload a dump file, .encryption-key or an encryption key to a public service. Whoever gets them gets the data.",
          },
        },
        {
          h: "Edge cases",
          p: "Moving data/ between computers works if permissions are preserved and the keys are copied. Changing PENNY_DATA_DIR without moving the folder creates an empty household. A .pennybak backup does not open without its password. Deleting .db-key prevents opening the database.",
        },
      ],
      faq: [
        [
          "Where is the database?",
          "In the embedded PostgreSQL in the data folder, or an external server through PENNY_DATABASE_URL.",
        ],
        [
          "Can I move data/ by hand?",
          "Yes, with the keys and permissions; an encrypted backup is safer.",
        ],
        ["What is a .pennybak?", "One encrypted backup with the database and the encryption key."],
        [
          "Do the logs contain data?",
          "Not the database, but possibly details; check before sharing.",
        ],
      ],
      sources: [
        ["Install", "docs/install.md"],
        ["Schema reference", "docs/schema-reference.md"],
        ["Security", "docs/security.md"],
      ],
    },
  },
];
