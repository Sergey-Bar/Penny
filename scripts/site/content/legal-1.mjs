// Tier-1 legal pages: privacy, cookies, terms. Rendered by scripts/site/build-trust.mjs in he, en and ru.
// Facts come from the source, SECURITY.md and CHANGELOG.md. Wording is deliberately conservative and is not legal advice.
const P = (slug, updated, version, he, en, ru) => ({ slug, updated, version, he, en, ru });

const PAGES = [
  P(
    "privacy",
    "2026-12-16",
    "2.0",
    {
      title: "מדיניות פרטיות",
      desc: "מדיניות הפרטיות של Penny: מה נשמר במחשב, מה האתר אוסף (כלום), מהי ספירת השימוש הפסבדונימית, אילו חיבורים יוצאים רק אם מפעילים אותם, ואיך למחוק או לייצא.",
      h1: "מדיניות פרטיות",
      lead: "Penny היא תוכנה שאתם מריצים על המחשב שלכם. הנתונים הפיננסיים נשארים אצלכם, אין חשבון אצלנו, ויש ספירת שימוש פסבדונימית אחת שאפשר לכבות.",
      short: [
        "הנתונים הפיננסיים נשמרים במחשב שלכם. אין לנו גישה אליהם.",
        "אין חשבון משתמש אצלנו ואין שרת שאוסף את הנתונים.",
        "האתר לא משתמש בעוגיות, בניתוח תנועה או בפרסומות.",
        "ספירת שימוש: פעימה יומית אחת עם חמישה שדות, בלי IP, שמות או סכומים. אפשר לכבות ולאפס.",
      ],
      sections: [
        {
          h: "טווח ואחריות",
          html: "<p>המדיניות מכסה שלושה הקשרים נפרדים: <b>האתר</b> (העמודים האלה), <b>האפליקציה</b> שאתם מתקינים, ו<b>ספירת השימוש</b> האופציונלית. בכל הקשר, מי ששולט בנתונים הוא אחר:</p><ul><li><b>האתר:</b> מתארח ב-GitHub Pages. הפרויקט לא מקבל נתונים על המבקרים. GitHub עשוי לתעד כתובות IP כחלק מהאירוח.</li><li><b>האפליקציה:</b> אתם שולטים בנתונים. הם נשמרים במחשב שלכם, מוצפנים, ואינם נשלחים לפרויקט.</li><li><b>ספירת השימוש:</b> הפרויקט מקבל מזהה התקנה פסבדונימי. אין IP, חשבון, שמות, סכומים או תוכן.</li></ul><p>המדיניות אינה ייעוץ משפטי. היא מתארת את ההתנהגות של הקוד והאתר.</p>",
        },
        {
          h: "האתר הזה",
          html: '<p>אין עוגיות, אין כלי ניתוח תנועה, אין פיקסלים ואין פרסומות. אנחנו לא מוכרים ולא משתפים מידע אישי מהאתר.</p><ul><li>הגופן מתארח באתר עצמו, בלי Google Fonts או שירות גופן חיצוני.</li><li>מספר הכוכבים והגרסה נטענים מ-GitHub API, ולכן GitHub רואה את כתובת ה-IP שלכם. אין לנו גישה ליומני GitHub.</li><li>האתר והקבצים להורדה מתארחים ב-GitHub, וחלה עליהם <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">מדיניות הפרטיות של GitHub</a>.</li><li>העדפות תצוגה נשמרות מקומית בדפדפן (למשל ערכת נושא ושפה). ראו <a href="cookies.html">מדיניות העוגיות</a> לרשימה מלאה.</li></ul>',
        },
        {
          h: "האפליקציה",
          html: '<p>כל הנתונים נשמרים במחשב שלכם, בקובץ מוצפן. סיסמאות לבנקים מוצפנות בנפרד. אין לנו גישה, אין גיבוי אצלנו ואין שחזור אצלנו.</p><ul><li>האפליקציה פונה החוצה רק כשאתם מפעילים חיבור: בנק, ספק AI, טלגרם, בדיקת עדכון או נתוני שוק.</li><li>גיבוי אוטומטי נכתב לתיקייה שבחרתם, מוצפן בסיסמה שלכם.</li><li>קובץ אבחון נוצר רק בלחיצה שלכם, ואינו נשלח אלא אם תבחרו לשלוח אותו.</li><li>אפשר לייצא ולמחוק את הנתונים מתוך האפליקציה. מחיקת קובץ הנתונים היא מחיקה מלאה.</li></ul>',
        },
        {
          h: "חיבורים יוצאים אופציונליים",
          html: "<p>כל חיבור יוצא מופעל על ידכם וניתן לכיבוי. הטבלה מפרטת מה יוצא ולמי:</p><div class=\"table-scroll\"><table><caption>חיבורים יוצאים</caption><thead><tr><th scope=\"col\">חיבור</th><th scope=\"col\">מה יוצא</th><th scope=\"col\">למי</th><th scope=\"col\">מתי</th></tr></thead><tbody><tr><th scope=\"row\">סנכרון בנק</th><td>פרטי התחברות מאוחסנים, בקשות לחשבון שלכם</td><td>הבנק או חברת האשראי</td><td>בסנכרון שאתם מפעילים</td></tr><tr><th scope=\"row\">AI בענן</th><td>הטקסט או השאלה שנבחרו</td><td>הספק שבחרתם</td><td>בשליחת שאלה</td></tr><tr><th scope=\"row\">Ollama מקומי</th><td>נשאר במחשב</td><td>—</td><td>—</td></tr><tr><th scope=\"row\">טלגרם</th><td>הודעות הבוט והתשובות</td><td>Telegram</td><td>בשימוש בבוט</td></tr><tr><th scope=\"row\">בדיקת עדכון</th><td>גרסה נוכחית</td><td>GitHub</td><td>בדיקה תקופתית; אפשר לכבות</td></tr><tr><th scope=\"row\">נתוני שוק</th><td>סימול או שם סדרה</td><td>Yahoo Finance, data.gov.il, הלמ\"ס</td><td>כשמבקשים נתון</td></tr></tbody></table></div><p>ספקים חיצוניים כפופים לתנאים ולמדיניות שלהם. פרטים ב<a href=\"subprocessors.html\">ספקי משנה</a>.</p>",
        },
        {
          h: "ספירת שימוש פסבדונימית",
          html: "<p>כדי לדעת כמה משקי בית פעילים בלי מסד נתונים של משתמשים, נשלחת פעימה יומית אחת לכל התקנה. השדות המדויקים:</p><ul><li><code>schema</code> — גרסת המבנה.</li><li><code>installId</code> — מזהה אקראי (128 סיביות) שנוצר מקומית.</li><li><code>version</code> — גרסת האפליקציה.</li><li><code>install</code> — סוג ההתקנה.</li><li><code>firstRun</code> — האם זו הפעימה הראשונה.</li></ul><p>אין IP, מערכת הפעלה, שפה, אזור זמן, משק בית, חשבונות, תנועות, סכומים, שמות או טקסט חופשי. השרת שומר HMAC של המזהה, מוחק רשומות אחרי 400 יום, ומציג רק מספרים מעוגלים (עד 5 ומעלה; מתחת ל-10 מוצג ריק).</p><p>אפשר לכבות בהגדרות → פרטיות, ולאפס את המזהה. כיבוי עוצר את השליחה; אין אחסון של בקשות כבויות.</p>",
        },
        {
          h: "זכויות ובחירות",
          html: '<p>רוב הנתונים נמצאים במכשיר שלכם, ולכן רוב הזכויות מומשות באפליקציה: ייצוא, מחיקה, גיבוי ושחזור. לגבי ספירת השימוש אפשר להתנגד, לכבות ולאפס. פירוט מלא ב<a href="privacy-rights.html">זכויות פרטיות</a>.</p><ul><li>GDPR/UK GDPR: גישה, תיקון, מחיקה, הגבלה, ניוד, התנגדות, ביטול הסכמה ותלונה.</li><li>CCPA/CPRA: אין מכירה או שיתוף, אין פרסום ממוקד ואין תמריץ כספי. אין מידע רגיש בספירה.</li><li>ישראל: חוק הגנת הפרטיות, לרבות תיקון 13. אפשר לפנות ל<a href="https://www.gov.il/he/departments/the_privacy_protection_authority">רשות הגנת הפרטיות</a>.</li></ul>',
        },
        {
          h: "שימור, העברות ואבטחה",
          html: "<ul><li>האתר אינו שומר מידע אישי אצלנו. יומני GitHub נשמרים לפי מדיניות GitHub.</li><li>ספירת השימוש נשמרת עד 400 יום, ואז נמחקת אוטומטית.</li><li>העברות לספקים חיצוניים הן באחריותכם ובתנאיהם. אין לנו שליטה על האזורים שלהם.</li><li>האפליקציה משתמשת בהצפנה בזמן מנוחה; TLS משמש בתעבורה.</li></ul>",
        },
        {
          h: "ילדים, שינויים ויצירת קשר",
          html: '<p>Penny אינה מיועדת לילדים מתחת לגיל 16, ואין איסוף מידע מילדים. שינויים מהותיים יפורסמו בעמוד הזה עם תאריך עדכון חדש. לפני שימוש חוזר, בדקו את התאריך.</p><p>שאלות פרטיות: <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>. דיווח אבטחה: <a href="security.html">מדיניות האבטחה</a>.</p>',
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אם אתם רוצים שהנתונים יישארו רק אצלכם: אל תפעילו חיבורים יוצאים, השתמשו ב-Ollama מקומי אם צריך AI, וכבו את ספירת השימוש. אם אתם משתמשים בסנכרון בנק, הבנק רואה את הבקשה; זו בחירה שלכם ובאחריותכם.</p>",
        },
      ],
      related: ["cookies", "privacy-rights", "security", "subprocessors"],
    },
    {
      title: "Privacy policy",
      desc: "Penny's privacy policy: what stays on your computer, what this site collects (nothing), the pseudonymous usage count, optional outbound connections, and how to export or delete.",
      h1: "Privacy policy",
      lead: "Penny is software you run on your own computer. Your financial data stays with you, there is no account with us, and there is one pseudonymous usage count you can turn off.",
      short: [
        "Your financial data is stored on your computer. We have no access to it.",
        "There is no account with us and no server that collects your data.",
        "This site uses no cookies, no analytics and no ads.",
        "Usage count: one daily heartbeat with five fields, no IP, names or amounts. You can turn it off and reset it.",
      ],
      sections: [
        {
          h: "Scope and roles",
          html: "<p>This policy covers three separate contexts: <b>the website</b> (these pages), <b>the app</b> you install, and <b>the usage count</b>. In each one, a different party controls the data:</p><ul><li><b>The website:</b> hosted on GitHub Pages. The project receives nothing about visitors. GitHub may log IP addresses as part of hosting.</li><li><b>The app:</b> you control the data. It is stored on your computer, encrypted, and is not sent to the project.</li><li><b>The usage count:</b> the project receives a pseudonymous install ID. No IP, account, names, amounts or content.</li></ul><p>This policy is not legal advice. It describes how the code and the site behave.</p>",
        },
        {
          h: "This website",
          html: '<p>No cookies, no analytics, no pixels and no ads. We do not sell or share personal information from this site.</p><ul><li>The font is hosted on the site itself, with no Google Fonts or other font service.</li><li>The star count and version are loaded from the GitHub API, so GitHub sees your IP address. We have no access to GitHub logs.</li><li>The site and downloads are hosted on GitHub and subject to the <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">GitHub privacy statement</a>.</li><li>Display preferences are stored locally in your browser (theme, language). See the <a href="cookies.html">cookie policy</a> for the full list.</li></ul>',
        },
        {
          h: "The app",
          html: '<p>All data is stored on your computer in one encrypted file. Bank credentials are encrypted separately. We have no access, no backup on our side and no recovery on our side.</p><ul><li>The app only makes outbound requests when you enable a connection: a bank, an AI provider, Telegram, an update check or market data.</li><li>Automatic backups are written to a folder you choose, encrypted with your password.</li><li>A diagnostic file is created only when you click it, and is sent only if you choose to send it.</li><li>You can export and delete data from inside the app. Deleting the data file is a full deletion.</li></ul>',
        },
        {
          h: "Optional outbound connections",
          html: "<p>Every outbound connection is enabled by you and can be switched off. The table lists what leaves and to whom:</p><div class=\"table-scroll\"><table><caption>Outbound connections</caption><thead><tr><th scope=\"col\">Connection</th><th scope=\"col\">What leaves</th><th scope=\"col\">To whom</th><th scope=\"col\">When</th></tr></thead><tbody><tr><th scope=\"row\">Bank sync</th><td>Stored credentials, requests to your account</td><td>Your bank or card issuer</td><td>When you run a sync</td></tr><tr><th scope=\"row\">Cloud AI</th><td>The selected text or question</td><td>The provider you chose</td><td>When you send a question</td></tr><tr><th scope=\"row\">Local Ollama</th><td>Stays on your computer</td><td>—</td><td>—</td></tr><tr><th scope=\"row\">Telegram</th><td>Bot messages and replies</td><td>Telegram</td><td>When you use the bot</td></tr><tr><th scope=\"row\">Update check</th><td>Current version</td><td>GitHub</td><td>Periodically; can be disabled</td></tr><tr><th scope=\"row\">Market data</th><td>A symbol or series name</td><td>Yahoo Finance, data.gov.il, CBS</td><td>When you request a figure</td></tr></tbody></table></div><p>Third-party providers are governed by their own terms and policies. See <a href=\"subprocessors.html\">subprocessors</a>.</p>",
        },
        {
          h: "Pseudonymous usage count",
          html: "<p>To know how many households are active without a user database, one heartbeat per install is sent per day. The exact fields:</p><ul><li><code>schema</code> — payload version.</li><li><code>installId</code> — a random 128-bit ID generated locally.</li><li><code>version</code> — the app version.</li><li><code>install</code> — the install type.</li><li><code>firstRun</code> — whether this is the first heartbeat.</li></ul><p>No IP, OS, locale, timezone, workspace, profile, household, accounts, transactions, amounts, names or free text. The collector stores an HMAC of the ID, deletes rows after 400 days, and exposes only rounded numbers (floor to 5; below 10 is blank).</p><p>Turn it off in Settings → Privacy, and reset the ID there. Turning it off stops the sends; no record of disabled requests is kept.</p>",
        },
        {
          h: "Rights and choices",
          html: '<p>Most data is on your device, so most rights are exercised in the app: export, delete, back up and restore. For the usage count you can object, turn it off and reset it. Full detail in <a href="privacy-rights.html">privacy rights</a>.</p><ul><li>GDPR/UK GDPR: access, rectification, erasure, restriction, portability, objection, withdraw consent and complain.</li><li>CCPA/CPRA: no sale or sharing, no targeted advertising, no financial incentive. The count has no sensitive data.</li><li>Israel: the Privacy Protection Law, including Amendment 13. You can contact the <a href="https://www.gov.il/he/departments/the_privacy_protection_authority">Privacy Protection Authority</a>.</li></ul>',
        },
        {
          h: "Retention, transfers and security",
          html: "<ul><li>The site keeps no personal information with us. GitHub logs follow GitHub's policy.</li><li>The usage count is retained for up to 400 days, then deleted automatically.</li><li>Transfers to third-party providers are your responsibility and follow their terms. We do not control their regions.</li><li>The app uses encryption at rest; TLS is used in transit.</li></ul>",
        },
        {
          h: "Children, changes and contact",
          html: '<p>Penny is not intended for children under 16, and we do not collect information from children. Material changes will be posted on this page with a new update date. Check the date before relying on it.</p><p>Privacy questions: <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>. Security reports: <a href="security.html">security policy</a>.</p>',
        },
        {
          h: "What this means for you",
          html: "<p>If you want the data to stay only with you: do not enable outbound connections, use local Ollama if you need AI, and turn off the usage count. If you use bank sync, your bank sees the request; that is your choice and your responsibility.</p>",
        },
      ],
      related: ["cookies", "privacy-rights", "security", "subprocessors"],
    },
    {
      title: "Политика конфиденциальности",
      desc: "Политика конфиденциальности Penny: что остаётся на вашем компьютере, что сайт собирает (ничего), псевдонимный счётчик использования, необязательные подключения и как экспортировать или удалить данные.",
      h1: "Политика конфиденциальности",
      lead: "Penny — это программа, которую вы запускаете на своём компьютере. Финансовые данные остаются у вас, у нас нет учётной записи, а псевдонимный счётчик использования можно отключить.",
      short: [
        "Финансовые данные хранятся на вашем компьютере. У нас нет к ним доступа.",
        "У нас нет учётной записи и нет сервера, который собирает ваши данные.",
        "Сайт не использует cookie, аналитику и рекламу.",
        "Счётчик использования: одна ежедневная отправка с пятью полями, без IP, имён и сумм. Его можно отключить и сбросить.",
      ],
      sections: [
        {
          h: "Область и роли",
          html: "<p>Политика охватывает три отдельных контекста: <b>сайт</b> (эти страницы), <b>приложение</b>, которое вы устанавливаете, и <b>счётчик использования</b>. В каждом из них данные контролирует разная сторона:</p><ul><li><b>Сайт:</b> размещён на GitHub Pages. Проект не получает сведений о посетителях. GitHub может записывать IP-адреса в рамках хостинга.</li><li><b>Приложение:</b> данные контролируете вы. Они хранятся на вашем компьютере в зашифрованном виде и не отправляются в проект.</li><li><b>Счётчик использования:</b> проект получает псевдонимный идентификатор установки. Без IP, учётной записи, имён, сумм и содержимого.</li></ul><p>Политика не является юридической консультацией. Она описывает поведение кода и сайта.</p>",
        },
        {
          h: "Этот сайт",
          html: '<p>Нет cookie, аналитики, пикселей и рекламы. Мы не продаём и не передаём персональные данные с этого сайта.</p><ul><li>Шрифт размещён на самом сайте, без Google Fonts и сторонних шрифтовых сервисов.</li><li>Число звёзд и версия загружаются из GitHub API, поэтому GitHub видит ваш IP-адрес. У нас нет доступа к журналам GitHub.</li><li>Сайт и загрузки размещены на GitHub и подпадают под <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">политику конфиденциальности GitHub</a>.</li><li>Настройки отображения хранятся локально в браузере (тема, язык). Полный список — в <a href="cookies.html">политике cookie</a>.</li></ul>',
        },
        {
          h: "Приложение",
          html: '<p>Все данные хранятся на вашем компьютере в одном зашифрованном файле. Банковские пароли шифруются отдельно. У нас нет доступа, резервной копии на нашей стороне и восстановления на нашей стороне.</p><ul><li>Приложение обращается наружу только когда вы включаете подключение: банк, поставщик AI, Telegram, проверка обновлений или рыночные данные.</li><li>Автоматические резервные копии пишутся в выбранную вами папку и шифруются вашим паролем.</li><li>Диагностический файл создаётся только по вашему нажатию и отправляется только если вы решите его отправить.</li><li>Вы можете экспортировать и удалить данные из приложения. Удаление файла данных — это полное удаление.</li></ul>',
        },
        {
          h: "Необязательные исходящие подключения",
          html: "<p>Каждое исходящее подключение включаете вы, и его можно отключить. В таблице указано, что и кому уходит:</p><div class=\"table-scroll\"><table><caption>Исходящие подключения</caption><thead><tr><th scope=\"col\">Подключение</th><th scope=\"col\">Что уходит</th><th scope=\"col\">Кому</th><th scope=\"col\">Когда</th></tr></thead><tbody><tr><th scope=\"row\">Синхронизация с банком</th><td>Сохранённые учётные данные, запросы к вашему счёту</td><td>Ваш банк или эмитент карты</td><td>При запуске синхронизации</td></tr><tr><th scope=\"row\">Облачный AI</th><td>Выбранный текст или вопрос</td><td>Выбранный вами поставщик</td><td>При отправке вопроса</td></tr><tr><th scope=\"row\">Локальный Ollama</th><td>Остаётся на компьютере</td><td>—</td><td>—</td></tr><tr><th scope=\"row\">Telegram</th><td>Сообщения бота и ответы</td><td>Telegram</td><td>При использовании бота</td></tr><tr><th scope=\"row\">Проверка обновлений</th><td>Текущая версия</td><td>GitHub</td><td>Периодически; можно отключить</td></tr><tr><th scope=\"row\">Рыночные данные</th><td>Символ или имя серии</td><td>Yahoo Finance, data.gov.il, CBS</td><td>При запросе показателя</td></tr></tbody></table></div><p>Сторонние поставщики действуют по своим условиям и политикам. Подробности в разделе <a href=\"subprocessors.html\">субпроцессоры</a>.</p>",
        },
        {
          h: "Псевдонимный счётчик использования",
          html: "<p>Чтобы знать, сколько домохозяйств активно, без базы пользователей, раз в день отправляется одна посылка на установку. Точные поля:</p><ul><li><code>schema</code> — версия структуры.</li><li><code>installId</code> — случайный 128-битный идентификатор, созданный локально.</li><li><code>version</code> — версия приложения.</li><li><code>install</code> — тип установки.</li><li><code>firstRun</code> — первая ли это отправка.</li></ul><p>Без IP, ОС, локали, часового пояса, рабочего пространства, профиля, домохозяйства, счетов, транзакций, сумм, имён и свободного текста. Сервер хранит HMAC идентификатора, удаляет записи через 400 дней и показывает только округлённые числа (округление до 5; меньше 10 — пусто).</p><p>Отключить можно в «Настройки → Конфиденциальность» и там же сбросить идентификатор. Отключение останавливает отправку; записей об отключённых запросах не хранится.</p>",
        },
        {
          h: "Права и выбор",
          html: '<p>Большая часть данных находится на вашем устройстве, поэтому большинство прав реализуется в приложении: экспорт, удаление, резервное копирование и восстановление. Для счётчика можно возразить, отключить и сбросить его. Подробно — в разделе <a href="privacy-rights.html">права на конфиденциальность</a>.</p><ul><li>GDPR/UK GDPR: доступ, исправление, удаление, ограничение, переносимость, возражение, отзыв согласия и жалоба.</li><li>CCPA/CPRA: нет продажи или обмена, нет таргетированной рекламы и финансового стимула. В счётчике нет чувствительных данных.</li><li>Израиль: Закон о защите конфиденциальности, включая поправку 13. Можно обратиться в <a href="https://www.gov.il/he/departments/the_privacy_protection_authority">Управление защиты конфиденциальности</a>.</li></ul>',
        },
        {
          h: "Хранение, передачи и безопасность",
          html: "<ul><li>Сайт не хранит персональные данные у нас. Журналы GitHub регулируются политикой GitHub.</li><li>Счётчик использования хранится до 400 дней, затем удаляется автоматически.</li><li>Передачи сторонним поставщикам — ваша ответственность и их условия. Мы не контролируем их регионы.</li><li>Приложение использует шифрование при хранении; TLS используется при передаче.</li></ul>",
        },
        {
          h: "Дети, изменения и контакты",
          html: '<p>Penny не предназначена для детей младше 16 лет, и мы не собираем сведения о детях. Существенные изменения будут опубликованы на этой странице с новой датой обновления. Проверяйте дату перед использованием.</p><p>Вопросы конфиденциальности: <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>. Сообщения о безопасности: <a href="security.html">политика безопасности</a>.</p>',
        },
        {
          h: "Что это значит для вас",
          html: "<p>Если вы хотите, чтобы данные оставались только у вас: не включайте исходящие подключения, используйте локальный Ollama, если нужен AI, и отключите счётчик. Если вы пользуетесь синхронизацией с банком, банк видит запрос; это ваш выбор и ваша ответственность.</p>",
        },
      ],
      related: ["cookies", "privacy-rights", "security", "subprocessors"],
    },
  ),
];

export default PAGES;
