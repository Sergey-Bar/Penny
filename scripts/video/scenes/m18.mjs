import { DISCLAIMER, STABLE_LINKS } from "../claims.mjs";

const production = {
  id: "M18",
  qualifiers: ["demo-data", "ai-setup", "setup-required", "tax-sources"],
  requiredDisclaimer: true,
  theme: "dark",
  cta: { demo: STABLE_LINKS.demo, download: STABLE_LINKS.download },
  scenes: [
    {
      id: "outbound",
      seconds: 10,
      kicker: { he: "גבול הנתונים", en: "Data boundary" },
      title: {
        he: "מה יוצא מהמחשב — ומה נשאר?",
        en: "What leaves your computer — and what stays?",
      },
      body: {
        he: "רוב העבודה קורית מקומית. מה שיוצא הוא מה שאתם בוחרים.",
        en: "Most work happens locally. What goes out is what you choose.",
      },
      caption: {
        he: "מה יוצא מהמחשב ומה נשאר? רוב העבודה של Penny קורית מקומית, ומה שיוצא הוא מה שאתם בוחרים.",
        en: "What leaves your computer and what stays? Most of Penny's work happens locally, and what goes out is what you choose.",
      },
      visual: { kind: "card", icon: "boundary" },
    },
    {
      id: "local-data",
      seconds: 12,
      kicker: { he: "מקומי", en: "Local" },
      title: {
        he: "הנתונים הפיננסיים על המחשב שלכם.",
        en: "Your financial data is on your computer.",
      },
      body: {
        he: "במסד נתונים מקומי. אין חשבון משתמש ואין שרת שאוסף את הנתונים.",
        en: "In a local database. There is no user account and no server collecting your data.",
      },
      caption: {
        he: "הנתונים הפיננסיים נשמרים במסד נתונים על המחשב שלכם. אין חשבון משתמש אצלנו ואין שרת שאוסף את הנתונים.",
        en: "Your financial data is stored in a database on your computer. There is no user account with us and no server collecting your data.",
      },
      visual: {
        kind: "shot",
        shot: "privacy",
        label: { he: "פרטיות ואבטחה", en: "Privacy and security" },
      },
      badge: true,
    },
    {
      id: "boundary",
      seconds: 14,
      kicker: { he: "מה רשאי לצאת", en: "What may go out" },
      title: { he: "רק מה שאתם בוחרים.", en: "Only what you choose." },
      body: {
        he: "בנק, ספק AI שבחרתם, או גישה מרחוק אם הפעלתם.",
        en: "A bank, an AI provider you picked, or remote access if you turned it on.",
      },
      caption: {
        he: "רק שלושה דברים רשאים לצאת: קריאות לבנק או לספק הנתונים, ספק AI שבחרתם, וגישה מרחוק אם הפעלתם אותה.",
        en: "Only three things may leave: calls to your bank or data provider, an AI provider you chose, and remote access if you turned it on.",
      },
      visual: { kind: "diagram", variant: "boundary" },
    },
    {
      id: "ai-choice",
      seconds: 12,
      kicker: { he: "AI", en: "AI" },
      title: { he: "AI הוא בחירה, לא ברירת מחדל.", en: "AI is a choice, not a default." },
      body: {
        he: "אפשר בלי AI. ספק ענן דורש הגדרה ומפתח שאתם מוסיפים.",
        en: "You can use Penny without AI. A cloud provider requires setup and a key you add.",
      },
      caption: {
        he: "AI אינו ברירת מחדל. אפשר להשתמש ב-Penny בלי AI. ספק ענן דורש הגדרה, ומפתח שאתם מוסיפים בעצמכם.",
        en: "AI is not a default. You can use Penny without AI. A cloud provider requires setup and a key you add yourself.",
      },
      visual: { kind: "shot", shot: "ai", label: { he: "ספק AI", en: "AI provider" } },
      badge: true,
    },
    {
      id: "usage",
      seconds: 14,
      kicker: { he: "ספירת שימוש", en: "Usage count" },
      title: {
        he: "פעימה יומית אחת. אפשר לכבות.",
        en: "One daily heartbeat. You can turn it off.",
      },
      body: {
        he: "מזהה התקנה אקראי, גרסה וסוג התקנה. בלי חשבון, פרופיל או סכומים.",
        en: "A random install ID, version and install type. No account, profile or amounts.",
      },
      caption: {
        he: "כדי לדעת כמה משקי בית פעילים נשלחת פעימה יומית אחת: מזהה התקנה אקראי, הגרסה, סוג ההתקנה והאם זו הפעימה הראשונה. בלי חשבון, פרופיל או סכומים. אפשר לכבות בהגדרות.",
        en: "To count active households, one daily heartbeat is sent: a random install ID, the version, the install type and whether it is the first heartbeat. No account, profile or amounts. It can be turned off in Settings.",
      },
      visual: { kind: "card", icon: "pulse" },
    },
    {
      id: "numbers",
      seconds: 12,
      kicker: { he: "מקורות", en: "Sources" },
      title: { he: "מספרים עם מקור ושנה.", en: "Numbers with a source and a year." },
      body: {
        he: "מספרי מס והטבות מסומנים לפי השנה והמקור. לא ייעוץ.",
        en: "Tax and benefit figures are marked with their year and source. Not advice.",
      },
      caption: {
        he: "כל מספר כספי מגיע עם מקור ותאריך. מספרי מס והטבות מסומנים לפי השנה והמקור, ולא מהווים ייעוץ.",
        en: "Every money figure comes with a source and a date. Tax and benefit figures are marked with their year and source, and are not advice.",
      },
      visual: { kind: "card", icon: "source" },
    },
    {
      id: "limits",
      seconds: 16,
      kicker: { he: "מה לבדוק", en: "What to check" },
      title: { he: "קוד פתוח. אפשר לבדוק.", en: "Open source. You can check." },
      body: {
        he: "הגישה מקומית, הגיבוי שלכם, והיציאות שבחרתם. Penny אינה ייעוץ.",
        en: "Local access, your own backup, and the outbound calls you chose. Penny is not advice.",
      },
      caption: {
        he: "Penny בקוד פתוח, הגישה מקומית והגיבוי בידיים שלכם. בדקו כל יציאה שאתם מאשרים. Penny היא כלי תוכנה, לא ייעוץ פיננסי.",
        en: "Penny is open source, access is local and backups are yours. Check every outbound call you allow. Penny is a software tool, not financial advice.",
      },
      visual: {
        kind: "end",
        links: [
          {
            label: { he: "קראו על פרטיות", en: "Read about privacy" },
            value: `${STABLE_LINKS.site}privacy-security.html`,
          },
          { label: { he: "הורידו בחינם", en: "Download free" }, value: STABLE_LINKS.download },
        ],
      },
      disclaimer: true,
      footnote: DISCLAIMER,
    },
  ],
};

export default production;
