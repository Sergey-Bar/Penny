// Legal status, risk disclosure and security pages. Rendered by scripts/site/build-trust.mjs in he, en and ru.
const P = (slug, updated, version, he, en, ru) => ({ slug, updated, version, he, en, ru });

const PAGES = [
  P(
    "disclaimer",
    "2026-12-16",
    "1.0",
    {
      title: "מעמד משפטי והצהרת שירותים פיננסיים",
      desc: "מה Penny היא ומה היא לא: תוכנה מקומית ברישיון MIT, לא שירות פיננסי מורשה, לא ייעוץ השקעות, מס או פנסיה, ולא ספק בנקאות פתוחה.",
      h1: "מעמד משפטי והצהרת שירותים פיננסיים",
      lead: "Penny היא תוכנה שאתם מריצים בעצמכם. היא אינה שירות פיננסי מורשה ואינה נותנת ייעוץ. ההצהרה הזו מסבירה את הגבולות בשפה פשוטה.",
      short: [
        "Penny: תוכנה מקומית בקוד פתוח, לא שירות פיננסי.",
        "אין רישיון של רשות ניירות ערך, בנק ישראל או רשות שוק ההון.",
        "אין החזקת כספים, תשלומים, אשראי, ניהול תיקים או ייעוץ מס.",
        "מחברים אופציונליים של צד שלישי כפופים לרישיון ולמדיניות שלהם.",
      ],
      sections: [
        {
          h: "מה Penny היא",
          html: "<p>Penny היא תוכנת קוד פתוח (MIT) שאתם מתקינים ומריצים על המחשב שלכם. היא קוראת תנועות, מחשבת תקציב ותחזית, ומציגה מידע מתוך הנתונים שלכם. הנתונים נשארים אצלכם.</p>",
        },
        {
          h: "מה Penny אינה",
          html: "<ul><li>אינה שירות מידע פיננסי מורשה ואינה מפוקחת על ידי רשות ניירות ערך, בנק ישראל, רשות שוק ההון או רגולטור אחר.</li><li>אינה ייעוץ השקעות, ניהול תיקים, ייעוץ פנסיוני, ייעוץ מס או ייעוץ משכנתא.</li><li>אינה סוכנות ביטוח, חברת אשראי, נותן שירותי תשלום, ניהול כספים או העברת כספים.</li><li>אינה ספק בנקאות פתוחה ואינה מחזיקה או מעבירה כספים.</li></ul>",
        },
        {
          h: "למה כך",
          html: "<p>העיצוב מקומי בכוונה: אין חשבונות, אין כספים שלנו, ואין גישה לנתונים שלכם. לכן Penny אינה זקוקה לרישיון פיננסי ואינה יכולה לפעול כמוסד פיננסי.</p>",
        },
        {
          h: "מה זה אומר עבורכם",
          html: "<p>אתם אחראים לבדוק מספרים מול המקור הרשמי, להתייעץ עם בעל מקצוע מורשה לפני החלטות, ולשאת באחריות לגישה לחשבונות הבנק. אל תסתמכו על Penny לתשלומים דחופים או לדיווחים רגולטוריים.</p>",
        },
        {
          h: "מחברים של צד שלישי",
          html: "<p>ספקי AI, בנקים, טלגרם, נתוני שוק וספקי בנקאות פתוחה הם צדדים שלישיים עם רישיון ותנאים משלהם. אין לנו שליטה עליהם ואין אחריות לפעילותם.</p>",
        },
        {
          h: "קישורים לרגולטורים",
          html: '<ul><li><a href="https://www.gov.il/he/departments/israel_securities_authority">רשות ניירות ערך</a></li><li><a href="https://www.boi.org.il">בנק ישראל</a></li><li><a href="https://www.gov.il/he/departments/capital_market_insurance_and_savings_authority">רשות שוק ההון, ביטוח וחיסכון</a></li></ul><p>העמוד הוא תיאור מוצר, לא חוות דעת משפטית.</p>',
        },
        {
          h: "עדכון ויצירת קשר",
          html: '<p>עודכן לאחרונה בתאריך המופיע למעלה. שאלות: <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>.</p>',
        },
      ],
      related: ["risk", "terms", "trust", "contact"],
    },
    {
      title: "Legal status and financial services notice",
      desc: "What Penny is and is not: local MIT-licensed software, not a licensed financial service, not investment, tax or pension advice, and not an open-banking provider.",
      h1: "Legal status and financial services notice",
      lead: "Penny is software you run yourself. It is not a licensed financial service and does not give advice. This notice explains the limits in plain language.",
      short: [
        "Penny: local open-source software, not a financial service.",
        "No licence from the Israel Securities Authority, Bank of Israel or Capital Market Authority.",
        "No custody, payments, credit, portfolio management or tax advice.",
        "Optional third-party connectors follow their own licences and policies.",
      ],
      sections: [
        {
          h: "What Penny is",
          html: "<p>Penny is MIT-licensed open-source software that you install and run on your own computer. It reads transactions, computes budgets and forecasts, and shows information from your data. The data stays with you.</p>",
        },
        {
          h: "What Penny is not",
          html: "<ul><li>Not a licensed financial information service and not supervised by the Israel Securities Authority, the Bank of Israel, the Capital Market Authority or any other regulator.</li><li>Not investment advice, portfolio management, pension advice, tax advice or mortgage advice.</li><li>Not an insurance agency, credit provider, payment service, money manager or money transmitter.</li><li>Not an open-banking provider, and it does not hold or move funds.</li></ul>",
        },
        {
          h: "Why",
          html: "<p>The design is local on purpose: no accounts, no funds of ours, and no access to your data. That is why Penny needs no financial licence and cannot act as a financial institution.</p>",
        },
        {
          h: "What this means for you",
          html: "<p>You are responsible for checking figures against the official source, consulting a licensed professional before decisions, and bearing responsibility for bank access. Do not rely on Penny for time-critical payments or regulatory filings.</p>",
        },
        {
          h: "Third-party connectors",
          html: "<p>AI providers, banks, Telegram, market-data providers and open-banking providers are third parties with their own licences and terms. We do not control them and are not responsible for their operation.</p>",
        },
        {
          h: "Regulator links",
          html: '<ul><li><a href="https://www.gov.il/he/departments/israel_securities_authority">Israel Securities Authority</a></li><li><a href="https://www.boi.org.il">Bank of Israel</a></li><li><a href="https://www.gov.il/he/departments/capital_market_insurance_and_savings_authority">Capital Market, Insurance and Savings Authority</a></li></ul><p>This page is a product description, not a legal opinion.</p>',
        },
        {
          h: "Updates and contact",
          html: '<p>Last updated on the date shown above. Questions: <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>.</p>',
        },
      ],
      related: ["risk", "terms", "trust", "contact"],
    },
    {
      title: "Правовой статус и уведомление о финансовых услугах",
      desc: "Что такое Penny и чем она не является: локальная программа под MIT, не лицензированная финансовая услуга, не инвестиционная, налоговая или пенсионная консультация и не поставщик open banking.",
      h1: "Правовой статус и уведомление о финансовых услугах",
      lead: "Penny — программа, которую вы запускаете сами. Это не лицензированная финансовая услуга и не консультация. Уведомление объясняет границы простым языком.",
      short: [
        "Penny: локальная программа с открытым кодом, не финансовая услуга.",
        "Нет лицензии Управления ценных бумаг, Банка Израиля или Управления рынка капитала.",
        "Нет хранения средств, платежей, кредита, управления портфелем или налоговых консультаций.",
        "Необязательные сторонние подключения действуют по своим лицензиям и политикам.",
      ],
      sections: [
        {
          h: "Что такое Penny",
          html: "<p>Penny — программа с открытым кодом под лицензией MIT, которую вы устанавливаете и запускаете на своём компьютере. Она читает транзакции, считает бюджет и прогноз и показывает сведения из ваших данных. Данные остаются у вас.</p>",
        },
        {
          h: "Чем Penny не является",
          html: "<ul><li>Не лицензированная финансовая информационная служба и не поднадзорна Управлению ценных бумаг, Банку Израиля, Управлению рынка капитала или иному регулятору.</li><li>Не инвестиционная консультация, управление портфелем, пенсионная, налоговая или ипотечная консультация.</li><li>Не страховой агент, кредитор, платёжный сервис, управляющий средствами или оператор переводов.</li><li>Не поставщик open banking и не хранит и не переводит средства.</li></ul>",
        },
        {
          h: "Почему так",
          html: "<p>Архитектура намеренно локальная: нет учётных записей, нет наших средств и нет доступа к вашим данным. Поэтому Penny не нужна финансовая лицензия и она не может действовать как финансовое учреждение.</p>",
        },
        {
          h: "Что это значит для вас",
          html: "<p>Вы отвечаете за сверку цифр с официальным источником, за консультацию с лицензированным специалистом перед решениями и за доступ к банковским счетам. Не полагайтесь на Penny для срочных платежей или регуляторной отчётности.</p>",
        },
        {
          h: "Сторонние подключения",
          html: "<p>Поставщики AI, банки, Telegram, поставщики рыночных данных и open banking — третьи стороны со своими лицензиями и условиями. Мы не контролируем их и не отвечаем за их работу.</p>",
        },
        {
          h: "Ссылки на регуляторов",
          html: '<ul><li><a href="https://www.gov.il/he/departments/israel_securities_authority">Управление ценных бумаг Израиля</a></li><li><a href="https://www.boi.org.il">Банк Израиля</a></li><li><a href="https://www.gov.il/he/departments/capital_market_insurance_and_savings_authority">Управление рынка капитала, страхования и сбережений</a></li></ul><p>Эта страница — описание продукта, а не юридическое заключение.</p>',
        },
        {
          h: "Обновления и контакты",
          html: '<p>Обновлено в дату, указанную выше. Вопросы: <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>.</p>',
        },
      ],
      related: ["risk", "terms", "trust", "contact"],
    },
  ),
  P(
    "risk",
    "2026-12-16",
    "1.0",
    {
      title: "גילוי סיכונים",
      desc: "סיכוני השימוש ב-Penny: אובדן נתונים, גניבת סיסמאות, תנאי בנק, שגיאות סנכרון, שגיאות מס ופנסיה, עיכוב נתוני שוק, שגיאות AI, התקנה לא חתומה והפסקות של צד שלישי.",
      h1: "גילוי סיכונים",
      lead: "לכל תוכנה פיננסית יש סיכונים. זו רשימה כנה של מה שעלול להשתבש, ומה אפשר לעשות כדי לצמצם אותו.",
      short: [
        "אובדן נתונים אפשרי אם אין גיבוי או הצפנת דיסק.",
        "גניבת סיסמת בנק אפשרית אם המחשב נפרץ.",
        "סנכרון עלול לפספס, לשכפל או לעכב תנועות.",
        "Penny אינה מבטחת ואינה מפצה על נזק.",
      ],
      sections: [
        {
          h: "סיכוני נתונים",
          html: "<ul><li>אובדן קובץ נתונים, גיבוי פגום או דיסק כושל.</li><li>גניבת קובץ הנתונים או קובץ המפתח אם הדיסק אינו מוצפן.</li><li>שחזור לא מלא מגיבוי ישן.</li></ul><p>הקלה: הצפנת דיסק מלאה, גיבוי מאומת, שמירת גיבוי מחוץ למחשב, ובדיקת שחזור.</p>",
        },
        {
          h: "סיכוני גישה",
          html: "<ul><li>גניבת סיסמאות בנק על ידי תוכנה זדונית במחשב.</li><li>חשיפה של גישה מרחוק אם פותחים אותה ללא הגנה.</li><li>שימוש בחשבון של אדם אחר, האסור לפי התנאים.</li></ul><p>הקלה: מנעול אפליקציה, סיסמה חזקה, אימות דו-שלבי, גישה מרחוק מוגבלת, ואי-שיתוף סיסמאות.</p>",
        },
        {
          h: "סיכוני בנק ותנאים",
          html: "<p>משיכת נתונים מאתר הבנק עלולה להיות מנוגדת לתנאיו ולגרום לחסימת החשבון. Penny אינה ספק בנקאות פתוחה. השתמשו רק בחשבונות שלכם, במחשב שלכם, ובהתאם לתנאי הבנק.</p>",
        },
        {
          h: "סיכוני חישוב",
          html: "<p>סנכרון עלול לפספס תנועות, לשכפל אותן או לאחר. חישובי מס, פנסיה, משכנתא ותקציב הם הערכות. נתוני שוק עלולים להתעכב. AI עלול להטעות. בדקו מול המקור לפני החלטה.</p>",
        },
        {
          h: "סיכוני התקנה וצד שלישי",
          html: "<p>קובץ ההתקנה אינו חתום בקוד; יש לאמת SHA-256. ספקי AI, טלגרם, GitHub ונתוני שוק עלולים להיות מושבתים. אין לנו SLA ואין פיצוי.</p>",
        },
        {
          h: "הקלה כללית",
          html: "<ul><li>הפעילו הצפנת דיסק מלאה.</li><li>השתמשו בסיסמה חזקה ובמנעול אפליקציה.</li><li>גבו וערכו בדיקת שחזור.</li><li>אמתו הורדות מול SHA-256.</li><li>הגבילו חיבורים למינימום הנדרש.</li><li>בדקו מספרים לפני החלטות.</li></ul>",
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אל תסתמכו על Penny לתשלומים דחופים או לדיווחים רגולטוריים. אם הנתונים קריטיים, שמרו גם מקור רשמי וגיבוי.</p>",
        },
      ],
      related: ["security", "disclaimer", "terms", "privacy"],
    },
    {
      title: "Risk disclosure",
      desc: "Risks of using Penny: data loss, credential theft, bank terms, sync errors, tax and pension errors, market-data delays, AI errors, unsigned installer and third-party outages.",
      h1: "Risk disclosure",
      lead: "Every financial tool has risks. This is an honest list of what can go wrong, and what you can do to reduce it.",
      short: [
        "Data loss is possible without a backup or disk encryption.",
        "Bank credential theft is possible if the computer is compromised.",
        "Sync may miss, duplicate or delay transactions.",
        "Penny does not insure or compensate for loss.",
      ],
      sections: [
        {
          h: "Data risks",
          html: "<ul><li>Loss of the data file, a corrupted backup or a failed disk.</li><li>Theft of the data or key file if the disk is not encrypted.</li><li>An incomplete restore from an old backup.</li></ul><p>Mitigation: full-disk encryption, verified backups, an off-device copy and a restore drill.</p>",
        },
        {
          h: "Access risks",
          html: "<ul><li>Bank credentials stolen by malware on the computer.</li><li>Remote access exposed without protection.</li><li>Using someone else's account, which the terms forbid.</li></ul><p>Mitigation: app lock, a strong password, two-factor authentication, limited remote access and no password sharing.</p>",
        },
        {
          h: "Bank and terms risks",
          html: "<p>Scraping data from a bank website may breach its terms and lead to an account lock. Penny is not an open-banking provider. Use only your own accounts, on your own computer, and follow your bank's terms.</p>",
        },
        {
          h: "Calculation risks",
          html: "<p>Sync may miss, duplicate or delay transactions. Tax, pension, mortgage and budget results are estimates. Market data may be delayed. AI may be wrong. Check the official source before deciding.</p>",
        },
        {
          h: "Installation and third-party risks",
          html: "<p>The installer is not code-signed; verify the SHA-256. AI providers, Telegram, GitHub and market-data providers can be unavailable. There is no SLA and no compensation.</p>",
        },
        {
          h: "General mitigation",
          html: "<ul><li>Enable full-disk encryption.</li><li>Use a strong password and the app lock.</li><li>Back up and run a restore drill.</li><li>Verify downloads against SHA-256.</li><li>Limit connections to the minimum you need.</li><li>Check figures before decisions.</li></ul>",
        },
        {
          h: "What this means for you",
          html: "<p>Do not rely on Penny for time-critical payments or regulatory filings. If the data is critical, keep an official source and a backup too.</p>",
        },
      ],
      related: ["security", "disclaimer", "terms", "privacy"],
    },
    {
      title: "Раскрытие рисков",
      desc: "Риски использования Penny: потеря данных, кража учётных данных, условия банка, ошибки синхронизации, ошибки налогов и пенсии, задержка рыночных данных, ошибки AI, неподписанный установщик и сбои третьих сторон.",
      h1: "Раскрытие рисков",
      lead: "У любого финансового инструмента есть риски. Это честный список того, что может пойти не так, и что можно сделать, чтобы их снизить.",
      short: [
        "Потеря данных возможна без резервной копии или шифрования диска.",
        "Кража банковских учётных данных возможна при заражении компьютера.",
        "Синхронизация может пропустить, продублировать или задержать транзакции.",
        "Penny не страхует и не компенсирует убытки.",
      ],
      sections: [
        {
          h: "Риски данных",
          html: "<ul><li>Потеря файла данных, повреждённая резервная копия или сбой диска.</li><li>Кража файла данных или ключа, если диск не зашифрован.</li><li>Неполное восстановление из старой копии.</li></ul><p>Снижение: полное шифрование диска, проверенные копии, копия вне устройства и проверка восстановления.</p>",
        },
        {
          h: "Риски доступа",
          html: "<ul><li>Кража банковских учётных данных вредоносным ПО на компьютере.</li><li>Открытый удалённый доступ без защиты.</li><li>Использование чужого счёта, что запрещено условиями.</li></ul><p>Снижение: блокировка приложения, надёжный пароль, двухфакторная аутентификация, ограниченный удалённый доступ и отказ от передачи паролей.</p>",
        },
        {
          h: "Риски банка и условий",
          html: "<p>Сбор данных с сайта банка может нарушать его условия и привести к блокировке счёта. Penny не является поставщиком open banking. Используйте только свои счета, на своём компьютере и по условиям банка.</p>",
        },
        {
          h: "Риски расчётов",
          html: "<p>Синхронизация может пропускать, дублировать или задерживать транзакции. Налоги, пенсия, ипотека и бюджет — оценки. Рыночные данные могут запаздывать. AI может ошибаться. Сверяйте с официальным источником перед решением.</p>",
        },
        {
          h: "Риски установки и третьих сторон",
          html: "<p>Установщик не подписан кодом; проверьте SHA-256. Поставщики AI, Telegram, GitHub и рыночных данных могут быть недоступны. SLA и компенсации нет.</p>",
        },
        {
          h: "Общее снижение рисков",
          html: "<ul><li>Включите полное шифрование диска.</li><li>Используйте надёжный пароль и блокировку приложения.</li><li>Делайте копии и проверяйте восстановление.</li><li>Проверяйте загрузки по SHA-256.</li><li>Ограничьте подключения необходимым минимумом.</li><li>Сверяйте цифры перед решениями.</li></ul>",
        },
        {
          h: "Что это значит для вас",
          html: "<p>Не полагайтесь на Penny для срочных платежей или регуляторной отчётности. Если данные критичны, храните официальный источник и резервную копию.</p>",
        },
      ],
      related: ["security", "disclaimer", "terms", "privacy"],
    },
  ),
];

export default PAGES;
