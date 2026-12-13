// The calculator catalogue shown on the website. The formulas for the interactive set live in
// website/assets/site-calculators.js; every entry also points at the app route and the deep docs.
export const GROUPS = [
  {
    id: "month",
    he: { h: "החודש שלכם", p: "מה נכנס, מה יוצא, ומה מגיע לכם." },
    en: { h: "Your month", p: "What comes in, what goes out, and what you are owed." },
  },
  {
    id: "safety",
    he: { h: "ביטחון", p: "כרית, ביטוח וכסף שלא נעלם." },
    en: { h: "Safety", p: "A buffer, insurance and money that should not disappear." },
  },
  {
    id: "debt",
    he: { h: "חובות", p: "הלוואות, אשראי ומינוס." },
    en: { h: "Debt", p: "Loans, credit and the overdraft." },
  },
  {
    id: "goals",
    he: { h: "מטרות", p: "חיסכון, אינפלציה וחופשה." },
    en: { h: "Goals", p: "Savings, inflation and a holiday." },
  },
  {
    id: "invest",
    he: { h: "השקעות ופנסיה", p: "תשואה, דמי ניהול, מסלולים והטבות מס." },
    en: { h: "Investing and pension", p: "Returns, fees, tracks and tax benefits." },
  },
  {
    id: "decisions",
    he: { h: "החלטות גדולות", p: "בית, רכב, פיצויים ושיפוץ." },
    en: { h: "Big decisions", p: "Home, car, severance and renovation." },
  },
  {
    id: "freedom",
    he: { h: "חופש", p: "פרישה מוקדמת וקצבה." },
    en: { h: "Freedom", p: "Early retirement and annuity." },
  },
];

export const CALCULATORS = [
  {
    id: "budget",
    group: "month",
    interactive: true,
    app: "/calculators/budget",
    docs: ["budgets", "how-numbers-are-calculated"],
    he: {
      title: "תקציב 50/30/20",
      q: "כמה מההכנסה לצרכים, לרצונות ולחיסכון?",
      what: "מחלק את ההכנסה נטו לשלושה מעטפות: 50% צרכים, 30% רצונות ו-20% חיסכון והחזר חובות.",
    },
    en: {
      title: "50/30/20 budget",
      q: "How much of income for needs, wants and saving?",
      what: "Splits net income into three envelopes: 50% needs, 30% wants and 20% saving and debt repayment.",
    },
  },
  {
    id: "net",
    group: "month",
    app: "/calculators/net",
    docs: ["tax-and-benefits", "israeli-tools"],
    he: {
      title: "נטו מברוטו",
      q: "כמה יישאר לי מהברוטו?",
      what: "שכר נטו לפי מדרגות מס, ביטוח לאומי, נקודות זיכוי, פנסיה וקרן השתלמות, לשנת התוקף.",
    },
    en: {
      title: "Net from gross",
      q: "How much will be left from my gross pay?",
      what: "Take-home pay from tax brackets, National Insurance, credit points, pension and study fund for the valid year.",
    },
  },
  {
    id: "creditPoints",
    group: "month",
    app: "/calculators/credit-points",
    docs: ["tax-and-benefits"],
    he: {
      title: "נקודות זיכוי והחזר מס",
      q: "מגיע לי החזר מס?",
      what: "בודק נקודות זיכוי לפי מצב אישי ומרכז את המסמכים לבדיקת החזר בטופס 135.",
    },
    en: {
      title: "Credit points and tax refund",
      q: "Am I owed a tax refund?",
      what: "Checks credit points by personal status and gathers the documents for a Form 135 refund check.",
    },
  },
  {
    id: "rights",
    group: "month",
    app: "/calculators/rights",
    docs: ["tax-and-benefits"],
    he: {
      title: "בדיקת זכויות",
      q: "על אילו הטבות כדאי לבדוק זכאות?",
      what: "ממפה מענק עבודה, מילואים, חיסכון לילדים והנחות ארנונה, עם השלב הבא לכל זכות.",
    },
    en: {
      title: "Benefits check",
      q: "Which benefits should I check eligibility for?",
      what: "Maps work grant, reserve duty, child savings and arnona discounts, with the next step for each.",
    },
  },
  {
    id: "bankFees",
    group: "month",
    app: "/calculators/bank-fees",
    docs: ["money-on-the-table"],
    he: {
      title: "עמלות בנק",
      q: "משלמים לבנק יותר מהמסלול הבסיסי?",
      what: "משווה את העמלות ששילמתם למסלול בסיסי ומראה כמה אפשר לחסוך בשנה.",
    },
    en: {
      title: "Bank fees",
      q: "Am I paying the bank more than the basic track?",
      what: "Compares the fees you paid with a basic track and shows the yearly saving.",
    },
  },
  {
    id: "emergency",
    group: "safety",
    interactive: true,
    app: "/calculators/emergency",
    docs: ["budgets", "net-worth-and-goals"],
    he: {
      title: "קרן חירום",
      q: "כמה צריך בכרית ביטחון?",
      what: "יעד של 3 עד 6 חודשי הוצאות, הפער מהיתרה והמשך חודשי כיסוי.",
    },
    en: {
      title: "Emergency fund",
      q: "How much should the safety buffer be?",
      what: "A 3–6 month target, the gap from today's savings and how many months are already covered.",
    },
  },
  {
    id: "insurance",
    group: "safety",
    app: "/insurance",
    docs: ["insurance-and-family-document"],
    he: {
      title: "ביטוחים וכפל ביטוח",
      q: "משלמים פעמיים על אותו כיסוי?",
      what: "מרכז פוליסות, מצמיד פרמיות ומסמן שני כיסויים לאותו סיכון.",
    },
    en: {
      title: "Insurance and duplicate cover",
      q: "Are we paying twice for the same cover?",
      what: "Gathers policies, matches premiums and flags two covers for the same risk.",
    },
  },
  {
    id: "lostMoney",
    group: "safety",
    app: "/calculators/lost-money",
    docs: ["pension", "money-on-the-table"],
    he: {
      title: "כסף שנשכח",
      q: "יש קופה ישנה שנשכחה?",
      what: "בודק קופות גמל, קרנות השתלמות וביטוחים שאין להם תנועה או דיווח עדכני.",
    },
    en: {
      title: "Forgotten money",
      q: "Is an old fund sitting forgotten?",
      what: "Checks provident funds, study funds and policies with no recent activity or report.",
    },
  },
  {
    id: "debt",
    group: "debt",
    app: "/calculators/debt",
    docs: ["budgets", "transactions"],
    he: {
      title: "תוכנית יציאה מחובות",
      q: "איזה חוב לסגור קודם, ומתי אהיה חופשי?",
      what: "מחלק תקציב בין כל החובות, לפי מפולת (ריבית גבוהה) או כדור שלג (יתרה קטנה).",
    },
    en: {
      title: "Debt payoff plan",
      q: "Which debt to close first, and when will I be free?",
      what: "Allocates a budget across debts by avalanche (highest rate) or snowball (smallest balance).",
    },
  },
  {
    id: "credit",
    group: "debt",
    interactive: true,
    app: "/calculators/credit",
    docs: ["transactions", "how-numbers-are-calculated"],
    he: {
      title: "החזר אשראי",
      q: "מתי ייגמר החוב באשראי או במינוס?",
      what: "חודשי סגירה וריבית מצטברת לפי יתרה, ריבית שנתית והחזר חודשי קבוע.",
    },
    en: {
      title: "Credit payoff",
      q: "When will the card or overdraft debt end?",
      what: "Months to close and total interest from the balance, annual rate and fixed monthly payment.",
    },
  },
  {
    id: "loan",
    group: "debt",
    interactive: true,
    app: "/calculators/loan",
    docs: ["accounts", "how-numbers-are-calculated"],
    he: {
      title: "הלוואה",
      q: "כמה באמת עולה ההלוואה הזאת?",
      what: "החזר חודשי בשיטת שפיצר, סך תשלומים וריבית מלאה לאורך התקופה.",
    },
    en: {
      title: "Loan",
      q: "What does this loan really cost?",
      what: "Monthly Spitzer payment, total paid and full interest over the term.",
    },
  },
  {
    id: "goal",
    group: "goals",
    interactive: true,
    app: "/calculators/goal",
    docs: ["net-worth-and-goals", "budgets"],
    he: {
      title: "יעד חיסכון",
      q: "כמה לחסוך בחודש כדי להגיע ליעד?",
      what: "הפקדה חודשית ליעד מתוך סכום התחלתי, מספר חודשים ותשואה שנתית.",
    },
    en: {
      title: "Savings goal",
      q: "How much a month to reach the goal?",
      what: "The monthly deposit for a target from today's savings, the months left and an annual return.",
    },
  },
  {
    id: "inflation",
    group: "goals",
    interactive: true,
    app: "/calculators/inflation",
    docs: ["how-numbers-are-calculated", "investments-and-markets"],
    he: {
      title: "אינפלציה",
      q: "כמה יהיה שווה הכסף בעוד כמה שנים?",
      what: "כוח הקנייה של סכום היום אחרי אינפלציה, והסכום שיידרש אז כדי לקנות אותו דבר.",
    },
    en: {
      title: "Inflation",
      q: "What will the money be worth in a few years?",
      what: "The buying power of today's amount after inflation, and the amount needed then for the same thing.",
    },
  },
  {
    id: "vacation",
    group: "goals",
    app: "/journey#vacation",
    docs: ["budgets", "forecast-and-insights"],
    he: {
      title: "תכנון חופשה",
      q: "כמה לחסוך כל חודש עד הטיסה?",
      what: "מפצל את עלות החופשה לחודשים שנותרו ומראה את ההפקדה החודשית.",
    },
    en: {
      title: "Vacation planning",
      q: "How much to save each month until the trip?",
      what: "Splits the trip cost across the months left and shows the monthly deposit.",
    },
  },
  {
    id: "growth",
    group: "invest",
    interactive: true,
    app: "/calculators/growth",
    docs: ["investments-and-markets", "how-numbers-are-calculated"],
    he: {
      title: "איך הכסף גדל",
      q: "איך הפקדה חודשית הופכת לסכום גדול?",
      what: "מראה את הכוח של זמן: סכום התחלתי והפקדה חודשית לאורך שנים, עם תשואה שנתית.",
    },
    en: {
      title: "How money grows",
      q: "How does a monthly deposit become a large sum?",
      what: "Shows the power of time: a starting amount and a monthly deposit over years, at an annual return.",
    },
  },
  {
    id: "compound",
    group: "invest",
    interactive: true,
    app: "/calculators/growth",
    docs: ["investments-and-markets", "how-numbers-are-calculated"],
    he: {
      title: "ריבית דריבית",
      q: "לכמה תגדל הפקדה חודשית?",
      what: "יתרה סופית, סך הפקדות ורווח, לפי סכום התחלתי, הפקדה חודשית, שנים ותשואה.",
    },
    en: {
      title: "Compound growth",
      q: "What will a monthly deposit grow to?",
      what: "End balance, total deposits and gain from the starting amount, monthly deposit, years and return.",
    },
  },
  {
    id: "fees",
    group: "invest",
    app: "/calculators/fees",
    docs: ["pension", "retirement-tools"],
    he: {
      title: "דמי ניהול",
      q: "כמה עולים דמי הניהול עד הפרישה?",
      what: "משווה צבירה עם דמי ניהול לצבירה בלעדיהם, כולל דמי הפקדה ודמי יתרה.",
    },
    en: {
      title: "Management fees",
      q: "What will fees cost by retirement?",
      what: "Compares accumulation with fees against the same without them, including deposit and balance fees.",
    },
  },
  {
    id: "deposits",
    group: "invest",
    app: "/calculators/deposits",
    docs: ["tax-and-benefits", "pension"],
    he: {
      title: "הפקדות עם הטבת מס",
      q: "כמה להפקיד לפנסיה ולהשתלמות כדי לנצל את ההטבה?",
      what: "מראה את התקרה השנתית, ההטבה לפי ההפקדה, ומה קורה מעל התקרה.",
    },
    en: {
      title: "Tax-advantaged deposits",
      q: "How much to deposit for the full tax benefit?",
      what: "Shows the yearly ceiling, the benefit at your deposit, and what happens above it.",
    },
  },
  {
    id: "lossOffset",
    group: "invest",
    app: "/calculators/lossOffset",
    docs: ["tax-and-benefits", "investments-and-markets"],
    he: {
      title: "קיזוז הפסדים",
      q: "כמה מס אחסוך אם אקזז הפסד?",
      what: "מחשב את המס לפני ואחרי קיזוז, ואת ההפסד שעובר לשנים הבאות.",
    },
    en: {
      title: "Offsetting losses",
      q: "How much tax do I save by offsetting a loss?",
      what: "Calculates tax before and after the offset, and the loss carried into future years.",
    },
  },
  {
    id: "track",
    group: "invest",
    app: "/calculators/track",
    docs: ["retirement-tools", "pension"],
    he: {
      title: "בחירת מסלול השקעה",
      q: "איזה מסלול מתאים לגיל ולסיכון?",
      what: "משווה מסלולים כלליים, מנייתיים ואחרים לפי טווח, תנודתיות וסיכון.",
    },
    en: {
      title: "Choosing an investment track",
      q: "Which track fits my age and risk?",
      what: "Compares general, equity and other tracks by horizon, volatility and risk.",
    },
  },
  {
    id: "clearingHouse",
    group: "invest",
    app: "/calculators/clearing-house",
    docs: ["retirement-tools", "pension"],
    he: {
      title: "דוח המסלקה הפנסיונית",
      q: "איפה כל החיסכון הפנסיוני, ומה הכיסוי?",
      what: "מדריך לקריאת הדוח המרכזי: מוצרים, יתרות, דמי ניהול וכיסויים.",
    },
    en: {
      title: "Pension clearing-house report",
      q: "Where is all the pension savings, and what cover is there?",
      what: "A guide to the central report: products, balances, fees and covers.",
    },
  },
  {
    id: "investTools",
    group: "invest",
    app: "/investments?tab=tools",
    docs: ["investments-and-markets", "retirement-tools"],
    he: {
      title: "עוד מחשבוני השקעות",
      q: "גמל להשקעה או תיק? איזה ברוקר?",
      what: "השוואת קופת גמל לתיק עצמאי, ברוקרים, החלפת קרן, תשואת דירה וקרן כספית.",
    },
    en: {
      title: "More investment calculators",
      q: "Provident fund or a portfolio? Which broker?",
      what: "Provident versus a self-managed portfolio, brokers, fund switch, rental yield and money-market funds.",
    },
  },
  {
    id: "mortgage",
    group: "decisions",
    interactive: true,
    app: "/calculators/mortgage",
    docs: ["mortgage-and-home", "how-numbers-are-calculated"],
    he: {
      title: "משכנתא",
      q: "מה יהיה ההחזר החודשי על המשכנתא?",
      what: "החזר, סה״כ תשלומים וריבית לפי מסלולים: פריים, קבועה ומסלול נוסף.",
    },
    en: {
      title: "Mortgage",
      q: "What will the monthly mortgage payment be?",
      what: "Payment, total paid and interest across prime, fixed and an extra track.",
    },
  },
  {
    id: "rentBuy",
    group: "decisions",
    app: "/fi",
    docs: ["mortgage-and-home", "net-worth-and-goals"],
    he: {
      title: "שכירות או קנייה",
      q: "לקנות דירה או להמשיך לשכור?",
      what: "השוואה על פני שנים: הון עצמי, משכנתא, עליית ערך, שכירות וחלופה להשקעה.",
    },
    en: {
      title: "Rent or buy",
      q: "Buy a home or keep renting?",
      what: "A multi-year comparison: equity, mortgage, appreciation, rent and the investment alternative.",
    },
  },
  {
    id: "leaseBuy",
    group: "decisions",
    interactive: true,
    app: "/calculators/leaseBuy",
    docs: ["mortgage-and-home"],
    he: {
      title: "ליסינג או קנייה",
      q: "ליסינג או לקנות רכב?",
      what: "עלות כוללת לשתי הדרכים: מחיר פחות ערך מכירה וריבית, מול מקדמה ותשלומים.",
    },
    en: {
      title: "Lease or buy",
      q: "Lease a car or buy it?",
      what: "Total cost both ways: price minus resale and interest, versus upfront and monthly payments.",
    },
  },
  {
    id: "severance",
    group: "decisions",
    app: "/calculators/severance",
    docs: ["retirement-tools", "pension"],
    he: {
      title: "פיצויים במעבר עבודה",
      q: "למשוך את הפיצויים או להשאיר בקופה?",
      what: "מחשב פטור ממס, מס אם מושכים עכשיו, והשוואה בין השארה לקופה לבין משיכה והשקעה.",
    },
    en: {
      title: "Severance when changing jobs",
      q: "Withdraw the severance or leave it in the fund?",
      what: "Calculates the exemption, tax on withdrawal now, and keeping it versus withdrawing and investing.",
    },
  },
  {
    id: "renovation",
    group: "decisions",
    app: "/calculators/renovation",
    docs: ["mortgage-and-home", "budgets"],
    he: {
      title: "תקציב שיפוץ",
      q: "כמה שיפוץ באמת עולה, ואיך לממן?",
      what: "עלות לפי חדרים ורמת גימור, תוספת ביטחון, תשלום מהחסכון והלוואה על הפער.",
    },
    en: {
      title: "Renovation budget",
      q: "What does the renovation really cost, and how to fund it?",
      what: "Cost by room and finish, a buffer, the part paid from savings and a loan for the gap.",
    },
  },
  {
    id: "car",
    group: "decisions",
    app: "/car",
    docs: ["mortgage-and-home", "budgets"],
    he: {
      title: "עלות רכב",
      q: "כמה עולה הרכב בשנה ובקילומטר?",
      what: "פחת, דלק, אגרה, ביטוח ותחזוקה, עם השוואה לליסינג ולרכב חשמלי.",
    },
    en: {
      title: "Car cost",
      q: "What does the car cost per year and per kilometre?",
      what: "Depreciation, fuel, fee, insurance and maintenance, compared with leasing and an EV.",
    },
  },
  {
    id: "discountedHome",
    group: "decisions",
    app: "/discounted-home",
    docs: ["mortgage-and-home", "net-worth-and-goals"],
    he: {
      title: "דירה בהנחה מול שוק חופשי",
      q: "זכייה בהגרלה או קנייה עכשיו?",
      what: "משווה מחיר מוזל, מגבלות זכאות ותקופת המתנה מול מחיר שוק והמשך שכירות.",
    },
    en: {
      title: "Discounted home versus the open market",
      q: "A lottery win or buying now?",
      what: "Compares the discounted price, eligibility limits and waiting period with the market price and renting.",
    },
  },
  {
    id: "reserve",
    group: "decisions",
    app: "/calculators/reserve",
    docs: ["tax-and-benefits"],
    he: {
      title: "מילואים",
      q: "כמה מגיע לי על ימי מילואים?",
      what: "תשלום מילואים לפי ימים, הכנסה בסיסית והשלמות, עם מה לבדוק מול המעסיק.",
    },
    en: {
      title: "Reserve duty",
      q: "How much am I owed for reserve days?",
      what: "Reserve pay from days, base income and top-ups, and what to check with the employer.",
    },
  },
  {
    id: "fire",
    group: "freedom",
    interactive: true,
    app: "/fi",
    docs: ["net-worth-and-goals", "retirement-tools"],
    he: {
      title: "פרישה מוקדמת",
      q: "כמה צריך ומתי אפשר לפרוש?",
      what: "מספר FI לפי הוצאה ושיעור משיכה, והשנים ליעד לפי חסכון ותשואה.",
    },
    en: {
      title: "Early retirement",
      q: "How much is needed, and when can I retire?",
      what: "The FI number from spending and withdrawal rate, and years to target from savings and return.",
    },
  },
  {
    id: "annuity",
    group: "freedom",
    app: "/calculators/annuity",
    docs: ["retirement-tools", "pension"],
    he: {
      title: "קצבה או היוון",
      q: "לקחת קצבה חודשית או סכום חד-פעמי?",
      what: "קצבה לכל החיים מול הון חד-פעמי, כולל מס, מקדם המרה וגיל איזון.",
    },
    en: {
      title: "Annuity or lump sum",
      q: "Take a monthly annuity or a lump sum?",
      what: "A lifetime annuity versus a lump sum, including tax, conversion factor and break-even age.",
    },
  },
];

// Inputs and result labels for the calculators that run on the website.
export const FIELDS = {
  budget: [{ k: "net", he: "הכנסה נטו", en: "Net income", v: 15000, step: 500, unit: "₪" }],
  emergency: [
    { k: "expenses", he: "הוצאות חודשיות", en: "Monthly spending", v: 12000, step: 500, unit: "₪" },
    { k: "months", he: "חודשי כיסוי", en: "Months of cover", v: 6, step: 1, unit: "" },
    { k: "saved", he: "כבר נחסך", en: "Already saved", v: 20000, step: 1000, unit: "₪" },
  ],
  credit: [
    { k: "balance", he: "יתרת החוב", en: "Debt balance", v: 15000, step: 500, unit: "₪" },
    { k: "rate", he: "ריבית שנתית", en: "Annual rate", v: 12, step: 0.5, unit: "%" },
    { k: "payment", he: "החזר חודשי", en: "Monthly payment", v: 1000, step: 100, unit: "₪" },
  ],
  loan: [
    { k: "amount", he: "סכום ההלוואה", en: "Loan amount", v: 50000, step: 5000, unit: "₪" },
    { k: "rate", he: "ריבית שנתית", en: "Annual rate", v: 6, step: 0.25, unit: "%" },
    { k: "years", he: "שנים", en: "Years", v: 5, step: 1, unit: "" },
  ],
  goal: [
    { k: "target", he: "סכום היעד", en: "Target amount", v: 100000, step: 5000, unit: "₪" },
    { k: "saved", he: "כבר נחסך", en: "Already saved", v: 10000, step: 1000, unit: "₪" },
    { k: "months", he: "חודשים", en: "Months", v: 36, step: 1, unit: "" },
    { k: "ret", he: "תשואה שנתית", en: "Annual return", v: 3, step: 0.5, unit: "%" },
  ],
  inflation: [
    { k: "amount", he: "סכום היום", en: "Amount today", v: 100000, step: 5000, unit: "₪" },
    { k: "infl", he: "אינפלציה שנתית", en: "Annual inflation", v: 2.5, step: 0.1, unit: "%" },
    { k: "years", he: "שנים", en: "Years", v: 10, step: 1, unit: "" },
  ],
  compound: [
    { k: "initial", he: "סכום התחלתי", en: "Starting amount", v: 50000, step: 5000, unit: "₪" },
    { k: "monthly", he: "הפקדה חודשית", en: "Monthly deposit", v: 1000, step: 100, unit: "₪" },
    { k: "years", he: "שנים", en: "Years", v: 20, step: 1, unit: "" },
    { k: "ret", he: "תשואה שנתית", en: "Annual return", v: 5, step: 0.5, unit: "%" },
  ],
  mortgage: [
    { k: "primeAmount", he: "מסלול פריים", en: "Prime track", v: 500000, step: 10000, unit: "₪" },
    { k: "primeRate", he: "ריבית פריים", en: "Prime rate", v: 5.5, step: 0.1, unit: "%" },
    { k: "fixedAmount", he: "מסלול קבוע", en: "Fixed track", v: 500000, step: 10000, unit: "₪" },
    { k: "fixedRate", he: "ריבית קבועה", en: "Fixed rate", v: 4.8, step: 0.1, unit: "%" },
    { k: "otherAmount", he: "מסלול נוסף", en: "Extra track", v: 0, step: 10000, unit: "₪" },
    { k: "otherRate", he: "ריבית מסלול נוסף", en: "Extra track rate", v: 3, step: 0.1, unit: "%" },
    { k: "years", he: "שנים", en: "Years", v: 25, step: 1, unit: "" },
  ],
  leaseBuy: [
    { k: "price", he: "מחיר הרכב", en: "Car price", v: 150000, step: 5000, unit: "₪" },
    { k: "residual", he: "ערך מכירה בסוף", en: "Resale at the end", v: 55, step: 5, unit: "%" },
    { k: "years", he: "שנים", en: "Years", v: 3, step: 1, unit: "" },
    { k: "rate", he: "ריבית מימון", en: "Financing rate", v: 5, step: 0.5, unit: "%" },
    { k: "leaseMonthly", he: "תשלום ליסינג", en: "Lease monthly", v: 2400, step: 100, unit: "₪" },
    { k: "leaseUpfront", he: "מקדמת ליסינג", en: "Lease upfront", v: 10000, step: 1000, unit: "₪" },
  ],
  fire: [
    { k: "spend", he: "הוצאה חודשית", en: "Monthly spending", v: 12000, step: 500, unit: "₪" },
    { k: "saved", he: "תיק היום", en: "Portfolio today", v: 200000, step: 10000, unit: "₪" },
    { k: "monthly", he: "הפקדה חודשית", en: "Monthly deposit", v: 4000, step: 500, unit: "₪" },
    { k: "ret", he: "תשואה שנתית", en: "Annual return", v: 5, step: 0.5, unit: "%" },
    { k: "withdraw", he: "שיעור משיכה", en: "Withdrawal rate", v: 4, step: 0.25, unit: "%" },
  ],
};

export const RESULTS = {
  budget: [
    ["needs", "צרכים", "Needs"],
    ["wants", "רצונות", "Wants"],
    ["savings", "חיסכון", "Saving"],
  ],
  emergency: [
    ["target", "יעד", "Target"],
    ["gap", "פער", "Gap"],
    ["covered", "חודשים מכוסים", "Months covered"],
  ],
  credit: [
    ["months", "חודשים לסגירה", "Months to close"],
    ["interest", "ריבית", "Interest"],
  ],
  loan: [
    ["monthly", "החזר חודשי", "Monthly"],
    ["total", "סך תשלומים", "Total paid"],
    ["interest", "ריבית", "Interest"],
  ],
  goal: [
    ["monthly", "הפקדה חודשית", "Monthly deposit"],
    ["deposited", "סך הפקדות", "Total deposits"],
  ],
  inflation: [
    ["realValue", "שווי היום", "Value today"],
    ["needed", "סכום שיידרש", "Amount needed"],
  ],
  compound: [
    ["balance", "יתרה", "Balance"],
    ["deposited", "סך הפקדות", "Deposited"],
    ["earned", "רווח", "Gain"],
  ],
  mortgage: [
    ["monthly", "החזר חודשי", "Monthly"],
    ["total", "סך תשלומים", "Total paid"],
    ["interest", "ריבית", "Interest"],
  ],
  leaseBuy: [
    ["buy", "עלות קנייה", "Buy cost"],
    ["lease", "עלות ליסינג", "Lease cost"],
    ["diff", "הפרש", "Difference"],
  ],
  fire: [
    ["target", "מספר FI", "FI number"],
    ["years", "שנים ליעד", "Years to target"],
  ],
};

FIELDS.growth = FIELDS.compound;
RESULTS.growth = RESULTS.compound;
