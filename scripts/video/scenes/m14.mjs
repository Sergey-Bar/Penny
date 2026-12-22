import { DISCLAIMER, STABLE_LINKS } from "../claims.mjs";

const production = {
  id: "M14",
  qualifiers: ["demo-data", "preview-before-save", "ai-setup", "setup-required"],
  requiredDisclaimer: true,
  theme: "light",
  cta: { demo: STABLE_LINKS.demo, download: STABLE_LINKS.download },
  scenes: [
    {
      id: "statement",
      seconds: 12,
      kicker: { he: "ייבוא קובץ", en: "File import" },
      title: { he: "מייבאים דוח בנק או אשראי.", en: "Import a bank or card statement." },
      body: {
        he: "CSV או XLSX. דוח PDF עם ספק AI דורש הגדרה.",
        en: "CSV or XLSX. A PDF statement with an AI provider requires setup.",
      },
      caption: {
        he: "מייבאים דוח תנועות של בנק או אשראי. קבצי CSV ו-XLSX עובדים תמיד. דוח PDF או תמונה עם ספק AI דורש הגדרה.",
        en: "Import a bank or card statement. CSV and XLSX files always work. A PDF or image statement with an AI provider requires setup.",
      },
      visual: {
        kind: "shot",
        shot: "data",
        label: { he: "ייבוא וייצוא", en: "Import and export" },
      },
      badge: true,
    },
    {
      id: "private-path",
      seconds: 13,
      kicker: { he: "הדרך הפרטית", en: "The private path" },
      title: { he: "הקובץ נקרא במחשב הזה.", en: "The file is read on this computer." },
      body: {
        he: "אתם מורידים מהבנק ומעלים כאן. אנחנו לא רואים את הסיסמה.",
        en: "You download from the bank and upload here. We never see your password.",
      },
      caption: {
        he: "זו הדרך הפרטית ביותר: נכנסים בעצמכם לאתר הבנק או חברת האשראי, מורידים את פירוט התנועות ומעלים אותו כאן. אנחנו לא רואים את הסיסמה, והקובץ נקרא במחשב הזה.",
        en: "This is the most private path: you sign in to your bank or card site yourself, download the transactions file and upload it here. We never see your password, and the file is read on this computer.",
      },
      visual: { kind: "shot", shot: "transactions", label: { he: "תנועות", en: "Transactions" } },
      badge: true,
    },
    {
      id: "mapping",
      seconds: 13,
      kicker: { he: "מיפוי", en: "Mapping" },
      title: { he: "מיפוי עמודות פעם אחת.", en: "Map the columns once." },
      body: {
        he: "תאריך, תיאור, סכום — כל עמודה ניתנת להתאמה.",
        en: "Date, description, amount — every column can be mapped.",
      },
      caption: {
        he: "Penny מזהה את שורת הכותרות, וכל עמודה ניתנת למיפוי: תאריך, תיאור, סכום, חובה או זכות. אפשר לבחור גם חשבון קיים כדי שלא ייספר פעמיים.",
        en: "Penny detects the header row, and every column can be mapped: date, description, amount, debit or credit. You can pick an existing account so nothing is counted twice.",
      },
      visual: {
        kind: "shot",
        shot: "data",
        label: { he: "ייבוא וייצוא", en: "Import and export" },
        zoom: "top",
      },
      badge: true,
    },
    {
      id: "preview",
      seconds: 13,
      kicker: { he: "תצוגה מקדימה", en: "Preview" },
      title: { he: "רואים לפני ששומרים.", en: "You see it before saving." },
      body: {
        he: "עשר השורות הראשונות, כמה שורות מוכנות וכמה כפילויות.",
        en: "The first ten rows, how many are ready and how many are duplicates.",
      },
      caption: {
        he: "לפני שמירה רואים תצוגה מקדימה: עשר השורות הראשונות, כמה שורות מוכנות לייבוא וכמה כפילויות יודלגו.",
        en: "Before saving you see a preview: the first ten rows, how many rows are ready to import and how many duplicates will be skipped.",
      },
      visual: {
        kind: "shot",
        shot: "transactions",
        label: { he: "תנועות", en: "Transactions" },
        zoom: "top",
      },
      badge: true,
    },
    {
      id: "duplicates",
      seconds: 12,
      kicker: { he: "כפילויות", en: "Duplicates" },
      title: {
        he: "כפילויות מזוהות, לא נעלמות בשקט.",
        en: "Duplicates are matched, never skipped silently.",
      },
      body: {
        he: "אפשר לבטל ייבוא אחר כך.",
        en: "An import can be undone later.",
      },
      caption: {
        he: "כפילויות מזוהות לפי חשבון, סכום, תאריך, תיאור והפנייה. אם יש ספק, השורה לא נעלמת בשקט. אפשר לבטל ייבוא אחר כך.",
        en: "Duplicates are matched by account, amount, date, description and reference. If there is doubt, a row is never skipped silently. An import can be undone later.",
      },
      visual: { kind: "shot", shot: "transactions", label: { he: "תנועות", en: "Transactions" } },
      badge: true,
    },
    {
      id: "limits",
      seconds: 12,
      kicker: { he: "בכנות", en: "Honestly" },
      title: { he: "מה צריך לדעת.", en: "What you should know." },
      body: {
        he: "קובץ xls ישן לא נתמך — שמרו כ-xlsx או CSV. Penny אינה ייעוץ.",
        en: "A legacy xls file is not supported — save it as xlsx or CSV. Penny is not advice.",
      },
      caption: {
        he: "קובץ xls ישן עדיין לא נתמך, אפשר לפתוח ב-Excel ולשמור כ-xlsx או CSV. יש תצוגה מקדימה לפני שמירה. Penny היא כלי תוכנה, לא ייעוץ פיננסי.",
        en: "A legacy xls file is not supported yet; open it in Excel and save as xlsx or CSV. There is a preview before saving. Penny is a software tool, not financial advice.",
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
