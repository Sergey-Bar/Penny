import { DISCLAIMER, STABLE_LINKS } from "../claims.mjs";

const production = {
  id: "M13",
  qualifiers: ["demo-data", "beta-connection", "preview-before-save", "read-only-scope"],
  requiredDisclaimer: true,
  theme: "light",
  cta: { demo: STABLE_LINKS.demo, download: STABLE_LINKS.download },
  scenes: [
    {
      id: "two-ways",
      seconds: 12,
      kicker: { he: "חיבורים", en: "Connections" },
      title: { he: "שתי דרכים לקבל תנועות.", en: "Two ways to get transactions." },
      body: {
        he: "חיבור בנק בגרסת בטא, או ייבוא קובץ דוח.",
        en: "A bank connection in beta, or importing a statement file.",
      },
      caption: {
        he: "יש שתי דרכים לקבל תנועות: חיבור בנק בגרסת בטא, או ייבוא קובץ שאתם מורידים מהבנק.",
        en: "There are two ways to get transactions: a bank connection in beta, or importing a file you download from the bank.",
      },
      visual: { kind: "shot", shot: "connections", label: { he: "חיבורים", en: "Connections" } },
      badge: true,
    },
    {
      id: "open",
      seconds: 14,
      kicker: { he: "חיבור פתוח", en: "Open connection" },
      title: { he: "הנתונים מגיעים מה-API של הבנק.", en: "Data comes from the bank's API." },
      body: {
        he: "חיבור פתוח בגרסת בטא. מה שמתקבל מוצג בתצוגה מקדימה לפני שמירה.",
        en: "An open connection in beta. What arrives is shown in a preview before saving.",
      },
      caption: {
        he: "בחיבור פתוח הנתונים מגיעים מה-API של הבנק, לא מהדפדפן. החיבור בגרסת בטא, והנתונים מוצגים בתצוגה מקדימה לפני שמירה.",
        en: "With an open connection the data comes from the bank's API, not from the browser. The connection is in beta, and the data is shown in a preview before saving.",
      },
      visual: {
        kind: "shot",
        shot: "connections",
        label: { he: "חיבורים", en: "Connections" },
        zoom: "top",
      },
      badge: true,
    },
    {
      id: "scope",
      seconds: 14,
      kicker: { he: "מה נקרא", en: "What is read" },
      title: { he: "קריאה בלבד — מה שהחיבור מאשר.", en: "Read-only — what the connection allows." },
      body: {
        he: "Penny לא מעבירה כספים ולא מבצעת פעולות בחשבון.",
        en: "Penny does not move money or perform actions in the account.",
      },
      caption: {
        he: "החיבור לקריאת נתונים בלבד, לפי מה שהחיבור מאשר. Penny לא מעבירה כספים ולא מבצעת פעולות בחשבון.",
        en: "The connection is for reading data only, limited to what the connection allows. Penny does not move money or perform actions in the account.",
      },
      visual: {
        kind: "shot",
        shot: "privacy",
        label: { he: "פרטיות ואבטחה", en: "Privacy and security" },
      },
      badge: true,
    },
    {
      id: "preview",
      seconds: 12,
      kicker: { he: "תצוגה מקדימה", en: "Preview" },
      title: { he: "רואים מה יתווסף לפני שמירה.", en: "See what will be added before saving." },
      body: {
        he: "תצוגה מקדימה לפני שמירה, וכפילויות מזוהות.",
        en: "A preview before saving, with duplicates matched.",
      },
      caption: {
        he: "לפני שמירה רואים תצוגה מקדימה של מה שיתווסף, וכפילויות מזוהות.",
        en: "Before saving you see a preview of what will be added, and duplicates are matched.",
      },
      visual: { kind: "shot", shot: "transactions", label: { he: "תנועות", en: "Transactions" } },
      badge: true,
    },
    {
      id: "sync",
      seconds: 14,
      kicker: { he: "סנכרון", en: "Sync" },
      title: { he: "סנכרון דורש חיבור פעיל.", en: "Sync needs an active connection." },
      body: {
        he: "בגרסת בטא הבנק יכול לשנות את האתר, והחיבור עלול להפסיק לעבוד עד שיתוקן.",
        en: "In beta a bank can change its site, and the connection may stop until it is fixed.",
      },
      caption: {
        he: "סנכרון אוטומטי מול הבנק דורש חיבור פעיל. בגרסת בטא הבנק יכול לשנות את האתר, והחיבור עלול להפסיק לעבוד עד שיתוקן. ייבוא קובץ נשאר זמין.",
        en: "Automatic sync with the bank needs an active connection. In beta a bank can change its site, and the connection may stop until it is fixed. File import stays available.",
      },
      visual: { kind: "card", icon: "refresh", badgeText: "Beta" },
      badge: true,
    },
    {
      id: "file",
      seconds: 12,
      kicker: { he: "קובץ תמיד עובד", en: "Files always work" },
      title: { he: "מורידים מהבנק ומייבאים.", en: "Download from the bank and import." },
      body: {
        he: "CSV, XLSX או דוח PDF — הקובץ נקרא במחשב הזה.",
        en: "CSV, XLSX or a PDF statement — the file is read on this computer.",
      },
      caption: {
        he: "אם החיבור לא זמין, מורידים מהבנק קובץ CSV, XLSX או PDF ומייבאים אותו. הקובץ נקרא במחשב הזה ורואים תצוגה מקדימה לפני שמירה.",
        en: "If the connection is not available, download a CSV, XLSX or PDF statement from the bank and import it. The file is read on this computer and you see a preview before saving.",
      },
      visual: {
        kind: "shot",
        shot: "data",
        label: { he: "ייבוא וייצוא", en: "Import and export" },
      },
      badge: true,
    },
    {
      id: "limits",
      seconds: 12,
      kicker: { he: "בכנות", en: "Honestly" },
      title: { he: "מה צריך לדעת.", en: "What you should know." },
      body: {
        he: "חיבורים בגרסת בטא. תצוגה מקדימה לפני שמירה. Penny אינה ייעוץ.",
        en: "Connections are in beta. Preview before saving. Penny is not advice.",
      },
      caption: {
        he: "חיבורים בגרסת בטא, ורואים תצוגה מקדימה לפני שמירה. Penny היא כלי תוכנה, לא ייעוץ פיננסי.",
        en: "Connections are in beta, and you see a preview before saving. Penny is a software tool, not financial advice.",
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
    },
  ],
};

export default production;
