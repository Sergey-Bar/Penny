/** Learning articles added with Penny 5.0, kept separate to respect the file-size budget. */
import type { Article } from "./learn";

export const EXTRA_ARTICLES: Article[] = [
  {
    slug: "reserve-pay-reconciliation",
    topic: "family",
    minutes: 4,
    title: {
      he: "תגמולי מילואים: להתאים בין הימים לתשלום",
      en: "Reserve pay: reconciling days and payment",
    },
    summary: {
      he: "מה להשוות בין אישור המילואים לתלוש, ואיך לזהות השלמת מעסיק שטרם שולמה.",
      en: "What to compare between the reserve confirmation and payslip, and how to spot an unpaid employer top-up.",
    },
    sections: [
      {
        heading: { he: "מתחילים בימים", en: "Start with the days" },
        body: [
          {
            he: "אספו את אישורי המילואים ואת תלושי השכר של החודשים שבהם שירתתם. בדקו שהימים המדווחים תואמים לימים בפועל.",
            en: "Gather the reserve confirmations and payslips for the months you served. Check that the reported days match the days actually served.",
          },
          {
            he: "השוו בין השכר היומי לתגמול היומי. הפער אינו בהכרח חוב, אבל הוא מצביע על מה לבדוק מול המעסיק והגוף המטפל.",
            en: "Compare the daily wage with the daily reserve pay. A gap is not automatically a debt, but it shows what to check with the employer and the handling body.",
          },
        ],
      },
    ],
    takeaway: {
      he: "המחשבון מציג טווח והשלמה חסרה; הסכום הסופי נקבע לפי כללי הזכאות.",
      en: "The calculator shows a range and a missing top-up; the final amount is set by the entitlement rules.",
    },
    calculator: {
      href: "/calculators/reserve",
      label: { he: "מחשבון מילואים", en: "Reserve calculator" },
    },
  },
  {
    slug: "birth-rights-child-savings",
    topic: "family",
    minutes: 4,
    title: {
      he: "לידה: מענק, דמי לידה וחיסכון לכל ילד",
      en: "Birth: grant, maternity pay and savings for every child",
    },
    summary: {
      he: "שלוש זכויות שמגיעות מיד לאחר הלידה, ואיך בוחרים מסלול לחיסכון.",
      en: "Three rights that apply right after birth, and how to choose a savings track.",
    },
    sections: [
      {
        heading: { he: "מה בודקים מיד", en: "What to check right away" },
        body: [
          {
            he: "בדקו מענק לידה, דמי לידה למי שעבדה או עבד, וקצבת ילדים חודשית. כל אחת דורשת מסמכים שונים ויש לה מועד.",
            en: "Check the birth grant, maternity pay for the working parent, and the monthly child allowance. Each has its own documents and timing.",
          },
          {
            he: "בחיסכון לכל ילד בוחרים מסלול ורמת סיכון. אין בחירה נכונה אחת לכולם; כדאי להבין את תנאי הנזילות לפני הבחירה.",
            en: "For savings for every child, choose a track and risk level. There is no single right choice; understand the liquidity rules before choosing.",
          },
        ],
      },
    ],
    takeaway: {
      he: "בדיקה ראשונית אינה קביעה; הזנת תאריך הלידה והילדים פותחת את הבדיקות בעמוד הזכויות.",
      en: "A pre-check is not a determination; adding the birth date and children opens the checks on the rights page.",
    },
    calculator: {
      href: "/calculators/rights",
      label: { he: "בדיקת זכויות", en: "Benefits check" },
    },
  },
  {
    slug: "self-employed-organization",
    topic: "basics",
    minutes: 5,
    title: {
      he: "עצמאי: איך מארגנים פנסיה, מס וכיסויים",
      en: "Self-employed: organizing pension, tax and cover",
    },
    summary: {
      he: "הפרשות, נקודות זיכוי, כיסוי אובדן כושר עבודה וכרית ביטחון להכנסה משתנה.",
      en: "Deposits, credit points, disability cover and a cushion for variable income.",
    },
    sections: [
      {
        heading: { he: "שלוש החלטות", en: "Three decisions" },
        body: [
          {
            he: "ראשית, הפקדות לפנסיה ולהשתלמות. שנית, בדיקת נקודות זיכוי והטבות מס. שלישית, כיסוי אובדן כושר עבודה ואחריות מקצועית.",
            en: "First, pension and study-fund deposits. Second, credit points and tax benefits. Third, disability income and professional liability cover.",
          },
          {
            he: "הכנסה משתנה מחייבת כרית ביטחון גדולה יותר. רשמו הפקדות קבועות והפרידו בין כספי העסק לכספי הבית.",
            en: "Variable income needs a larger cushion. Record regular deposits and separate business money from household money.",
          },
        ],
      },
    ],
    takeaway: {
      he: "אין כאן ייעוץ מס או פנסיה; המנוע מציג עובדות והטווחים לבדיקה.",
      en: "This is not tax or pension advice; the engine shows facts and ranges for review.",
    },
    calculator: {
      href: "/calculators/credit-points",
      label: { he: "נקודות זיכוי", en: "Credit points" },
    },
  },
  {
    slug: "new-immigrant-first-year",
    topic: "basics",
    minutes: 5,
    title: { he: "עולה חדש: השנה הראשונה בישראל", en: "New immigrant: the first year in Israel" },
    summary: {
      he: "סל קליטה, נקודות זיכוי, דיור ומסמכים שכדאי לרכז במקום אחד.",
      en: "Absorption basket, credit points, housing and documents worth keeping in one place.",
    },
    sections: [
      {
        heading: { he: "מה מגיע בשנה הראשונה", en: "What applies in the first year" },
        body: [
          {
            he: "בדקו סל קליטה והטבות עולה, נקודות זיכוי והטבות מס, סיוע בשכר דירה והטבות דיור לפי תאריך העלייה.",
            en: "Check the absorption basket and aliyah benefits, credit points and tax benefits, rent assistance and housing benefits by aliyah date.",
          },
          {
            he: "רשמו את תאריך העלייה בפרופיל ושמרו תעודת עולה ואישורי מגורים. המעקב עוזר לא לפספס מועדים.",
            en: "Record the aliyah date in the profile and keep the immigrant certificate and residency confirmations. A tracker helps avoid missed dates.",
          },
        ],
      },
    ],
    takeaway: {
      he: "הזכאות המדויקת נקבעת על ידי הרשויות; Penny מציגה מה לבדוק ומה חסר.",
      en: "Exact eligibility is set by the authorities; Penny shows what to check and what is missing.",
    },
    calculator: {
      href: "/calculators/rights",
      label: { he: "בדיקת זכויות", en: "Benefits check" },
    },
  },
  {
    slug: "separation-two-households",
    topic: "family",
    minutes: 6,
    title: {
      he: "פרידה ושני בתים: תקציב, ילדים ומסמכים",
      en: "Separation and two households: budget, children and documents",
    },
    summary: {
      he: "איך מחלקים הוצאות משותפות בלי לקבוע מזונות, ומה לאסוף לפני פגישה.",
      en: "How to split shared costs without setting child support, and what to collect before a meeting.",
    },
    sections: [
      {
        heading: { he: "בטיחות ותזרים קודם", en: "Safety and cash flow first" },
        body: [
          {
            he: "ודאו גישה לחשבון בנק, למסמכים ולמקום מגורים. ואז חשבו תקציב נפרד לכל בית, כולל הוצאות ילדים משותפות.",
            en: "Confirm access to a bank account, documents and housing. Then build a separate budget for each home, including shared child costs.",
          },
          {
            he: "Penny אינה קובעת מזונות או חלוקה משפטית. היא עוזרת להציג את המספרים לפני פגישה עם עורך דין או מגשר.",
            en: "Penny does not determine child support or a legal split. It helps present the numbers before a meeting with a lawyer or mediator.",
          },
        ],
      },
    ],
    takeaway: {
      he: "רכזו מסמכים וקבלות; המחלוקת המשפטית נפתרת מחוץ לאפליקציה.",
      en: "Gather documents and receipts; the legal dispute is resolved outside the app.",
    },
    calculator: {
      href: "/calculators/rights",
      label: { he: "בדיקת זכויות", en: "Benefits check" },
    },
  },
  {
    slug: "pension-fee-impact",
    topic: "retirement",
    minutes: 4,
    title: {
      he: "דמי ניהול בפנסיה: כמה זה באמת עולה?",
      en: "Pension fees: what they actually cost",
    },
    summary: {
      he: "איך מתרגמים הפרש דמי ניהול לפער צבירה לאורך השנים, ומה אינו נכלל בחישוב.",
      en: "How a fee difference becomes a balance gap over time, and what the calculation leaves out.",
    },
    sections: [
      {
        heading: { he: "הפער מצטבר", en: "The gap compounds" },
        body: [
          {
            he: "הפרש קטן בדמי הניהול נצבר על כל הצבירה ועל ההפקדות לאורך שנים. מחשבון השפעת דמי הניהול מציג פער צבירה והנחות חישוב.",
            en: "A small fee difference compounds over the balance and deposits for years. The fee-impact calculator shows a balance gap and its assumptions.",
          },
          {
            he: "החישוב אינו תחזית ואינו כולל מס, ביטוח או שינוי מסלול. השוואת קרנות מוצגת לפי מטרה שבחרתם, בלי דירוג בתשלום.",
            en: "The projection is not a forecast and excludes tax, insurance or track changes. Fund comparison follows the objective you choose, with no paid ranking.",
          },
        ],
      },
    ],
    takeaway: {
      he: "בדקו דמי ניהול פעם בשנה, אבל אל תשכחו מסלול, סיכון ונזילות.",
      en: "Review fees once a year, but do not ignore track, risk and liquidity.",
    },
    calculator: {
      href: "/calculators/track",
      label: { he: "השפעת דמי ניהול", en: "Fee impact" },
    },
  },
  {
    slug: "insurance-state-first",
    topic: "family",
    minutes: 5,
    title: {
      he: "ביטוח: קודם הכיסוי הציבורי והמעסיק",
      en: "Insurance: public and employer cover first",
    },
    summary: {
      he: "למה לא מסמנים פער לפני שסופרים סל בריאות, ביטוח משלים וכיסוי פנסיה, ואיך מזהים כפילויות.",
      en: "Why no gap is flagged before counting the health basket, supplemental cover and pension cover, and how to spot duplication.",
    },
    sections: [
      {
        heading: { he: "כיסוי קיים נספר ראשון", en: "Existing cover counts first" },
        body: [
          {
            he: "סל הבריאות, ביטוח משלים, קצבת נכות וכיסוי חיים בפנסיה נספרים לפני ביטוח פרטי. פוליסה פרטית אינה פער אם הכיסוי הציבורי כבר מכסה את הצורך.",
            en: "The health basket, supplemental cover, disability pension and pension life cover are counted before private cover. A private policy is not a gap if public cover already meets the need.",
          },
          {
            he: "כפילויות אפשריות, כמו ניתוחים פרטיים לצד ביטוח משלי או קרן השתלמות מול פנסיה, מוצגות לבדיקה ולא מבוטלות אוטומטית.",
            en: "Possible duplicates, such as private surgery alongside supplemental cover or study fund versus pension, are shown for review and never cancelled automatically.",
          },
        ],
      },
    ],
    takeaway: {
      he: "Penny אינה מוכרת ביטוח ואינה נותנת ייעוץ; ההחלטה עם יועץ מורשה.",
      en: "Penny does not sell insurance or give advice; decide with a licensed adviser.",
    },
    calculator: {
      href: "/calculators/rights",
      label: { he: "ביטוחים וכפילויות", en: "Insurance and duplicates" },
    },
  },
  {
    slug: "rights-application-tracker",
    topic: "family",
    minutes: 3,
    title: {
      he: "מעקב בקשות: מסמכים, תזכורות וסטטוס",
      en: "Application tracker: documents, reminders and status",
    },
    summary: {
      he: "איך לתרגם תוצאות בדיקה למעקב מסודר ולמה זה עוזר לא לפספס מועדים.",
      en: "How to turn check results into an orderly tracker and why it helps avoid missed dates.",
    },
    sections: [
      {
        heading: { he: "מסמכים ואז הגשה", en: "Documents, then submission" },
        body: [
          {
            he: "לכל זכות אפשר לסמן מסמכים מוכנים, הוגשה, ממתינה, אושרה או נדחתה, עם תאריך המשך והערות.",
            en: "For each right you can mark documents ready, submitted, waiting, approved or denied, with a follow-up date and notes.",
          },
          {
            he: "המעקב נשמר במסד ואינו שולח הודעה לגוף. אם נדחו, בדקו את הנימוק והאם אפשר להגיש ערר.",
            en: "The tracker stays in the database and does not send a notice to the authority. If denied, review the reason and whether an appeal is possible.",
          },
        ],
      },
    ],
    takeaway: {
      he: "המעקב אינו קובע זכאות; הוא מונע שכחה של מסמכים ומועדים.",
      en: "The tracker does not determine eligibility; it prevents forgotten documents and dates.",
    },
    calculator: {
      href: "/calculators/rights",
      label: { he: "בדיקת זכויות", en: "Benefits check" },
    },
  },
  {
    slug: "whats-new-in-5-0",
    topic: "basics",
    minutes: 3,
    title: { he: "מה חדש ב-Penny 5.0", en: "What is new in Penny 5.0" },
    summary: {
      he: "משק בית 360, ביטוח 360, פנסיה, חיבורים ו-PostgreSQL: סקירה קצרה בלי להבטיח יותר מדי.",
      en: "Household 360, Insurance 360, pension, connections and PostgreSQL: a short overview with no hype.",
    },
    sections: [
      {
        heading: { he: "מה השתנה", en: "What changed" },
        body: [
          {
            he: "Penny 5.0 עוברת לאחסון PostgreSQL בלבד, מוסיפה פרופילי משק בית עם עובדות ופרטיות, ומרחיבה את חיבור RiseUp לקריאת כל סוגי הנתונים הנתמכים.",
            en: "Penny 5.0 moves to PostgreSQL-only storage, adds household profiles with facts and privacy, and extends the RiseUp connection to every supported read endpoint.",
          },
          {
            he: "זכויות, ביטוח ופנסיה מוצגים עם מקור, תאריך ואי-ודאות. אין כאן הבטחות: כל הערכה היא בדיקה ראשונית.",
            en: "Rights, insurance and pension are shown with a source, date and uncertainty. There are no promises: every estimate is an initial check.",
          },
        ],
      },
    ],
    takeaway: {
      he: "התחילו ממשק בית 360, ואז עברו על הזכויות והביטוחים.",
      en: "Start with Household 360, then review rights and insurance.",
    },
    calculator: {
      href: "/calculators/rights",
      label: { he: "בדיקת זכויות", en: "Benefits check" },
    },
  },
];
