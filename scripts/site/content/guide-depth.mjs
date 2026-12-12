// One "if something goes wrong" note and one "next step" note for each of the nine original guides,
// merged into guides.mjs by build-pages.mjs. The eight newer guides already carry both inline.
const depth = {
  "install-step-by-step": {
    he: {
      know: [
        {
          kind: "warn",
          text: 'אם האפליקציה לא נפתחת, בדקו קודם את הפורט 41234 ואת 127.0.0.1:41234. אם penny.localhost לא נפתר, זו לא תקלת נתונים. <a href="docs-troubleshooting.html">פתרון תקלות</a>.',
        },
        {
          kind: "tip",
          text: 'הצעד הבא: חברו את הבנק או ייבאו קובץ, ואז הגדירו תקציב ראשון. <a href="guide-connect-your-first-bank.html">חיבור הבנק הראשון</a>.',
        },
      ],
    },
    en: {
      know: [
        {
          kind: "warn",
          text: 'If the app does not open, check port 41234 and 127.0.0.1:41234 first. If penny.localhost does not resolve, it is not a data problem. <a href="docs-troubleshooting.html">Troubleshooting</a>.',
        },
        {
          kind: "tip",
          text: 'Next step: connect the bank or import a file, then set a first budget. <a href="guide-connect-your-first-bank.html">Your first bank</a>.',
        },
      ],
    },
  },

  "connect-your-first-bank": {
    he: {
      know: [
        {
          kind: "warn",
          text: 'סנכרון יכול להישבר כשבנק משנה את האתר. אל תכבו אימות דו-שלבי; נסו סנכרון אחד, ואם צריך ייבאו קובץ לחודש החסר. <a href="docs-troubleshooting.html">פתרון תקלות</a>.',
        },
        {
          kind: "tip",
          text: 'הצעד הבא: למדו את Penny את בתי העסק החוזרים, כדי שרוב התנועות יסווגו לבד. <a href="guide-teach-penny-your-rules.html">כללים וסיווג</a>.',
        },
      ],
    },
    en: {
      know: [
        {
          kind: "warn",
          text: 'Sync can break when a bank changes its site. Do not turn off two-factor authentication; try one sync, and import a file for the missing month if needed. <a href="docs-troubleshooting.html">Troubleshooting</a>.',
        },
        {
          kind: "tip",
          text: 'Next step: teach Penny your recurring merchants so most transactions sort themselves. <a href="guide-teach-penny-your-rules.html">Rules and categorization</a>.',
        },
      ],
    },
  },

  "move-from-excel-or-another-app": {
    he: {
      know: [
        {
          kind: "warn",
          text: 'ייבוא שגוי ניתן לביטול, אבל לא מוחק שורות שהסנכרון אימץ. בדקו את תור הכפילויות לפני השמירה. <a href="docs-import-files.html">ייבוא קבצים</a>.',
        },
        {
          kind: "tip",
          text: 'הצעד הבא: הגדירו תקופה לתקציב והתחילו מהממוצע, כדי לא לבנות מאפס. <a href="guide-monthly-family-budget.html">תקציב חודשי</a>.',
        },
      ],
    },
    en: {
      know: [
        {
          kind: "warn",
          text: 'A bad import can be undone, but it does not delete rows a sync adopted. Check the duplicate queue before saving. <a href="docs-import-files.html">Importing files</a>.',
        },
        {
          kind: "tip",
          text: 'Next step: set a budget period and start from the average instead of zero. <a href="guide-monthly-family-budget.html">A monthly budget</a>.',
        },
      ],
    },
  },

  "monthly-family-budget": {
    he: {
      know: [
        {
          kind: "warn",
          text: 'אם הקצב אדום, זה לא בהכרח באג: ייתכן שהוצאה גדולה נכנסה מוקדם, או שהתקופה מתחילה ביום אחר. בדקו את יום ההתחלה. <a href="docs-budgets.html">תקציב</a>.',
        },
        {
          kind: "tip",
          text: 'הצעד הבא: הוסיפו הוצאה מתוכננת לתחזית, כדי לראות את היתרה לפני שהיא קורית. <a href="guide-plan-ahead-forecast.html">תכנון עם תחזית</a>.',
        },
      ],
    },
    en: {
      know: [
        {
          kind: "warn",
          text: 'A red pace is not always a bug: a large expense may have landed early, or the period may start on another day. Check the start day. <a href="docs-budgets.html">Budgets</a>.',
        },
        {
          kind: "tip",
          text: 'Next step: add a planned expense to the forecast so you see the balance before it happens. <a href="guide-plan-ahead-forecast.html">Plan ahead with the forecast</a>.',
        },
      ],
    },
  },

  "import-your-pension-report": {
    he: {
      know: [
        {
          kind: "warn",
          text: 'אם הדוח נדחה, סכום המוצרים לא התאים לסיכום. בדקו את הקובץ מול הדוח; Penny אינה קוראת PDF. <a href="docs-pension.html">פנסיה</a>.',
        },
        {
          kind: "tip",
          text: 'הצעד הבא: השוו דמי ניהול לטווח השוק, ובדקו את המסלולים לפני החלטה. <a href="docs-retirement-tools.html">כלי פרישה</a>.',
        },
      ],
    },
    en: {
      know: [
        {
          kind: "warn",
          text: 'If the report is refused, the products did not add up to the summary. Check the file against the report; Penny does not read a PDF. <a href="docs-pension.html">Pension</a>.',
        },
        {
          kind: "tip",
          text: 'Next step: compare management fees with the market and review the tracks before deciding. <a href="docs-retirement-tools.html">Retirement tools</a>.',
        },
      ],
    },
  },

  "backup-and-move-computers": {
    he: {
      know: [
        {
          kind: "warn",
          text: 'בלי הסיסמה אין דרך לפתוח גיבוי מוצפן. שמרו אותה בנפרד, למשל במנהל סיסמאות. <a href="docs-backup-restore-export.html">גיבוי ושחזור</a>.',
        },
        {
          kind: "tip",
          text: 'הצעד הבא: נסו שחזור על עותק, או לפחות פתחו את הגיבוי פעם אחת, כדי לדעת שהוא עובד. <a href="docs-data-locations-and-formats.html">מיקומי נתונים</a>.',
        },
      ],
    },
    en: {
      know: [
        {
          kind: "warn",
          text: 'Without the password there is no way to open an encrypted backup. Keep it separate, for example in a password manager. <a href="docs-backup-restore-export.html">Backup and restore</a>.',
        },
        {
          kind: "tip",
          text: 'Next step: test a restore on a copy, or at least open the backup once, so you know it works. <a href="docs-data-locations-and-formats.html">Data locations</a>.',
        },
      ],
    },
  },

  "lock-the-app-and-use-your-phone": {
    he: {
      know: [
        {
          kind: "warn",
          text: 'שכחתם סיסמה? קוד השחזור או גיבוי; אין דרך לעקוף את המנעול. גישה מרחוק אינה עוקפת אותו. <a href="docs-privacy-and-security.html">פרטיות ואבטחה</a>.',
        },
        {
          kind: "tip",
          text: 'הצעד הבא: אם צריך גישה מחוץ לבית, הגדירו Tailscale Serve או Cloudflare Access עם המנעול. <a href="guide-remote-access-and-self-host.html">גישה מרחוק</a>.',
        },
      ],
    },
    en: {
      know: [
        {
          kind: "warn",
          text: 'Forgot the passphrase? The recovery code or a backup; there is no way around the lock. Remote access does not bypass it. <a href="docs-privacy-and-security.html">Privacy and security</a>.',
        },
        {
          kind: "tip",
          text: 'Next step: if you need access outside the home, set up Tailscale Serve or Cloudflare Access with the lock. <a href="guide-remote-access-and-self-host.html">Remote access</a>.',
        },
      ],
    },
  },

  "connect-the-telegram-bot": {
    he: {
      know: [
        {
          kind: "warn",
          text: 'בוט שנחסם מפסיק לשלוח עד אישור מחדש. קוד חד-פעמי נשלח רק לחשבון שאישרתם ולא נשמר אחרי השימוש. <a href="docs-telegram.html">בוט טלגרם</a>.',
        },
        {
          kind: "tip",
          text: 'הצעד הבא: חברו סוכן AI ב-MCP, או הפעילו את Pip, כדי לשאול את הנתונים בשפה חופשית. <a href="guide-connect-an-ai-agent-mcp.html">חיבור סוכן AI</a>.',
        },
      ],
    },
    en: {
      know: [
        {
          kind: "warn",
          text: 'A blocked bot stops sending until you approve it again. A one-time code goes only to the account you approved and is not kept after use. <a href="docs-telegram.html">Telegram bot</a>.',
        },
        {
          kind: "tip",
          text: 'Next step: connect an AI agent over MCP, or turn on Pip, to ask the data in plain words. <a href="guide-connect-an-ai-agent-mcp.html">Connect an AI agent</a>.',
        },
      ],
    },
  },

  "choose-an-ai-provider": {
    he: {
      know: [
        {
          kind: "warn",
          text: 'מפתח שגוי או מכסה שנגמרה מפסיקים סיווג וחילוץ, אבל לא פוגעים בנתונים. אפשר לחזור לכללים ולמילון בלי AI. <a href="docs-ai-and-mcp.html">AI ו-MCP</a>.',
        },
        {
          kind: "tip",
          text: 'הצעד הבא: חברו את הסוכן ב-MCP, או השאירו את הסיווג לכללים אם לא רוצים ענן. <a href="guide-connect-an-ai-agent-mcp.html">חיבור סוכן AI</a>.',
        },
      ],
    },
    en: {
      know: [
        {
          kind: "warn",
          text: 'A bad key or an exhausted quota stops categorization and extraction, but does not harm the data. You can go back to rules and the dictionary without AI. <a href="docs-ai-and-mcp.html">AI and MCP</a>.',
        },
        {
          kind: "tip",
          text: 'Next step: connect the agent over MCP, or leave categorization to rules if you do not want the cloud. <a href="guide-connect-an-ai-agent-mcp.html">Connect an AI agent</a>.',
        },
      ],
    },
  },
};

export default depth;
