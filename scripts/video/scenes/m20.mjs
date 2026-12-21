import { DISCLAIMER, STABLE_LINKS } from "../claims.mjs";

const production = {
  id: "M20",
  qualifiers: [
    "tax-sources",
    "ai-setup",
    "beta-connection",
    "preview-before-save",
    "setup-required",
    "savings-estimate",
  ],
  requiredDisclaimer: true,
  theme: "dark",
  cta: { demo: STABLE_LINKS.demo, download: STABLE_LINKS.download },
  scenes: [
    {
      id: "position",
      seconds: 6,
      kicker: { he: "שקיפות", en: "Transparency" },
      title: { he: "מה Penny היא — ומה היא לא.", en: "What Penny is — and is not." },
      body: {
        he: "כלי תוכנה מקומי לניהול כספים.",
        en: "A local software tool for managing money.",
      },
      caption: {
        he: "מה Penny היא ומה היא לא: כלי תוכנה מקומי לניהול כספים.",
        en: "What Penny is and is not: a local software tool for managing money.",
      },
      visual: { kind: "card", icon: "boundary" },
    },
    {
      id: "not-advice",
      seconds: 10,
      kicker: { he: "לא ייעוץ", en: "Not advice" },
      title: {
        he: "Penny אינה ייעוץ פיננסי, פנסיוני או מיסויי.",
        en: "Penny is not financial, pension or tax advice.",
      },
      body: {
        he: "היא מראה נתונים ומספרים, לא מחליטה במקומכם.",
        en: "It shows data and figures; it does not decide for you.",
      },
      caption: {
        he: "Penny אינה ייעוץ פיננסי, פנסיוני או מיסויי. היא מראה נתונים ומספרים, ואת ההחלטה אתם עושים.",
        en: "Penny is not financial, pension or tax advice. It shows data and figures; you make the decision.",
      },
      visual: { kind: "card", icon: "info" },
    },
    {
      id: "not-institution",
      seconds: 8,
      kicker: { he: "לא מוסד", en: "Not an institution" },
      title: {
        he: "לא בנק, לא סוכן ביטוח, לא יועץ השקעות.",
        en: "Not a bank, an insurance agent or an investment adviser.",
      },
      body: {
        he: "Penny אינה מחזיקה את הכספים שלכם ואינה מבצעת פעולות בהם.",
        en: "Penny does not hold your money and does not perform actions in your accounts.",
      },
      caption: {
        he: "Penny אינה בנק, אינה סוכן ביטוח ואינה יועץ השקעות. היא אינה מחזיקה את הכספים שלכם ואינה מבצעת פעולות בהם.",
        en: "Penny is not a bank, an insurance agent or an investment adviser. It does not hold your money and does not perform actions in your accounts.",
      },
      visual: { kind: "card", icon: "shield" },
    },
    {
      id: "may",
      seconds: 8,
      kicker: { he: "ניסוח", en: "Wording" },
      title: { he: "אומרים 'עשוי', לא 'בטוח'.", en: "We say 'may', not 'will'." },
      body: {
        he: "חיסכון הוא אומדן לפי הנתונים שהזנת.",
        en: "Savings are an estimate based on the data you entered.",
      },
      caption: {
        he: "כשמדברים על חיסכון אומרים עשוי לחסוך, לפי הנתונים שהזנת. זה אומדן, לא הבטחה.",
        en: "When we talk about savings we say 'may save', based on the data you entered. It is an estimate, not a promise.",
      },
      visual: { kind: "card", icon: "scale" },
    },
    {
      id: "sources",
      seconds: 10,
      kicker: { he: "מקורות", en: "Sources" },
      title: { he: "מספרים עם שנה ומקור.", en: "Numbers with a year and a source." },
      body: {
        he: "מספרי מס והטבות מסומנים לפי השנה והמקור. בדקו כל מספר.",
        en: "Tax and benefit figures are marked with their year and source. Check every figure.",
      },
      caption: {
        he: "כל מספר כספי מגיע עם מקור ותאריך. מספרי מס והטבות מסומנים לפי השנה והמקור, ואפשר לבדוק אותם מול המקור.",
        en: "Every money figure comes with a source and a date. Tax and benefit figures are marked with their year and source, and you can check them against the source.",
      },
      visual: { kind: "card", icon: "source" },
    },
    {
      id: "requires-setup",
      seconds: 8,
      kicker: { he: "הגדרות", en: "Setup" },
      title: { he: "כמה דברים דורשים הגדרה.", en: "Some things require setup." },
      body: {
        he: "AI דורש הגדרה. חיבור בנק בגרסת בטא. תצוגה מקדימה לפני שמירה.",
        en: "AI requires setup. A bank connection is in beta. Preview before saving.",
      },
      caption: {
        he: "AI דורש הגדרה. חיבור בנק הוא בגרסת בטא, ויש תצוגה מקדימה לפני שמירה. בלי חיבור אפשר לייבא קובץ.",
        en: "AI requires setup. A bank connection is in beta, and there is a preview before saving. Without a connection you can import a file.",
      },
      visual: { kind: "card", icon: "settings" },
    },
    {
      id: "next",
      seconds: 10,
      kicker: { he: "הצעד הבא", en: "Next step" },
      title: { he: "בדקו כל החלטה מול המקור.", en: "Check every decision against the source." },
      body: {
        he: "נסו את ההדגמה או הורידו בחינם. Penny אינה ייעוץ.",
        en: "Try the demo or download free. Penny is not advice.",
      },
      caption: {
        he: "Penny היא כלי תוכנה, לא ייעוץ או שירות פיננסי. בדקו כל החלטה מול המקור. נסו את ההדגמה או הורידו בחינם.",
        en: "Penny is a software tool, not advice or a financial service. Check every decision against the source. Try the demo or download free.",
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
