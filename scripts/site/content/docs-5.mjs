// Deep documentation, part 5: 5.0 Household 360 pages. Hebrew and English in one change; every page
// follows the reference shape and links only to pages that exist.

export const SECTIONS = [];

export const PAGES = [
  {
    slug: "household-360-and-profiles",
    section: "household",
    order: 36,
    level: "start",
    related: ["household-and-profiles", "privacy-and-security", "rights-and-national-insurance"],
    features: ["household", "privacy"],
    guides: ["monthly-family-budget"],
    he: {
      title: "משק בית 360 ופרופילים",
      desc: "פרופיל לכל בן משק בית, עובדות נורמליות, פרטיות מול בן/בת זוג, מצב שני בתים ומה משותף עם מסמכים ואישורים.",
      h1: "משק בית 360: פרופיל לכל אדם, לא תיק אחד לכולם.",
      lead: "משק בית 360 מפריד בין אנשים, עובדות ותלויות. כל בן משק בית מקבל פרופיל עם עובדות מסווגות, נראות מוגדרת ואישורים מפורשים.",
      sections: [
        {
          h: "למה פרופיל לכל אדם",
          p: "משק בית אחד יכול לכלול זוג, ילדים, הורה קשיש או מטופל. כל אחד מהם כברת גיל, הכנסה, שירות וצרכים שונים. Penny שומרת פרופיל נפרד לכל בן משק בית ומחברת ביניהם רק לצורך תכנון משק הבית.",
        },
        {
          h: "עובדות נורמליות",
          p: "עובדה היא מפתח קבוע וערך (למשל income.monthly או children.count). Penny אינה שומרת מספרי זהות, תיקים רפואיים או סיסמאות בנק במערכת העובדות.",
          list: [
            "עובדות רגילות נשמרות במסד PostgreSQL עם הפרדה בין סביבות.",
            "עובדות רגישות מוצפנות ואינן מוצגות ביומנים, בהתראות או בייצוא לשותף.",
            "תשובת 'לא יודע' היא תשובה תקפה ומשאירה את הזכות בסטטוס חסרים נתונים.",
          ],
        },
        {
          h: "פרטיות מול בן או בת זוג",
          p: "ברירת המחדל היא פרופיל נפרד. צפייה משותפת דורשת הגדרת נראות או אישור מפורש לעובדה מסוימת. מצב שני בתים מאפשר להחזיק בתי אב נפרדים תחת משק בית אחד בלי לאבד היסטוריה.",
          table: {
            caption: "נראות עובדות",
            head: ["הגדרה", "מה בן/בת הזוג רואים"],
            rows: [
              ["פרטי", "כלום עד אישור"],
              ["תיאור", "רק סיכום או טווח"],
              ["משותף", "העובדות לפי כללי הפרטיות"],
              ["מטפל", "עובדות תפעוליות בלבד"],
            ],
          },
        },
        {
          h: "מקרים קצה",
          p: "הורה שומר לסירוגין, ילד בגיר, פרידה עם בתים נפרדים או מטפל חיצוני — כולם מיוצגים כצירופי מימדים ולא כתבניות נפרדות. שינוי מצב משפחתי מעדכן גם את ההצעות והמסלולים הקשורים.",
        },
      ],
      faq: [
        [
          "האם חייבים למלא את כל השדות?",
          "לא. אפשר להשאיר 'לא ידוע', והמערכת תציג מה חסר לפני שהיא מציעה בדיקה.",
        ],
        [
          "האם בן/בת זוג רואים את כל ההוצאות?",
          "לא. ברירת המחדל היא פרופילים נפרדים וצפייה לפי נראות או אישור.",
        ],
        [
          "איפה נשמרים הנתונים?",
          "במסד PostgreSQL של Penny; ראו עמוד אחסון PostgreSQL, גיבוי ושחזור.",
        ],
      ],
      sources: [
        ["אבטחה", "docs/security.md"],
        ["משק בית", "docs/features.md"],
      ],
    },
    en: {
      title: "Household 360 and profiles",
      desc: "A profile per household member, normalized facts, partner privacy, two-household mode, and what is shared with documents and grants.",
      h1: "Household 360: a profile for every person, not one file for everyone.",
      lead: "Household 360 separates people, facts and dependants. Each member gets a profile with categorized facts, defined visibility and explicit grants.",
      sections: [
        {
          h: "Why one profile per person",
          p: "One household can include a couple, children, an older parent or a person being cared for. Each has a different age, income, service and needs. Penny keeps a separate profile per member and joins them only for household planning.",
        },
        {
          h: "Normalized facts",
          p: "A fact is a stable key and a value (for example income.monthly or children.count). Penny never stores national ID numbers, medical records or bank passwords in the fact graph.",
          list: [
            "Regular facts live in PostgreSQL with workspace isolation.",
            "Sensitive facts are encrypted and excluded from logs, push notifications and partner exports.",
            "An 'unknown' answer is valid and keeps the right in a needs-facts state.",
          ],
        },
        {
          h: "Partner privacy",
          p: "The default is a separate profile. Shared viewing requires setting visibility or granting access to a specific fact. Two-household mode keeps two separate households under one workspace without losing history.",
          table: {
            caption: "Fact visibility",
            head: ["Setting", "What a partner sees"],
            rows: [
              ["Private", "Nothing until granted"],
              ["Summary", "Only a summary or range"],
              ["Shared", "Facts under the privacy rules"],
              ["Caregiver", "Operational facts only"],
            ],
          },
        },
        {
          h: "Edge cases",
          p: "Alternating custody, an adult child, a separation with two homes or an external caregiver are all represented as dimension combinations rather than separate templates. A change in family status also updates related suggestions and playbooks.",
        },
      ],
      faq: [
        [
          "Do I have to fill every field?",
          "No. You can leave 'unknown', and the app shows what is missing before suggesting a check.",
        ],
        [
          "Does a partner see every expense?",
          "No. Separate profiles and visibility or explicit grants are the default.",
        ],
        [
          "Where is the data stored?",
          "In Penny's PostgreSQL database; see the PostgreSQL storage page.",
        ],
      ],
      sources: [
        ["Security", "docs/security.md"],
        ["Household", "docs/features.md"],
      ],
    },
  },
  {
    slug: "rights-and-national-insurance",
    section: "israeli",
    order: 37,
    level: "mid",
    related: ["tax-and-benefits", "benefits", "household-360-and-profiles"],
    features: ["tools", "table"],
    guides: ["monthly-family-budget"],
    he: {
      title: "זכויות וביטוח לאומי",
      desc: "איך Penny מעריכה זכאות, מציגה נתונים חסרים, טווחים ומסמכים, מנהלת מעקב בקשות ואינה קובעת זכאות.",
      h1: "זכויות וביטוח לאומי: בדיקה ראשונית עם מקור ואי-ודאות גלויה.",
      lead: "עמוד הזכויות מציג לכל בן משק בית מה שווה לבדוק, מה חסר, מה טווח ההערכה ואיפה המקור הרשמי. זו אינה קביעת זכאות.",
      sections: [
        {
          h: "איך מחושבת הערכה",
          p: "המנוע מריץ כללי תנאי על העובדות הידועות. אם התנאי מתקיים מוצג looks_eligible או likely; אם חסרים נתונים מוצג needs_facts עם רשימת החסרים; אם אין התאמה מוצג not_applicable.",
        },
        {
          h: "טווחים ומסמכים",
          p: "לכל זכות יש מדיניות הערכה: טווח בשקלים, נוסחה או 'לא ניתן להעריך' עם סיבה. לצד כל זכות מוצגים המסמכים הנדרשים והקישור הרשמי הרלוונטי.",
          list: [
            "ההערכות מבוססות על לוח שנתי מתויג בשנה.",
            "אין להסתמך על הטווח כקביעה; יש לאמת מול הגוף הרשמי.",
            "תשלום שכבר מתקבל מסומן already_receiving.",
          ],
        },
        {
          h: "מעקב בקשות",
          p: "אפשר לסמן לכל זכות מסמכים מוכנים, הוגשה, ממתינה, אושרה, נדחתה או שולמה, עם תזכורת ותאריך המשך. המעקב נשמר במסד ואינו שולח הודעה אוטומטית לגוף.",
        },
        {
          h: "מקרי קצה",
          p: "זכויות נדירות מוצגות כמידע בלבד עם סיבה מפורשת. זכות שלא רלוונטית לא נעלמת מהקטלוג; היא מסומנת not_applicable כדי שתיעוד הכיסוי יישאר שלם.",
        },
      ],
      faq: [
        [
          "האם Penny קובעת שאני זכאי?",
          "לא. התוצאה היא בדיקה ראשונית עם מקור ותאריך, ונדרש אימות מול הגורם הרשמי.",
        ],
        [
          "למה חסרים לי נתונים?",
          "המנוע מציג בדיוק את השדות החסרים כדי להשלים; אפשר להשאיר 'לא ידוע'.",
        ],
        [
          "מאיפה מגיעים הסכומים?",
          "מלוח השנתי המתויג; כשהסכום תלוי בגוף הרשמי מוצג 'לא ניתן להעריך' עם סיבה.",
        ],
      ],
      sources: [
        ["זכויות והטבות", "docs/features.md"],
        ["מקור רשמי", "https://www.btl.gov.il/benefits/Pages/default.aspx"],
      ],
    },
    en: {
      title: "Rights and National Insurance",
      desc: "How Penny estimates eligibility, shows missing facts, ranges and documents, tracks applications, and never determines eligibility.",
      h1: "Rights and National Insurance: a sourced pre-check with visible uncertainty.",
      lead: "The rights page shows each household member what is worth checking, what is missing, the estimate range and the official source. This is not an eligibility determination.",
      sections: [
        {
          h: "How the estimate is computed",
          p: "The engine evaluates rule conditions against known facts. A match shows looks_eligible or likely; missing facts show needs_facts with the list; no match shows not_applicable.",
        },
        {
          h: "Ranges and documents",
          p: "Every right has an estimate policy: a shekel range, a formula or 'cannot estimate' with a reason. Required documents and the official link are shown next to each result.",
          list: [
            "Estimates use a year-versioned rate table.",
            "Treat the range as an estimate, not a determination, and confirm with the official body.",
            "A benefit already received is marked already_receiving.",
          ],
        },
        {
          h: "Application tracker",
          p: "For each right you can track documents ready, submitted, waiting, approved, denied or paid, with a follow-up date and notes. The tracker stays in the database and never sends a notice to the authority automatically.",
        },
        {
          h: "Edge cases",
          p: "Rare rights are shown as information only with an explicit reason. A non-applicable item stays in the catalog as not_applicable so the coverage record remains complete.",
        },
      ],
      faq: [
        [
          "Does Penny determine that I am eligible?",
          "No. The result is an initial check with source and date; confirmation with the official body is required.",
        ],
        [
          "Why are facts missing?",
          "The engine lists exactly which fields are needed; you can also answer 'unknown'.",
        ],
        [
          "Where do the amounts come from?",
          "From the year-versioned rate table; when only the authority can set the amount, Penny says it cannot estimate and gives a reason.",
        ],
      ],
      sources: [
        ["Rights and benefits", "docs/features.md"],
        ["Official source", "https://www.btl.gov.il/benefits/Pages/default.aspx"],
      ],
    },
  },
  {
    slug: "insurance-360",
    section: "wealth",
    order: 38,
    level: "mid",
    related: [
      "insurance-and-family-document",
      "household-360-and-profiles",
      "backup-restore-export",
    ],
    features: ["insurance", "household"],
    guides: ["insurance-and-family-document"],
    he: {
      title: "ביטוח 360",
      desc: "כיסוי ציבורי קודם: תנאי פוליסה, צרכים לפי סוג, כפילויות, חידושים ותביעות, בלי מכירה או ייעוץ.",
      h1: "ביטוח 360: קודם הכיסוי הציבורי והמעסיק, אחר כך מה חסר.",
      lead: "ביטוח 360 אינו מוכר פוליסות ואינו נותן ייעוץ. הוא מסדר את מה שכבר קיים, מחשב כיסוי ציבורי ומעסיק קודם, ומסמן פערים או כפילויות לבדיקה.",
      sections: [
        {
          h: "כיסוי ציבורי נספר ראשון",
          p: "לפני סימון פער נספרים סל הבריאות, הביטוח המשלים, קצבת נכות, כיסוי המעסיק וכיסוי החיים בפנסיה. פוליסה פרטית אינה פער אם הכיסוי הציבורי או הפנסיוני כבר מכסה את הצורך.",
        },
        {
          h: "תנאי פוליסה ותביעות",
          p: "לכל פוליסה אפשר לשמור סכום ביטוח, השתתפות עצמית, תקופת המתנה, חריגים, הצמדה, הטבות מס, מוטבים ותאריך חידוש. תביעות מנוהלות עם סטטוס ומסמכים.",
          list: [
            "כפילויות אפשריות מוצגות לבדיקה, לא כביטול אוטומטי.",
            "סוגי ביטוח נדירים מוצגים כמידע עם סיבה מפורשת.",
            "סוגי ביטוח בריאות והכנסה חייבים לרשום כיסוי ציבורי קודם.",
          ],
        },
        {
          h: "מקרי קצה",
          p: "רכב בבעלות או דירה בבעלות משנים את הצורך. כשאין מידע על בעלות, הצורך מוצג כלא ודאי ולא כפער. תקציב הפרמיות מוצג מול ההכנסה בלי המלצה.",
        },
        {
          h: "מה penny לא עושה",
          p: "Penny אינה סוכנת, אינה מוכרת ביטוח ואינה קובעת כיסוי. ההחלטה על רכישה, ביטול או שינוי פוליסה שייכת לכם וליועץ מורשה.",
        },
      ],
      faq: [
        [
          "האם Penny ממליצה לקנות ביטוח?",
          "לא. היא מציגה כיסוי קיים, פערים אפשריים וכפילויות, בלי המלצות או מכירה.",
        ],
        [
          "מה נחשב כיסוי ציבורי?",
          "סל הבריאות, ביטוח משלים, נכות כללית, נפגעי עבודה, גמלת סיעוד וכיסוי חיים בפנסיה, לפי המקרה.",
        ],
        [
          "אפשר לייבא פוליסות?",
          "אפשר להזין תנאים ידנית ולייבא דוחות לפי המסלולים הנתמכים; כל שינוי נשמר עם ביקורת.",
        ],
      ],
      sources: [
        ["ביטוחים", "docs/features.md"],
        ["אבטחה", "docs/security.md"],
      ],
    },
    en: {
      title: "Insurance 360",
      desc: "State cover first: policy terms, needs by type, overlaps, renewals and claims, with no selling or advice.",
      h1: "Insurance 360: public and employer cover first, then what may be missing.",
      lead: "Insurance 360 does not sell policies or give advice. It organizes what already exists, counts state and employer cover first, and flags gaps or overlaps for review.",
      sections: [
        {
          h: "Public cover is counted first",
          p: "Before any gap is flagged, the engine counts the statutory health basket, HMO supplemental cover, disability pension, employer cover and pension life cover. A private policy is not a gap when state or pension cover already meets the need.",
        },
        {
          h: "Policy terms and claims",
          p: "Each policy can store sum insured, deductible, waiting period, exclusions, indexation, tax recognition, beneficiaries and renewal date. Claims are tracked by status and documents.",
          list: [
            "Possible overlaps are shown for review, not cancelled automatically.",
            "Rare insurance types are shown as information with an explicit reason.",
            "Health and income types must list state-first cover.",
          ],
        },
        {
          h: "Edge cases",
          p: "Owning a car or a home changes the need. When ownership is unknown, the need is unclear rather than a gap. Premium spend is shown against income with no recommendation.",
        },
        {
          h: "What Penny does not do",
          p: "Penny is not an agent, does not sell insurance and does not determine cover. Buying, cancelling or changing a policy is your decision with a licensed adviser.",
        },
      ],
      faq: [
        [
          "Does Penny recommend buying insurance?",
          "No. It shows existing cover, possible gaps and overlaps without advice or selling.",
        ],
        [
          "What counts as state cover?",
          "The health basket, supplemental cover, general disability, work injury, long-term care allowance and pension life cover as applicable.",
        ],
        [
          "Can I import policies?",
          "You can enter terms manually and import reports through supported routes; every change is audited.",
        ],
      ],
      sources: [
        ["Insurance", "docs/features.md"],
        ["Security", "docs/security.md"],
      ],
    },
  },
  {
    slug: "pension-and-savings-comparison",
    section: "wealth",
    order: 39,
    level: "mid",
    related: ["pension", "retirement-tools", "riseup-connection"],
    features: ["pension", "investments"],
    guides: ["import-your-pension-report"],
    he: {
      title: "השוואת פנסיה וחיסכון",
      desc: "השפעת דמי ניהול, מסלולים, סיכון, מס, קישור בלבד ל-mygemel עד הסכם נתונים ואין תוצאות בתשלום.",
      h1: "השוואת פנסיה: סינון לפי אילוצים, מיון לפי מטרה שבחרתם.",
      lead: "השוואה שומרת על שלוש הבטחות: אין דירוג בתשלום, מידע חסר אינו אפס, וכל מקור מוצג עם תווית ותאריך.",
      sections: [
        {
          h: "איך עובד הסינון והמיון",
          p: "קודם מסננים לפי מעטפת, כשרות, שריעה, סיכון, נזילות, אופק והרכב ביטוחי. לאחר מכן ממיינים לפי מטרה שבחרתם: דמי ניהול, תשואה לתקופה, שארפ או גודל קרן. אין ציון 'הטוב ביותר' נסתר.",
          list: [
            "ערך חסר מוצג כ'לא זמין' ולעולם לא כאפס.",
            "תגמול או שותפות לעולם אינם משפיעים על הסינון או המיון.",
            "השינוי בסדר נובע רק מאילוצים או מתקופת הנתונים.",
          ],
        },
        {
          h: "השפעת דמי ניהול",
          p: "מחשבון השפעת דמי הניהול מציג הפרש בש״ח, פער צבירה, תקופה והנחות חישוב. הוא אינו תחזית ואינו כולל מיסוי או שינוי מסלול.",
        },
        {
          h: "mygemel בקישור בלבד",
          p: "ל-mygemel אין חוזה API ציבורי מאומת. ברירת המחדל היא קישור יוצא בלבד עם תווית ברורה. רק כשקיים תצלום נתונים מורשה עם ייחוס, אפשר להציג השוואה.",
        },
        {
          h: "מקרי קצה",
          p: "תצלום שפג תוקפו אינו מוצג כנתון עדכני. כשההשוואה אינה זמינה, העמוד עדיין מציג את המוצרים שלכם ואת הקישור החוצה, בלי דירוג.",
        },
      ],
      faq: [
        [
          "למה אין כאן דירוג?",
          "בחרתם את מטרת המיון. Penny אינה מסמנת 'טוב ביותר' ואינה משתמשת בתגמול.",
        ],
        [
          "מה קורה בלי נתוני API?",
          "מוצגים המוצרים שלכם וקישור החוצה ל-mygemel, בלי השוואת דמי ניהול מזויפת.",
        ],
        [
          "האם דמי ניהול הם הכל?",
          "לא. יש לשקול מסלול, סיכון, נזילות, ביטוח, מס ומעטפת; המחשבון מציג רק את השפעת דמי הניהול.",
        ],
      ],
      sources: [
        ["פנסיה", "docs/features.md"],
        ["השקעות", "docs/features.md"],
      ],
    },
    en: {
      title: "Pension and savings comparison",
      desc: "Fee impact, tracks, risk, tax, link-only mygemel until a data agreement exists, and no paid ranking.",
      h1: "Pension comparison: filter by constraints, order by the objective you chose.",
      lead: "The comparison keeps three promises: no paid ranking, missing data is never zero, and every source is shown with a label and a date.",
      sections: [
        {
          h: "How filtering and ordering work",
          p: "First the engine filters by wrapper, kosher, sharia, risk, liquidity, horizon and insurance component. Then it orders by the objective you chose: fees, period return, Sharpe or fund size. There is no hidden 'best' score.",
          list: [
            "A missing value is shown as not available and is never zero.",
            "Compensation or partnership never affects filtering or ordering.",
            "The order changes only with constraints or the data period.",
          ],
        },
        {
          h: "Fee impact",
          p: "The fee-impact calculator shows the shekel difference, projected balance gap, period and assumptions. It is not a forecast and excludes tax and track changes.",
        },
        {
          h: "mygemel link-only",
          p: "mygemel has no verified public API contract. The default is an outbound link with clear wording. Only a licensed snapshot with attribution allows a data comparison.",
        },
        {
          h: "Edge cases",
          p: "An expired snapshot is not shown as current. When a comparison is unavailable, the page still shows your products and the outbound link with no ranking.",
        },
      ],
      faq: [
        [
          "Why is there no ranking?",
          "You chose the sort objective. Penny does not mark a 'best' fund and does not use compensation.",
        ],
        [
          "What happens without API data?",
          "Your products and an outbound mygemel link are shown, without a fabricated fee comparison.",
        ],
        [
          "Are fees the whole picture?",
          "No. Track, risk, liquidity, insurance, tax and wrapper matter too; the calculator shows only the fee effect.",
        ],
      ],
      sources: [
        ["Pension", "docs/features.md"],
        ["Investments", "docs/features.md"],
      ],
    },
  },
  {
    slug: "riseup-connection",
    section: "data",
    order: 40,
    level: "mid",
    related: ["bank-sync", "connections-and-libraries", "privacy-and-security"],
    features: ["banks", "privacy"],
    guides: ["connect-your-first-bank"],
    he: {
      title: "חיבור RiseUp",
      desc: "כל סקופי הקריאה, אסימון ל-30 יום, קריאה בלבד, מה נקרא ומה לעולם אינו נשלח.",
      h1: "חיבור RiseUp: אסימון אישי משלכם, קריאה בלבד.",
      lead: "RiseUp הוא מקור ליבה דרך API הרשמי עם אסימון גישה אישי (PAT). Penny מבקשת רק סקופי קריאה ומעולם אינה כותבת ל-RiseUp.",
      sections: [
        {
          h: "מה נקרא",
          p: "באמצעות ה-PAT נקראים תנועות, תקציב, תזרים, הוצאות קבועות, יתרות נוכחיות/היסטוריות/עתידיות, משכנתאות, הלוואות, חיסכון, השקעות, גרסה אחרונה ובנצ'מרקים אופציונליים.",
        },
        {
          h: "סקופים ואסימונים",
          p: "האסימון פג אחרי 30 יום. אם חסר סקופ, הנתון הזה מוצג כ'לא מחובר' והשאר ממשיכים לפעול. אסימון שפג (401) דורש חיבור מחדש; חסר סקופ (403) דורש אסימון חדש עם הסקופ.",
          table: {
            caption: "סקופי קריאה",
            head: ["סקופ", "מה מכסה"],
            rows: [
              ["budget:read", "תנועות, תקציב, תזרים והוצאות קבועות"],
              ["balances:read", "יתרות נוכחיות, היסטוריה ועתיד"],
              ["mortgages:read", "משכנתאות"],
              ["loans:read", "הלוואות"],
              ["savings-investments:read", "חיסכון והשקעות"],
              ["benchmarks:read", "הקשר שוק אופציונלי, כבוי כברירת מחדל"],
            ],
          },
        },
        {
          h: "מה לעולם אינו נשלח",
          p: "Penny אינה מבקשת budget:write ואינה קוראת לכלי MCP שאינם לקריאה. אין שליחת פידבק ואין שימוש בהקשר של RiseUp.",
        },
        {
          h: "מגבלות קצב",
          p: "המגבלה היא 60 בקשות בדקה ו-1000 ביום. הסנכרון שולף כל משאב בקריאה אחת מרוכזת, עוצר מיד בעת 401 או 429, וממשיך בסקופים החסרים בנפרד.",
        },
      ],
      faq: [
        [
          "מה עושים כשחסר סקופ?",
          "מנפיקים אסימון חדש עם הסקופ החסר ומבטלים את הישן; הנתונים האחרים ממשיכים לעבוד.",
        ],
        ["האם Penny כותבת ל-RiseUp?", "לא. אין שום בקשת כתיבה ואף סקופ כתיבה אינו מועבר בקוד."],
        ["מה קורה כשהאסימון פג?", "מוצג reconnect; הסנכרון נעצר ואינו ממשיך עם נתונים ישנים."],
      ],
      sources: [
        ["חיבורים", "docs/connections.md"],
        ["אבטחה", "docs/security.md"],
      ],
    },
    en: {
      title: "RiseUp connection",
      desc: "Every read scope, the 30-day token, read-only access, what is read and what is never requested.",
      h1: "RiseUp connection: your own personal token, read-only.",
      lead: "RiseUp is a core source through its official API with a personal access token (PAT). Penny requests read scopes only and never writes to RiseUp.",
      sections: [
        {
          h: "What is read",
          p: "With the PAT Penny reads transactions, budget, cashflow, recurring charges, current/history/future balances, mortgages, loans, savings, investments, latest version and optional benchmarks.",
        },
        {
          h: "Scopes and tokens",
          p: "The token expires after 30 days. A missing scope marks that data type as 'not connected' while the rest keeps working. An expired token (401) needs reconnect; a missing scope (403) needs a new token with that scope.",
          table: {
            caption: "Read scopes",
            head: ["Scope", "Covers"],
            rows: [
              ["budget:read", "Transactions, budget, cashflow and recurring charges"],
              ["balances:read", "Current, history and future balances"],
              ["mortgages:read", "Mortgages"],
              ["loans:read", "Loans"],
              ["savings-investments:read", "Savings and investments"],
              ["benchmarks:read", "Optional market context, off by default"],
            ],
          },
        },
        {
          h: "What is never sent",
          p: "Penny never requests budget:write and never calls any non-read MCP tool. There is no feedback-sending call and no RiseUp context tool.",
        },
        {
          h: "Rate limits",
          p: "The limits are 60 requests per minute and 1000 per day. Sync reads each resource in one bounded call, stops immediately on 401 or 429, and handles missing scopes separately.",
        },
      ],
      faq: [
        [
          "What do I do when a scope is missing?",
          "Mint a new token with the missing scope and revoke the old one; the other data types keep working.",
        ],
        [
          "Does Penny write to RiseUp?",
          "No. No write request exists and no write scope is requested by code.",
        ],
        [
          "What happens when the token expires?",
          "Reconnect is shown; sync stops and does not keep showing old data as current.",
        ],
      ],
      sources: [
        ["Connections", "docs/connections.md"],
        ["Security", "docs/security.md"],
      ],
    },
  },
  {
    slug: "connections-and-libraries",
    section: "data",
    order: 41,
    level: "mid",
    related: ["bank-sync", "riseup-connection", "import-files"],
    features: ["banks", "import"],
    guides: ["connect-your-first-bank", "import-statements-and-smart-sheet"],
    he: {
      title: "חיבורים וספריות",
      desc: "ספריות סקרייפר, RiseUp, ספקי BYOP, MoneyMatter וייצוא Accounter/Caspion, ואיך בוחרים מנוע.",
      h1: "חיבורים וספריות: מי מחזיק במה, ואיזו דרך מתאימה לכם.",
      lead: "כל מקור נרשם עם סוג אימות, מגבלות, עלות, קושי התקנה ובעלות על הרישיון. Penny עצמה אינה ספק בנקאות פתוחה.",
      sections: [
        {
          h: "שכבת המקורות",
          p: "מקור ליבה ישראלי (ספריות סקרייפר מקומיות) ומקור API (RiseUp עם אסימון אישי) הם שכבת הבסיס. מעליהם ספקי BYOP: אתם מביאים חשבון ואסימון משלכם, ו-Penny רק מתחברת אליהם.",
        },
        {
          h: "בחירת מנוע",
          p: "לאותו בנק או כרטיס עשויים להתאים כמה מנועי סקרייפר. כל מנוע מתואר עם יכולות, מגבלות, בעיות ידועות ורישיון. לפני החלפת מנוע מוצג דוח השוואה על חלון תאריכים חופף: אחוז התאמה, שורות חדשות, שורות ששונו וכפילויות אפשריות.",
          list: [
            "ההחלפה אינה מייבאת כפילויות בשקט.",
            "שורות שמזוהות לפי מזהה עסקה קודם כל.",
            "ניתן לבחור מקור ראשי לתנועות ומקור ראשי ליתרות לכל חשבון.",
          ],
        },
        {
          h: "שירותי צד שלישי",
          p: "Lunch Flow, SimpleFIN, Monobank, Enable Banking, Akahu, Walutomat, Plaid ו-Synci הם ספקי BYOP חיצוניים עם חשבון ותנאים משלהם. MoneyMatter מתווסף כאינטראופראביליות REST/MCP בקריאה בלבד, עם ייצוא אופציונלי באישור.",
        },
        {
          h: "גיבוי וייצוא",
          p: "קובץ CSV, JSON, YNAB ו-Google Sheets תמיד זמינים כחלופה. ייצוא MoneyMatter לכתיבה אינו אוטומטי ודורש אישור מפורש.",
        },
      ],
      faq: [
        [
          "מה זה BYOP?",
          "Bring Your Own Provider: אתם מביאים חשבון או אסימון משלכם לספק צד שלישי, ו-Penny אינה מתווכת ואינה מחזיקה את הנתונים אצלה.",
        ],
        [
          "מה קורה בעת החלפת מנוע?",
          "מוצג דוח השוואה; שורות חדשות או כפילויות אפשריות מוצגות לבדיקה לפני שמירה.",
        ],
        [
          "האם Penny מציעה בנקאות פתוחה?",
          "לא. חיבורים פתוחים קיימים רק כספקי BYOP חיצוניים עם חשבון משלכם.",
        ],
      ],
      sources: [
        ["חיבורים", "docs/connections.md"],
        ["ייבוא", "docs/importing.md"],
      ],
    },
    en: {
      title: "Connections and libraries",
      desc: "Scraper libraries, RiseUp, BYOP providers, MoneyMatter and Accounter/Caspion-derived exports, and how to choose an engine.",
      h1: "Connections and libraries: who provides what, and which route fits you.",
      lead: "Every source is registered with auth type, limits, cost, setup difficulty and licence ownership. Penny itself is not an open-banking provider.",
      sections: [
        {
          h: "Source layers",
          p: "Core Israeli (local scraper libraries) and core API (RiseUp with a personal token) are the base layer. BYOP providers sit above: you bring your own account and token, and Penny connects to them.",
        },
        {
          h: "Choosing an engine",
          p: "The same bank or card may support several scraper engines. Each engine lists capabilities, limits, known issues and licence. Before switching, a dry-run comparison over an overlapping date window shows match rate, new rows, changed rows and likely duplicates.",
          list: [
            "A switch never silently imports duplicates.",
            "Rows match by transaction id first.",
            "You can choose a primary transaction source and a primary balance source per account.",
          ],
        },
        {
          h: "Third-party services",
          p: "Lunch Flow, SimpleFIN, Monobank, Enable Banking, Akahu, Walutomat, Plaid and Synci are external BYOP services with their own accounts and terms. MoneyMatter is added as read-only REST/MCP interop, with optional approved export.",
        },
        {
          h: "Fallback and export",
          p: "CSV, JSON, YNAB and Google Sheets exports are always available as a fallback. A MoneyMatter write export is never automatic and requires explicit approval.",
        },
      ],
      faq: [
        [
          "What is BYOP?",
          "Bring Your Own Provider: you bring your own account or token from a third-party service; Penny does not act as an intermediary or hold the data.",
        ],
        [
          "What happens when I switch engines?",
          "A comparison report is shown; new rows and likely duplicates are reviewed before anything is saved.",
        ],
        [
          "Does Penny offer open banking?",
          "No. Open-banking connections exist only as external BYOP providers with your own account.",
        ],
      ],
      sources: [
        ["Connections", "docs/connections.md"],
        ["Import", "docs/importing.md"],
      ],
    },
  },
  {
    slug: "postgresql-storage-backup-restore",
    section: "operations",
    order: 42,
    level: "mid",
    related: ["backup-restore-export", "data-locations-and-formats", "privacy-and-security"],
    features: ["anywhere", "privacy"],
    guides: ["backup-and-move-computers"],
    he: {
      title: "אחסון PostgreSQL, גיבוי ושחזור",
      desc: "PostgreSQL מוטמע או מופע עצמאי, ללא מסד מקומי ישן, קבצי גיבוי מוצפנים, תרגיל שחזור וייצוא.",
      h1: "אחסון PostgreSQL: בסיס נתונים אחד, גיבוי מוצפן ושחזור נבדק.",
      lead: "Penny 5.0 מריצה את כל הנתונים על PostgreSQL. אין מסד נתונים מקומי ישן ואין קאש מוצפן בנייד.",
      sections: [
        {
          h: "איפה רץ המסד",
          p: "ב-Desktop מוטמע PostgreSQL על loopback בתיקיית הנתונים של המשתמש. בהתקנה עצמית או Docker מתחברים למופע PostgreSQL חיצוני דרך PENNY_DATABASE_URL.",
        },
        {
          h: "גיבוי מוצפן",
          p: "הגיבוי מייצר dump בפורמט PostgreSQL ומצפין אותו במפתח נפרד. הגיבוי אינו נפתח בלי הסיסמה או המפתח.",
        },
        {
          h: "שחזור ותרגיל",
          p: "תרגיל השחזור מריץ שחזור מלא למסד זמני ומאמת טבלאות, ספירות וגרסאות מיגרציה. כל טבלה חדשה של 5.0 נכללת בתרגיל.",
          list: [
            "ייצוא JSON מלא זמין גם הוא, ללא סיסמאות או מפתחות.",
            "מחיקה מלאה דורשת אישור ואינה משאירה עותקים מקומיים.",
            "גרסאות קודמות לא נשמרות כפורמט פעיל.",
          ],
        },
        {
          h: "מקרי קצה",
          p: "החלפת PENNY_DATABASE_URL לכתובת ריקה יוצרת משק בית חדש. שחזור מגיבוי שנוצר בגרסה אחרת נבדק לפי גרסת המיגרציות, ואי התאמה נדחית עם שגיאה ברורה.",
        },
      ],
      faq: [
        [
          "האם עדיין יש קובץ מסד מקומי?",
          "לא. 5.0 משתמשת רק ב-PostgreSQL; כלי ייבוא חד-פעמי מ-v2.2 נמצא תחת tools/ ואינו נתיב ריצה.",
        ],
        ["איך מעבירים מחשב?", "באמצעות גיבוי מוצפן או ייצוא, ושחזור במחשב החדש עם אימות."],
        [
          "מה נכלל בתרגיל השחזור?",
          "כל הטבלאות והמיגרציות, כולל טבלאות 5.0 החדשות, עם השוואת ספירות.",
        ],
      ],
      sources: [
        ["סטטוס v3", "docs/v3/status.md"],
        ["אבטחה", "docs/security.md"],
      ],
    },
    en: {
      title: "PostgreSQL storage, backup and restore",
      desc: "Embedded or self-hosted PostgreSQL, no legacy local database, encrypted backup files, restore drill and export.",
      h1: "PostgreSQL storage: one database, encrypted backup and a tested restore.",
      lead: "Penny 5.0 runs all data on PostgreSQL. There is no legacy local database file and no encrypted cache in the mobile companion.",
      sections: [
        {
          h: "Where the database runs",
          p: "Desktop bundles PostgreSQL on loopback in the user's data folder. Self-hosted or Docker installs connect to an external PostgreSQL through PENNY_DATABASE_URL.",
        },
        {
          h: "Encrypted backup",
          p: "Backup creates a PostgreSQL custom-format dump and encrypts it with a separate key. The file does not open without the password or key.",
        },
        {
          h: "Restore and drill",
          p: "The restore drill restores into a temporary database and verifies tables, row counts and migration versions. Every new 5.0 table is included.",
          list: [
            "A full JSON export is also available, without passwords or keys.",
            "A full wipe requires confirmation and leaves no local copies.",
            "Older formats are not kept as an active store.",
          ],
        },
        {
          h: "Edge cases",
          p: "Changing PENNY_DATABASE_URL to an empty database creates a new household. Restoring a backup from another version is checked against the migration version, and a mismatch is rejected with a clear error.",
        },
      ],
      faq: [
        [
          "Is there still a legacy local database file?",
          "No. 5.0 uses PostgreSQL only; the one-time v2.2 importer lives under tools/ and is never a runtime path.",
        ],
        [
          "How do I move computers?",
          "Use the encrypted backup or export, then restore on the new computer with verification.",
        ],
        [
          "What does the restore drill cover?",
          "Every table and migration, including the new 5.0 tables, with row-count verification.",
        ],
      ],
      sources: [
        ["v3 status", "docs/v3/status.md"],
        ["Security", "docs/security.md"],
      ],
    },
  },
  {
    slug: "personal-cloud-deployment",
    section: "operations",
    order: 43,
    level: "mid",
    related: ["postgresql-storage-backup-restore", "privacy-and-security", "runs-anywhere"],
    features: ["anywhere", "privacy"],
    guides: ["backup-and-move-computers"],
    he: {
      title: "פריסה אישית בענן (Vercel + Neon)",
      desc: "איך מריצים את Penny בענן האישי שלכם עם PostgreSQL מנוהל, חשבון penny_app מוגבל, הגנת RLS, העלאות ב-PostgreSQL ו-cron מוגן, בלי לשתף נתונים עם פרויקט Penny.",
      h1: "Penny בענן האישי שלכם: Vercel + Neon, בלי שירות מתארח.",
      lead: "אפשר להריץ את Penny בענן פרטי בחשבונות Vercel ו-Neon שלכם. המאגר לא מספק שירות ולא אוסף נתונים; הנתונים נשארים במסד שלכם, והענן מציג במכוון רק את היכולות שעובדות ב-serverless.",
      sections: [
        {
          h: "מה נתמך ומה מוסתר",
          p: "הפרופיל PENNY_PROFILE=cloud תומך בהתחברות חובה עם הרשאות ואימות דו-שלבי, בכל מסכי PostgreSQL, ייבוא קובץ תנועות, העלאת מסמכים וקבלות ב-PostgreSQL, ייצוא/מחיקה, PWA והתראות דחיפה עם מפתחות VAPID שלכם, ספק AI מאוחסן עם מפתח שלכם ו-API מכשיר לקריאה בלבד. סנכרון אוטומטי של בנקים ופנסיה, בוטים של טלגרם/דוא״ל, AI מקומי, PostgreSQL מוטמע, גיבוי pg_dump, הגדרות LAN/Tailscale/Cloudflare tunnel, מעדכן הדסקטופ ו-OAuth ל-MCP מרוחק אינם נתמכים בענן ומוחזרים עם קוד יציב והסבר בעברית ובאנגלית.",
        },
        {
          h: "איך זה עובד",
          p: "פרופיל הריצה נקבע ב-PENNY_PROFILE ומפיק מטריצת יכולות אחת ל-UI ול-API. זמן הריצה של הענן קורא רק את הכתובת ה-pooled של תפקיד penny_app (PENNY_DATABASE_APP_URL) עם TLS verify-full ודוחה פרטי owner. קבצים נשמרים בטבלת workspace_files וב-workspace_upload_sessions תחת FORCE RLS בחתיכות של עד 3MB (קובץ שלם עד 41MB). במקום worker מתמיד יש נקודת cron מוגנת /api/v3/cron עם CRON_SECRET, ו-vercel.json מכבה preview deployments.",
        },
        {
          h: "כללים ומקרי קצה",
          p: "התחברות חובה: עד שקיים מנהל ראשון, readiness מחזיר auth_not_configured ונתיבי הנתונים חסומים; אין הרשמה פתוחה. PENNY_DATABASE_URL (owner) ב-Vercel נדחה ב-cloud_owner_url_present, כתובת ללא verify-full נדחית ב-cloud_database_tls_required, ותפקיד לא מוגבל נדחה ב-role_unsafe. גיבוי בענן הוא שחזור ענף/היסטוריה ב-Neon וייצוא JSON; pg_dump מושבת בקוד cloud_unsupported_pg_dump. חתיכה מעל 3MB מחזירה storage_chunk_too_large (413), וקובץ מעל 41MB נדחה לפני ההעלאה. תגובת Neon לאחר השהיה אוטומטית עשויה להאריך את הבקשה הראשונה; readiness מחזיר migrations_pending אם יש מיגרציה חסרה.",
        },
        {
          h: "דוגמה מחושבת",
          p: "משק בית אחד עם 4,000 תנועות ומסמך קבלה של 2MB: migrations 0001..0046 עם manifest מצורף עוברים ב-cloud:setup, תפקיד penny_app בעל הרשאות DML בלבד, כל שאילתה עוברת דרך withWorkspace ולכן RLS מסנן לפי app.current_workspace. מסמך של 2MB מועלה בחתיכה אחת (פחות מ-3MB) ונשמר ב-workspace_files; קובץ של 10MB מועלה ב-4 חתיכות (3+3+3+1MB) ונשמר פעם אחת. עלות Vercel/Neon שייכת לחשבון שלכם ואינה מוגדרת על ידי Penny.",
        },
        {
          h: "מקורות ומועד בדיקה",
          p: "נבדק ב-2026-12-27 מול 5.0.0. המקורות: docs/cloud.md (מדריך מלא בעברית ובאנגלית), docs/security.md, docs/adr/0012-personal-cloud-profile.md ו-scripts/qa/check-cloud.mjs. בדקו את תנאי Vercel (Hobby הוא שימוש אישי לא מסחרי) ואת מגבלות Neon העדכניות לפני פריסה.",
        },
      ],
      faq: [
        [
          "האם הנתונים נשלחים לפרויקט Penny?",
          "לא. Penny אינה מפעילה שירות מתארח; Vercel ו-Neon הם חשבונות שלכם ותת-ספקים של הפריסה שלכם.",
        ],
        [
          "למה אין סנכרון בנקים אוטומטי בענן?",
          "כי סקרייפינג דורש Chromium ותהליכים ארוכים שאינם מתאימים ל-serverless. ייבאו קובץ תנועות במקום; desktop/server ממשיכים לתמוך בסנכרון.",
        ],
        [
          "איך מגבים בענן?",
          "שחזור ענף או היסטוריה ב-Neon הוא הגיבוי למסד, וייצוא JSON בהגדרות > נתונים מכסה את נתוני משק הבית. pg_dump ושחזור .pennyv3 זמינים רק ב-desktop/server.",
        ],
      ],
      sources: [
        ["Cloud guide", "docs/cloud.md"],
        ["ADR 0012", "docs/adr/0012-personal-cloud-profile.md"],
        ["Security", "docs/security.md"],
      ],
    },
    en: {
      title: "Personal cloud deployment (Vercel + Neon)",
      desc: "How to run Penny in your own cloud with managed PostgreSQL, a limited penny_app role, RLS, PostgreSQL uploads and a protected cron, without sending data to the Penny project.",
      h1: "Penny in your personal cloud: Vercel + Neon, with no hosted service.",
      lead: "You can run Penny as a private cloud app in your own Vercel and Neon accounts. The repository ships no hosted service and collects nothing; your data stays in your database, and cloud deliberately exposes only the capabilities that work on serverless.",
      sections: [
        {
          h: "What is supported and what is hidden",
          p: "The PENNY_PROFILE=cloud profile supports mandatory sign-in with memberships and 2FA, every PostgreSQL screen, statement import, document and receipt uploads in PostgreSQL, export and wipe, PWA and push notifications with your own VAPID keys, hosted AI with your own key and a read-only companion API. Automatic bank and pension scraping, Telegram/email bots, local AI, embedded PostgreSQL, pg_dump backup/restore, LAN/Tailscale/Cloudflare tunnel settings, the desktop updater and remote MCP OAuth are not supported in cloud and return a stable code with a Hebrew/English explanation.",
        },
        {
          h: "How it works",
          p: "The runtime profile comes from PENNY_PROFILE and produces one capability matrix for UI and API. The cloud runtime reads only the pooled penny_app URL (PENNY_DATABASE_APP_URL) with TLS verify-full and rejects owner credentials. Files live in workspace_files and workspace_upload_sessions under FORCE RLS in chunks of at most 3 MB (complete files up to 41 MB). Instead of a long-lived worker, cloud exposes a protected /api/v3/cron endpoint with CRON_SECRET, and vercel.json disables preview deployments.",
        },
        {
          h: "Rules and edge cases",
          p: "Authentication is mandatory: until a first admin exists, readiness returns auth_not_configured and data routes are blocked; there is no open registration. PENNY_DATABASE_URL (owner) in Vercel is rejected with cloud_owner_url_present, a URL without verify-full is rejected with cloud_database_tls_required, and an unprivileged role check fails with role_unsafe. Cloud backup is Neon branch/history restore plus JSON export; pg_dump is disabled with cloud_unsupported_pg_dump. A chunk over 3 MB returns storage_chunk_too_large (413) and a file over 41 MB is rejected before upload. The first request after Neon auto-suspend may take longer; readiness returns migrations_pending when a migration is missing.",
        },
        {
          h: "Worked example",
          p: "One household with 4,000 transactions and a 2 MB receipt: migrations 0001..0046 with the bundled manifest apply in cloud:setup, penny_app has DML-only grants, and every query runs through withWorkspace so RLS filters by app.current_workspace. The 2 MB document uploads in one chunk (below 3 MB) and is stored in workspace_files; a 10 MB file uploads in four chunks (3+3+3+1 MB) and is stored once. Vercel/Neon billing belongs to your account and is not set by Penny.",
        },
        {
          h: "Sources and checked date",
          p: "Checked 2026-12-27 against 5.0.0. Sources: docs/cloud.md (full Hebrew and English guide), docs/security.md, docs/adr/0012-personal-cloud-profile.md and scripts/qa/check-cloud.mjs. Review Vercel's terms (Hobby is personal, non-commercial) and current Neon limits before deploying.",
        },
      ],
      faq: [
        [
          "Is my data sent to the Penny project?",
          "No. Penny does not operate a hosted service; Vercel and Neon are your accounts and subprocessors of your own deployment.",
        ],
        [
          "Why is automatic bank sync unavailable in cloud?",
          "Scraping needs Chromium and long-running processes that do not fit serverless. Import a statement file instead; desktop/server keep automatic sync.",
        ],
        [
          "How do I back up in cloud?",
          "Neon branch or history restore is the database backup, and Settings > Data JSON export covers household data. pg_dump and .pennyv3 restore are desktop/server only.",
        ],
      ],
      sources: [
        ["Cloud guide", "docs/cloud.md"],
        ["ADR 0012", "docs/adr/0012-personal-cloud-profile.md"],
        ["Security", "docs/security.md"],
      ],
    },
  },
];
