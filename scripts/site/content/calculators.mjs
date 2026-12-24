// The calculator catalogue shown on the website. The formulas for the interactive set live in
// website/assets/site-calculators.js; every entry also points at the app route and the deep docs.
export const GROUPS = [
  {
    id: "month",
    he: { h: "החודש שלכם", p: "כמה נכנס, כמה יוצא ומה מגיע לכם." },
    en: { h: "Your month", p: "What comes in, what goes out, and what you are owed." },
  },
  {
    id: "safety",
    he: { h: "רשת ביטחון", p: "כסף לשעת צורך, ביטוחים וכספים שנשכחו." },
    en: { h: "Safety net", p: "Money for emergencies, insurance and forgotten funds." },
  },
  {
    id: "debt",
    he: { h: "חובות", p: "הלוואות, אשראי ומינוס." },
    en: { h: "Debt", p: "Loans, credit and the overdraft." },
  },
  {
    id: "goals",
    he: { h: "מטרות", p: "לחסוך לחופשה או לכל יעד אחר." },
    en: { h: "Goals", p: "Save for a holiday or any other goal." },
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
    he: { h: "פרישה", p: "מתי אפשר לפרוש, ואיך לקבל את הכסף." },
    en: { h: "Retirement", p: "When you can retire, and how to take the money." },
  },
];

export const CALCULATORS = [
  {
    id: "budget",
    slug: "budget",
    group: "month",
    interactive: true,
    app: "/calculators/budget",
    docs: ["budgets", "how-numbers-are-calculated"],
    he: {
      title: "תקציב 50/30/20",
      q: "איך לחלק את ההכנסה בין צרכים, רצונות וחיסכון?",
      what: "מחלק את ההכנסה נטו לשלושה חלקים: 50% צרכים, 30% רצונות ו-20% חיסכון והחזר חובות.",
    },
    en: {
      title: "50/30/20 budget",
      q: "How do I split my income between needs, wants and saving?",
      what: "Splits net income into three parts: 50% needs, 30% wants and 20% saving and debt repayment.",
    },
  },
  {
    id: "net",
    slug: "net",
    group: "month",
    app: "/calculators/net",
    docs: ["tax-and-benefits", "israeli-tools"],
    he: {
      title: "שכר נטו",
      q: "כמה יישאר לי מהברוטו?",
      what: "שכר נטו לפי מדרגות מס, ביטוח לאומי, נקודות זיכוי, פנסיה וקרן השתלמות, לשנת התוקף.",
    },
    en: {
      title: "Take-home pay",
      q: "How much will be left from my gross pay?",
      what: "Take-home pay from tax brackets, National Insurance, credit points, pension and study fund for the valid year.",
    },
  },
  {
    id: "creditPoints",
    slug: "credit-points",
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
    slug: "rights",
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
    slug: "bank-fees",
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
    slug: "emergency",
    group: "safety",
    interactive: true,
    app: "/calculators/emergency",
    docs: ["budgets", "net-worth-and-goals"],
    he: {
      title: "קרן חירום",
      q: "כמה כסף לשמור לשעת צורך?",
      what: "יעד של 3 עד 6 חודשי הוצאות, הפער מהיתרה והמשך חודשי כיסוי.",
    },
    en: {
      title: "Emergency fund",
      q: "How much money should I keep for emergencies?",
      what: "A 3–6 month target, the gap from today's savings and how many months are already covered.",
    },
  },
  {
    id: "insurance",
    slug: "insurance",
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
    slug: "lost-money",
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
    slug: "debt",
    group: "debt",
    app: "/calculators/debt",
    docs: ["budgets", "transactions"],
    he: {
      title: "תוכנית יציאה מחובות",
      q: "איזה חוב לסגור קודם, ומתי הכול ייגמר?",
      what: "מחלק תקציב בין כל החובות, ומתחיל מהריבית הגבוהה (שיטת המפולת) או מהחוב הקטן (שיטת כדור השלג).",
    },
    en: {
      title: "Debt payoff plan",
      q: "Which debt to close first, and when will I be free?",
      what: "Splits a budget between your debts, starting with the highest rate (avalanche) or the smallest debt (snowball).",
    },
  },
  {
    id: "credit",
    slug: "credit",
    group: "debt",
    interactive: true,
    app: "/calculators/credit",
    docs: ["transactions", "how-numbers-are-calculated"],
    he: {
      title: "סגירת חוב באשראי",
      q: "מתי ייגמר החוב באשראי או במינוס?",
      what: "תוך כמה חודשים החוב ייסגר וכמה ריבית תשלמו, לפי היתרה, הריבית וההחזר החודשי.",
    },
    en: {
      title: "Credit payoff",
      q: "When will the card or overdraft debt end?",
      what: "How many months until the debt is closed and how much interest you pay, from the balance, rate and monthly payment.",
    },
  },
  {
    id: "loan",
    slug: "loan",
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
    slug: "goal",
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
    slug: "inflation",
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
    slug: "vacation",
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
    slug: "growth",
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
    slug: "compound",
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
    slug: "fees",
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
    slug: "deposits",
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
    slug: "lossOffset",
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
    slug: "track",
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
    slug: "clearing-house",
    group: "invest",
    app: "/calculators/clearing-house",
    docs: ["retirement-tools", "pension"],
    he: {
      title: "דוח המסלקה הפנסיונית",
      q: "איפה כל הפנסיות שלי, ומה הן מכסות?",
      what: "מדריך לקריאת הדוח המרכזי: מוצרים, יתרות, דמי ניהול וכיסויים.",
    },
    en: {
      title: "Pension clearing-house report",
      q: "Where are all my pensions, and what do they cover?",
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
    slug: "mortgage",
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
    slug: "rent-buy",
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
    slug: "leaseBuy",
    group: "decisions",
    interactive: true,
    app: "/calculators/leaseBuy",
    docs: ["mortgage-and-home"],
    he: {
      title: "ליסינג או קנייה",
      q: "ליסינג או לקנות רכב?",
      what: "עלות כוללת לשתי הדרכים: מחיר פחות ערך מכירה ועוד ריבית, מול מקדמה ותשלומים.",
    },
    en: {
      title: "Lease or buy",
      q: "Lease a car or buy it?",
      what: "Total cost both ways: price minus resale plus interest, versus upfront and monthly payments.",
    },
  },
  {
    id: "severance",
    slug: "severance",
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
    slug: "renovation",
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
    slug: "car",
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
    slug: "discounted-home",
    group: "decisions",
    app: "/discounted-home",
    docs: ["mortgage-and-home", "net-worth-and-goals"],
    he: {
      title: "דירה בהנחה מול שוק חופשי",
      q: "לחכות לדירה בהנחה או לקנות עכשיו?",
      what: "משווה מחיר מוזל, מגבלות זכאות ותקופת המתנה מול מחיר שוק והמשך שכירות.",
    },
    en: {
      title: "Discounted home versus the open market",
      q: "Wait for a discounted home or buy now?",
      what: "Compares the discounted price, eligibility limits and waiting period with the market price and renting.",
    },
  },
  {
    id: "reserve",
    slug: "reserve",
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
    slug: "fire",
    group: "freedom",
    interactive: true,
    app: "/fi",
    docs: ["net-worth-and-goals", "retirement-tools"],
    he: {
      title: "פרישה מוקדמת",
      q: "כמה צריך ומתי אפשר לפרוש?",
      what: "כמה כסף צריך כדי לחיות מההשקעות, ותוך כמה שנים תגיעו אליו.",
    },
    en: {
      title: "Early retirement",
      q: "How much is needed, and when can I retire?",
      what: "How much you need to live off your investments, and how many years it will take.",
    },
  },
  {
    id: "annuity",
    slug: "annuity",
    group: "freedom",
    app: "/calculators/annuity",
    docs: ["retirement-tools", "pension"],
    he: {
      title: "קצבה או סכום חד-פעמי",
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
    { min: -100, k: "ret", he: "תשואה שנתית", en: "Annual return", v: 3, step: 0.5, unit: "%" },
  ],
  inflation: [
    { k: "amount", he: "סכום היום", en: "Amount today", v: 100000, step: 5000, unit: "₪" },
    {
      min: -100,
      k: "infl",
      he: "אינפלציה שנתית",
      en: "Annual inflation",
      v: 2.5,
      step: 0.1,
      unit: "%",
    },
    { k: "years", he: "שנים", en: "Years", v: 10, step: 1, unit: "" },
  ],
  compound: [
    { k: "initial", he: "סכום התחלתי", en: "Starting amount", v: 50000, step: 5000, unit: "₪" },
    { k: "monthly", he: "הפקדה חודשית", en: "Monthly deposit", v: 1000, step: 100, unit: "₪" },
    { k: "years", he: "שנים", en: "Years", v: 20, step: 1, unit: "" },
    { min: -100, k: "ret", he: "תשואה שנתית", en: "Annual return", v: 5, step: 0.5, unit: "%" },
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
    { min: -100, k: "ret", he: "תשואה שנתית", en: "Annual return", v: 5, step: 0.5, unit: "%" },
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

// Every remaining calculator is usable on the site too. The advanced app calculators use a
// streamlined set of inputs here; the deep docs and the app keep the full working.
Object.assign(FIELDS, {
  net: [
    { k: "gross", he: "ברוטו חודשי", en: "Monthly gross", v: 18000, step: 500, unit: "₪" },
    { k: "points", he: "נקודות זיכוי", en: "Credit points", v: 2.25, step: 0.25, unit: "" },
    { k: "pension", he: "הפרשה לפנסיה", en: "Pension", v: 6, step: 0.5, unit: "%" },
    { k: "study", he: "קרן השתלמות", en: "Study fund", v: 2.5, step: 0.5, unit: "%" },
  ],
  creditPoints: [
    { k: "gross", he: "ברוטו חודשי", en: "Monthly gross", v: 18000, step: 500, unit: "₪" },
    { k: "points", he: "נקודות זיכוי", en: "Credit points", v: 2.25, step: 0.25, unit: "" },
    { k: "withheld", he: "מס שנוכה", en: "Tax withheld", v: 2200, step: 100, unit: "₪" },
  ],
  rights: [
    { k: "income", he: "הכנסה חודשית", en: "Monthly income", v: 9000, step: 500, unit: "₪" },
    { k: "children", he: "ילדים", en: "Children", v: 1, step: 1, unit: "" },
    { k: "reserve", he: "ימי מילואים", en: "Reserve days", v: 0, step: 1, unit: "" },
    { k: "rent", he: "שכירות חודשית", en: "Monthly rent", v: 0, step: 100, unit: "₪" },
  ],
  bankFees: [
    { k: "paid", he: "עמלה ששילמתם", en: "Fee you paid", v: 45, step: 5, unit: "₪" },
    { k: "basic", he: "מסלול בסיסי", en: "Basic track", v: 10, step: 1, unit: "₪" },
  ],
  insurance: [
    { k: "policies", he: "פוליסות", en: "Policies", v: 2, step: 1, unit: "" },
    { k: "duplicates", he: "כיסויים כפולים", en: "Duplicate covers", v: 1, step: 1, unit: "" },
    { k: "premium", he: "פרמיה חודשית", en: "Monthly premium", v: 350, step: 10, unit: "₪" },
  ],
  lostMoney: [
    { k: "funds", he: "קופות ישנות", en: "Old funds", v: 1, step: 1, unit: "" },
    { k: "policies", he: "פוליסות ישנות", en: "Old policies", v: 0, step: 1, unit: "" },
    { k: "study", he: "קרנות השתלמות", en: "Study funds", v: 0, step: 1, unit: "" },
  ],
  debt: [
    { k: "balance1", he: "חוב 1 — יתרה", en: "Debt 1 balance", v: 12000, step: 500, unit: "₪" },
    { k: "rate1", he: "חוב 1 — ריבית", en: "Debt 1 rate", v: 12, step: 0.5, unit: "%" },
    { k: "min1", he: "חוב 1 — מינימום", en: "Debt 1 minimum", v: 400, step: 50, unit: "₪" },
    { k: "balance2", he: "חוב 2 — יתרה", en: "Debt 2 balance", v: 30000, step: 500, unit: "₪" },
    { k: "rate2", he: "חוב 2 — ריבית", en: "Debt 2 rate", v: 7, step: 0.5, unit: "%" },
    { k: "min2", he: "חוב 2 — מינימום", en: "Debt 2 minimum", v: 700, step: 50, unit: "₪" },
    { k: "budget", he: "תקציב לחודש", en: "Monthly budget", v: 2200, step: 100, unit: "₪" },
  ],
  fees: [
    { k: "balance", he: "יתרה", en: "Balance", v: 300000, step: 10000, unit: "₪" },
    { k: "monthly", he: "הפקדה חודשית", en: "Monthly deposit", v: 2500, step: 100, unit: "₪" },
    { k: "years", he: "שנים", en: "Years", v: 25, step: 1, unit: "" },
    { min: -100, k: "ret", he: "תשואה שנתית", en: "Annual return", v: 5, step: 0.5, unit: "%" },
    { k: "feeDeposit", he: "דמי הפקדה", en: "Deposit fee", v: 1.5, step: 0.1, unit: "%" },
    { k: "feeBalance", he: "דמי יתרה", en: "Balance fee", v: 0.3, step: 0.1, unit: "%" },
  ],
  deposits: [
    { k: "salary", he: "משכורת חודשית", en: "Monthly salary", v: 20000, step: 500, unit: "₪" },
    { k: "pension", he: "הפקדה לפנסיה", en: "Pension deposit", v: 1200, step: 100, unit: "₪" },
    { k: "study", he: "הפקדה להשתלמות", en: "Study fund deposit", v: 500, step: 50, unit: "₪" },
  ],
  lossOffset: [
    { k: "gains", he: "רווח ריאלי", en: "Real gain", v: 40000, step: 1000, unit: "₪" },
    { k: "losses", he: "הפסד ריאלי", en: "Real loss", v: 10000, step: 1000, unit: "₪" },
  ],
  track: [
    { k: "age", he: "גיל", en: "Age", v: 40, step: 1, unit: "" },
    { k: "horizon", he: "שנים עד הפרישה", en: "Years to retirement", v: 20, step: 1, unit: "" },
    { k: "risk", he: "סובלנות לסיכון (0–2)", en: "Risk tolerance (0–2)", v: 1, step: 1, unit: "" },
    { k: "balance", he: "יתרה", en: "Balance", v: 200000, step: 10000, unit: "₪" },
  ],
  clearingHouse: [
    { k: "pension", he: "יתרת פנסיה", en: "Pension balance", v: 500000, step: 10000, unit: "₪" },
    { k: "study", he: "יתרת השתלמות", en: "Study fund balance", v: 100000, step: 5000, unit: "₪" },
    { k: "policies", he: "פוליסות", en: "Policies", v: 3, step: 1, unit: "" },
  ],
  rentBuy: [
    { k: "price", he: "מחיר דירה", en: "Home price", v: 2500000, step: 50000, unit: "₪" },
    { k: "down", he: "הון עצמי", en: "Equity", v: 750000, step: 25000, unit: "₪" },
    { k: "rate", he: "ריבית משכנתה", en: "Mortgage rate", v: 4.8, step: 0.1, unit: "%" },
    { k: "years", he: "שנות משכנתה", en: "Mortgage years", v: 25, step: 1, unit: "" },
    { k: "rent", he: "שכירות חודשית", en: "Monthly rent", v: 7000, step: 100, unit: "₪" },
    { k: "appreciation", he: "עליית ערך", en: "Appreciation", v: 3, step: 0.5, unit: "%" },
    { k: "invest", he: "תשואת חלופה", en: "Alternative return", v: 5, step: 0.5, unit: "%" },
    { k: "horizon", he: "שנים להשוואה", en: "Years", v: 15, step: 1, unit: "" },
  ],
  severance: [
    { k: "amount", he: "סכום הפיצויים", en: "Severance", v: 120000, step: 5000, unit: "₪" },
    { k: "service", he: "שנות עבודה", en: "Years of service", v: 6, step: 1, unit: "" },
    { k: "salary", he: "משכורת אחרונה", en: "Last salary", v: 18000, step: 500, unit: "₪" },
    { k: "years", he: "שנים עד פרישה", en: "Years to retirement", v: 25, step: 1, unit: "" },
    { min: -100, k: "ret", he: "תשואה שנתית", en: "Annual return", v: 5, step: 0.5, unit: "%" },
    { k: "tax", he: "שיעור מס שולי", en: "Marginal tax", v: 31, step: 1, unit: "%" },
  ],
  renovation: [
    { k: "base", he: "עלות השיפוץ", en: "Renovation cost", v: 180000, step: 5000, unit: "₪" },
    { k: "buffer", he: "ביטחון", en: "Buffer", v: 15, step: 1, unit: "%" },
    { k: "savings", he: "מהחסכון", en: "From savings", v: 60000, step: 5000, unit: "₪" },
    { k: "rate", he: "ריבית הלוואה", en: "Loan rate", v: 8, step: 0.5, unit: "%" },
    { k: "years", he: "שנות הלוואה", en: "Loan years", v: 5, step: 1, unit: "" },
  ],
  car: [
    { k: "price", he: "מחיר הרכב", en: "Car price", v: 150000, step: 5000, unit: "₪" },
    { k: "years", he: "שנים", en: "Years", v: 5, step: 1, unit: "" },
    { k: "km", he: "ק״מ בשנה", en: "Km per year", v: 15000, step: 1000, unit: "" },
    { k: "fuel", he: "מחיר דלק", en: "Fuel price", v: 7.2, step: 0.1, unit: "₪" },
    {
      k: "consumption",
      he: "ליטר ל-100 ק״מ",
      en: "Litres per 100 km",
      v: 7.5,
      step: 0.1,
      unit: "",
    },
    { k: "insurance", he: "ביטוח בשנה", en: "Insurance/year", v: 5500, step: 100, unit: "₪" },
    { k: "maintenance", he: "תחזוקה בשנה", en: "Maintenance/year", v: 3500, step: 100, unit: "₪" },
    { k: "license", he: "אגרה בשנה", en: "License/year", v: 1300, step: 100, unit: "₪" },
    { k: "resale", he: "ערך מכירה", en: "Resale value", v: 55, step: 1, unit: "%" },
  ],
  discountedHome: [
    { k: "market", he: "מחיר שוק", en: "Market price", v: 2500000, step: 50000, unit: "₪" },
    {
      k: "discounted",
      he: "מחיר מוזל",
      en: "Discounted price",
      v: 2100000,
      step: 50000,
      unit: "₪",
    },
    { k: "wait", he: "שנים עד מסירה", en: "Years to keys", v: 3, step: 0.5, unit: "" },
    { k: "rent", he: "שכירות בשוק", en: "Market rent", v: 7000, step: 100, unit: "₪" },
    { k: "appreciation", he: "עליית ערך", en: "Appreciation", v: 3, step: 0.5, unit: "%" },
  ],
  reserve: [
    { k: "days", he: "ימי מילואים", en: "Reserve days", v: 10, step: 1, unit: "" },
    { k: "daily", he: "תשלום יומי", en: "Daily pay", v: 500, step: 10, unit: "₪" },
  ],
  vacation: [
    { k: "cost", he: "עלות החופשה", en: "Trip cost", v: 12000, step: 500, unit: "₪" },
    { k: "months", he: "חודשים", en: "Months", v: 12, step: 1, unit: "" },
    { k: "saved", he: "כבר נחסך", en: "Already saved", v: 0, step: 500, unit: "₪" },
  ],
  annuity: [
    { k: "balance", he: "יתרה", en: "Balance", v: 1200000, step: 50000, unit: "₪" },
    { k: "factor", he: "מקדם המרה", en: "Conversion factor", v: 200, step: 1, unit: "" },
    { k: "age", he: "גיל היום", en: "Age today", v: 67, step: 1, unit: "" },
    { k: "until", he: "עד גיל", en: "Until age", v: 87, step: 1, unit: "" },
    { min: -100, k: "ret", he: "תשואה", en: "Return", v: 4, step: 0.5, unit: "%" },
    { k: "tax", he: "מס על ההיוון", en: "Tax on lump", v: 0, step: 1, unit: "%" },
  ],
  gemel: [
    { k: "monthly", he: "הפקדה חודשית", en: "Monthly deposit", v: 2000, step: 100, unit: "₪" },
    { k: "years", he: "שנים", en: "Years", v: 20, step: 1, unit: "" },
    { min: -100, k: "ret", he: "תשואה", en: "Return", v: 5, step: 0.5, unit: "%" },
    { k: "fee", he: "דמי ניהול", en: "Management fee", v: 0.5, step: 0.1, unit: "%" },
  ],
  broker: [
    { k: "monthly", he: "הפקדה חודשית", en: "Monthly deposit", v: 2000, step: 100, unit: "₪" },
    { k: "years", he: "שנים", en: "Years", v: 10, step: 1, unit: "" },
    { min: -100, k: "ret", he: "תשואה", en: "Return", v: 5, step: 0.5, unit: "%" },
    { k: "feeA", he: "ברוקר א׳", en: "Broker A", v: 0.3, step: 0.05, unit: "%" },
    { k: "feeB", he: "ברוקר ב׳", en: "Broker B", v: 0.15, step: 0.05, unit: "%" },
  ],
  switch: [
    { k: "balance", he: "יתרה", en: "Balance", v: 300000, step: 10000, unit: "₪" },
    { k: "years", he: "שנים", en: "Years", v: 20, step: 1, unit: "" },
    { min: -100, k: "ret", he: "תשואה", en: "Return", v: 5, step: 0.5, unit: "%" },
    { k: "feeNow", he: "דמי ניהול היום", en: "Fee today", v: 0.8, step: 0.1, unit: "%" },
    { k: "feeNew", he: "דמי ניהול חדשים", en: "New fee", v: 0.5, step: 0.1, unit: "%" },
  ],
  rental: [
    { k: "price", he: "מחיר הנכס", en: "Property price", v: 2000000, step: 50000, unit: "₪" },
    { k: "rent", he: "שכירות חודשית", en: "Monthly rent", v: 6000, step: 100, unit: "₪" },
    { k: "costs", he: "הוצאות חודשיות", en: "Monthly costs", v: 800, step: 50, unit: "₪" },
    { k: "rate", he: "ריבית משכנתה", en: "Mortgage rate", v: 4.8, step: 0.1, unit: "%" },
    { k: "years", he: "שנות משכנתה", en: "Mortgage years", v: 25, step: 1, unit: "" },
    { k: "equity", he: "הון עצמי", en: "Equity", v: 600000, step: 10000, unit: "₪" },
  ],
  moneyMarket: [
    { k: "amount", he: "סכום", en: "Amount", v: 100000, step: 5000, unit: "₪" },
    { k: "rate", he: "תשואה שנתית", en: "Annual yield", v: 4.2, step: 0.1, unit: "%" },
    { k: "tax", he: "מס על הרווח", en: "Tax on gain", v: 25, step: 1, unit: "%" },
  ],
});

Object.assign(RESULTS, {
  net: [
    ["net", "נטו", "Net"],
    ["incomeTax", "מס הכנסה", "Income tax"],
    ["bituach", "ביטוח לאומי", "National Insurance"],
    ["pension", "פנסיה", "Pension"],
    ["study", "קרן השתלמות", "Study fund"],
  ],
  creditPoints: [
    ["refund", "החזר משוער", "Estimated refund"],
    ["tax", "מס אחרי זיכויים", "Tax after credits"],
    ["credits", "שווי נקודות", "Points value"],
  ],
  rights: [
    ["right", "הזכות הבאה", "Next right"],
    ["action", "מה לעשות", "What to do"],
  ],
  bankFees: [
    ["saving", "חיסכון בשנה", "Yearly saving"],
    ["paid", "עמלה בשנה", "Yearly fees"],
  ],
  insurance: [
    ["saving", "עלות כפילות בשנה", "Duplicate cost/year"],
    ["action", "הצעד הבא", "Next step"],
  ],
  lostMoney: [
    ["where", "איפה לחפש", "Where to look"],
    ["action", "הצעד הבא", "Next step"],
  ],
  debt: [
    ["months", "חודשים לסגירה", "Months to close"],
    ["interest", "ריבית", "Interest"],
    ["order", "סדר סגירה", "Payoff order"],
  ],
  fees: [
    ["withFees", "עם דמי ניהול", "With fees"],
    ["withoutFees", "בלי דמי ניהול", "Without fees"],
    ["cost", "עלות דמי הניהול", "Fee cost"],
  ],
  deposits: [
    ["benefit", "הטבת מס שנתית", "Yearly tax benefit"],
    ["ceiling", "תקרת הפקדה", "Deposit ceiling"],
  ],
  lossOffset: [
    ["saved", "חיסכון במס", "Tax saved"],
    ["taxAfter", "מס אחרי קיזוז", "Tax after offset"],
    ["carry", "הפסד להעברה", "Loss carried"],
  ],
  track: [
    ["first", "מסלול ראשון", "First track"],
    ["second", "מסלול שני", "Second track"],
  ],
  clearingHouse: [
    ["total", "סך החיסכון", "Total savings"],
    ["action", "מה לבדוק", "What to check"],
  ],
  rentBuy: [
    ["buy", "נטו בקנייה", "Net from buying"],
    ["rent", "נטו בשכירות", "Net from renting"],
    ["diff", "הפרש", "Difference"],
  ],
  severance: [
    ["exempt", "פטור ממס", "Tax exempt"],
    ["tax", "מס עכשיו", "Tax now"],
    ["keep", "אם משאירים", "If kept"],
    ["take", "אם מושכים", "If withdrawn"],
  ],
  renovation: [
    ["total", "עלות כולל ביטחון", "Total with buffer"],
    ["loan", "הלוואה", "Loan"],
    ["monthly", "החזר חודשי", "Monthly"],
    ["interest", "ריבית", "Interest"],
  ],
  car: [
    ["total", "עלות כוללת", "Total cost"],
    ["perYear", "עלות בשנה", "Cost per year"],
    ["perKm", "עלות לק״מ", "Cost per km"],
  ],
  discountedHome: [
    ["benefit", "הטבה נטו", "Net benefit"],
    ["discounted", "מסלול מוזל", "Discounted path"],
    ["market", "מסלול שוק", "Market path"],
  ],
  reserve: [
    ["gross", "תשלום מילואים", "Reserve pay"],
    ["perDay", "ליום", "Per day"],
  ],
  vacation: [
    ["monthly", "לחודש", "Per month"],
    ["total", "יעד", "Target"],
  ],
  annuity: [
    ["annuity", "קצבה חודשית", "Monthly annuity"],
    ["lump", "היוון חודשי", "Monthly lump"],
    ["breakEven", "גיל איזון", "Break-even age"],
  ],
  gemel: [
    ["gemel", "קופת גמל", "Provident fund"],
    ["portfolio", "תיק עצמאי", "Portfolio"],
    ["diff", "הפרש", "Difference"],
  ],
  broker: [
    ["a", "ברוקר א׳", "Broker A"],
    ["b", "ברוקר ב׳", "Broker B"],
    ["diff", "הפרש", "Difference"],
  ],
  switch: [
    ["now", "היום", "Today"],
    ["next", "אחרי מעבר", "After switch"],
    ["saving", "חיסכון", "Saving"],
  ],
  rental: [
    ["yield", "תשואה על המחיר", "Yield on price"],
    ["cash", "תזרים", "Cash flow"],
    ["cashOnCash", "תשואה על ההון", "Cash on cash"],
  ],
  moneyMarket: [
    ["gross", "רווח לפני מס", "Gain before tax"],
    ["net", "רווח אחרי מס", "Gain after tax"],
    ["netPct", "תשואה נטו", "Net yield"],
  ],
});

// The app groups five investment tools under one "more calculators" page. On the site each one is
// its own working calculator, so the tab really contains every tool.
const investmentTools = [
  {
    id: "gemel",
    slug: "gemel",
    group: "invest",
    interactive: true,
    app: "/investments?tab=tools",
    docs: ["retirement-tools", "investments-and-markets"],
    he: {
      title: "גמל להשקעה או תיק",
      q: "קופת גמל להשקעה או תיק עצמאי?",
      what: "משווה צבירה בקופת גמל להשקעה לתיק עצמאי, כולל דמי ניהול ומיסוי.",
    },
    en: {
      title: "Provident fund or portfolio",
      q: "Investment provident fund or a self-managed portfolio?",
      what: "Compares an investment provident fund with a self-managed portfolio, including fees and tax.",
    },
  },
  {
    id: "broker",
    slug: "broker",
    group: "invest",
    interactive: true,
    app: "/investments?tab=tools",
    docs: ["investments-and-markets"],
    he: {
      title: "השוואת ברוקרים",
      q: "איזה ברוקר זול יותר?",
      what: "משווה שתי עמלות ניהול על אותה הפקדה ואותו טווח.",
    },
    en: {
      title: "Broker comparison",
      q: "Which broker is cheaper?",
      what: "Compares two management fees on the same deposit and horizon.",
    },
  },
  {
    id: "switch",
    slug: "switch",
    group: "invest",
    interactive: true,
    app: "/investments?tab=tools",
    docs: ["retirement-tools", "pension"],
    he: {
      title: "מעבר קרן",
      q: "כמה אחסוך אם אעבור לקרן זולה?",
      what: "מראה את ההפרש בצבירה בין דמי הניהול היום לדמי ניהול חדשים.",
    },
    en: {
      title: "Fund switch",
      q: "How much will I save with a cheaper fund?",
      what: "Shows the accumulation difference between today's fee and a new fee.",
    },
  },
  {
    id: "rental",
    slug: "rental",
    group: "invest",
    interactive: true,
    app: "/investments?tab=tools",
    docs: ["mortgage-and-home", "investments-and-markets"],
    he: {
      title: "תשואת דירה",
      q: "מה התשואה והתזרים על דירה להשקעה?",
      what: "תשואה על מחיר, תזרים חודשי אחרי משכנתא והוצאות, ותשואה על ההון.",
    },
    en: {
      title: "Rental yield",
      q: "What is the yield and cash flow on a rental?",
      what: "Yield on price, monthly cash flow after mortgage and costs, and cash on cash.",
    },
  },
  {
    id: "moneyMarket",
    slug: "money-market",
    group: "invest",
    interactive: true,
    app: "/investments?tab=tools",
    docs: ["investments-and-markets"],
    he: {
      title: "קרן כספית",
      q: "כמה יישאר לי מקרן כספית אחרי מס?",
      what: "רווח לפני ואחרי מס על קרן כספית, ותשואה נטו.",
    },
    en: {
      title: "Money-market fund",
      q: "How much of a money-market fund is left after tax?",
      what: "Gain before and after tax on a money-market fund, and the net yield.",
    },
  },
];
const investToolsIndex = CALCULATORS.findIndex((c) => c.id === "investTools");
if (investToolsIndex !== -1) CALCULATORS.splice(investToolsIndex, 1, ...investmentTools);
for (const calculator of CALCULATORS) calculator.interactive = true;
