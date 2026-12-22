import { DISCLAIMER, STABLE_LINKS } from "../claims.mjs";

const production = {
  id: "M02",
  qualifiers: [
    "demo-data",
    "beta-connection",
    "preview-before-save",
    "ai-setup",
    "forecast",
    "savings-estimate",
    "setup-required",
  ],
  requiredDisclaimer: true,
  theme: "light",
  cta: { demo: STABLE_LINKS.demo, download: STABLE_LINKS.download },
  scenes: [
    {
      id: "promise",
      seconds: 10,
      kicker: { he: "Penny", en: "Penny" },
      title: {
        he: "כל הכסף של הבית. בלי ענן.",
        en: "All your household money. Without the cloud.",
      },
      body: {
        he: "Penny מרכזת חשבונות, כרטיסים, השקעות ופנסיה על המחשב שלכם.",
        en: "Penny brings accounts, cards, investments and pension together on your computer.",
      },
      caption: {
        he: "Penny מרכזת את הכסף של הבית — חשבונות, כרטיסים, השקעות ופנסיה — על המחשב שלכם, בלי חשבון ענן.",
        en: "Penny brings your household money together — accounts, cards, investments and pension — on your computer, without a cloud account.",
      },
      visual: { kind: "shot", shot: "home", label: { he: "מסך הבית", en: "Home" } },
      badge: true,
    },
    {
      id: "how-data-arrives",
      seconds: 10,
      kicker: { he: "מקורות", en: "Sources" },
      title: { he: "איך הנתונים מגיעים?", en: "How does the data get in?" },
      body: {
        he: "חיבור בנק בגרסת בטא, או קובץ דוח שאתם מורידים מהבנק.",
        en: "A bank connection in beta, or a statement file you download from the bank.",
      },
      caption: {
        he: "הנתונים מגיעים מחיבור בנק בגרסת בטא, או מקובץ דוח שאתם מורידים מהבנק. ייבוא קובץ תמיד זמין.",
        en: "Data comes from a bank connection in beta, or from a statement file you download from the bank. File import always stays available.",
      },
      visual: {
        kind: "duo",
        shots: ["connections", "data"],
        labels: [
          { he: "חיבורים", en: "Connections" },
          { he: "ייבוא וייצוא", en: "Import and export" },
        ],
      },
      badge: true,
    },
    {
      id: "preview",
      seconds: 10,
      kicker: { he: "לפני שמירה", en: "Before saving" },
      title: { he: "רואים לפני ששומרים.", en: "You see it before it's saved." },
      body: {
        he: "ייבוא קובץ נקרא במחשב הזה, עם תצוגה מקדימה לפני שמירה.",
        en: "File import is read on this computer, with a preview before anything is saved.",
      },
      caption: {
        he: "ייבוא קובץ נקרא במחשב הזה. רואים תצוגה מקדימה לפני שמירה, וכפילויות מזוהות.",
        en: "File import is read on this computer. You see a preview before saving, and duplicates are matched.",
      },
      visual: { kind: "shot", shot: "transactions", label: { he: "תנועות", en: "Transactions" } },
      badge: true,
    },
    {
      id: "budget",
      seconds: 10,
      kicker: { he: "תקציב", en: "Budget" },
      title: { he: "תקציב לפי קטגוריה.", en: "A budget by category." },
      body: {
        he: "קצב הוצאה מול התוכנית, ומה שכבר בדרך.",
        en: "Spending pace against the plan, and what's already coming.",
      },
      caption: {
        he: "התקציב מראה קצב הוצאה מול התוכנית לפי קטגוריה, וגם מה שכבר בדרך.",
        en: "The budget shows spending pace against the plan by category, and what is already on its way.",
      },
      visual: { kind: "shot", shot: "budget", label: { he: "תקציב", en: "Budget" } },
      badge: true,
    },
    {
      id: "ahead",
      seconds: 10,
      kicker: { he: "קדימה", en: "Ahead" },
      title: { he: "מה צפוי להגיע.", en: "What's coming next." },
      body: {
        he: "תזרים וחיובים קבועים לפי הנתונים שלכם.",
        en: "Cash flow and recurring charges based on your data.",
      },
      caption: {
        he: "תזרים וחיובים קבועים מוצגים לפי הנתונים שלכם, כדי לראות מה צפוי להגיע.",
        en: "Cash flow and recurring charges are shown based on the data you entered, so you can see what is coming.",
      },
      visual: {
        kind: "shot",
        shot: "ahead",
        label: { he: "תזרים וחיובים", en: "Cash flow and charges" },
      },
      badge: true,
    },
    {
      id: "big-picture",
      seconds: 10,
      kicker: { he: "התמונה הגדולה", en: "The big picture" },
      title: {
        he: "נכסים, השקעות ופנסיה. במקום אחד.",
        en: "Assets, investments and pension. One place.",
      },
      body: {
        he: "יתרות, קרנות וגמל — לפי מה שהזנת.",
        en: "Balances, funds and savings — based on what you entered.",
      },
      caption: {
        he: "התמונה הגדולה: נכסים, השקעות ופנסיה במקום אחד, לפי הנתונים שהזנת.",
        en: "The big picture: assets, investments and pension in one place, based on the data you entered.",
      },
      visual: {
        kind: "duo",
        shots: ["investments", "pension"],
        labels: [
          { he: "השקעות", en: "Investments" },
          { he: "פנסיה", en: "Pension" },
        ],
      },
      badge: true,
    },
    {
      id: "money-on-table",
      seconds: 10,
      kicker: { he: "אופטימיזציות", en: "Optimizations" },
      title: { he: "מה עשוי לחסוך לכם כסף.", en: "Where money may be waiting." },
      body: {
        he: "בדיקת פנסיה, ביטוח והטבות — לפי הנתונים שהזנת, לא ייעוץ.",
        en: "A pension, insurance and benefits check — based on the data you entered, not advice.",
      },
      caption: {
        he: "אופטימיזציות מציגות מה עשוי לחסוך כסף לפי הנתונים שהזנת. זה לא ייעוץ פיננסי.",
        en: "Optimizations show what may save money based on the data you entered. This is not financial advice.",
      },
      visual: {
        kind: "shot",
        shot: "optimizations",
        label: { he: "אופטימיזציות", en: "Optimizations" },
      },
      badge: true,
    },
    {
      id: "yours",
      seconds: 10,
      kicker: { he: "פרטיות", en: "Privacy" },
      title: { he: "הנתונים אצלכם.", en: "Your data is yours." },
      body: {
        he: "נשמרים על המחשב, בקוד פתוח, עם ייצוא וגיבוי.",
        en: "Stored on your computer, open source, with export and backup.",
      },
      caption: {
        he: "הנתונים נשמרים על המחשב שלכם. הקוד פתוח, ויש ייצוא וגיבוי.",
        en: "Your data is stored on your computer. The code is open source, with export and backup.",
      },
      visual: {
        kind: "shot",
        shot: "privacy",
        label: { he: "פרטיות ואבטחה", en: "Privacy and security" },
      },
      badge: true,
    },
    {
      id: "honest-limits",
      seconds: 10,
      kicker: { he: "בכנות", en: "Honestly" },
      title: { he: "מגבלות, וגם הצעד הבא.", en: "Limits, and the next step." },
      body: {
        he: "סנכרון דורש חיבור פעיל. AI וטלגרם דורשים הגדרה. Penny אינה ייעוץ.",
        en: "Sync needs an active connection. AI and Telegram require setup. Penny is not advice.",
      },
      caption: {
        he: "סנכרון דורש חיבור פעיל, וחיבורים בגרסת בטא. AI וטלגרם דורשים הגדרה. Penny היא כלי תוכנה, לא ייעוץ פיננסי.",
        en: "Sync needs an active connection, and connections are in beta. AI and Telegram require setup. Penny is a software tool, not financial advice.",
      },
      visual: {
        kind: "end",
        links: [
          { label: { he: "נסו את ההדגמה", en: "Try the demo" }, value: STABLE_LINKS.demo },
          { label: { he: "הורידו בחינם", en: "Download free" }, value: STABLE_LINKS.download },
        ],
      },
      disclaimer: true,
      footnote: DISCLAIMER,
      captionFooter: DISCLAIMER,
    },
  ],
};

export default production;
