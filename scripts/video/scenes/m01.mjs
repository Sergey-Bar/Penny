import { DISCLAIMER, STABLE_LINKS } from "../claims.mjs";

const production = {
  id: "M01",
  qualifiers: ["demo-data", "savings-estimate"],
  requiredDisclaimer: true,
  theme: "light",
  cta: { demo: STABLE_LINKS.demo, download: STABLE_LINKS.download },
  scenes: [
    {
      id: "one-picture",
      seconds: 3,
      kicker: { he: "Penny", en: "Penny" },
      title: { he: "כל הכסף של הבית. בתמונה אחת.", en: "All your household money. One picture." },
      body: {
        he: "חשבונות, כרטיסים, השקעות ופנסיה — במקום אחד.",
        en: "Accounts, cards, investments and pension — in one place.",
      },
      caption: {
        he: "כל הכסף של הבית בתמונה אחת. חשבונות, כרטיסים, השקעות ופנסיה במקום אחד.",
        en: "All your household money in one picture. Accounts, cards, investments and pension in one place.",
      },
      visual: { kind: "shot", shot: "home", label: { he: "מסך הבית", en: "Home" } },
      badge: true,
    },
    {
      id: "budget-pace",
      seconds: 3,
      kicker: { he: "תקציב", en: "Budget" },
      title: { he: "קצב הוצאה מול התוכנית.", en: "Spending pace against the plan." },
      body: {
        he: "תקציב לפי קטגוריה, לא רק סכום אחד.",
        en: "A budget per category, not one lump sum.",
      },
      caption: {
        he: "תקציב לפי קטגוריה מראה קצב הוצאה מול התוכנית, לא רק סכום אחד.",
        en: "A budget per category shows spending pace against the plan, not one lump sum.",
      },
      visual: { kind: "shot", shot: "budget", label: { he: "תקציב", en: "Budget" } },
      badge: true,
    },
    {
      id: "upcoming",
      seconds: 3,
      kicker: { he: "מה בדרך", en: "What's next" },
      title: { he: "מה שכבר בדרך.", en: "What's already on its way." },
      body: {
        he: "חיובים קבועים ותזרים — לפני שהם מפתיעים.",
        en: "Recurring charges and cash flow — before they surprise you.",
      },
      caption: {
        he: "חיובים קבועים ותזרים מוצגים מראש, לפני שהם מפתיעים.",
        en: "Recurring charges and cash flow are shown ahead of time, before they surprise you.",
      },
      visual: {
        kind: "shot",
        shot: "ahead",
        label: { he: "תזרים וחיובים", en: "Cash flow and charges" },
      },
      badge: true,
    },
    {
      id: "money-on-the-table",
      seconds: 3,
      kicker: { he: "אופטימיזציות", en: "Optimizations" },
      title: { he: "כסף על השולחן.", en: "Money on the table." },
      body: {
        he: "פנסיה, ביטוח והטבות — לפי הנתונים שהזנת.",
        en: "Pension, insurance and benefits — based on the data you entered.",
      },
      caption: {
        he: "כסף על השולחן: פנסיה, ביטוח והטבות לפי הנתונים שהזנת.",
        en: "Money on the table: pension, insurance and benefits based on the data you entered.",
      },
      visual: {
        kind: "duo",
        shots: ["optimizations", "pension"],
        labels: [
          { he: "אופטימיזציות", en: "Optimizations" },
          { he: "פנסיה", en: "Pension" },
        ],
      },
      badge: true,
    },
    {
      id: "stays-home",
      seconds: 3,
      kicker: { he: "פרטיות", en: "Privacy" },
      title: { he: "הנתונים נשארים אצלכם.", en: "Your data stays with you." },
      body: {
        he: "נסו את ההדגמה או הורידו בחינם.",
        en: "Try the demo or download free.",
      },
      caption: {
        he: "הנתונים נשארים על המחשב שלכם. נסו את ההדגמה או הורידו בחינם.",
        en: "Your data stays on your computer. Try the demo or download free.",
      },
      visual: {
        kind: "end",
        shot: "privacy",
        links: [
          { label: { he: "נסו את ההדגמה", en: "Try the demo" }, value: STABLE_LINKS.demo },
          { label: { he: "הורדה בחינם", en: "Download free" }, value: STABLE_LINKS.download },
        ],
      },
      badge: true,
      disclaimer: true,
      footnote: DISCLAIMER,
    },
  ],
};

export default production;
