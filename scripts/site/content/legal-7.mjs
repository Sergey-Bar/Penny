// Combined Privacy & Security page. Rendered by scripts/site/build-trust.mjs in he, en and ru.
const P = (slug, updated, version, he, en, ru) => ({ slug, updated, version, he, en, ru });

const PAGES = [
  P(
    "privacy-security",
    "2026-12-18",
    "1.0",
    {
      title: "פרטיות ואבטחה",
      desc: "איך Penny שומרת על הנתונים שלכם: מה נשאר במחשב, מה האתר אוסף, אילו חיבורים יוצאים, ואיך מגינים על הקבצים והמפתחות.",
      h1: "פרטיות ואבטחה",
      lead: "כל הנתונים הפיננסיים נשארים במחשב שלכם. האתר לא אוסף מידע, האפליקציה מוצפנת, וכל חיבור יוצא מופעל על ידיכם.",
      short: [
        "הנתונים במחשב שלכם, לא בשרת שלנו. אין חשבון אצלנו.",
        "האתר: בלי עוגיות, בלי אנליטיקה ובלי פרסומות.",
        "האפליקציה: הצפנה בזמן מנוחה, מנעול אפליקציה והאזנה מקומית.",
        "כל חיבור יוצא — בנק, AI, טלגרם, נתוני שוק — הוא בחירה שלכם.",
      ],
      sections: [
        {
          h: "איפה הנתונים",
          html: "<p>התנועות, היתרות, התקציב והגיבויים נשמרים במחשב שלכם. אין לנו שרת עם הנתונים, אין עותק אצלנו ואין שחזור אצלנו.</p><ul><li>מסד הנתונים מוצפן.</li><li>קובץ המפתח מוגן בהרשאות מתאימות.</li><li>גיבוי נכתב לתיקייה שבחרתם, מוצפן בסיסמה שלכם.</li></ul>",
        },
        {
          h: "מה האתר אוסף",
          html: "<p>האתר לא משתמש בעוגיות, בכלי ניתוח תנועה, בפיקסלים או בפרסומות. אין באנר הסכמה כי אין מה להסכים לו.</p><p>העדפות תצוגה נשמרות מקומית בדפדפן. מספר הכוכבים והגרסה נטענים מ-GitHub API, ולכן GitHub רואה את כתובת ה-IP שלכם; אין לנו גישה ליומנים שלו.</p>",
        },
        {
          h: "ספירת שימוש פסבדונימית",
          html: "<p>כדי לדעת כמה התקנות פעילות, נשלחת פעימה יומית אחת עם חמישה שדות: גרסת מבנה, מזהה התקנה אקראי, גרסה, סוג התקנה והאם זו הפעימה הראשונה. אין IP, שמות, סכומים או תוכן.</p><p>אפשר לכבות ולאפס בהגדרות → פרטיות. השרת שומר HMAC של המזהה ומוחק רשומות אחרי 400 יום.</p>",
        },
        {
          h: "מודל האבטחה",
          html: "<ul><li>הצפנה בזמן מנוחה (SQLCipher; AES-256-GCM לנתונים רגישים).</li><li>מנעול אפליקציה ומצב פרטיות.</li><li>האזנה ל-127.0.0.1 כברירת מחדל; גישה מרחוק היא בחירה מודעת.</li><li>גרסאות מפורסמות עם <code>SHA256SUMS.txt</code>, חתימה, SLSA provenance ו-SBOM.</li></ul><p>התקנה אינה חתומה בקוד; אמתו SHA-256 לפני הרצה.</p>",
        },
        {
          h: "חיבורים יוצאים",
          html: "<p>האפליקציה פונה החוצה רק כשאתם מפעילים חיבור: בנק, ספק AI, טלגרם, בדיקת עדכון או נתוני שוק. גיבוי אוטומטי נשאר מקומי. ספקי צד שלישי כפופים לתנאים ולמדיניות שלהם.</p>",
        },
        {
          h: "השליטה שלכם",
          html: "<ul><li>ייצוא ומחיקה מתוך האפליקציה; מחיקת קובץ הנתונים היא מחיקה מלאה.</li><li>כיבוי ספירת השימוש ואיפוס המזהה.</li><li>כיבוי כל חיבור יוצא.</li><li>הפעלת הצפנת דיסק מלאה ושמירת גיבוי מחוץ למחשב.</li></ul>",
        },
        {
          h: "דיווח על פגיעות",
          html: '<p>דווחו דרך <a href="https://github.com/Sergey-Bar/Penny/security/advisories/new">GitHub Security Advisories</a>. אין לפרסם פרטים לפני תיאום. פרטים מלאים ב<a href="security.html">מדיניות האבטחה</a>.</p>',
        },
        {
          h: "המדיניות המלאה",
          html: '<p><a href="privacy.html">מדיניות פרטיות</a> · <a href="security.html">מדיניות אבטחה</a> · <a href="cookies.html">עוגיות</a> · <a href="privacy-rights.html">זכויות פרטיות</a> · <a href="subprocessors.html">ספקי משנה</a> · <a href="verify.html">אימות הורדה</a></p>',
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אם אתם רוצים שהנתונים יישארו רק אצלכם: אל תפעילו חיבורים יוצאים, השתמשו ב-Ollama מקומי אם צריך AI, וכבו את ספירת השימוש. אם אתם משתמשים בסנכרון בנק, הבנק רואה את הבקשה — זו בחירה שלכם.</p>",
        },
      ],
      related: ["privacy", "security", "cookies", "privacy-rights", "subprocessors", "verify"],
    },
    {
      title: "Privacy & security",
      desc: "How Penny protects your data: what stays on your computer, what the site collects, which connections leave, and how files and keys are protected.",
      h1: "Privacy & security",
      lead: "All financial data stays on your computer. The site collects nothing, the app is encrypted, and every outbound connection is enabled by you.",
      short: [
        "Data is on your computer, not our server. There is no account with us.",
        "Website: no cookies, no analytics and no ads.",
        "App: encryption at rest, app lock and local-only binding.",
        "Every outbound connection — bank, AI, Telegram, market data — is your choice.",
      ],
      sections: [
        {
          h: "Where the data is",
          html: "<p>Transactions, balances, budgets and backups are stored on your computer. We have no server with the data, no copy on our side and no recovery on our side.</p><ul><li>The database is encrypted.</li><li>The key file has restricted permissions.</li><li>Backups are written to a folder you choose, encrypted with your password.</li></ul>",
        },
        {
          h: "What the site collects",
          html: "<p>The site uses no cookies, analytics, pixels or ads. There is no consent banner because there is nothing to consent to.</p><p>Display preferences are stored locally in the browser. The star count and version are loaded from the GitHub API, so GitHub sees your IP address; we have no access to its logs.</p>",
        },
        {
          h: "Pseudonymous usage count",
          html: "<p>To know how many installs are active, one daily heartbeat is sent with five fields: schema version, a random install ID, version, install type and whether this is the first heartbeat. No IP, names, amounts or content.</p><p>Turn it off and reset it in Settings → Privacy. The collector stores an HMAC of the ID and deletes rows after 400 days.</p>",
        },
        {
          h: "Security model",
          html: "<ul><li>Encryption at rest (SQLCipher; AES-256-GCM for sensitive data).</li><li>App lock and privacy mode.</li><li>Binds to 127.0.0.1 by default; remote access is a deliberate choice.</li><li>Releases ship with <code>SHA256SUMS.txt</code>, a signature, SLSA provenance and an SBOM.</li></ul><p>The installer is not code-signed; verify the SHA-256 before running it.</p>",
        },
        {
          h: "Outbound connections",
          html: "<p>The app only makes outbound requests when you enable a connection: a bank, an AI provider, Telegram, an update check or market data. Automatic backups stay local. Third-party providers are governed by their own terms and policies.</p>",
        },
        {
          h: "Your controls",
          html: "<ul><li>Export and delete inside the app; deleting the data file is a full deletion.</li><li>Turn off the usage count and reset the ID.</li><li>Disable every outbound connection.</li><li>Enable full-disk encryption and keep a backup off the device.</li></ul>",
        },
        {
          h: "Report a vulnerability",
          html: '<p>Report through <a href="https://github.com/Sergey-Bar/Penny/security/advisories/new">GitHub Security Advisories</a>. Do not publish details before coordination. Full detail in the <a href="security.html">security policy</a>.</p>',
        },
        {
          h: "The full policies",
          html: '<p><a href="privacy.html">Privacy policy</a> · <a href="security.html">Security policy</a> · <a href="cookies.html">Cookies</a> · <a href="privacy-rights.html">Privacy rights</a> · <a href="subprocessors.html">Subprocessors</a> · <a href="verify.html">Verify a download</a></p>',
        },
        {
          h: "What this means for you",
          html: "<p>If you want the data to stay only with you: do not enable outbound connections, use local Ollama if you need AI, and turn off the usage count. If you use bank sync, your bank sees the request; that is your choice.</p>",
        },
      ],
      related: ["privacy", "security", "cookies", "privacy-rights", "subprocessors", "verify"],
    },
    {
      title: "Конфиденциальность и безопасность",
      desc: "Как Penny защищает данные: что остаётся на компьютере, что собирает сайт, какие подключения уходят и как защищены файлы и ключи.",
      h1: "Конфиденциальность и безопасность",
      lead: "Все финансовые данные остаются на вашем компьютере. Сайт ничего не собирает, приложение зашифровано, а каждое исходящее подключение включаете вы.",
      short: [
        "Данные на вашем компьютере, не на нашем сервере. Учётной записи у нас нет.",
        "Сайт: без cookie, аналитики и рекламы.",
        "Приложение: шифрование при хранении, блокировка и локальная привязка.",
        "Каждое исходящее подключение — банк, AI, Telegram, рыночные данные — ваш выбор.",
      ],
      sections: [
        {
          h: "Где данные",
          html: "<p>Транзакции, балансы, бюджеты и резервные копии хранятся на вашем компьютере. У нас нет сервера с данными, копии на нашей стороне и восстановления на нашей стороне.</p><ul><li>База данных зашифрована.</li><li>Файл ключа имеет ограниченные права.</li><li>Резервные копии пишутся в выбранную вами папку и шифруются вашим паролем.</li></ul>",
        },
        {
          h: "Что собирает сайт",
          html: "<p>Сайт не использует cookie, аналитику, пиксели и рекламу. Баннера согласия нет, потому что соглашаться не с чем.</p><p>Настройки отображения хранятся локально в браузере. Число звёзд и версия загружаются из GitHub API, поэтому GitHub видит ваш IP-адрес; у нас нет доступа к его журналам.</p>",
        },
        {
          h: "Псевдонимный счётчик использования",
          html: "<p>Чтобы знать, сколько установок активно, раз в день отправляется одна посылка с пятью полями: версия структуры, случайный идентификатор установки, версия, тип установки и первая ли это отправка. Без IP, имён, сумм и содержимого.</p><p>Отключить и сбросить можно в «Настройки → Конфиденциальность». Сервер хранит HMAC идентификатора и удаляет записи через 400 дней.</p>",
        },
        {
          h: "Модель безопасности",
          html: "<ul><li>Шифрование при хранении (SQLCipher; AES-256-GCM для чувствительных данных).</li><li>Блокировка приложения и режим конфиденциальности.</li><li>Привязка к 127.0.0.1 по умолчанию; удалённый доступ — осознанный выбор.</li><li>Выпуски содержат <code>SHA256SUMS.txt</code>, подпись, SLSA provenance и SBOM.</li></ul><p>Установщик не подписан кодом; проверьте SHA-256 перед запуском.</p>",
        },
        {
          h: "Исходящие подключения",
          html: "<p>Приложение обращается наружу только когда вы включаете подключение: банк, поставщик AI, Telegram, проверка обновлений или рыночные данные. Автоматические копии остаются локальными. Сторонние поставщики действуют по своим условиям и политикам.</p>",
        },
        {
          h: "Ваш контроль",
          html: "<ul><li>Экспорт и удаление в приложении; удаление файла данных — полное удаление.</li><li>Отключение счётчика и сброс идентификатора.</li><li>Отключение всех исходящих подключений.</li><li>Полное шифрование диска и резервная копия вне устройства.</li></ul>",
        },
        {
          h: "Сообщить об уязвимости",
          html: '<p>Сообщайте через <a href="https://github.com/Sergey-Bar/Penny/security/advisories/new">GitHub Security Advisories</a>. Не публикуйте детали до согласования. Подробности — в <a href="security.html">политике безопасности</a>.</p>',
        },
        {
          h: "Полные политики",
          html: '<p><a href="privacy.html">Политика конфиденциальности</a> · <a href="security.html">Политика безопасности</a> · <a href="cookies.html">Cookie</a> · <a href="privacy-rights.html">Права</a> · <a href="subprocessors.html">Субпроцессоры</a> · <a href="verify.html">Проверка загрузки</a></p>',
        },
        {
          h: "Что это значит для вас",
          html: "<p>Если вы хотите, чтобы данные оставались только у вас: не включайте исходящие подключения, используйте локальный Ollama, если нужен AI, и отключите счётчик. Если вы пользуетесь синхронизацией с банком, банк видит запрос — это ваш выбор.</p>",
        },
      ],
      related: ["privacy", "security", "cookies", "privacy-rights", "subprocessors", "verify"],
    },
  ),
];

export default PAGES;
