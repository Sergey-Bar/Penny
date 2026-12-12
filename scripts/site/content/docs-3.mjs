// Deep documentation, part 3: Israeli tools, household, and automation and assistants.
export const PAGES = [
  {
    slug: "israeli-tools",
    section: "israeli",
    order: 20,
    level: "start",
    related: ["tax-and-benefits", "mortgage-and-home", "retirement-tools"],
    features: ["tools", "pension", "table"],
    guides: ["monthly-family-budget", "plan-ahead-forecast"],
    he: {
      title: "כלים ישראליים",
      desc: "מעל 25 מחשבונים וכלים מודרכים לפי שלב חיים, עם שנת תוקף לכל מספר והסתייגות מידע כללי.",
      h1: "כלים ישראליים: לחשב לפי החיים בישראל.",
      lead: "הכלים מסודרים לפי שלב חיים: מס, פנסיה ופרישה, כרית ביטחון, החלטות גדולות ויומיום. לכל כלי מסומנת השנה שאליה תקפים המספרים שלו.",
      sections: [
        {
          h: "איך מאורגנים הכלים",
          p: "המחשבונים אינם רשימה אחת ארוכה; הם מקובצים לפי השאלה שהם עונים עליה. כל כלי מציין את שנת התוקף של הפרמטרים הרגולטוריים שלו, כדי שלא ייראה עדכני כשהוא לא.",
          table: {
            caption: "אזורים",
            head: ["אזור", "דוגמאות"],
            rows: [
              ["מס", "נקודות זיכוי, בדיקת החזר, פיקדון מוטבת, קיזוז הפסדים, נטו מהברוטו"],
              [
                "פנסיה ופרישה",
                "דמי ניהול מול השוק, מסלקה, מסלול, קצבה מול היוון, פיצויים, גשר לפרישה",
              ],
              ["כרית ביטחון", "קרן חירום, רשימת ביטוחים, כסף אבוד, בדיקת זכויות"],
              [
                "החלטות גדולות",
                "משכנתה, לפרוע או להשקיע, לשכור או לקנות, מחירון דיור, רכב, ליסינג",
              ],
              ["יומיום", "עמלות בנק, סילוק חובות, עלות הלוואה, יעד חיסכון, תקציב חופשה"],
            ],
          },
        },
        {
          h: "שנת תוקף",
          p: "לכל מספר רגולטורי (למשל מדרגות מס, תקרות הפקדה או שיעורי ביטוח לאומי) יש שנה מפורשת. אם השנה אינה מעודכנת, הכלי מציג אותה ולא מתיימר לדייק לשנה הנוכחית. זו הסיבה לבדוק את השנה לפני שמסתמכים על תוצאה.",
          callout: {
            kind: "warn",
            text: "הכלים הם מידע כללי, לא ייעוץ מס, פנסיוני, משכנתא או השקעות. לפני החלטה יש לבדוק מול רשות המסים, הבנק או יועץ מוסמך.",
          },
        },
        {
          h: "דוגמה: נקודות זיכוי",
          p: "המחשבון מקבל מצב אישי (תושב, ילדים, חייל משוחרר, עולה) ומחזיר מספר נקודות זיכוי והשפעה שנתית משוערת. הוא אינו מחליף את טופס 135 או את חישוב המעסיק.",
          example: {
            title: "השפעה של נקודה",
            p: "נקודת זיכוי שווה חלק ממס ההכנסה לפי ערך נקודה באותה שנה. שתי נקודות נוספות מקטינות את המס השנתי; המחשבון מציג את הסכום לפי ערך הנקודה שבשנת התוקף, ולא לפי ניחוש.",
          },
        },
        {
          h: "מקרי קצה",
          p: "כלי שמחייב נתון חסר מציג השלמה או מחזיר ״חסר נתון״, ולא מנחש. שינוי שנה משנה את כל התוצאות. כלי שמסתמך על הכנסה משתמש בהכנסה שהזנתם, לא בהכנסה מהתנועות, אלא אם צוין אחרת.",
        },
      ],
      faq: [
        [
          "הכלים נותנים ייעוץ אישי?",
          "לא. הם מחשבונים עם מידע כללי והסתייגות; אין בהם המלצה אישית.",
        ],
        [
          "למה המספרים לא מעודכנים?",
          "לכל כלי שנת תוקף מפורשת. אם השנה שונה, ייתכן שהפרמטרים טרם עודכנו.",
        ],
        [
          "צריך לחבר חשבון כדי להשתמש?",
          "לא. אפשר להזין נתונים ידנית; חלק מהכלים משתמשים בנתוני משק הבית אם יש.",
        ],
      ],
      sources: [
        ["מחשבונים באפליקציה", "src/lib/calculators.ts"],
        ["תכונות המוצר", "docs/features.md"],
        ["מרכז הידע", "src/content/learn.ts"],
      ],
    },
    en: {
      title: "Israeli tools",
      desc: "Over 25 calculators and guided tools by life stage, each marked with the year its figures are valid for and a general-information disclaimer.",
      h1: "Israeli tools: calculate for life in Israel.",
      lead: "The tools are ordered by life stage: tax, pension and retirement, safety net, big decisions and everyday. Each tool is marked with the year its figures are valid for.",
      sections: [
        {
          h: "How the tools are organized",
          p: "The calculators are not one long list; they are grouped by the question they answer. Each tool states the valid year of its regulatory parameters, so it does not look current when it is not.",
          table: {
            caption: "Areas",
            head: ["Area", "Examples"],
            rows: [
              [
                "Tax",
                "Credit points, refund check, tax-benefit deposit, loss offset, net from gross",
              ],
              [
                "Pension and retirement",
                "Fees against the market, clearing house, track, annuity versus lump sum, severance, retirement bridge",
              ],
              ["Safety net", "Emergency fund, insurance list, forgotten money, benefits check"],
              [
                "Big decisions",
                "Mortgage, prepay or invest, rent or buy, discounted housing, car, lease",
              ],
              ["Everyday", "Bank fees, debt payoff, loan cost, savings goal, vacation budget"],
            ],
          },
        },
        {
          h: "The valid year",
          p: "Every regulatory number (tax brackets, deposit ceilings or National Insurance rates, for example) carries an explicit year. If the year is out of date, the tool shows it rather than pretending to be exact for the current year. That is why you check the year before relying on a result.",
          callout: {
            kind: "warn",
            text: "The tools are general information, not tax, pension, mortgage or investment advice. Before a decision, check with the Israel Tax Authority, your bank or a licensed adviser.",
          },
        },
        {
          h: "Example: credit points",
          p: "The calculator takes a personal status (resident, children, discharged soldier, new immigrant) and returns a number of credit points and an estimated yearly effect. It does not replace Form 135 or the employer's calculation.",
          example: {
            title: "The effect of one point",
            p: "A credit point is worth part of income tax at that year's point value. Two extra points reduce the yearly tax; the calculator shows the amount at the valid year's point value, not a guess.",
          },
        },
        {
          h: "Edge cases",
          p: "A tool that needs a missing input shows a prompt or returns 'missing input', and does not guess. Changing the year changes all results. A tool that relies on income uses the income you entered, not transaction income, unless stated otherwise.",
        },
      ],
      faq: [
        [
          "Do the tools give personal advice?",
          "No. They are calculators with general information and a disclaimer; there is no personal recommendation.",
        ],
        [
          "Why are the figures not current?",
          "Each tool has an explicit valid year. If the year differs, the parameters may not be updated yet.",
        ],
        [
          "Do I need to connect an account?",
          "No. You can enter data by hand; some tools use household data when it exists.",
        ],
      ],
      sources: [
        ["App calculators", "src/lib/calculators.ts"],
        ["Product features", "docs/features.md"],
        ["Knowledge center", "src/content/learn.ts"],
      ],
    },
  },
  {
    slug: "tax-and-benefits",
    section: "israeli",
    order: 21,
    level: "mid",
    related: ["israeli-tools", "retirement-tools", "money-on-the-table"],
    features: ["tools", "table", "privacy"],
    guides: ["monthly-family-budget", "net-worth-goals-and-fi"],
    he: {
      title: "מס וזכויות",
      desc: "נקודות זיכוי, בדיקת החזר מס וטופס 135, פיקדון מוטבת לפנסיה וקרן השתלמות, קיזוז הפסדים ונטו מהברוטו, ובדיקת זכויות.",
      h1: "מס וזכויות: מה מגיע לכם.",
      lead: "הכלים כאן עוזרים לבדוק זכאות ולסדר מסמכים, לא להגיש דוח. כל מספר הוא מידע כללי לפי שנת תוקף, וכל החלטה צריכה אימות מול רשות המסים או איש מקצוע.",
      sections: [
        {
          h: "נקודות זיכוי והחזר מס",
          p: "הכלי מחשב נקודות זיכוי לפי מצב אישי ומציג את ההשפעה על המס. בדיקת החזר מס מלווה ברשימת מסמכים לטופס 135, כולל אישורי הפקדה, תרומות וניכויים. Penny אינה מגישה את הדוח.",
          list: [
            "נקודות זיכוי לפי תושבות, ילדים, גיל, עולים וחיילים משוחררים.",
            "רשימת מסמכים לפני הגשת בקשה להחזר.",
            "הצלבת נתוני הפקדות מהפנסיה ומהקרנות.",
          ],
        },
        {
          h: "פיקדון מוטבת",
          p: "הפקדה לפנסיה או לקרן השתלמות מזכה בהטבה במס עד תקרה שנתית. המחשבון מציג את ההטבה לפי ההפקדה שהזנתם ולפי שנת התוקף, ומראה מה קורה כשעוברים את התקרה.",
          example: {
            title: "הטבה על הפקדה",
            p: "הפקדתם 12,000 ₪ לקרן השתלמות. התקרה והשיעור תלויים בשנה ובמצב; המחשבון מציג את ההטבה לפי הפרמטרים של אותה שנה, ולא לפי שיעור כללי.",
          },
        },
        {
          h: "קיזוז הפסדים ונטו",
          p: "קיזוז הפסדים (טופס 867) מציג כיצד הפסד הון יכול לקזז רווח, בכפוף לכללים. נטו מהברוטו מחשב את השכר נטו לפי ניכויי מס, ביטוח לאומי והפקדות. שני הכלים הם אומדן, לא תלוש שכר.",
          callout: {
            kind: "note",
            text: "אין כאן הגשה או חישוב רשמי. התוצאות הן אומדן לפי הנתונים והשנה; ייתכנו הפרשים בשל מצב אישי, מעסיק או מדרגות.",
          },
        },
        {
          h: "בדיקת זכויות",
          p: "בדיקת הזכויות מכלה מענק עבודה, מילואים, חיסכון לילדים והנחות ארנונה, ומציגה מה רלוונטי ומה השלב הבא. היא אינה מגישה בקשה.",
          table: {
            caption: "זכויות נפוצות",
            head: ["זכות", "מה בודקים"],
            rows: [
              ["מענק עבודה", "הכנסה שנתית ומצב משפחתי"],
              ["מילואים", "ימי מילואים ותשלום"],
              ["חיסכון לילדים", "תוכנית חיסכון והפקדות"],
              ["ארנונה", "הנחות לפי מצב ורשות"],
            ],
          },
        },
        {
          h: "מקרי קצה",
          p: "שנת מס שונה משנה את התקרות והשיעורים. הכנסה שלא דווחה לא נכללת. זכות שמחייבת מסמך חיצוני מוצגת עם בקשה להעלות אותו, לא כמספר סופי.",
        },
      ],
      faq: [
        [
          "Penny מגישה דוח מס?",
          "לא. הכלים מחשבים ומסדרים מסמכים; ההגשה נעשית ברשות המסים או אצל איש מקצוע.",
        ],
        [
          "המחשבון מחליף טופס 135?",
          "לא. הוא עוזר להבין את הזכאות ואת המסמכים, אבל הטופס מוגש רשמית.",
        ],
        [
          "למה הסכום שונה מהתלוש?",
          "הכלי הוא אומדן; מעסיק, נקודות זיכוי ומדרגות בפועל משפיעים על התוצאה.",
        ],
        ["מה שנת התוקף?", "השנה שאליה תקפים הפרמטרים. יש לבדוק אותה לפני הסתמכות על התוצאה."],
      ],
      sources: [
        ["כלי מס", "src/lib/tax-benefits.ts"],
        ["מחשבונים", "src/lib/calculators.ts"],
        ["תכונות המוצר", "docs/features.md"],
      ],
    },
    en: {
      title: "Tax and benefits",
      desc: "Credit points, the tax-refund check and Form 135, tax-benefit deposits to pension and study funds, loss offset and net from gross, and the benefits check.",
      h1: "Tax and benefits: what you are owed.",
      lead: "These tools help check eligibility and organize documents, not file a return. Every number is general information for a valid year, and every decision needs confirmation with the Israel Tax Authority or a professional.",
      sections: [
        {
          h: "Credit points and the refund check",
          p: "The tool calculates credit points from personal status and shows the tax effect. The refund check comes with a document list for Form 135, including deposit confirmations, donations and deductions. Penny does not file the return.",
          list: [
            "Credit points by residency, children, age, immigration and military discharge.",
            "A document list before applying for a refund.",
            "Cross-checking deposits from pension and funds.",
          ],
        },
        {
          h: "Tax-benefit deposit",
          p: "A deposit to a pension or study fund earns a tax benefit up to a yearly ceiling. The calculator shows the benefit for the deposit you entered and the valid year, and what happens above the ceiling.",
          example: {
            title: "Benefit on a deposit",
            p: "You deposited ₪12,000 into a study fund. The ceiling and rate depend on the year and status; the calculator shows the benefit under that year's parameters, not a general rate.",
          },
        },
        {
          h: "Loss offset and net pay",
          p: "The loss offset (Form 867) shows how a capital loss can offset a gain, subject to the rules. Net from gross calculates take-home pay from tax, National Insurance and deposits. Both are estimates, not a payslip.",
          callout: {
            kind: "note",
            text: "There is no filing or official calculation here. Results are an estimate from the data and year; differences can come from personal status, employer or brackets.",
          },
        },
        {
          h: "The benefits check",
          p: "The benefits check covers work grant, reserve duty, child savings and arnona discounts, and shows what is relevant and the next step. It does not submit an application.",
          table: {
            caption: "Common benefits",
            head: ["Benefit", "What is checked"],
            rows: [
              ["Work grant", "Yearly income and family status"],
              ["Reserve duty", "Reserve days and payment"],
              ["Child savings", "Savings plan and deposits"],
              ["Arnona", "Discounts by status and municipality"],
            ],
          },
        },
        {
          h: "Edge cases",
          p: "A different tax year changes ceilings and rates. Undeclared income is not included. A benefit that needs an external document is shown with a request to add it, not as a final number.",
        },
      ],
      faq: [
        [
          "Does Penny file a tax return?",
          "No. The tools calculate and organize documents; filing happens with the Israel Tax Authority or a professional.",
        ],
        [
          "Does the calculator replace Form 135?",
          "No. It helps understand eligibility and documents, but the form is filed officially.",
        ],
        [
          "Why does the amount differ from my payslip?",
          "The tool is an estimate; the employer, credit points and actual brackets affect the result.",
        ],
        [
          "What is the valid year?",
          "The year the parameters apply to. Check it before relying on a result.",
        ],
      ],
      sources: [
        ["Tax tools", "src/lib/tax-benefits.ts"],
        ["Calculators", "src/lib/calculators.ts"],
        ["Product features", "docs/features.md"],
      ],
    },
  },
  {
    slug: "mortgage-and-home",
    section: "israeli",
    order: 22,
    level: "adv",
    related: ["israeli-tools", "net-worth-and-goals", "budgets"],
    features: ["tools", "networth", "budgets"],
    guides: ["net-worth-goals-and-fi", "monthly-family-budget"],
    he: {
      title: "משכנתה ודיור",
      desc: "מסלולי משכנתה כולל משתנה לחמש שנים וכללי בנק ישראל, לפרוע או להשקיע, לשכור או לקנות, מחיר למשתכן ועלויות רכב.",
      h1: "משכנתה ודיור: להבין את העסקה.",
      lead: "רכישת דירה היא ההוצאה הגדולה של רוב המשקים. הכלים כאן מפרקים את המשכנתה למסלולים, מראים את השפעת כללי בנק ישראל, ומשווים חלופות כמו לפרוע או להשקיע.",
      sections: [
        {
          h: "מסלולי משכנתה",
          p: "המחשבון מציג מסלולים נפוצים, כולל משתנה לחמש שנים, ומראה החזר חודשי, סה״כ ריבית ויתרה לאורך זמן. כללי בנק ישראל מגבילים את חלק המסלול המשתנה ואת שיעור המימון; המחשבון מציג את המגבלות ולא מחליט במקומכם.",
          table: {
            caption: "מה מחשבים",
            head: ["נתון", "השפעה"],
            rows: [
              ["סכום הלוואה", "החזר חודשי ויתרה"],
              ["ריבית", "עלות לאורך התקופה"],
              ["תקופה", "החזר מול סה״כ ריבית"],
              ["שיעור מימון", "מגבלת בנק ישראל"],
            ],
          },
        },
        {
          h: "לפרוע או להשקיע",
          p: "הכלי משווה תשואה נטו צפויה מהשקעה מול חיסכון בריבית המשכנתה. הוא מציג את נקודת האיזון ואת ההשפעה של מיסוי ותשואה, ואינו קובע מה נכון לכם.",
          example: {
            title: "נקודת איזון",
            p: "ריבית משכנתה 4.5% ותשואה צפויה 6% לפני מס. אחרי מס התשואה נטו קטנה; אם היא יורדת מתחת לריבית, לפרוע עדיף מבחינה מתמטית. הכלי מציג את ההשוואה, לא החלטה.",
          },
        },
        {
          h: "לשכור או לקנות, ומחיר למשתכן",
          p: "השוואת שכירות מול קנייה כוללת עלות דירה, הון עצמי, ריבית, עליית ערך והכנסה משכירות. מחיר למשתכן משווה מחיר מוזל מול שוק, עם מגבלות זכאות. שני הכלים מציגים תרחישים, לא הבטחה.",
        },
        {
          h: "עלויות רכב",
          p: "כלי הרכב מחשב עלות שנתית לק״מ: פחת, דלק, אגרה, ביטוח ותחזוקה. ליסינג מושווה לקנייה לפי אותה עלות שנתית, כדי שההשוואה תהיה תפוח לתפוח.",
          callout: {
            kind: "warn",
            text: "הכלים אינם ייעוץ משכנתא או השקעות. ריביות, זכאות ותנאים משתנים בין בנקים ומתעדכנים; יש לאמת מול הגורם המממן.",
          },
        },
        {
          h: "מקרי קצה",
          p: "ריבית משתנה משנה את ההחזר לאורך התקופה; המחשבון מציג תרחיש ולא תחזית. שיעור מימון מעל המותר נדחה. עליית ערך שלילית אינה מוסתרת, ומציגה את התרחיש גם כשהוא שלילי.",
        },
      ],
      faq: [
        ["המחשבון מחליף יועץ משכנתא?", "לא. הוא משווה תרחישים; אישור ותנאים מגיעים מהבנק."],
        ["מה כללי בנק ישראל בודקים?", "שיעור מימון וחלק המסלול המשתנה, בין היתר."],
        [
          "לפרוע או להשקיע — מה עדיף?",
          "תלוי בריבית נטו, בתשואה נטו ובסיכון; הכלי מציג את ההשוואה ולא מחליט.",
        ],
        ["הכלי כולל עליית ערך?", "כן, בהשוואת שכירות מול קנייה, כפרמטר שאפשר לשנות."],
      ],
      sources: [
        ["מחשבונים", "src/lib/calculators.ts"],
        ["תכונות המוצר", "docs/features.md"],
      ],
    },
    en: {
      title: "Mortgage and home",
      desc: "Mortgage tracks including a five-year variable one and Bank of Israel rules, prepay or invest, rent or buy, the discounted-housing lottery and car costs.",
      h1: "Mortgage and home: understand the deal.",
      lead: "Buying a home is the largest expense for most households. These tools break the mortgage into tracks, show the effect of Bank of Israel rules, and compare alternatives such as prepaying or investing.",
      sections: [
        {
          h: "Mortgage tracks",
          p: "The calculator shows common tracks, including a five-year variable one, with the monthly payment, total interest and balance over time. Bank of Israel rules limit the variable-track share and the financing ratio; the calculator shows the limits and does not decide for you.",
          table: {
            caption: "What is calculated",
            head: ["Input", "Effect"],
            rows: [
              ["Loan amount", "Monthly payment and balance"],
              ["Interest", "Cost over the term"],
              ["Term", "Payment versus total interest"],
              ["Financing ratio", "The Bank of Israel limit"],
            ],
          },
        },
        {
          h: "Prepay or invest",
          p: "The tool compares an expected net return from investing with the interest saved on the mortgage. It shows the break-even point and the effect of tax and return, and does not decide what is right for you.",
          example: {
            title: "Break-even",
            p: "Mortgage interest 4.5% and an expected return 6% before tax. After tax the net return is smaller; if it falls below the interest, prepaying is mathematically better. The tool shows the comparison, not the decision.",
          },
        },
        {
          h: "Rent or buy, and discounted housing",
          p: "The rent-versus-buy comparison includes the home price, equity, interest, appreciation and rental income. The discounted-housing lottery compares a reduced price with the market, with eligibility limits. Both show scenarios, not a promise.",
        },
        {
          h: "Car costs",
          p: "The car tool calculates a yearly cost per kilometre: depreciation, fuel, fee, insurance and maintenance. Leasing is compared with buying on the same yearly cost, so the comparison is like for like.",
          callout: {
            kind: "warn",
            text: "The tools are not mortgage or investment advice. Rates, eligibility and terms vary by bank and change over time; confirm with the lender.",
          },
        },
        {
          h: "Edge cases",
          p: "A variable rate changes the payment over the term; the calculator shows a scenario, not a forecast. A financing ratio above the limit is rejected. Negative appreciation is not hidden, and the scenario is shown even when it is negative.",
        },
      ],
      faq: [
        [
          "Does the calculator replace a mortgage adviser?",
          "No. It compares scenarios; approval and terms come from the bank.",
        ],
        [
          "What do Bank of Israel rules check?",
          "The financing ratio and the variable-track share, among others.",
        ],
        [
          "Prepay or invest: which is better?",
          "It depends on net interest, net return and risk; the tool shows the comparison and does not decide.",
        ],
        [
          "Does the tool include appreciation?",
          "Yes, in the rent-versus-buy comparison, as a parameter you can change.",
        ],
      ],
      sources: [
        ["Calculators", "src/lib/calculators.ts"],
        ["Product features", "docs/features.md"],
      ],
    },
  },
  {
    slug: "retirement-tools",
    section: "israeli",
    order: 23,
    level: "adv",
    related: ["pension", "tax-and-benefits", "net-worth-and-goals"],
    features: ["pension", "tools", "investments"],
    guides: ["import-your-pension-report", "net-worth-goals-and-fi"],
    he: {
      title: "כלי פרישה",
      desc: "דמי ניהול מול השוק, מדריך מסלקה, בחירת מסלול, קצבה מול היוון, פיצויים בעת מעבר עבודה וגשר לפרישה מוקדמת.",
      h1: "כלי פרישה: לבחור, להשוות ולהבין.",
      lead: "פרישה אינה החלטה אחת אלא שרשרת: דמי ניהול, מסלול, קצבה או הון, פיצויים וגיל הפרישה. הכלים כאן עוזרים להשוות אפשרויות ולשאול את השאלות הנכונות.",
      sections: [
        {
          h: "דמי ניהול מול השוק",
          p: "הכלי משווה את דמי הניהול שלכם לטווח המקובל, עם קישורים ל-Gemel-Net, Pensia-Net ו-Bituach-Net. ההשוואה מציגה פער שנתי ורב-שנתי, לא קביעה מוחלטת שהמוצר יקר.",
        },
        {
          h: "מסלקה ומסלולים",
          p: "מדריך המסלקה מסביר את הדוח המרכזי של קופות הגמל והפנסיה, ואיך לקרוא אותו. בחירת מסלול משווה מסלולים כלליים, מנייתיים ואחרים לפי רמת סיכון וטווח, ומראה שהבחירה משפיעה על התנודתיות ולא רק על התשואה.",
          list: [
            "מה כל חלק בדוח המסלקה אומר.",
            "איך משווים דמי ניהול בין מוצרים.",
            "מתי מסלול מנייתי מתאים יותר מטווח.",
          ],
        },
        {
          h: "קצבה מול היוון",
          p: "הכלי מציג קצבה חודשית צפויה מול סכום הון חד-פעמי. הוא מדגיש את ההבדל בין תשלום מובטח לכל החיים לבין סכום שמנוהל ונמשך, ואת השפעת תוחלת החיים והתשואה.",
          example: {
            title: "קצבה מול הון",
            p: "יתרה 1,000,000 ₪. קצבה צפויה 5,000 ₪ לחודש מול הון של 1,000,000 ₪. הקצבה מספקת 60,000 ₪ בשנה; ההון צריך לממן את אותה הוצאה לאורך שנים, והכלי מראה את נקודת האיזון לפי הנחות.",
          },
        },
        {
          h: "פיצויים וגשר לפרישה",
          p: "מעבר עבודה מעלה שאלות על פיצויים: רצף, משיכה או העברה. כלי הגשר לפרישה מציג כמה הון צריך כדי לממן את הפער בין פרישה מוקדמת לגיל שבו מתחילה הקצבה.",
          callout: {
            kind: "warn",
            text: "הכלים אינם ייעוץ פנסיוני. החלטות על מסלול, קצבה, היוון ופיצויים דורשות בדיקה מול רשות שוק ההון, ביטוח וחיסכון או יועץ מוסמך.",
          },
        },
        {
          h: "מקרי קצה",
          p: "תוחלת חיים ארוכה מגדילה את ערך הקצבה. תשואה נמוכה מגדילה את הצורך בהון. פיצויים שנשארו בקופה אינם נזילים באותו אופן. כל שינוי בהנחות משנה את התוצאה, ולכן יש להסתכל על טווח ולא על מספר יחיד.",
        },
      ],
      faq: [
        [
          "הכלים מחליפים יועץ פנסיוני?",
          "לא. הם משווים תרחישים ומראים שאלות; החלטה דורשת ייעוץ מוסמך.",
        ],
        ["מהי מסלקה?", "דוח מרכזי של מוצרי החיסכון; המדריך מסביר איך לקרוא אותו."],
        ["קצבה או הון — מה עדיף?", "תלוי בתוחלת חיים, בצרכים ובתשואה; הכלי מציג את נקודת האיזון."],
        ["אפשר לפרוש מוקדם?", "הכלי מציג את הגשר עד גיל הקצבה, לא הבטחה שההון יספיק."],
      ],
      sources: [
        ["חישובי FI", "src/lib/fi.ts"],
        ["תכונות המוצר", "docs/features.md"],
        ["דוח פנסיה", "docs/pension-report.md"],
      ],
    },
    en: {
      title: "Retirement tools",
      desc: "Management fees against the market, a clearing-house guide, track choice, annuity versus lump sum, severance when changing jobs and an early-retirement bridge.",
      h1: "Retirement tools: choose, compare and understand.",
      lead: "Retirement is not one decision but a chain: management fees, track, annuity or capital, severance and retirement age. These tools help compare options and ask the right questions.",
      sections: [
        {
          h: "Management fees against the market",
          p: "The tool compares your management fees with the common range, with links to Gemel-Net, Pensia-Net and Bituach-Net. The comparison shows a yearly and multi-year gap, not an absolute ruling that a product is expensive.",
        },
        {
          h: "Clearing house and tracks",
          p: "The clearing-house guide explains the central report for provident and pension funds and how to read it. Track choice compares general, equity and other tracks by risk and horizon, and shows that the choice affects volatility, not just return.",
          list: [
            "What each part of the clearing-house report says.",
            "How to compare management fees across products.",
            "When an equity track suits a longer horizon better.",
          ],
        },
        {
          h: "Annuity versus lump sum",
          p: "The tool shows an expected monthly annuity against a one-off capital sum. It highlights the difference between a payment guaranteed for life and a sum you manage and draw down, and the effect of life expectancy and return.",
          example: {
            title: "Annuity versus capital",
            p: "A ₪1,000,000 balance. An expected annuity of ₪5,000 a month versus ₪1,000,000 in capital. The annuity provides ₪60,000 a year; the capital must fund the same spending over years, and the tool shows the break-even under its assumptions.",
          },
        },
        {
          h: "Severance and the retirement bridge",
          p: "Changing jobs raises severance questions: continuity, withdrawal or transfer. The retirement-bridge tool shows how much capital is needed to fund the gap between early retirement and the age the annuity starts.",
          callout: {
            kind: "warn",
            text: "The tools are not pension advice. Decisions on track, annuity, lump sum and severance need a check with the Capital Market, Insurance and Savings Authority or a licensed adviser.",
          },
        },
        {
          h: "Edge cases",
          p: "A longer life expectancy raises the value of the annuity. A lower return raises the capital needed. Severance left in a fund is not liquid in the same way. Any change in assumptions changes the result, so look at a range rather than one number.",
        },
      ],
      faq: [
        [
          "Do the tools replace a pension adviser?",
          "No. They compare scenarios and show questions; a decision needs licensed advice.",
        ],
        [
          "What is a clearing house?",
          "A central report of savings products; the guide explains how to read it.",
        ],
        [
          "Annuity or capital: which is better?",
          "It depends on life expectancy, needs and return; the tool shows the break-even.",
        ],
        [
          "Can I retire early?",
          "The tool shows the bridge to annuity age, not a guarantee that the capital is enough.",
        ],
      ],
      sources: [
        ["FI math", "src/lib/fi.ts"],
        ["Product features", "docs/features.md"],
        ["Pension report", "docs/pension-report.md"],
      ],
    },
  },
  {
    slug: "household-and-profiles",
    section: "household",
    order: 24,
    level: "start",
    related: ["splitting-and-business", "privacy-and-security", "settings"],
    features: ["household", "privacy", "anywhere"],
    guides: ["lock-the-app-and-use-your-phone", "connect-your-first-bank"],
    he: {
      title: "משק בית ופרופילים",
      desc: "פרופילים שחולקים משק בית אחד, מסך ״מי משתמש?״, סידור ונגישות לכל פרופיל, סביבות עבודה והרשאות.",
      h1: "משק בית ופרופילים: אותו כסף, אנשים שונים.",
      lead: "משק בית הוא מכלול הנתונים המשותף; פרופיל הוא האדם שמולו. עמוד זה מסביר איך בני בית חולקים חשבונות בלי לאבד הקשר אישי, ואיך הרשאות עובדות.",
      sections: [
        {
          h: "פרופיל ומשק בית",
          p: "כל פרופיל שייך למשק בית אחד ורואה את אותם חשבונות, תנועות, תקציבים ונכסים. לכל פרופיל תמונה או אות בצבע, שם, וסידור בית משלו. בעלים של תנועה הוא הפרופיל שהוציא אותה.",
          table: {
            caption: "מה משותף ומה אישי",
            head: ["משותף", "אישי לפרופיל"],
            rows: [
              ["חשבונות ותנועות", "סידור מסך הבית"],
              ["תקציבים ונכסים", "הגדרות נגישות"],
              ["יעדים והתחייבויות", "תמונה וזהות במסך הכניסה"],
            ],
          },
        },
        {
          h: "מי משתמש?",
          p: "בפתיחה או במעבר פרופיל מופיע מסך ״מי משתמש?״. בחירה בפרופיל טוענת את הסידור והנגישות שלו, אבל לא יוצרת עותק נפרד של הנתונים. אפשר לעבור בין פרופילים בלי להתחבר מחדש לחשבון.",
        },
        {
          h: "סביבות עבודה והרשאות",
          p: "סביבת עבודה מפרידה בין משקים (למשל בית ועסק) או בין משתמשים. כשיש חשבונות משתמש נפרדים, כל בקשה דורשת משתמש מחובר, וגישת MCP אינה זמינה דרך אסימון. מנהל יכול להזמין משתמש ולהקצות הרשאות.",
          callout: {
            kind: "warn",
            text: "הרשאות אינן מצפינות נתונים בין חברי אותו משק בית. אם צריך הפרדה מלאה, משתמשים בסביבת עבודה נפרדת עם נתונים נפרדים.",
          },
        },
        {
          h: "נגישות לכל פרופיל",
          p: "גודל טקסט, ניגודיות, עצירת אנימציות, פונט קריא והדגשת קישורים נשמרים לכל פרופיל בנפרד. שינוי בפרופיל אחד אינו משנה את המראה של האחר.",
        },
        {
          h: "מקרי קצה",
          p: "פרופיל שנמחק משאיר תנועות עם שם הבעלים ההיסטורי. הוספת פרופיל אינה מפצלת חשבונות. מעבר בין סביבות עבודה מחליף את כל הנתונים, לא רק את התצוגה.",
        },
      ],
      faq: [
        ["כל פרופיל רואה את כל החשבונות?", "כן, באותו משק בית. להפרדה מלאה יש סביבת עבודה נפרדת."],
        [
          "אפשר להסתיר חשבון מפרופיל?",
          "חשבון יכול להיות מוחרג מהסכומים, אבל לא מוסתר מפרופיל באותו משק בית.",
        ],
        ["הגדרות נגישות משותפות?", "לא. הן נשמרות לכל פרופיל בנפרד."],
        ["MCP עובד עם כמה משתמשים?", "לא. כשיש חשבונות משתמש נפרדים, נדרש משתמש מחובר."],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["אבטחה", "docs/security.md"],
        ["מבנה המוצר", "docs/product-structure-2026-12.md"],
      ],
    },
    en: {
      title: "Household and profiles",
      desc: "Profiles that share one household, the 'who's using?' screen, a home layout and accessibility per profile, workspaces and permissions.",
      h1: "Household and profiles: same money, different people.",
      lead: "A household is the shared set of data; a profile is the person in front of it. This page explains how household members share accounts without losing personal context, and how permissions work.",
      sections: [
        {
          h: "Profile and household",
          p: "Every profile belongs to one household and sees the same accounts, transactions, budgets and assets. Each profile has a picture or colored initial, a name, and its own home layout. A transaction's owner is the profile that spent it.",
          table: {
            caption: "What is shared and what is personal",
            head: ["Shared", "Personal to a profile"],
            rows: [
              ["Accounts and transactions", "Home screen layout"],
              ["Budgets and assets", "Accessibility settings"],
              ["Goals and liabilities", "Picture and identity on the entry screen"],
            ],
          },
        },
        {
          h: "Who's using?",
          p: "On opening or switching profiles, a 'who's using?' screen appears. Choosing a profile loads its layout and accessibility, but does not create a separate copy of the data. You can switch profiles without signing in again.",
        },
        {
          h: "Workspaces and permissions",
          p: "A workspace separates households (home and business, for example) or users. With separate user accounts, every request needs a signed-in user, and MCP access is not available through the token. An admin can invite a user and assign permissions.",
          callout: {
            kind: "warn",
            text: "Permissions do not hide data between members of the same household. For full separation, use a separate workspace with separate data.",
          },
        },
        {
          h: "Accessibility per profile",
          p: "Text size, contrast, stopping animations, a readable font and link highlighting are saved per profile. A change in one profile does not change another's view.",
        },
        {
          h: "Edge cases",
          p: "A deleted profile leaves transactions with the historical owner name. Adding a profile does not split accounts. Switching workspaces replaces all data, not just the view.",
        },
      ],
      faq: [
        [
          "Does every profile see all accounts?",
          "Yes, within the same household. For full separation, use a separate workspace.",
        ],
        [
          "Can I hide an account from a profile?",
          "An account can be excluded from totals, but not hidden from a profile in the same household.",
        ],
        ["Are accessibility settings shared?", "No. They are saved per profile."],
        [
          "Does MCP work with multiple users?",
          "No. With separate user accounts, a signed-in user is required.",
        ],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Security", "docs/security.md"],
        ["Product structure", "docs/product-structure-2026-12.md"],
      ],
    },
  },
  {
    slug: "splitting-and-business",
    section: "household",
    order: 25,
    level: "mid",
    related: ["household-and-profiles", "transactions", "budgets"],
    features: ["transactions", "household", "budgets"],
    guides: ["monthly-family-budget", "move-from-excel-or-another-app"],
    he: {
      title: "פיצול וחלק עסקי",
      desc: "מי חייב לכם, פיצול הוצאה בין אנשים, חלק עסקי באחוזים, דוח עסקי וייצוא CSV.",
      h1: "פיצול וחלק עסקי: כסף שלא רק שלכם.",
      lead: "הוצאה יכולה להיות משותפת עם אדם אחר או עם עבודה. עמוד זה מסביר איך מסמנים חלקים, איך הם משפיעים על התזרים, ומה נכנס לדוח העסקי.",
      sections: [
        {
          h: "פיצול בין אנשים",
          p: "מסמנים מי חייב לכם חלק מההוצאה, והמערכת מציגה לכל אדם את היתרה. ״החזיר הכול״ סוגר את החוב בלחיצה. הפיצול אינו משנה את ההוצאה הכוללת; הוא רק מקצה חלק ממנה לאדם אחר.",
          example: {
            title: "ארוחה משותפת",
            p: "ארוחה 240 ₪, ארבעה אנשים. החלק שלכם 60 ₪, וכל אחד חייב 60 ₪. התזרים של משק הבית גדל ב-240 ₪, אבל 180 ₪ מסומנים כחייבים לכם; כשהם מוחזרים, היתרה נסגרת.",
          },
        },
        {
          h: "חלק עסקי",
          p: "תנועה שיש בה חלק עבודה מסומנת באחוז עסקי. הסכום המקורי נשאר בתזרים ובחיובי הכרטיס, והדוחות האישיים מציגים רק את החלק של משק הבית. החלק העסקי נאסף לדוח נפרד.",
        },
        {
          h: "הדוח העסקי",
          p: "הדוח (עוד ← דוח עסקי) מקבץ את החלק העסקי לפי חודש, קטגוריה ובית עסק, עם ייצוא CSV. הוא מיועד להחזר הוצאות או לתיעוד, לא להנהלת חשבונות מלאה.",
          table: {
            caption: "מה נכנס לדוח העסקי",
            head: ["נכנס", "לא נכנס"],
            rows: [
              ["חלק עסקי של תנועה", "החלק האישי"],
              ["מע״מ לפי הנתון שהוזן", "חישוב מע״מ אוטומטי ללא נתון"],
              ["חודש, קטגוריה ובית עסק", "דוחות מאזניים או חשבוניות"],
            ],
          },
        },
        {
          h: "מע״מ",
          p: "אם הזנתם סכום כולל מע״מ, אפשר לסמן את החלק העסקי ולהציג את רכיב המע״מ. Penny אינה מחשבת מע״מ עסקי או מגישה דוחות; היא מציגה את הנתון לפי מה שהוזן.",
          callout: {
            kind: "note",
            text: "החלק העסקי אינו הופך את Penny למערכת הנהלת חשבונות. לדוחות רשמיים נדרשת מערכת או רואה חשבון.",
          },
        },
        {
          h: "מקרי קצה",
          p: "חלק עסקי של 100% מסיר את התנועה מהתזרים האישי ומשאיר אותה בדוח העסקי. פיצול בין אנשים וחלק עסקי יכולים לפעול יחד, אבל לא על אותו חלק. תנועה מוחזרת אינה משנה את אחוז החלק ההיסטורי.",
        },
      ],
      faq: [
        ["הפיצול מקטין את ההוצאה?", "לא. הוא מקצה חלק ממנה לאדם אחר; ההוצאה הכוללת נשארת."],
        ["איפה רואים מה כל אחד חייב?", "במסך הפיצול, עם סגירה בלחיצה על ״החזיר הכול״."],
        ["הדוח העסקי מחליף רואה חשבון?", "לא. הוא דוח עזר, לא מערכת הנהלת חשבונות."],
        ["אפשר לייצא את הדוח?", "כן, ל-CSV."],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["סכימת נתונים", "docs/schema.md"],
      ],
    },
    en: {
      title: "Splitting and the business share",
      desc: "Who owes you, splitting an expense between people, the business share as a percentage, the business report and CSV export.",
      h1: "Splitting and the business share: money that is not only yours.",
      lead: "An expense can be shared with another person or with work. This page explains how to mark shares, how they affect cash flow, and what enters the business report.",
      sections: [
        {
          h: "Splitting between people",
          p: "You mark who owes you part of an expense, and the app shows each person's balance. 'Paid it all back' closes the debt in one tap. The split does not change the overall expense; it only assigns part of it to another person.",
          example: {
            title: "A shared meal",
            p: "A ₪240 meal for four people. Your share is ₪60 and each person owes ₪60. Household cash flow grows by ₪240, but ₪180 is marked as owed to you; when it is paid back, the balance closes.",
          },
        },
        {
          h: "The business share",
          p: "A transaction with a work part is marked with a business percentage. The original amount stays in cash flow and card charges, and personal reports show only the household share. The business part is collected into a separate report.",
        },
        {
          h: "The business report",
          p: "The report (More → Business report) groups the business share by month, category and merchant, with CSV export. It is meant for expense reimbursement or records, not full bookkeeping.",
          table: {
            caption: "What enters the business report",
            head: ["Included", "Not included"],
            rows: [
              ["The business share of a transaction", "The personal share"],
              ["VAT as entered", "Automatic VAT with no input"],
              ["Month, category and merchant", "Balance sheets or invoices"],
            ],
          },
        },
        {
          h: "VAT",
          p: "If you entered an amount including VAT, you can mark the business share and show the VAT component. Penny does not calculate business VAT or file reports; it shows the figure as entered.",
          callout: {
            kind: "note",
            text: "The business share does not turn Penny into bookkeeping software. Official reports need an accounting system or an accountant.",
          },
        },
        {
          h: "Edge cases",
          p: "A 100% business share removes the transaction from personal cash flow and leaves it in the business report. Splitting between people and the business share can work together, but not on the same part. A refunded transaction does not change the historical share percentage.",
        },
      ],
      faq: [
        [
          "Does splitting reduce the expense?",
          "No. It assigns part of it to another person; the overall expense stays.",
        ],
        [
          "Where do I see what each person owes?",
          "On the split screen, with one-tap closing via 'Paid it all back'.",
        ],
        [
          "Does the business report replace an accountant?",
          "No. It is a helper report, not bookkeeping software.",
        ],
        ["Can I export the report?", "Yes, to CSV."],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Data schema", "docs/schema.md"],
      ],
    },
  },
  {
    slug: "pip-assistant",
    section: "automation",
    order: 26,
    level: "mid",
    related: ["ai-and-mcp", "forecast-and-insights", "telegram"],
    features: ["ai", "forecasts", "privacy"],
    guides: ["choose-an-ai-provider", "connect-an-ai-agent-mcp"],
    he: {
      title: "Pip — העוזר",
      desc: "שתי שכבות, שאלות בשפה חופשית, ראיות לכל תשובה, ברירת מחדל דטרמיניסטית, זיכרון מפורש, תדריך יומי ומתג כיבוי.",
      h1: "Pip: עוזר שמראה את העבודה.",
      lead: "Pip הוא העוזר של משק הבית. הוא עונה על שאלות מתוך הנתונים שלכם, מציג לכל תשובה את הכלים ואת התאריך שמאחוריה, ואינו יכול לשנות נתונים.",
      sections: [
        {
          h: "שתי שכבות",
          p: "לחבר (companion) יש מצב רוח ורשימת טיפול. לעוזר (assistant) יש שאלות ותשובות מתוך הנתונים. העוזר כבוי עד שמפעילים pip_v2; החבר זמין גם בלעדיו.",
        },
        {
          h: "שאלות בשפה חופשית",
          p: "אפשר לשאול מהדוק הגלובלי או מ-/ask על affordability, שינוי הוצאות, מנויים, עמלות, פנסיה, ביטוח, יציבות הכנסה, חיובים מתוכננים, סנכרון וחישובי what-if. כל תשובה מבוססת על כלים שקראו נתונים.",
          table: {
            caption: "דוגמאות",
            head: ["שאלה", "מה Pip עושה"],
            rows: [
              ["אפשר להרשות לעצמי X?", "בודק תזרים פנוי וחיובים קרובים"],
              ["למה ההוצאות עלו?", "משווה מול תקופה קודמת לפי בית עסק"],
              ["אילו מנויים יש לי?", "מאתר חיובים חוזרים"],
              ["מתי המינוס הבא?", "מריץ תחזית יתרה"],
            ],
          },
        },
        {
          h: "ראיות וברירת מחדל",
          p: "לכל תשובה מוצגים הכלים שבהם השתמשה, תאריך הנתונים, מזהי המקור ו״מה Pip רואה״. בלי מודל, Pip עונה מהתוצאות של הכלים בלבד. ספק מודל יכול לנסח את התשובה רק אחרי הסכמה ורק אם כל מספר תואם לראיות.",
          callout: {
            kind: "warn",
            text: "Pip אינו יכול לשנות תנועה, להעביר כסף או לשלוח מייל. אין לו פעולת כתיבה. תשובה שאינה תואמת לראיות נדחית.",
          },
        },
        {
          h: "זיכרון ותדריך",
          p: "העדפה, יעד או אילוץ נשמרים רק כשמשתמש שומר אותם, ואפשר לקרוא או למחוק אותם. תדריך יומי קצר מציג את הדברים שכדאי לשים לב אליהם; שליחה בטלגרם היא אופציונלית.",
        },
        {
          h: "כיבוי",
          p: "PENNY_PIP_KILL=1 מכבה את הצ׳אט ואת התדריכים בלי למחוק נתונים. זו דרך בטוחה לעצור את העוזר בלי לפגוע במשק הבית.",
        },
        {
          h: "מקרי קצה",
          p: "שאלה שאין לה תשובה בנתונים מקבלת ״אין לי מספיק מידע״ ולא ניחוש. תשובה על תקופה חלקית מסומנת בתאריך. שינוי בקטגוריות משנה את התשובות הבאות.",
        },
      ],
      faq: [
        ["Pip כותב נתונים?", "לא. כל הכלים בקריאה בלבד."],
        ["צריך ספק AI?", "לא. ברירת המחדל דטרמיניסטית; ספק מודל רק מנסח אחרי הסכמה."],
        ["מה Pip רואה?", "רק את מה שנשלף מהכלים, ומוצג בתשובה."],
        ["איך מכבים?", "PENNY_PIP_KILL=1, בלי מחיקת נתונים."],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["MCP", "docs/mcp.md"],
        ["אבטחה", "docs/security.md"],
      ],
    },
    en: {
      title: "Pip, the assistant",
      desc: "Two layers, questions in plain words, evidence for every answer, a deterministic default, explicit memory, a daily briefing and a kill switch.",
      h1: "Pip: an assistant that shows its work.",
      lead: "Pip is the household assistant. It answers from your data, shows the tools and as-of date behind every answer, and cannot change data.",
      sections: [
        {
          h: "Two layers",
          p: "The companion has a mood and a care list. The assistant answers questions from the data. The assistant is off until pip_v2 is enabled; the companion is available without it.",
        },
        {
          h: "Questions in plain words",
          p: "Ask from the global dock or /ask about affordability, spending changes, subscriptions, fees, pension, insurance, income stability, planned charges, syncing and what-if calculations. Every answer is grounded in tools that read data.",
          table: {
            caption: "Examples",
            head: ["Question", "What Pip does"],
            rows: [
              ["Can I afford X?", "Checks free cash flow and upcoming charges"],
              ["Why did spending rise?", "Compares with a previous period by merchant"],
              ["What subscriptions do I have?", "Finds recurring charges"],
              ["When is the next overdraft?", "Runs a balance forecast"],
            ],
          },
        },
        {
          h: "Evidence and the default",
          p: "Every answer shows the tools used, the as-of date, the source ids and a 'what Pip sees' disclosure. Without a model, Pip answers from the tool results alone. A model provider can phrase the answer only after consent and only if every number matches the evidence.",
          callout: {
            kind: "warn",
            text: "Pip cannot change a transaction, move money or send an email. It has no write action. An answer that does not match the evidence is rejected.",
          },
        },
        {
          h: "Memory and briefing",
          p: "A preference, goal or constraint is saved only when the user saves it, and can be read or deleted. A short daily briefing shows the few things worth attention; Telegram delivery is optional.",
        },
        {
          h: "Turning it off",
          p: "PENNY_PIP_KILL=1 disables chat and briefings without deleting data. It is a safe way to stop the assistant without harming the household.",
        },
        {
          h: "Edge cases",
          p: "A question the data cannot answer gets 'I don't have enough information', not a guess. An answer about a partial period is marked with its date. Changing categories changes later answers.",
        },
      ],
      faq: [
        ["Does Pip write data?", "No. Every tool is read-only."],
        [
          "Do I need an AI provider?",
          "No. The default is deterministic; a model only phrases after consent.",
        ],
        ["What does Pip see?", "Only what the tools return, shown in the answer."],
        ["How do I turn it off?", "PENNY_PIP_KILL=1, without deleting data."],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["MCP", "docs/mcp.md"],
        ["Security", "docs/security.md"],
      ],
    },
  },
  {
    slug: "ai-and-mcp",
    section: "automation",
    order: 27,
    level: "adv",
    related: ["pip-assistant", "privacy-and-security", "settings"],
    features: ["ai", "telegram", "privacy"],
    guides: ["choose-an-ai-provider", "connect-an-ai-agent-mcp"],
    he: {
      title: "AI ו-MCP",
      desc: "ספקים ועלות, הסכמה, מה AI רואה, ייבוא מטקסט, CLI, ושרת MCP בקריאה בלבד.",
      h1: "AI ו-MCP: לתת לסוכן לקרוא, לא לכתוב.",
      lead: "AI הוא אופציונלי. Penny יכולה לסווג תנועות, לחלץ נתונים מטקסט, ולתת לסוכן חיצוני לקרוא את המספרים דרך MCP — תמיד בקריאה בלבד ובהסכמה.",
      sections: [
        {
          h: "ספקים ועלות",
          p: "אפשר לבחור Claude API, Ollama מקומי, CLI של סוכן קידוד (Claude Code, Codex, Gemini CLI, OpenCode, Kilo) או בלי AI. העלות משתנה: שבריר שקל לסנכרון בענן, חינם ב-Ollama, ותוכנית קיימת ב-CLI.",
          table: {
            caption: "מטריצת ספקים",
            head: ["ספק", "איפה רץ", "עלות"],
            rows: [
              ["Claude API", "ענן Anthropic", "שבריר שקל לסנכרון"],
              ["Ollama", "המחשב שלכם", "חינם"],
              ["CLI של סוכן", "ענן הספק דרך ה-CLI", "לפי התוכנית שלכם"],
              ["בלי AI", "בכלל לא", "חינם"],
            ],
          },
        },
        {
          h: "מה AI רואה",
          p: "AI רואה רק את מה שנשלח בקריאה: תנועות ללא קטגוריה או טקסט שביקשתם לחלץ. הוא אינו מקבל את כל המסד, סיסמאות בנק או מפתח הצפנה. בספק ענן, הנתונים שנשלחים יוצאים מהמחשב; בחירה ב-Ollama משאירה אותם מקומית.",
          callout: {
            kind: "warn",
            text: "בחירת ספק ענן היא הסכמה לשלוח את הנתונים שנדרשים לאותה קריאה. אין לשלוח טקסט עם פרטים רגישים אם אינכם רוצים שהם ייצאו.",
          },
        },
        {
          h: "ייבוא מטקסט ו-CLI",
          p: "מדביקים הצהרה, קבלה או הודעה, והספק מחלץ תנועות. אפשר גם להשתמש ב-CLI של סוכן קידוד במצב קריאה בלבד. החילוץ נכנס לבדיקה לפני שמירה, ולא נשמר אוטומטית.",
        },
        {
          h: "MCP",
          p: "שרת MCP הוא תהליך stdio, לא פורט. הוא מאפשר לקלוד, ל-ChatGPT או לכל סוכן MCP לשאול על הכספים בשפה חופשית. הכלים קוראים את ה-API המקומי, ואין כלי שכותב, מסווג, מסנכרן או מוחק.",
          list: [
            "12 כלים: overview, transactions, budgets, net worth, upcoming, forecast, cash ahead, health, insights, pension, insurance, sync status.",
            "אסימון מקומי בקובץ mcp-token, קריא רק למשתמש.",
            "עובד גם כשהאפליקציה נעולה, כי הכלים אינם דורשים את מפתח הסיסמאות.",
            "כשיש חשבונות משתמש נפרדים, MCP אינו זמין דרך האסימון.",
          ],
        },
        {
          h: "הפעלה",
          p: "האפליקציה חייבת לרוץ. מריצים npm run mcp, ומגדירים לקוח עם פקודה node ונתיב scripts/mcp.mjs. אפשר להצביע על דמו בבטחה בלי לגעת בנתונים אמיתיים.",
        },
        {
          h: "מקרי קצה",
          p: "אסימון שנמחק נוצר מחדש בקריאה הבאה. אפליקציה נעולה מחזירה תחילה סירוב, והשרת מנסה שוב לבד. שינוי סביבת עבודה דורש PENNY_WORKSPACE_ID. אין גישה לנתונים מחוץ למכונה.",
        },
      ],
      faq: [
        ["חייבים AI כדי להשתמש ב-Penny?", "לא. אפשר לעבוד בלי AI, עם כללים ומילון."],
        ["מה נשלח לספק ענן?", "רק הנתונים של אותה קריאה, לא כל המסד ולא סיסמאות."],
        ["MCP יכול לשנות נתונים?", "לא. כל הכלים בקריאה בלבד."],
        ["MCP עובד כשהאפליקציה נעולה?", "כן, עם אסימון מקומי, אלא אם יש חשבונות משתמש נפרדים."],
      ],
      sources: [
        ["MCP", "docs/mcp.md"],
        ["אבטחה", "docs/security.md"],
        ["תכונות המוצר", "docs/features.md"],
      ],
    },
    en: {
      title: "AI and MCP",
      desc: "Providers and cost, consent, what the AI sees, importing from text, the CLI, and the read-only MCP server.",
      h1: "AI and MCP: let an agent read, never write.",
      lead: "AI is optional. Penny can categorize transactions, extract data from text, and let an outside agent read the numbers over MCP, always read-only and with consent.",
      sections: [
        {
          h: "Providers and cost",
          p: "Choose Claude API, local Ollama, a coding-agent CLI (Claude Code, Codex, Gemini CLI, OpenCode, Kilo) or no AI. The cost varies: a fraction of a shekel per sync in the cloud, free with Ollama, and your existing plan with a CLI.",
          table: {
            caption: "Provider matrix",
            head: ["Provider", "Where it runs", "Cost"],
            rows: [
              ["Claude API", "Anthropic cloud", "A fraction of a shekel per sync"],
              ["Ollama", "Your machine", "Free"],
              ["Coding-agent CLI", "The vendor's cloud through the CLI", "Your existing plan"],
              ["No AI", "Nowhere", "Free"],
            ],
          },
        },
        {
          h: "What the AI sees",
          p: "The AI sees only what is sent in that call: transactions with no category, or text you asked to extract. It does not get the whole database, bank passwords or the encryption key. With a cloud provider, the data sent leaves the computer; choosing Ollama keeps it local.",
          callout: {
            kind: "warn",
            text: "Choosing a cloud provider is consent to send the data needed for that call. Do not send text with sensitive details if you do not want it to leave.",
          },
        },
        {
          h: "Import from text and the CLI",
          p: "Paste a statement, receipt or message, and the provider extracts transactions. You can also use a coding-agent CLI in read-only mode. The extraction goes to review before saving and is never saved automatically.",
        },
        {
          h: "MCP",
          p: "The MCP server is a stdio process, not a port. It lets Claude, ChatGPT or any MCP agent ask about the finances in plain words. The tools read the local API, and no tool writes, categorizes, syncs or deletes.",
          list: [
            "12 tools: overview, transactions, budgets, net worth, upcoming, forecast, cash ahead, health, insights, pension, insurance, sync status.",
            "A local token in the mcp-token file, readable only by your user.",
            "It works while the app is locked, because the tools do not need the password key.",
            "With separate user accounts, MCP is not available through the token.",
          ],
        },
        {
          h: "Running it",
          p: "The app must be running. Run npm run mcp and configure a client with the node command and the path to scripts/mcp.mjs. You can safely point it at the demo without touching real data.",
        },
        {
          h: "Edge cases",
          p: "A deleted token is regenerated on the next call. A locked app first refuses, and the server retries by itself. Switching workspace needs PENNY_WORKSPACE_ID. There is no access to data from outside the machine.",
        },
      ],
      faq: [
        [
          "Do I need AI to use Penny?",
          "No. You can work without AI, using rules and the dictionary.",
        ],
        [
          "What is sent to a cloud provider?",
          "Only the data for that call, not the whole database or passwords.",
        ],
        ["Can MCP change data?", "No. Every tool is read-only."],
        [
          "Does MCP work while the app is locked?",
          "Yes, with the local token, unless there are separate user accounts.",
        ],
      ],
      sources: [
        ["MCP", "docs/mcp.md"],
        ["Security", "docs/security.md"],
        ["Product features", "docs/features.md"],
      ],
    },
  },
  {
    slug: "telegram",
    section: "automation",
    order: 28,
    level: "mid",
    related: ["ai-and-mcp", "privacy-and-security", "settings"],
    features: ["telegram", "budgets", "privacy"],
    guides: ["connect-the-telegram-bot", "lock-the-app-and-use-your-phone"],
    he: {
      title: "בוט טלגרם",
      desc: "תזמון, פקודות, קוד חד-פעמי במהלך סנכרון, פרטיות והצפנת אסימון.",
      h1: "בוט טלגרם: עדכון קצר, בלי לפתוח את האפליקציה.",
      lead: "הבוט שולח תדריך, התראות סנכרון ותקציר שלוש בקרים בשבוע, ומאפשר לקבל קוד חד-פעמי מהבנק בזמן סנכרון. הוא אופציונלי וכבוי עד שמפעילים אותו.",
      sections: [
        {
          h: "מה הבוט שולח",
          p: "הבוט שולח תדריך בוקר, התראה על סנכרון שנכשל או על מינוס צפוי, ותקציר שלוש פעמים בשבוע. אפשר לבחור מה נשלח ומתי, ולכבות בכל רגע.",
          list: [
            "תקציר בוקר עם המספרים המרכזיים.",
            "התראת סנכרון וכשל חיבור.",
            "התראת תזרים לפני מינוס.",
            "קוד חד-פעמי שמגיע בזמן סנכרון.",
          ],
        },
        {
          h: "פקודות",
          p: "הפקודות מאפשרות לשאול על הוצאות, לתקן קטגוריה או לקבל סיכום, בלי לפתוח את האפליקציה. הבוט אינו מבצע פעולות הרסניות ואינו מוציא כסף.",
          callout: {
            kind: "warn",
            text: "אל תשלחו לבוט סיסמאות בנק או פרטים רגישים. הוא מיועד לתקצירים ולפקודות, לא להעברת סודות.",
          },
        },
        {
          h: "קוד חד-פעמי",
          p: "כשהבנק דורש קוד במהלך סנכרון, הבוט יכול להעביר אותו לאפליקציה. הקוד נשלח רק לחשבון הטלגרם שאישרתם, ואינו נשמר אחרי השימוש.",
        },
        {
          h: "פרטיות ואסימון",
          p: "אסימון הבוט נשמר מוצפן במחשב, כמו סיסמאות הבנק. הבוט רץ מקומית ומתקשר עם Telegram; תוכן ההודעות עובר ב-Telegram, ולכן אין לשלוח בו מידע רגיש.",
          table: {
            caption: "מה נשמר ומה נשלח",
            head: ["פריט", "איפה"],
            rows: [
              ["אסימון הבוט", "מוצפן מקומית"],
              ["תוכן הודעה", "דרך Telegram"],
              ["נתוני משק בית", "נשארים במחשב; הבוט שולח רק סיכום"],
            ],
          },
        },
        {
          h: "מקרי קצה",
          p: "בוט שנחסם מפסיק לשלוח עד שמאשרים מחדש. שינוי טוקן דורש עדכון בהגדרות. אם אין חיבור לאינטרנט, ההודעות נשלחות כשהחיבור חוזר או לא נשלחות, בהתאם להגדרה.",
        },
      ],
      faq: [
        ["הבוט מחייב אותי לפתוח את האפליקציה?", "לא. הוא שולח סיכומים ומאפשר פקודות בסיסיות."],
        ["אפשר לקבל קוד בנק בטלגרם?", "כן, אם אישרתם את חשבון הטלגרם. הקוד לא נשמר אחרי השימוש."],
        ["הבוט רואה את כל הנתונים?", "הוא שולח רק את הסיכום שנבחר; הנתונים נשארים במחשב."],
        ["איך מכבים?", "בהגדרות או בהסרת הבוט; אין צורך למחוק נתונים."],
      ],
      sources: [
        ["תכונות המוצר", "docs/features.md"],
        ["אבטחה", "docs/security.md"],
      ],
    },
    en: {
      title: "Telegram bot",
      desc: "Schedule, commands, a one-time code during sync, privacy and token encryption.",
      h1: "Telegram bot: a short update without opening the app.",
      lead: "The bot sends a briefing, sync alerts and a summary three mornings a week, and can carry a one-time bank code during a sync. It is optional and off until enabled.",
      sections: [
        {
          h: "What the bot sends",
          p: "The bot sends a morning briefing, an alert when a sync fails or an overdraft is expected, and a summary three times a week. You can choose what is sent and when, and turn it off at any moment.",
          list: [
            "A morning summary with the main numbers.",
            "A sync alert and a connection failure alert.",
            "A cash-flow warning before an overdraft.",
            "A one-time code that arrives during a sync.",
          ],
        },
        {
          h: "Commands",
          p: "Commands let you ask about spending, correct a category or get a summary without opening the app. The bot performs no destructive action and never moves money.",
          callout: {
            kind: "warn",
            text: "Do not send the bot bank passwords or sensitive details. It is for summaries and commands, not secrets.",
          },
        },
        {
          h: "One-time code",
          p: "When the bank asks for a code during a sync, the bot can pass it to the app. The code is sent only to the Telegram account you approved and is not kept after use.",
        },
        {
          h: "Privacy and the token",
          p: "The bot token is stored encrypted on the computer, like bank passwords. The bot runs locally and talks to Telegram; message content travels through Telegram, so do not send sensitive information in it.",
          table: {
            caption: "What is stored and what is sent",
            head: ["Item", "Where"],
            rows: [
              ["Bot token", "Encrypted locally"],
              ["Message content", "Through Telegram"],
              ["Household data", "Stays on the computer; the bot sends only a summary"],
            ],
          },
        },
        {
          h: "Edge cases",
          p: "A blocked bot stops sending until it is approved again. Changing the token requires an update in Settings. With no internet, messages are sent when the connection returns or not at all, depending on the setting.",
        },
      ],
      faq: [
        ["Does the bot make me open the app?", "No. It sends summaries and allows basic commands."],
        [
          "Can I get a bank code on Telegram?",
          "Yes, if you approved that Telegram account. The code is not kept after use.",
        ],
        [
          "Does the bot see all data?",
          "It sends only the chosen summary; the data stays on the computer.",
        ],
        ["How do I turn it off?", "In Settings or by removing the bot; no data has to be deleted."],
      ],
      sources: [
        ["Product features", "docs/features.md"],
        ["Security", "docs/security.md"],
      ],
    },
  },
];
