// Privacy rights, subprocessors, trust center and roadmap. Rendered by scripts/site/build-trust.mjs in he, en and ru.
const P = (slug, updated, version, he, en, ru) => ({ slug, updated, version, he, en, ru });

const PAGES = [
  P(
    "privacy-rights",
    "2026-12-16",
    "1.0",
    {
      title: "זכויות פרטיות ובחירות",
      desc: "איך לממש זכויות פרטיות ב-Penny: גישה, תיקון, מחיקה, ניוד, התנגדות, כיבוי ספירת שימוש, גבולות אימות ותלונות.",
      h1: "זכויות פרטיות ובחירות",
      lead: "רוב הנתונים שלכם נמצאים במכשיר, ולכן רוב הזכויות מומשות שם. לגבי ספירת השימוש יש בחירה ישירה. זו המפה.",
      short: [
        "ייצוא, מחיקה וגיבוי — באפליקציה, בלי לפנות אלינו.",
        "ספירת שימוש: כיבוי ואיפוס בהגדרות → פרטיות.",
        "אין מכירה, שיתוף, פרסום ממוקד או מידע רגיש.",
        "אם יש תלונה: רשות הגנת הפרטיות, רשות הגנת נתונים באיחוד או התובע הכללי של קליפורניה.",
      ],
      sections: [
        {
          h: "למי זה חל",
          html: "<p>ההסבר חל על מבקרי האתר, משתמשי האפליקציה, ומי ששולח ספירת שימוש. אם אין לכם קשר לפרויקט, אין לנו מידע עליכם.</p>",
        },
        {
          h: "מה אנחנו מחזיקים ומה נשאר אצלכם",
          html: "<span id=\"choices\"></span><p>אנחנו מחזיקים רק את ספירת השימוש הפסבדונימית: HMAC של מזהה התקנה, יום, גרסה, סוג התקנה ודגל פעימה ראשונה — עד 400 יום. כל השאר, כולל תנועות, סכומים, שמות וחשבונות, נשאר במכשיר ואינו נגיש לנו.</p>",
        },
        {
          h: "מטריצת זכויות",
          html: "<div class=\"table-scroll\"><table><caption>זכויות לפי דין</caption><thead><tr><th scope=\"col\">זכות</th><th scope=\"col\">GDPR/UK</th><th scope=\"col\">CCPA/CPRA</th><th scope=\"col\">ישראל</th></tr></thead><tbody><tr><th scope=\"row\">גישה</th><td>כן</td><td>כן</td><td>כן</td></tr><tr><th scope=\"row\">תיקון</th><td>כן</td><td>כן</td><td>כן</td></tr><tr><th scope=\"row\">מחיקה</th><td>כן</td><td>כן</td><td>כן</td></tr><tr><th scope=\"row\">ניוד</th><td>כן</td><td>כן</td><td>מוגבל</td></tr><tr><th scope=\"row\">התנגדות</th><td>כן</td><td>כן</td><td>כן</td></tr><tr><th scope=\"row\">ביטול הסכמה</th><td>כן</td><td>—</td><td>כן</td></tr></tbody></table></div><p>בפועל: ייצוא ומחיקה באפליקציה; כיבוי ואיפוס הספירה בהגדרות.</p>",
        },
        {
          h: "גבולות אימות ולוחות זמנים",
          html: "<p>המזהה פסבדונימי ואינו מקושר לחשבון, ולכן אין חיפוש לפי שם או דוא\"ל. אנחנו מגיבים תוך 30 יום (או 45 לפי CCPA) לאחר אימות סביר. אפשר להשתמש בסוכן מורשה.</p>",
        },
        {
          h: "אין מכירה, שיתוף או תמריץ",
          html: "<p>אין מכירה או שיתוף של מידע אישי, אין פרסום ממוקד, אין מידע רגיש בספירה ואין תמריץ כספי. אין צורך ב-\"Do Not Sell or Share\" באתר, אבל ההצהרה מופיעה כאן ובמדיניות.</p>",
        },
        {
          h: "תלונות",
          html: '<ul><li>ישראל: <a href="https://www.gov.il/he/departments/the_privacy_protection_authority">רשות הגנת הפרטיות</a>.</li><li>EU/UK: רשות הגנת הנתונים המקומית.</li><li>קליפורניה: <a href="https://oag.ca.gov/privacy">התובע הכללי</a>.</li></ul><p>נשמח לפתור קודם: <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>.</p>',
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אם אתם רוצים למחוק הכל: ייצאו גיבוי אם צריך, מחקו את קובץ הנתונים, וכבו את הספירה. אם רק רוצים להפסיק את הספירה: כבו ואפסו בהגדרות.</p>",
        },
      ],
      related: ["privacy", "cookies", "trust"],
    },
    {
      title: "Privacy rights and choices",
      desc: "How to exercise privacy rights in Penny: access, correction, deletion, portability, objection, turning off the usage count, verification limits and complaints.",
      h1: "Privacy rights and choices",
      lead: "Most of your data is on your device, so most rights are exercised there. For the usage count there is a direct switch. This is the map.",
      short: [
        "Export, delete and back up — in the app, without contacting us.",
        "Usage count: turn off and reset in Settings → Privacy.",
        "No sale, sharing, targeted ads or sensitive data.",
        "Complaints: the Privacy Protection Authority, an EU/UK data authority or the California AG.",
      ],
      sections: [
        {
          h: "Who this applies to",
          html: "<p>This applies to site visitors, app users, and anyone who sends a usage heartbeat. If you have no connection to the project, we hold no information about you.</p>",
        },
        {
          h: "What we hold and what stays with you",
          html: "<span id=\"choices\"></span><p>We hold only the pseudonymous usage count: an HMAC of the install ID, the day, version, install type and a first-run flag — for up to 400 days. Everything else, including transactions, amounts, names and accounts, stays on the device and is not accessible to us.</p>",
        },
        {
          h: "Rights matrix",
          html: "<div class=\"table-scroll\"><table><caption>Rights by law</caption><thead><tr><th scope=\"col\">Right</th><th scope=\"col\">GDPR/UK</th><th scope=\"col\">CCPA/CPRA</th><th scope=\"col\">Israel</th></tr></thead><tbody><tr><th scope=\"row\">Access</th><td>Yes</td><td>Yes</td><td>Yes</td></tr><tr><th scope=\"row\">Correction</th><td>Yes</td><td>Yes</td><td>Yes</td></tr><tr><th scope=\"row\">Deletion</th><td>Yes</td><td>Yes</td><td>Yes</td></tr><tr><th scope=\"row\">Portability</th><td>Yes</td><td>Yes</td><td>Limited</td></tr><tr><th scope=\"row\">Objection</th><td>Yes</td><td>Yes</td><td>Yes</td></tr><tr><th scope=\"row\">Withdraw consent</th><td>Yes</td><td>—</td><td>Yes</td></tr></tbody></table></div><p>In practice: export and delete in the app; turn off and reset the count in Settings.</p>",
        },
        {
          h: "Verification limits and timelines",
          html: "<p>The ID is pseudonymous and not linked to an account, so there is no lookup by name or email. We respond within 30 days (or 45 under CCPA) after reasonable verification. You may use an authorised agent.</p>",
        },
        {
          h: "No sale, sharing or incentive",
          html: "<p>No sale or sharing of personal information, no targeted ads, no sensitive data in the count and no financial incentive. There is nothing to opt out of on the site, but the statement is repeated here and in the policy.</p>",
        },
        {
          h: "Complaints",
          html: '<ul><li>Israel: <a href="https://www.gov.il/he/departments/the_privacy_protection_authority">Privacy Protection Authority</a>.</li><li>EU/UK: your local data protection authority.</li><li>California: the <a href="https://oag.ca.gov/privacy">Attorney General</a>.</li></ul><p>We would like to resolve it first: <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>.</p>',
        },
        {
          h: "What this means for you",
          html: "<p>To delete everything: export a backup if needed, delete the data file, and turn off the count. To stop only the count: turn it off and reset it in Settings.</p>",
        },
      ],
      related: ["privacy", "cookies", "trust"],
    },
    {
      title: "Права на конфиденциальность и выбор",
      desc: "Как реализовать права на конфиденциальность в Penny: доступ, исправление, удаление, переносимость, возражение, отключение счётчика, ограничения проверки и жалобы.",
      h1: "Права на конфиденциальность и выбор",
      lead: "Большая часть данных находится на вашем устройстве, поэтому большинство прав реализуется там. Для счётчика есть прямой переключатель. Это карта.",
      short: [
        "Экспорт, удаление и резервные копии — в приложении, без обращения к нам.",
        "Счётчик: отключить и сбросить в «Настройки → Конфиденциальность».",
        "Нет продажи, обмена, таргетированной рекламы и чувствительных данных.",
        "Жалобы: Управление защиты конфиденциальности, орган ЕС/UK или прокурор Калифорнии.",
      ],
      sections: [
        {
          h: "К кому относится",
          html: "<p>Это относится к посетителям сайта, пользователям приложения и тем, кто отправляет счётчик. Если вы не связаны с проектом, у нас нет сведений о вас.</p>",
        },
        {
          h: "Что у нас и что у вас",
          html: "<span id=\"choices\"></span><p>У нас только псевдонимный счётчик: HMAC идентификатора установки, день, версия, тип установки и флаг первой отправки — до 400 дней. Всё остальное, включая транзакции, суммы, имена и счета, остаётся на устройстве и нам недоступно.</p>",
        },
        {
          h: "Матрица прав",
          html: "<div class=\"table-scroll\"><table><caption>Права по закону</caption><thead><tr><th scope=\"col\">Право</th><th scope=\"col\">GDPR/UK</th><th scope=\"col\">CCPA/CPRA</th><th scope=\"col\">Израиль</th></tr></thead><tbody><tr><th scope=\"row\">Доступ</th><td>Да</td><td>Да</td><td>Да</td></tr><tr><th scope=\"row\">Исправление</th><td>Да</td><td>Да</td><td>Да</td></tr><tr><th scope=\"row\">Удаление</th><td>Да</td><td>Да</td><td>Да</td></tr><tr><th scope=\"row\">Переносимость</th><td>Да</td><td>Да</td><td>Ограничено</td></tr><tr><th scope=\"row\">Возражение</th><td>Да</td><td>Да</td><td>Да</td></tr><tr><th scope=\"row\">Отзыв согласия</th><td>Да</td><td>—</td><td>Да</td></tr></tbody></table></div><p>На практике: экспорт и удаление в приложении; отключение и сброс счётчика в настройках.</p>",
        },
        {
          h: "Ограничения проверки и сроки",
          html: "<p>Идентификатор псевдонимный и не связан с учётной записью, поэтому поиска по имени или email нет. Мы отвечаем в течение 30 дней (или 45 по CCPA) после разумной проверки. Можно использовать уполномоченного представителя.</p>",
        },
        {
          h: "Нет продажи, обмена и стимула",
          html: "<p>Нет продажи или обмена персональными данными, нет таргетированной рекламы, чувствительных данных в счётчике и финансового стимула. На сайте нечего отключать, но заявление повторено здесь и в политике.</p>",
        },
        {
          h: "Жалобы",
          html: '<ul><li>Израиль: <a href="https://www.gov.il/he/departments/the_privacy_protection_authority">Управление защиты конфиденциальности</a>.</li><li>ЕС/UK: местный орган защиты данных.</li><li>Калифорния: <a href="https://oag.ca.gov/privacy">прокурор штата</a>.</li></ul><p>Мы хотели бы решить вопрос сначала: <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>.</p>',
        },
        {
          h: "Что это значит для вас",
          html: "<p>Чтобы удалить всё: экспортируйте резервную копию при необходимости, удалите файл данных и отключите счётчик. Чтобы остановить только счётчик: отключите и сбросьте его в настройках.</p>",
        },
      ],
      related: ["privacy", "cookies", "trust"],
    },
  ),
  P(
    "subprocessors",
    "2026-12-16",
    "1.0",
    {
      title: "ספקי משנה ומעבירים",
      desc: "מי מעבד או מארח נתונים עבור Penny: GitHub, Cloudflare, ספקי AI, טלגרם, נתוני שוק, דמו, שותפים, מטרה, אזור והגנה.",
      h1: "ספקי משנה ומעבירים",
      lead: "Penny עצמה מקומית, אבל חלקים אופציונליים נשענים על צדדים שלישיים. זו הרשימה, עם המטרה והאזור הידוע.",
      short: [
        "רוב הנתונים לא עוברים אצל ספק.",
        "GitHub מארח את האתר וההורדות.",
        "Cloudflare מריץ את קולקטור הספירה.",
        "ספקי AI, טלגרם ונתוני שוק מופעלים רק על ידיכם.",
      ],
      sections: [
        {
          h: "מיפוי",
          html: "<div class=\"table-scroll\"><table><caption>ספקים</caption><thead><tr><th scope=\"col\">ספק</th><th scope=\"col\">מטרה</th><th scope=\"col\">נתונים</th><th scope=\"col\">אזור</th></tr></thead><tbody><tr><th scope=\"row\">GitHub</th><td>Pages, API, releases</td><td>IP, בקשות דפדפן</td><td>ארה\"ב / גלובלי</td></tr><tr><th scope=\"row\">Cloudflare</th><td>קולקטור ספירה, Tunnel/Access אופציונלי</td><td>HMAC מזהה, יום, גרסה</td><td>גלובלי</td></tr><tr><th scope=\"row\">ספק AI (Anthropic, OpenAI, Google, Bedrock)</th><td>שאלות אופציונליות</td><td>הטקסט שנשלח</td><td>לפי הספק</td></tr><tr><th scope=\"row\">Ollama מקומי</th><td>AI מקומי</td><td>נשאר במחשב</td><td>מקומי</td></tr><tr><th scope=\"row\">Telegram</th><td>בוט אופציונלי</td><td>הודעות הבוט</td><td>גלובלי</td></tr><tr><th scope=\"row\">Yahoo Finance, data.gov.il, הלמ\"ס</th><td>נתוני שוק</td><td>סימול/שם סדרה</td><td>גלובלי/ישראל</td></tr><tr><th scope=\"row\">ספק דמו</th><td>הדגמה ציבורית</td><td>נתוני דמו בלבד</td><td>לפי המארח</td></tr></tbody></table></div>",
        },
        {
          h: "העברות שיוזם המשתמש",
          html: "<p>כשאתם מפעילים חיבור, אתם מיוזמי ההעברה. הספק מקבל רק את מה שנדרש לאותה פעולה, בכפוף לתנאיו. אנחנו לא שולטים באזורי האחסון או במדיניות שלהם.</p>",
        },
        {
          h: "הודעה על שינוי",
          html: "<p>שינוי מהותי ברשימה יפורסם בעמוד הזה 30 יום לפני כניסה לתוקף, עם תאריך עדכון חדש.</p>",
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אם אינכם רוצים שנתונים יעברו לספק, אל תפעילו את החיבור. AI מקומי (Ollama) נשאר במחשב; ספק ענן מקבל את הטקסט שנשלח.</p>",
        },
      ],
      related: ["privacy", "security", "trust"],
    },
    {
      title: "Subprocessors and transfers",
      desc: "Who processes or hosts data for Penny: GitHub, Cloudflare, AI providers, Telegram, market data, the demo, partners — purpose, data, region and safeguard.",
      h1: "Subprocessors and transfers",
      lead: "Penny is local, but optional parts rely on third parties. This is the list, with the purpose and the known region.",
      short: [
        "Most data never reaches a provider.",
        "GitHub hosts the site and downloads.",
        "Cloudflare runs the usage collector.",
        "AI providers, Telegram and market data run only when you enable them.",
      ],
      sections: [
        {
          h: "Map",
          html: "<div class=\"table-scroll\"><table><caption>Providers</caption><thead><tr><th scope=\"col\">Provider</th><th scope=\"col\">Purpose</th><th scope=\"col\">Data</th><th scope=\"col\">Region</th></tr></thead><tbody><tr><th scope=\"row\">GitHub</th><td>Pages, API, releases</td><td>IP, browser requests</td><td>US / global</td></tr><tr><th scope=\"row\">Cloudflare</th><td>Usage collector, optional Tunnel/Access</td><td>HMAC ID, day, version</td><td>Global</td></tr><tr><th scope=\"row\">AI provider (Anthropic, OpenAI, Google, Bedrock)</th><td>Optional questions</td><td>The text you send</td><td>Per provider</td></tr><tr><th scope=\"row\">Local Ollama</th><td>Local AI</td><td>Stays on the device</td><td>Local</td></tr><tr><th scope=\"row\">Telegram</th><td>Optional bot</td><td>Bot messages</td><td>Global</td></tr><tr><th scope=\"row\">Yahoo Finance, data.gov.il, CBS</th><td>Market data</td><td>Symbol/series name</td><td>Global/Israel</td></tr><tr><th scope=\"row\">Demo host</th><td>Public demo</td><td>Demo data only</td><td>Per host</td></tr></tbody></table></div>",
        },
        {
          h: "User-initiated transfers",
          html: "<p>When you enable a connection, you initiate the transfer. The provider receives only what that action needs, under its terms. We do not control their storage regions or policies.</p>",
        },
        {
          h: "Change notice",
          html: "<p>A material change to this list will be posted on this page 30 days before it takes effect, with a new update date.</p>",
        },
        {
          h: "What this means for you",
          html: "<p>If you do not want data to reach a provider, do not enable the connection. Local Ollama stays on the device; a cloud provider receives the text you send.</p>",
        },
      ],
      related: ["privacy", "security", "trust"],
    },
    {
      title: "Субпроцессоры и передачи",
      desc: "Кто обрабатывает или размещает данные для Penny: GitHub, Cloudflare, поставщики AI, Telegram, рыночные данные, демо, партнёры — цель, данные, регион и защита.",
      h1: "Субпроцессоры и передачи",
      lead: "Penny локальна, но необязательные части опираются на третьи стороны. Это список с целью и известным регионом.",
      short: [
        "Большая часть данных не доходит до поставщика.",
        "GitHub размещает сайт и загрузки.",
        "Cloudflare запускает сборщик счётчика.",
        "Поставщики AI, Telegram и рыночные данные работают только при включении.",
      ],
      sections: [
        {
          h: "Карта",
          html: "<div class=\"table-scroll\"><table><caption>Поставщики</caption><thead><tr><th scope=\"col\">Поставщик</th><th scope=\"col\">Цель</th><th scope=\"col\">Данные</th><th scope=\"col\">Регион</th></tr></thead><tbody><tr><th scope=\"row\">GitHub</th><td>Pages, API, releases</td><td>IP, запросы браузера</td><td>США / глобально</td></tr><tr><th scope=\"row\">Cloudflare</th><td>Сборщик счётчика, опционально Tunnel/Access</td><td>HMAC ID, день, версия</td><td>Глобально</td></tr><tr><th scope=\"row\">Поставщик AI (Anthropic, OpenAI, Google, Bedrock)</th><td>Необязательные вопросы</td><td>Отправленный текст</td><td>По поставщику</td></tr><tr><th scope=\"row\">Локальный Ollama</th><td>Локальный AI</td><td>Остаётся на устройстве</td><td>Локально</td></tr><tr><th scope=\"row\">Telegram</th><td>Необязательный бот</td><td>Сообщения бота</td><td>Глобально</td></tr><tr><th scope=\"row\">Yahoo Finance, data.gov.il, CBS</th><td>Рыночные данные</td><td>Символ/имя серии</td><td>Глобально/Израиль</td></tr><tr><th scope=\"row\">Хост демо</th><td>Публичное демо</td><td>Только демо-данные</td><td>По хосту</td></tr></tbody></table></div>",
        },
        {
          h: "Передачи по инициативе пользователя",
          html: "<p>Когда вы включаете подключение, передачу инициируете вы. Поставщик получает только необходимое для действия, на своих условиях. Мы не контролируем их регионы хранения и политики.</p>",
        },
        {
          h: "Уведомление об изменении",
          html: "<p>Существенное изменение списка будет опубликовано здесь за 30 дней до вступления в силу, с новой датой обновления.</p>",
        },
        {
          h: "Что это значит для вас",
          html: "<p>Если не хотите передавать данные поставщику, не включайте подключение. Локальный Ollama остаётся на устройстве; облачный поставщик получает отправленный текст.</p>",
        },
      ],
      related: ["privacy", "security", "trust"],
    },
  ),
  P(
    "trust",
    "2026-12-16",
    "1.0",
    {
      title: "מרכז האמון",
      desc: "מרכז האמון של Penny: מה אנחנו מבטיחים, איך אפשר לאמת, כל המדיניות, מצב האתר ומה אנחנו לא טוענים.",
      h1: "מרכז האמון",
      lead: "כל מה שקשור לפרטיות, אבטחה, משפט ונגישות במקום אחד, עם קישור לראיה. אם טענה אינה ניתנת לאימות, היא לא כאן.",
      short: [
        "בלי אנליטיקה, בלי פרסומות, בלי מכירת מידע.",
        "קוד פתוח, נתונים מקומיים, ספירה פסבדונימית שאפשר לכבות.",
        "כל טענה מקושרת לראיה או למדיניות.",
        "אין רישיון פיננסי, אין ביקורת משפטית ואין תעודה.",
      ],
      sections: [
        {
          h: "התחייבויות",
          html: "<ul><li>האתר לא משתמש באנליטיקה, פרסומות או מכירת מידע.</li><li>האפליקציה מקומית; הנתונים נשמרים אצלכם.</li><li>הספירה פסבדונימית, אופציונלית ומתועדת.</li><li>הקוד פתוח תחת MIT, עם היסטוריית גרסאות וחתימות.</li></ul>",
        },
        {
          h: "טענה, ראיה, בדיקה",
          html: "<div class=\"table-scroll\"><table><caption>ראיות</caption><thead><tr><th scope=\"col\">טענה</th><th scope=\"col\">ראיה</th><th scope=\"col\">נבדק</th></tr></thead><tbody><tr><th scope=\"row\">בלי אנליטיקה</th><td>אין סקריפטים חיצוניים; בדיקת רשת</td><td>2026-12-16</td></tr><tr><th scope=\"row\">קוד פתוח</th><td><a href=\"https://github.com/Sergey-Bar/Penny\">GitHub</a></td><td>2026-12-16</td></tr><tr><th scope=\"row\">הורדות חתומות</th><td>SHA256SUMS, SLSA, SBOM</td><td>2026-12-16</td></tr><tr><th scope=\"row\">ספירה בת 5 שדות</th><td>CHANGELOG + קוד</td><td>2026-12-16</td></tr></tbody></table></div>",
        },
        {
          h: "כל המדיניות",
          html: "<ul><li><a href=\"privacy.html\">פרטיות</a> · <a href=\"cookies.html\">עוגיות</a> · <a href=\"terms.html\">תנאים</a> · <a href=\"disclaimer.html\">מעמד משפטי</a></li><li><a href=\"risk.html\">סיכונים</a> · <a href=\"security.html\">אבטחה</a> · <a href=\"accessibility.html\">נגישות</a></li><li><a href=\"privacy-rights.html\">זכויות פרטיות</a> · <a href=\"subprocessors.html\">ספקי משנה</a> · <a href=\"licenses.html\">רישיונות</a></li></ul>",
        },
        {
          h: "אימות ואירוח",
          html: "<p>האתר ב-GitHub Pages ללא כותרות אבטחה מתקדמות; זו מגבלה מוצהרת. הורדות ניתנות לאימות ב-<a href=\"verify.html\">עמוד האימות</a>. <code>security.txt</code> מפרסם את ערוץ הדיווח.</p>",
        },
        {
          h: "מה אנחנו לא טוענים",
          html: "<ul><li>אין רישיון פיננסי ואין פיקוח רגולטורי.</li><li>אין ביקורת משפטית חיצונית.</li><li>אין תעודת אבטחה או פרטיות.</li><li>אין הבטחת זמינות, דיוק או פיצוי.</li></ul>",
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אם טענה חסרה ראיה, אל תסתמכו עליה. אפשר לפתוח תקלה או לשאול ב-GitHub, ונוסיף את הראיה או נתקן את הניסוח.</p>",
        },
      ],
      related: ["privacy", "security", "disclaimer", "risk"],
    },
    {
      title: "Trust center",
      desc: "Penny's trust center: commitments, how to verify them, every policy, site status and what we do not claim.",
      h1: "Trust center",
      lead: "Everything about privacy, security, legal and accessibility in one place, each claim linked to evidence. If a claim cannot be verified, it is not here.",
      short: [
        "No analytics, no ads, no sale of information.",
        "Open source, local data, a pseudonymous count you can turn off.",
        "Every claim links to evidence or a policy.",
        "No financial licence, no legal audit, no certification.",
      ],
      sections: [
        {
          h: "Commitments",
          html: "<ul><li>The site uses no analytics, ads or sale of information.</li><li>The app is local; data is stored with you.</li><li>The count is pseudonymous, optional and documented.</li><li>The code is MIT open source, with release history and signatures.</li></ul>",
        },
        {
          h: "Claim, evidence, checked",
          html: "<div class=\"table-scroll\"><table><caption>Evidence</caption><thead><tr><th scope=\"col\">Claim</th><th scope=\"col\">Evidence</th><th scope=\"col\">Checked</th></tr></thead><tbody><tr><th scope=\"row\">No analytics</th><td>No third-party scripts; network check</td><td>2026-12-16</td></tr><tr><th scope=\"row\">Open source</th><td><a href=\"https://github.com/Sergey-Bar/Penny\">GitHub</a></td><td>2026-12-16</td></tr><tr><th scope=\"row\">Signed downloads</th><td>SHA256SUMS, SLSA, SBOM</td><td>2026-12-16</td></tr><tr><th scope=\"row\">Five-field count</th><td>CHANGELOG + code</td><td>2026-12-16</td></tr></tbody></table></div>",
        },
        {
          h: "All policies",
          html: "<ul><li><a href=\"privacy.html\">Privacy</a> · <a href=\"cookies.html\">Cookies</a> · <a href=\"terms.html\">Terms</a> · <a href=\"disclaimer.html\">Legal status</a></li><li><a href=\"risk.html\">Risk</a> · <a href=\"security.html\">Security</a> · <a href=\"accessibility.html\">Accessibility</a></li><li><a href=\"privacy-rights.html\">Privacy rights</a> · <a href=\"subprocessors.html\">Subprocessors</a> · <a href=\"licenses.html\">Licenses</a></li></ul>",
        },
        {
          h: "Verification and hosting",
          html: "<p>The site is on GitHub Pages without advanced security headers; this is a disclosed limitation. Downloads can be verified on the <a href=\"verify.html\">verify page</a>. <code>security.txt</code> publishes the reporting channel.</p>",
        },
        {
          h: "What we do not claim",
          html: "<ul><li>No financial licence and no regulatory supervision.</li><li>No external legal review.</li><li>No security or privacy certification.</li><li>No guarantee of availability, accuracy or compensation.</li></ul>",
        },
        {
          h: "What this means for you",
          html: "<p>If a claim has no evidence, do not rely on it. Open an issue or ask on GitHub, and we will add the evidence or fix the wording.</p>",
        },
      ],
      related: ["privacy", "security", "disclaimer", "risk"],
    },
    {
      title: "Центр доверия",
      desc: "Центр доверия Penny: обязательства, как их проверить, все политики, статус сайта и то, чего мы не заявляем.",
      h1: "Центр доверия",
      lead: "Всё о конфиденциальности, безопасности, праве и доступности в одном месте, каждая претензия со ссылкой на доказательство. Если утверждение нельзя проверить, его здесь нет.",
      short: [
        "Без аналитики, рекламы и продажи сведений.",
        "Открытый код, локальные данные, псевдонимный счётчик, который можно отключить.",
        "Каждое утверждение ведёт к доказательству или политике.",
        "Нет финансовой лицензии, юридического аудита и сертификации.",
      ],
      sections: [
        {
          h: "Обязательства",
          html: "<ul><li>Сайт не использует аналитику, рекламу и продажу сведений.</li><li>Приложение локальное; данные хранятся у вас.</li><li>Счётчик псевдонимный, необязательный и документированный.</li><li>Код открыт под MIT, с историей версий и подписями.</li></ul>",
        },
        {
          h: "Утверждение, доказательство, проверка",
          html: "<div class=\"table-scroll\"><table><caption>Доказательства</caption><thead><tr><th scope=\"col\">Утверждение</th><th scope=\"col\">Доказательство</th><th scope=\"col\">Проверено</th></tr></thead><tbody><tr><th scope=\"row\">Без аналитики</th><td>Нет сторонних скриптов; проверка сети</td><td>2026-12-16</td></tr><tr><th scope=\"row\">Открытый код</th><td><a href=\"https://github.com/Sergey-Bar/Penny\">GitHub</a></td><td>2026-12-16</td></tr><tr><th scope=\"row\">Подписанные загрузки</th><td>SHA256SUMS, SLSA, SBOM</td><td>2026-12-16</td></tr><tr><th scope=\"row\">Счётчик из пяти полей</th><td>CHANGELOG + код</td><td>2026-12-16</td></tr></tbody></table></div>",
        },
        {
          h: "Все политики",
          html: "<ul><li><a href=\"privacy.html\">Конфиденциальность</a> · <a href=\"cookies.html\">Cookie</a> · <a href=\"terms.html\">Условия</a> · <a href=\"disclaimer.html\">Правовой статус</a></li><li><a href=\"risk.html\">Риски</a> · <a href=\"security.html\">Безопасность</a> · <a href=\"accessibility.html\">Доступность</a></li><li><a href=\"privacy-rights.html\">Права</a> · <a href=\"subprocessors.html\">Субпроцессоры</a> · <a href=\"licenses.html\">Лицензии</a></li></ul>",
        },
        {
          h: "Проверка и хостинг",
          html: "<p>Сайт на GitHub Pages без расширенных заголовков безопасности; это раскрытое ограничение. Загрузки можно проверить на <a href=\"verify.html\">странице проверки</a>. <code>security.txt</code> публикует канал сообщений.</p>",
        },
        {
          h: "Чего мы не заявляем",
          html: "<ul><li>Нет финансовой лицензии и регуляторного надзора.</li><li>Нет внешнего юридического аудита.</li><li>Нет сертификации безопасности или конфиденциальности.</li><li>Нет гарантии доступности, точности или компенсации.</li></ul>",
        },
        {
          h: "Что это значит для вас",
          html: "<p>Если у утверждения нет доказательства, не полагайтесь на него. Откройте issue или спросите на GitHub, и мы добавим доказательство или исправим формулировку.</p>",
        },
      ],
      related: ["privacy", "security", "disclaimer", "risk"],
    },
  ),
];

export default PAGES;
