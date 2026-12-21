// Localized release notes for the What's New page, newest first. Every version, date and language is checked
// against CHANGELOG.md by scripts/site/build-trust.mjs, so a new release cannot ship without a note in he/en/ru.
// Plain-language summaries and highlights only; the technical changelog stays on GitHub.
const R = (version, date, he, en, ru) => ({ version, date, he, en, ru });

const RELEASES = [
  R(
    "4.0.0-rc.1",
    "2026-12-21",
    {
      summary: "מועמד לשחרור 4.0: כל העבודה של 3.4/3.5, ליטוש ושערי איכות ירוקים — עדיין לא GA.",
      highlights: [
        "אתר ציבורי בלי Pip, חמש קבוצות הגדרות עם redirects, אשף הגדרה ב-v3 וחבילות מס 2026/2027.",
        "knip נקי, כפילות 0.55% ושערי חוזה, OpenAPI, SEO, נגישות ותיעוד ירוקים.",
        "GA מעוכב עד סגירת 241 קובצי legacy ועשר חבילות הראיות החיצוניות; אין ראיות מומצאות.",
      ],
    },
    {
      summary:
        "Release candidate for 4.0: all of 3.4/3.5 plus polish and green quality gates — still not GA.",
      highlights: [
        "Pip-free public site, five settings groups with redirects, the v3 setup wizard and dated 2026/2027 tax packs.",
        "knip is clean, duplication is 0.55%, and contract, OpenAPI, SEO, a11y and docs gates are green.",
        "GA is withheld until the 241 legacy files and ten external evidence packs close; no evidence is fabricated.",
      ],
    },
    {
      summary:
        "Кандидат в релиз 4.0: вся работа 3.4/3.5, полировка и зелёные проверки — но ещё не GA.",
      highlights: [
        "Публичный сайт без Pip, пять групп настроек с перенаправлениями, мастер v3 и налоговые пакеты 2026/2027.",
        "knip чистый, дублирование 0.55%, проверки контракта, OpenAPI, SEO, доступности и документации зелёные.",
        "GA задержан до закрытия 241 legacy-файла и десяти внешних пакетов доказательств; доказательства не выдуманы.",
      ],
    },
  ),
  R(
    "3.5.0",
    "2026-12-21",
    {
      summary:
        "עומק פיננסי: חבילות מס מתוארכות ל-2026/2027, מסלול בעל מניות מהותי ומספר פנוי-להוצאה אחד.",
      highlights: [
        "חבילת 2027 מסומנת זמנית עם מקור ותאריך בדיקה במקום להמציא נתונים; מסלול 30% לבעל מניות מהותי, הפרשה חודשית ורשימת טפסים 1320/1325/867/135.",
        "מרכז התכנון כולל בחירת שנת מס, סימון בעל מניות מהותי, באנר מקור/תוקף ורשימת טפסים.",
        "מסך היום מציג מספר אחד של פנוי להוצאה לכל היום והחודש, מחושב מכלל safe-to-spend המשותף.",
      ],
    },
    {
      summary:
        "Financial depth: dated 2026/2027 tax packs, a substantial-shareholder track and one safe-to-spend number.",
      highlights: [
        "The 2027 pack is marked provisional with its source and checked date instead of inventing figures; the 30% shareholder track, monthly reserve and 1320/1325/867/135 checklist are included.",
        "Planning Lab adds a tax-year switch, substantial-shareholder toggle, source/staleness banner and forms checklist.",
        "Today shows one safe-to-spend number for the rest of the month from the shared safe-to-spend rule.",
      ],
    },
    {
      summary:
        "Финансовая глубина: датированные пакеты налогов 2026/2027, трек существенного акционера и единое число «безопасно потратить».",
      highlights: [
        "Пакет 2027 помечен как предварительный с источником и датой проверки вместо выдуманных цифр; добавлены ставка 30%, месячный резерв и чек-лист 1320/1325/867/135.",
        "В центре планирования есть выбор налогового года, переключатель существенного акционера, баннер источника и чек-лист форм.",
        "Страница «Сегодня» показывает единое число «безопасно потратить» до конца месяца из общего правила safe-to-spend.",
      ],
    },
  ),
  R(
    "3.4.0",
    "2026-12-21",
    {
      summary: "הגדרות מהודקות, שלב הגדרה חדש ב-v3, והסרתו של ווידג'ט Pip מהאתר הציבורי.",
      highlights: [
        "חמישה קבוצות הגדרות במקום שישה: שפה עברה למראה, תגיות לקטגוריות, Pip ל-AI וטלגרם לגישה מרחוק; כל כתובת ישנה מפנה אוטומטית.",
        "אשף התקנה חדש ב-/v3/setup עם התקדמות נשמרת, דילוג, הגדרה מומלצת ובחירת AI.",
        "האתר הציבורי בלי Pip: הוסרו הקבצים, הווידג'ט וההפניות, ודף המידע הישן מפנה ל-AI ו-MCP.",
        "API חדש להגדרת AI ובנק, סטטוס מסמכים ופעולות תיבת דואר (אישור/התעלמות) עם audit ו-idempotency.",
      ],
    },
    {
      summary:
        "Tighter settings, a guided v3 setup flow, and the public site is free of the Pip widget.",
      highlights: [
        "Settings now has five groups instead of six: language joins appearance, tags join categories, Pip joins AI and Telegram joins remote access; every old URL redirects.",
        "A new /v3/setup wizard saves progress, supports skip and resume, and applies the recommended setup plus an AI choice.",
        "The public site drops Pip completely: assets, widget, styles, copy and references are gone, and the old reference page redirects to AI and MCP.",
        "New setup AI and bank APIs, inbox document status, match/apply routes and approve/ignore actions with audit and idempotency.",
      ],
    },
    {
      summary: "Аккуратные настройки, мастер настройки v3 и публичный сайт без виджета Pip.",
      highlights: [
        "В настройках теперь пять групп вместо шести: язык в «Внешний вид», теги в «Категории», Pip в «AI», Telegram в «Удалённый доступ»; старые адреса перенаправляются.",
        "Новый мастер /v3/setup сохраняет прогресс, умеет пропускать и продолжать, применяет рекомендованную настройку и выбирает AI.",
        "Публичный сайт полностью избавился от Pip: удалены файлы, виджет, стили, тексты и ссылки, а старая страница справочника перенаправляет на AI и MCP.",
        "Новые API настройки AI и банка, статус документов, привязка/применение и действия «одобрить/игнорировать» с аудитом и идемпотентностью.",
      ],
    },
  ),
  R(
    "3.3.0",
    "2026-12-21",
    {
      summary: "המשך השלמת הפורט: ביטוח, אשראי, חלקי הוצאות ושיחות Pip זמינים גם הם ב-API החדש.",
      highlights: [
        "פוליסות ביטוח, ציוני אשראי וסליקת חלקי הוצאות זמינים תחת /api/v3.",
        "פרטי שרשור Pip, הודעות ופידבק נשמרים ב-PostgreSQL עם בדיקות הרשאה.",
        "OpenAPI, מדיניות ההרשאות ומרשם ה-legacy עודכנו בהתאם.",
      ],
    },
    {
      summary:
        "Continuing the v3.3 port: insurance, credit scores, expense shares and Pip conversations are now on the new API too.",
      highlights: [
        "Insurance policies, credit scores and expense-share settlement are available under /api/v3.",
        "Pip thread details, messages and feedback persist in PostgreSQL with role checks.",
        "OpenAPI, route policies and the legacy register stay in sync.",
      ],
    },
    {
      summary:
        "Продолжение порта v3.3: страхование, кредитные баллы, доли расходов и диалоги Pip теперь доступны и в новом API.",
      highlights: [
        "Страховые полисы, кредитные баллы и расчёт долей расходов доступны под /api/v3.",
        "Детали чатов Pip, сообщения и отзывы сохраняются в PostgreSQL с проверкой ролей.",
        "OpenAPI, политики маршрутов и реестр legacy синхронизированы.",
      ],
    },
  ),
  R(
    "3.2.0",
    "2026-12-21",
    {
      summary:
        "כל תחומי הנתונים עברו למנוע החדש, התכנון הפיננסי מחובר לנתוני המשק עם מקור ותאריך, והחוויה אוחדה לדיאלוגים, ניווט ובידוד סורקים אחידים.",
      highlights: [
        "כל 22 תחומי הנתונים זמינים ב-API החדש תחת /api/v3 עם הפרדת משקי בית ויומן פעולות.",
        "תכנון פיננסי קורא שכר, נכסים, פנסיה, מסים והוצאות מהמשק; ערכים ידניים נשמרים עם as-of.",
        "חלונות ממותגים ונגישים במקום חלונות הדפדפן, ניווט אחד לכל המסכים ובידוד תהליך לסורקי בנקים ופנסיה.",
        "גיבויים ושחזור מוצפנים, מסך התקנה מסווג ו-PWA עם מעטפת offline מעודכנת.",
      ],
    },
    {
      summary:
        "Every data area moved to the new engine, financial planning reads household data with its source and as-of date, and the experience now shares one accessible dialog, navigation and scraper-isolation layer.",
      highlights: [
        "All 22 data domains are available on the /api/v3 API with household isolation and an audit log.",
        "Financial planning reads salary, assets, pension, tax and spending from the household; manual values are saved with an as-of date.",
        "Branded accessible dialogs replace browser prompts, navigation has one source, and bank and pension scrapers run isolated.",
        "Encrypted backups and restore, a classified setup screen and an updated offline-capable PWA.",
      ],
    },
    {
      summary:
        "Все области данных переведены на новый движок, финансовое планирование читает данные домохозяйства с источником и датой, а интерфейс получил единые доступные диалоги, навигацию и изоляцию скраперов.",
      highlights: [
        "Все 22 домена данных доступны через /api/v3 с разделением домохозяйств и журналом действий.",
        "Финансовое планирование читает зарплату, активы, пенсию, налоги и расходы домохозяйства; ручные значения сохраняются с датой as-of.",
        "Брендированные доступные диалоги вместо браузерных окон, единая навигация и изолированные процессы банковских и пенсионных скраперов.",
        "Шифрованные резервные копии и восстановление, понятный экран настройки и обновлённый PWA с офлайн-оболочкой.",
      ],
    },
  ),
  R(
    "3.1.0",
    "2026-12-18",
    {
      summary:
        "שמונת תחומי הנתונים הראשונים עברו למנוע החדש עם הפרדת משתמשים, יומן פעולות והתאמה למנוע הקודם, ונוספה תצוגה חדשה למרשמים, תוכניות, כללים וקטגוריות.",
      highlights: [
        "מרשמים, תוכניות, כללים, קטגוריות, העדפות, מוטבים, מטבעות והגדרות נשמרים כעת במסד הנתונים החדש עם הגנה בין משקי בית.",
        "כל שינוי נכתב ליומן פעולות, ופעולות כמו קישור תוכנית או מחיקת קטגוריה ניתנות לביטוי.",
        "מסכי ניהול חדשים לקטגוריות, רשימת סוחרים מוחרגים ומטבעות והגדרות.",
        "ספירת שימוש פסבדונימית: פעימה יומית אחת עם חמישה שדות, אפשרות כיבוי ואיפוס, ושמירת מזהה מוצפן בלבד.",
      ],
    },
    {
      summary:
        "The first eight data areas now run on the new engine with household isolation, an action log and parity with the previous engine, and there are new screens for recurring entries, plans, rules and categories.",
      highlights: [
        "Recap, planned items, rules, categories, preferences, payees, currencies and settings now read and write the new database with household separation.",
        "Every write adds an action-log row, and actions such as linking a plan or deleting a category can be undone.",
        "New management screens for categories, an excluded-merchant list, and currencies and settings.",
        "Pseudonymous usage count: one daily heartbeat with five fields, a switch and reset, and only an encrypted identifier is stored.",
      ],
    },
    {
      summary:
        "Первые восемь областей данных переведены на новый движок с разделением домохозяйств, журналом действий и совместимостью с прежним движком, добавлены экраны для регулярных записей, планов, правил и категорий.",
      highlights: [
        "Повторы, планы, правила, категории, настройки, получатели, валюты и параметры теперь хранятся в новой базе с разделением домохозяйств.",
        "Каждое изменение пишется в журнал действий, а такие операции, как привязка плана или удаление категории, можно отменить.",
        "Новые экраны управления категориями, списком исключённых продавцов, валютами и настройками.",
        "Псевдонимный счётчик использования: одна ежедневная отправка с пятью полями, переключатель и сброс, хранится только зашифрованный идентификатор.",
      ],
    },
  ),
  R(
    "3.0.5",
    "2026-12-15",
    {
      summary: "תיקון קטן לתחילת השנה, לבחירת קובץ ה-Mac ולזמן הרענון של חלון ההורדה.",
      highlights: [
        "בתחילת שנה חדשה, שווקים כבר אינם מציגים תשואה של 12 חודשים כאילו הייתה מתחילת השנה.",
        "האתר בוחר את קובץ ה-Mac המתאים לפי סוג המעבד כשהדפדפן חושף אותו, ואחרת מציג „רוב מחשבי Mac”.",
        "חלון ההורדה שואל את GitHub על הגרסה האחרונה כל 5 דקות במקום כל שעה.",
      ],
    },
    {
      summary:
        "A small fix for the start of the year, picking the right Mac download and how quickly the download sheet refreshes.",
      highlights: [
        "At the start of a new year, markets no longer show a 12-month move as year-to-date.",
        "The site picks the right Mac file when the browser exposes the chip, and says “Most Macs” when it cannot.",
        "The download sheet asks GitHub for the latest release every 5 minutes instead of every hour.",
      ],
    },
    {
      summary:
        "Небольшое исправление для начала года, выбора файла для Mac и скорости обновления окна загрузки.",
      highlights: [
        "В начале нового года рынки больше не показывают движение за 12 месяцев как доход с начала года.",
        "Сайт выбирает подходящий файл для Mac, когда браузер сообщает тип процессора, иначе пишет «Большинство Mac».",
        "Окно загрузки запрашивает последний выпуск на GitHub каждые 5 минут вместо каждого часа.",
      ],
    },
  ),
  R(
    "3.0.4",
    "2026-12-14",
    {
      summary:
        "תיקון למגבלות קצב של שערי חליפין: פנייה חוזרת אוטומטית במקום יתרת מטבע שנשארת ישנה.",
      highlights: [
        "כששער חליפין מחזיר „יותר מדי בקשות”, הסנכרון מנסה שוב מאוחר יותר במקום להשאיר את יתרת המטבע הקריפטוגרפית לא מעודכנת.",
        "שגיאות מפתח שגוי אינן ננסות שוב, כדי לא להעמיס לשווא.",
      ],
    },
    {
      summary:
        "A fix for exchange-rate limits: automatic retry instead of leaving a crypto balance stale.",
      highlights: [
        "When an exchange returns “too many requests”, sync retries later instead of leaving the crypto balance stale until a manual sync.",
        "Wrong-key errors are still not retried.",
      ],
    },
    {
      summary:
        "Исправление лимитов курсов валют: автоматический повтор вместо устаревшего баланса криптовалюты.",
      highlights: [
        "Если биржа отвечает «слишком много запросов», синхронизация повторит попытку позже, а не оставит баланс устаревшим.",
        "Ошибки неверного ключа по-прежнему не повторяются.",
      ],
    },
  ),
  R(
    "3.0.3",
    "2026-12-14",
    {
      summary: "תיקון ל-Kraken: תקלה זמנית או מגבלת קצב נסות שוב במקום להציג שגיאת מפתח.",
      highlights: [
        "תקלות זמניות של השירות, מגבלת קצב ונעילה זמנית מנסות שוב מאוחר יותר.",
        "מפתח שגוי או חתימה שגויה עדיין מסומנים כשגיאת הרשאה ואינם מנסים שוב.",
      ],
    },
    {
      summary:
        "A fix for Kraken: a temporary outage or rate limit is retried instead of being reported as a refused key.",
      highlights: [
        "Temporary service errors, rate limits and lockouts are retried later.",
        "An invalid key or signature is still reported as an authorisation error and not retried.",
      ],
    },
    {
      summary:
        "Исправление для Kraken: временный сбой или лимит повторов вместо ложной ошибки ключа.",
      highlights: [
        "Временные сбои сервиса, лимиты и блокировки повторяются позже.",
        "Неверный ключ или подпись по-прежнему считаются ошибкой доступа и не повторяются.",
      ],
    },
  ),
  R(
    "3.0.2",
    "2026-12-14",
    {
      summary: "תיקון ליתרות Coinbase: כספים שהוזמנו בפקודות פתוחות נכללים כעת ביתרה.",
      highlights: [
        "מטבע שהוזמן במלואו בפקודת מכירה או קנייה פתוחה אינו נעלם עוד כיתרה אפס.",
        "ארנק כבר אינו מציג יתרה נמוכה מהאמת.",
      ],
    },
    {
      summary:
        "A fix for Coinbase balances: funds reserved by open orders are now part of the holding.",
      highlights: [
        "A coin fully reserved by an open limit order is no longer dropped as a zero balance.",
        "A wallet no longer under-reports the amount it owns.",
      ],
    },
    {
      summary:
        "Исправление балансов Coinbase: средства в открытых ордерах теперь входят в остаток.",
      highlights: [
        "Монета, полностью занятая открытым ордером, больше не пропадает как нулевой баланс.",
        "Кошелёк больше не занижает фактическую сумму.",
      ],
    },
  ),
  R(
    "3.0.1",
    "2026-12-14",
    {
      summary:
        "גרסת תיקונים מומלצת ל-3.0.0: סנכרון מלא של חשבונות Coinbase מרובי דפים ותיקונים לחבילות ההתקנה וההפצה.",
      highlights: [
        "ארנק Coinbase עם יותר מדף חשבונות אחד מסנכרן כעת את כל המטבעות, ולא נעלם אחרי הדף הראשון.",
        "תמונת ההפצה של Docker נבנית מחדש כראוי, ושני קבצי ההתקנה של macOS כוללים את מסד הנתונים המתאים.",
        "מסך ההתראות ומסכי הבית מציגים כותרת אחת וטקסטים חסרים תוקנו.",
      ],
    },
    {
      summary:
        "The recommended patch for 3.0.0: full sync for multi-page Coinbase wallets and fixes to the release image and installers.",
      highlights: [
        "A Coinbase wallet with more than one page of accounts now syncs every coin instead of losing everything after the first page.",
        "The Docker release image builds from a clean checkout, and both macOS installers carry the right database payload.",
        "The notifications screen and the hub fallback pages show one heading, and missing labels are fixed.",
      ],
    },
    {
      summary:
        "Рекомендуемое исправление для 3.0.0: полная синхронизация многостраничных кошельков Coinbase и исправления образа и установщиков.",
      highlights: [
        "Кошелёк Coinbase с несколькими страницами счетов теперь синхронизирует все монеты, а не теряет их после первой страницы.",
        "Образ Docker собирается из чистого репозитория, а оба установщика macOS содержат нужную базу данных.",
        "Экран уведомлений и резервные страницы разделов показывают один заголовок, недостающие подписи исправлены.",
      ],
    },
  ),
  R(
    "3.0.0",
    "2026-12-14",
    {
      summary:
        "Penny 3.0 מביא מנוע נתונים חדש, אפליקציית אינטרנט מותקנת, סנכרון מוצפן בין מכשירים והתראות דחיפה בדפדפן — יחד עם תכנון מעמיק יותר למשק הבית.",
      highlights: [
        "מנוע נתונים חדש עם הפרדת משקי בית, גיבויים ותהליך שדרוג וחזרה לאחור.",
        "מסכי בית חדשים לאחריות, תכנון, הון, התחייבויות, משק בית ו-Pip, עם יומן פעולות.",
        "אפליקציית אינטרנט מותקנת (PWA) עם קיצורי דרך ומסך לא מקוון, סנכרון מכשירים מוצפן והתראות דחיפה.",
        "יכולות תכנון נוספות למשק הבית, והגרסה הקודמת נשארת זמינה עד להשלמת המעבר.",
        "זוהי גרסה הנדסית לאירוח עצמי ול-PWA, לא השקה מסחרית מלאה; בדיקות חיצוניות מסוימות עדיין פתוחות.",
      ],
    },
    {
      summary:
        "Penny 3.0 brings the new database engine, an installable web app, encrypted device sync and browser push notifications — with deeper household planning.",
      highlights: [
        "A new database engine with household separation, snapshots and an upgrade-and-rollback process.",
        "New hubs for Today, money, planning, wealth, obligations, household and Pip, with an action log.",
        "An installable web app (PWA) with shortcuts and an offline screen, encrypted device sync and browser push notifications.",
        "More household planning depth, while the previous version stays available during the migration.",
        "This is a self-hosted/PWA engineering release, not market GA; some external reviews remain open.",
      ],
    },
    {
      summary:
        "Penny 3.0 — новый движок данных, устанавливаемое веб-приложение, зашифрованная синхронизация устройств и push-уведомления в браузере, а также более глубокое планирование домохозяйства.",
      highlights: [
        "Новый движок данных с разделением домохозяйств, снимками и процессом обновления и отката.",
        "Новые разделы «Сегодня», деньги, планирование, капитал, обязательства, домохозяйство и Pip с журналом действий.",
        "Устанавливаемое веб-приложение (PWA) с ярлыками и офлайн-экраном, зашифрованная синхронизация устройств и push-уведомления.",
        "Больше возможностей планирования домохозяйства; прежняя версия остаётся доступной на время переноса.",
        "Это инженерный выпуск для собственного хостинга и PWA, а не полный коммерческий запуск; часть внешних проверок ещё открыта.",
      ],
    },
  ),
  R(
    "2.2.0",
    "2026-12-12",
    {
      summary:
        "Penny 2.2 מוסיפה עומק בלי להוסיף מסכים: שלבי קטגוריזציה ובקרת סקירה, ליבת מחשבונים משותפת לאפליקציה ולאתר, ומודולים קטנים יותר.",
      highlights: [
        "בהגדרות אפשר לבחור קטגוריזציה היברידית, סקירה של הכול או אוטומטית; סקירה לא כותבת קטגוריה מוסקת בלי אישור.",
        "תיבת הסקירה מציגה מקור ורמת ביטחון לכל הצעה, עם אישור, דחייה, אישור מרובה וביטול מהמקלדת.",
        "ליבת מחשבונים אחת משותפת לאפליקציה ולאתר עם בדיקות זהב ושער בדיקה.",
        "מטריצת שחרור שמתייחסת למסכים הקריטיים כחוזה אחד, ומודולים מפוצלים מאחורי אותם ייבוא.",
      ],
    },
    {
      summary:
        "Penny 2.2 adds depth without adding screens: categorisation modes and a review inbox, one calculator core shared by the app and the site, and smaller modules.",
      highlights: [
        "Settings offers Hybrid, Review everything or Automatic categorisation; review never writes an inferred category without approval.",
        "The review inbox shows the source and confidence for each suggestion, with approve, reject, bulk approve and undo from the keyboard.",
        "One calculator core shared by the app and the public site, with golden fixtures and a check gate.",
        "A release matrix that treats the critical screens as one contract, and modules split behind the same imports.",
      ],
    },
    {
      summary:
        "Penny 2.2 добавляет глубину без новых экранов: режимы категоризации и входящие для проверки, общее ядро калькуляторов для приложения и сайта, меньшие модули.",
      highlights: [
        "В настройках можно выбрать гибридную категоризацию, проверку всего или автоматическую; проверка не записывает выведенную категорию без подтверждения.",
        "Входящие показывают источник и уверенность каждой подсказки, поддерживают подтверждение, отклонение, массовое подтверждение и отмену с клавиатуры.",
        "Одно ядро калькуляторов для приложения и сайта с эталонными примерами и проверкой.",
        "Матрица выпуска рассматривает критичные экраны как единый контракт, а модули разделены за прежними импортами.",
      ],
    },
  ),
  R(
    "2.1.0",
    "2026-12-12",
    {
      summary:
        "נקודת ייצוב: אחריות על מפתחות והרשאות, בידוד תהליכי סנכרון, מרכז גרסאות עם ערוצי יציב ובטא ומפת ארכיטקטורה אחת. אין פיצ'ר חדש למשק הבית.",
      highlights: [
        "מרכז גרסאות בהגדרות מציג גרסה מותקנת, גרסה אחרונה, מצב עדכון וערוץ יציב או בטא.",
        "מפתחות נשמרים במאגר המערכת או בקובץ מוגן, וניתן להחליף מפתחות בצורה מבוקרת.",
        "כל תהליך סנכרון מבודד, ומפת הארכיטקטורה נבדקת אוטומטית.",
        "ראיות אבטחה פנימיות נוספות ותיעוד עדכון.",
      ],
    },
    {
      summary:
        "A stability checkpoint: key and credential ownership, isolated sync processes, a release centre with stable and beta channels, and one architecture map. No new household feature.",
      highlights: [
        "A release centre in Settings shows the installed version, latest release, update state and the stable or beta channel.",
        "Keys live in the OS store or an owner-only file, with controlled key rotation.",
        "Every scraper process is isolated, and the architecture map is checked automatically.",
        "More internal security evidence and documentation.",
      ],
    },
    {
      summary:
        "Точка стабильности: владение ключами и доступами, изоляция процессов синхронизации, центр выпусков с каналами stable и beta и единая карта архитектуры. Новых функций домохозяйства нет.",
      highlights: [
        "Центр выпусков в настройках показывает установленную версию, последний выпуск, состояние обновления и канал stable или beta.",
        "Ключи хранятся в хранилище ОС или файле только для владельца, есть управляемая замена ключей.",
        "Каждый процесс синхронизации изолирован, а карта архитектуры проверяется автоматически.",
        "Добавлены внутренние свидетельства безопасности и документация.",
      ],
    },
  ),
  R(
    "2.0.0",
    "2026-12-10",
    {
      summary:
        "Penny 2.0 מאחדת מספרים, פרטיות ותכנון: בית אחד וניווט אחד, מרכז מס, פנסיה, חוב, דיור ופרישה, משק בית מורחב וכל המטבעות.",
      highlights: [
        "מסלול אחיד לשערי חליפין, זיכויים, נתח עסקי, זיהוי העברות ושמירה על יתרה חדשה.",
        "פרטיות: מסד מוצפן, מנעול, מפתח גישה (passkey) וקוד חד-פעמי, הסכמה לכל חשבון ושורות פרטיות או „רק סך הכול”.",
        "תכנון: מרכז מס עם „מה אם אמכור”, פנסיה וטופס 161ד, חוב, רכישת דירה, הכנסה בפרישה ותרחישים.",
        "משק בית: מבנים, פיצול עם ביטול גישה, הורה ממונה וטיפול, מזונות ותמיכה.",
        "כל המטבעות בעולם, מתכות וקריפטו, עם בחירת מטבע בסיס.",
        "כל 132 משימות הגרסה נסגרו עם ראיות.",
      ],
    },
    {
      summary:
        "Penny 2.0 makes the numbers, privacy and plan agree: one Home and one navigation, a tax centre, pension, debt, housing and retirement, a broader household and every currency.",
      highlights: [
        "One foreign-currency path, refunds, business share, transfer pairing and a newer-balance guard.",
        "Privacy: encrypted database, passkey and one-time codes, per-account consent and private or totals-only rows.",
        "Planning: a tax centre with “what if I sell”, pension and Form 161d, debt, home purchase, retirement income and scenarios.",
        "Household: structures, splitting with access revocation, managed parent and care, child support and support.",
        "Every ISO currency, metals and crypto, with a selectable base currency.",
        "All 132 v2 issues closed with evidence.",
      ],
    },
    {
      summary:
        "Penny 2.0 сводит цифры, приватность и план вместе: один главный экран и одна навигация, налоговый центр, пенсия, долги, жильё и выход на пенсию, расширенное домохозяйство и все валюты.",
      highlights: [
        "Единый путь курсов валют, возвраты, деловая доля, сопоставление переводов и защита более нового баланса.",
        "Приватность: зашифрованная база, passkey и одноразовые коды, согласие по каждому счёту и приватные или итоговые строки.",
        "Планирование: налоговый центр «что если продать», пенсия и форма 161d, долги, покупка жилья, доход на пенсии и сценарии.",
        "Домохозяйство: структуры, разделение с отзывом доступа, опекун и уход, алименты и поддержка.",
        "Все валюты ISO, металлы и криптовалюты с выбором базовой валюты.",
        "Все 132 задачи версии 2 закрыты с подтверждениями.",
      ],
    },
  ),
  R(
    "1.4.0",
    "2026-12-07",
    {
      summary:
        "לשונית ההטבות: קטלוג קטן של הצעות שותפים מאושרות, עם התאמה מקומית מבוססת נתונים ובלי שליחת מידע למאמץ.",
      highlights: [
        "קטלוג של חמש הצעות שותפים נוכחיות עם ערך, זכאות, צעדים, תנאים, קישורי מקור, תאריך בדיקה וגילוי נאות ברור.",
        "התאמה מקומית טהורה שמגבילה כל אומדן לתקרה שפורסמה, דורשת השפעה שנתית של ₪100 ומציגה הצעה ראשית אחת לכל הזדמנות.",
        "ממצאי „שווה לבדוק” לרבית מינוס, דמי ניהול, כפילויות ביטוח, עליות מחיר, מנויים וכסף לא פעיל — בלי קישור שותפים.",
        "זיהוי עמלות מסחר ולשונית „בשבילכם” שאפשר לכבות בהגדרות.",
      ],
    },
    {
      summary:
        "The Benefits tab: a small catalogue of approved partner offers with local, data-backed matching and no household data sent to partners.",
      highlights: [
        "A catalogue of five current partner offers with value, eligibility, steps, terms, source links, a last-checked date and a clear affiliate disclosure.",
        "Pure local matching that caps each estimate at the published maximum, requires ₪100 of yearly impact and shows one primary offer per opportunity.",
        "Worth-checking findings for overdraft interest, management fees, overlapping insurance, price rises, subscriptions and idle cash — with no affiliate link.",
        "Trading commission detection and a For you tab that can be switched off in Settings.",
      ],
    },
    {
      summary:
        "Вкладка льгот: небольшой каталог одобренных предложений партнёров с локальным подбором по данным и без передачи данных партнёрам.",
      highlights: [
        "Каталог из пяти актуальных предложений с ценностью, условиями, шагами, ссылками на источник, датой проверки и раскрытием партнёрства.",
        "Чистый локальный подбор ограничивает оценку опубликованным максимумом, требует 100 ₪ годовой выгоды и показывает одно основное предложение на возможность.",
        "Раздел «Стоит проверить»: процент овердрафта, комиссии, пересечения страховок, рост цен, подписки и простаивающие деньги — без партнёрских ссылок.",
        "Определение торговых комиссий и вкладка «Для вас», которую можно отключить в настройках.",
      ],
    },
  ),
  R(
    "1.3.0",
    "2026-12-07",
    {
      summary:
        "בסיס פרימיום: התחלה רגועה, לוח בית מסתגל, סביבת דמו בתוך האפליקציה, מערך מומלץ מקצועי וגלריה של 72 אווטארים.",
      highlights: [
        "מסך בית ראשון עם מצב ריק אחד — חיבור, ייבוא או דמו — במקום קיר אריחים אפסיים.",
        "סביבת דמו נפרדת בתוך האפליקציה עם באנר תמידי ואיפוס, וחסימות שמונעות ממנה לגעת בנתונים האמיתיים.",
        "מערך מומלץ מקצועי של פרופיל סיכון, הקצאה, כרית חירום, גיל פרישה, חודש כספי ותזכורות.",
        "טופס אתחול בשמונה שלבים עם התקדמות, דילוג וחזרה, וגלריית אווטארים.",
      ],
    },
    {
      summary:
        "A premium foundation: a calmer first run, a responsive home board, an in-app demo, a professional recommended setup and a 72-avatar gallery.",
      highlights: [
        "A first-run Home with one intentional zero state — connect, import or demo — instead of a wall of empty tiles.",
        "An isolated in-app demo household with an always-visible banner, reset and guards that keep real data safe.",
        "A recommended professional setup for risk profile, allocation, emergency cushion, retirement age, money month and reminders.",
        "An eight-step onboarding flow with progress, skip and back, and an avatar gallery.",
      ],
    },
    {
      summary:
        "Премиальная основа: спокойный первый запуск, адаптивный домашний экран, демо внутри приложения, рекомендуемая профессиональная настройка и галерея из 72 аватаров.",
      highlights: [
        "Первый экран с одним осмысленным пустым состоянием — подключить, импортировать или демо — вместо стены пустых плиток.",
        "Изолированное демо-домохозяйство с постоянным баннером и сбросом, защищающее реальные данные.",
        "Рекомендуемая настройка профиля риска, распределения, резерва, пенсионного возраста, финансового месяца и напоминаний.",
        "Онбординг из восьми шагов с прогрессом, пропуском и возвратом, и галерея аватаров.",
      ],
    },
  ),
  R(
    "1.2.0",
    "2026-12-06",
    {
      summary:
        "ארכיטקטורת מידע של שישה מוקדים ובית אחד, מרכז חיבורים ואתחול מודרך — יחד עם חוזה חודש קלנדרי אחיד.",
      highlights: [
        "שישה מוקדים ובית אחד עם מצבי היום, מיקוד ופירוט; כל כתובת ישנה מופנית לבית החדש.",
        "מרכז חיבורים אחד לחיבור, הוספת מקור וייבוא קובץ, עם סנכרון וניהול פנסיה והשקעות.",
        "אתחול מודרך עם התקדמות לכל מרחב עבודה, שלבים, דילוג וצ'קליסט „מוכן” אמיתי.",
        "הגדרות בשש קבוצות עם חיפוש, ושפת עיצוב ומבנה כספים אחידים.",
      ],
    },
    {
      summary:
        "A six-hub information architecture with one Home, a Connections hub and guided onboarding — plus the calendar-month contract.",
      highlights: [
        "Six hubs and one Home with Today, Focus and Detailed views; every old URL redirects to its new home.",
        "One Connections hub for connecting, adding a source and importing a file, with sync and pension and investment management.",
        "Guided onboarding with per-workspace progress, phases, optional steps and a real Ready checklist.",
        "Settings in six groups with search, and one shared design and money-formatting foundation.",
      ],
    },
    {
      summary:
        "Информационная архитектура из шести разделов и одного главного экрана, центр подключений и пошаговый онбординг — вместе с единым календарным месяцем.",
      highlights: [
        "Шесть разделов и один главный экран с видами «Сегодня», «Фокус» и «Подробно»; все старые адреса ведут в новые места.",
        "Единый центр подключений для подключения, добавления источника и импорта файла, с синхронизацией и управлением пенсией и инвестициями.",
        "Пошаговый онбординг с прогрессом для каждого пространства, этапами, пропуском и реальным чек-листом готовности.",
        "Настройки в шести группах с поиском и единая основа дизайна и форматирования денег.",
      ],
    },
  ),
  R(
    "1.1.3",
    "2026-12-04",
    {
      summary:
        "גרסת אמון: תיקוני נכונות כספית, מודל אבטחה, ראיות אמינות ותיעוד שחרור — בלי פיצ'רים חדשים.",
      highlights: [
        "זיכויים מקטינים את הקטגוריה שאליה הם שייכים במקום להיספר כהכנסה, והעברות פנימיות, הלוואות ותשלומים משתמשים בערכים מסומנים.",
        "חיוב במט״ח בלי שער נכשל עם אזהרה גלויה במקום להיספר כאפס בשקט.",
        "יתרת חשבון שומרת את התאריך החדש ביותר, וחיבור פנסיה כפול לא מכפיל נכס.",
        "תנועות שנמחקו לסל אינן נספרות בסיכומים, בהתראות או ביעדים.",
      ],
    },
    {
      summary:
        "A trust release: money-correctness fixes, security posture, reliability evidence and release documentation — no new features.",
      highlights: [
        "Refunds reduce the category they belong to instead of becoming income, and transfers, loans and installments use signed values.",
        "A foreign-currency charge with no rate fails with a visible warning instead of a silent zero.",
        "Account balances keep the newest date, and a second pension connection no longer doubles an asset.",
        "Soft-deleted transactions no longer count in totals, inbox badges or goals.",
      ],
    },
    {
      summary:
        "Выпуск доверия: исправления денежной корректности, безопасность, доказательства надёжности и документация — без новых функций.",
      highlights: [
        "Возвраты уменьшают свою категорию, а не становятся доходом; переводы, кредиты и рассрочки используют знаковые значения.",
        "Валютная операция без курса выдаёт видимое предупреждение вместо тихого нуля.",
        "Баланс счёта сохраняет самую новую дату, а второе пенсионное подключение не удваивает актив.",
        "Удалённые в корзину операции не учитываются в итогах, счётчиках и целях.",
      ],
    },
  ),
  R(
    "1.1.2",
    "2026-12-02",
    {
      summary:
        "מועמד יציבות ובדיקות איכות: תיקונים בסנכרון, בהודעות אשראי, בהזנה ידנית ובבטיחות התקנת Docker.",
      highlights: [
        "סנכרון אינו דורס תיאור שהקלדתם, ושמירת הערה מעדכנת את המקור כך שהסנכרון הבא ישמור עליה.",
        "חיוב כרטיס שהגיע ב-SMS מזוהה לפי ארבע הספרות האחרונות; סכום עם שלוש ספרות עגול לאגורות.",
        "הזנה ידנית מקבלת מספר אמיתי בלבד והתקרה של 9,999,999.99.",
        "מתקין Docker מסרב למחוק תיקיות מסוכנות כמו השורש, תיקיית הבית או ריפו הפיתוח.",
      ],
    },
    {
      summary:
        "A stability and QA release candidate: fixes to sync, card texts, manual entry and Docker install safety.",
      highlights: [
        "Sync no longer overwrites a description you typed, and saving a note marks it as yours so the next sync keeps it.",
        "A card charge from an SMS matches by the exact last four digits; three-decimal amounts round to agorot.",
        "Manual entry accepts a real number only, below 10,000,000.",
        "The Docker installer refuses to delete dangerous folders such as the root, home directory or development repository.",
      ],
    },
    {
      summary:
        "Кандидат стабильности и QA: исправления синхронизации, SMS-списаний, ручного ввода и безопасности установки Docker.",
      highlights: [
        "Синхронизация не перезаписывает введённое описание, а сохранённая заметка помечается как ваша и сохраняется при следующей синхронизации.",
        "Списание карты из SMS сопоставляется по точным последним четырём цифрам; суммы с тремя знаками округляются до агорот.",
        "Ручной ввод принимает только число и ниже 10 000 000.",
        "Установщик Docker отказывается удалять опасные папки — корень, домашнюю папку или репозиторий разработки.",
      ],
    },
  ),
  R(
    "1.1.1",
    "2026-12-02",
    {
      summary:
        "גרסת יציבות ותיקוני אבטחה: תיקון טלפון ברשת מקומית, לוח וגיליונות בדפדפן לא מאובטח ובדיקת קידוד.",
      highlights: [
        "בטלפון ברשת המקומית מעל HTTP, פעולות כבר אינן נכשלות בגלל מזהים אקראיים; יש גיבוי בטוח.",
        "בדפדפן לא מאובטח כפתורי העתקה מוסתרים עם הסבר, וכרטיס ההתקנה מופיע רק כשהדפדפן מציע התקנה.",
        "בדיקת קידוד אוטומטית נכשלת על טקסט שבור, ותיקון תווים שגויים ביומן השינויים.",
        "מסמך סיכומי אבטחה אחד לכל הממצאים.",
      ],
    },
    {
      summary:
        "A stability, bug-fix and security-hardening release: local-network phone fixes, clipboard and PWA on insecure origins, and an encoding check.",
      highlights: [
        "On a phone over plain HTTP on the local network, actions no longer fail on random IDs; a secure fallback is used.",
        "On an insecure origin, copy buttons are hidden with an explanation, and the install card appears only when the browser offers installation.",
        "An automatic encoding check fails on broken text, and two corrupted characters were repaired.",
        "One security findings register for all scanner results.",
      ],
    },
    {
      summary:
        "Выпуск стабильности, исправлений и укрепления безопасности: исправления телефона в локальной сети, буфера и PWA на небезопасном адресе, проверка кодировки.",
      highlights: [
        "На телефоне по простому HTTP в локальной сети действия больше не падают из-за случайных идентификаторов — используется безопасный запасной вариант.",
        "На небезопасном адресе кнопки копирования скрыты с пояснением, а карточка установки появляется только когда браузер предлагает установку.",
        "Автоматическая проверка кодировки ловит повреждённый текст, два повреждённых символа исправлены.",
        "Единый реестр находок безопасности для всех сканеров.",
      ],
    },
  ),
  R(
    "1.1.0",
    "2026-12-02",
    {
      summary:
        "גישה מרחוק מאובטחת דרך Tailscale, אימות כותרות ואחסון גיבויים מוגן, בלי שינוי במסד הנתונים.",
      highlights: [
        "גישה מרחוק מבעד ל-Tailscale בודקת זהות משתמש וסימן Serve, וכושלת סגור אם משהו חסר.",
        "HSTS מופעל בזמן ריצה עבור המארח המרוחק, וכותרות Tailscale מוסרות מכל בקשה במארח אחר.",
        "תיקיית גיבויים נבדקת, `.pennybak` נכתב בהרשאת בעלים בלבד, והגדרות גיבוי מסומנות באבחון.",
        "מדריכי אירוח עצמי, סקריפטים, קובץ compose ומתזמנים חדשים.",
      ],
    },
    {
      summary:
        "Secure remote access through Tailscale, header verification and protected backup storage, with no database change.",
      highlights: [
        "Remote access through Tailscale verifies the user identity and Serve marker, and fails closed when something is missing.",
        "HSTS is sent at runtime for the configured remote host, and Tailscale headers are stripped on any other host.",
        "The backup folder is validated, `.pennybak` files are owner-only, and diagnostics report the remote mode.",
        "New self-hosting guides, scripts, a compose file and systemd timers.",
      ],
    },
    {
      summary:
        "Защищённый удалённый доступ через Tailscale, проверка заголовков и защищённое хранение копий, без изменения базы данных.",
      highlights: [
        "Удалённый доступ через Tailscale проверяет пользователя и маркер Serve и закрывается при их отсутствии.",
        "HSTS добавляется во время работы для удалённого хоста, а заголовки Tailscale удаляются на любом другом хосте.",
        "Папка копий проверяется, файлы `.pennybak` доступны только владельцу, а диагностика показывает режим удалённого доступа.",
        "Новые инструкции, скрипты, compose-файл и таймеры systemd для собственного хостинга.",
      ],
    },
  ),
  R(
    "1.0.0",
    "2026-12-01",
    {
      summary:
        "גרסה 1.0 מאחדת חמישה גלי פיתוח: יסודות וביצועים, אמון ואבטחה, מקורות נתונים, ניהול משק בית ועומק תכנון.",
      highlights: [
        "בית מהיר יותר עם שאילתות ממוקדות, בעלות נכונה לכל חבר משק בית ואינדקסים חדשים.",
        "כניסה עם גיבוב סיסמה חזק יותר, זהות חיצונית, סל אשפה, מוטבים, שיתוף חשבונות ביעדים והתראות מחיר.",
        "שיפור באמינות הסנכרון, במקורות הייבוא ובעמידה בדרישות הפרטיות.",
        "תיקוני נכונות בכספים ובתצוגה, ותיעוד מלא של המעבר.",
      ],
    },
    {
      summary:
        "Version 1.0 combines five internal waves: foundation and speed, trust and security, data sources, household management and planning depth.",
      highlights: [
        "A faster Home with focused queries, correct per-member ownership and new indexes.",
        "Stronger password hashing at sign-in, external identity, trash, payees, goal account shares and price alerts.",
        "Improvements to sync reliability, import sources and privacy requirements.",
        "Money and display correctness fixes with full migration notes.",
      ],
    },
    {
      summary:
        "Версия 1.0 объединяет пять внутренних этапов: основа и скорость, доверие и безопасность, источники данных, управление домохозяйством и глубина планирования.",
      highlights: [
        "Более быстрый главный экран с точными запросами, правильной принадлежностью по участникам и новыми индексами.",
        "Более стойкое хеширование пароля при входе, внешняя идентификация, корзина, получатели, доли счетов в целях и оповещения о ценах.",
        "Улучшения надёжности синхронизации, источников импорта и требований приватности.",
        "Исправления корректности денег и отображения с полными заметками о переносе.",
      ],
    },
  ),
  R(
    "0.8.0",
    "2026-11-30",
    {
      summary: "Autopilot: חודש בלי מאמץ, מאמן יזום, מצב עסקי וטלגרם כמשטח שני.",
      highlights: [
        "תיבת מסמכים קוראת דפי חשבון ומסמכי פנסיה מקומית, מציעה AI רק בהסכמה לכל קובץ ומציגה ביטחון וראיות לפני אישור.",
        "יומן פיננסי מאחד חשבונות, חידושים, יעדים, פריטים מתוכננים, מס ותזכורות ביומן אחד.",
        "מסך „היום” עם פעולה אחת מבוססת ראיות, ספירת תיבה, 30 הימים הבאים ופערי כיסוי.",
        "מאמן ששומר החלטות ומתוצאות, שולח פעולה יומית וסקירה שבועית עם שעות שקטות.",
        "מצב עסקי עם מע״מ, רזרבה, מועדים ודוח רו״ח.",
      ],
    },
    {
      summary:
        "Autopilot: a zero-effort month, a proactive coach, a business mode and Telegram as a second surface.",
      highlights: [
        "A document inbox reads CSV, XLSX, pension files and local PDF text, offers AI only with per-file consent and shows confidence and evidence before approval.",
        "A financial calendar merges bills, renewals, goals, planned items, tax deadlines and reminders with their source.",
        "A Today screen with one evidence-backed action, inbox count, the next 30 days and coverage gaps.",
        "A coach that records decisions and outcomes and sends a daily action and weekly review with quiet hours.",
        "Business mode with VAT, reserve, deadlines and an accountant export.",
      ],
    },
    {
      summary:
        "Autopilot: месяц без усилий, проактивный тренер, деловой режим и Telegram как второй интерфейс.",
      highlights: [
        "Входящая документов читает CSV, XLSX, пенсионные файлы и локальный текст PDF, предлагает AI только с согласия по файлу и показывает уверенность и доказательства до подтверждения.",
        "Финансовый календарь объединяет счета, продления, цели, планы, налоговые сроки и напоминания с указанием источника.",
        "Экран «Сегодня» с одним действием на основе данных, счётчиком входящих, ближайшими 30 днями и пробелами покрытия.",
        "Тренер фиксирует решения и результаты и присылает ежедневное действие и недельный обзор с тихими часами.",
        "Деловой режим с НДС, резервом, сроками и выгрузкой для бухгалтера.",
      ],
    },
  ),
  R(
    "0.7.0",
    "2026-11-27",
    {
      summary:
        "שמונה מיגרציות מאז 0.5.0: ייבוא v2, משימות רקע עמידות, Pip, יומני סנכרון פנסיה, חיבורים מרובים, תמונות שווי ואחדות חשבון.",
      highlights: [
        "ייבוא v2 עם זיהוי כותרות, מיפוי עמודות מלא, רשת ניתנת לעריכה, כפילויות לפי שורה, מיפויים שמורים והיסטוריית ייבוא עם ביטול.",
        "חשבונות הם ישויות: דף חשבון, קובץ בתיקייה וסנכרון מגיעים לאותו חשבון לפי מספר, כינוי או תווית.",
        "מפתחות קטגוריה יציבים, תיבת קבצים ממתינים ותיבת סקירה עם פעולות העברה.",
        "עדכוני אבטחה בתמונת Docker ובדיקת גודל בקשות ה-AI.",
      ],
    },
    {
      summary:
        "Eight migrations since 0.5.0: import v2, durable background jobs, Pip, pension sync logs, multiple connections, asset snapshots and account identity.",
      highlights: [
        "Import v2 with header detection, full column remapping, an editable grid, per-row duplicate reasons, saved mappings and import history with undo.",
        "Accounts are entities: a statement, a folder file and a sync land on the same account by number, alias or label.",
        "Stable category keys, a pending folder inbox and a review inbox with transfer actions.",
        "Security updates to the Docker image and AI request size checks.",
      ],
    },
    {
      summary:
        "Восемь миграций с 0.5.0: импорт v2, надёжные фоновые задачи, Pip, журналы пенсионной синхронизации, несколько подключений, снимки активов и единые счета.",
      highlights: [
        "Импорт v2 с определением заголовков, полным переименованием столбцов, редактируемой таблицей, причинами дублей по строкам, сохранёнными схемами и историей с отменой.",
        "Счета стали сущностями: выписка, файл из папки и синхронизация попадают на один счёт по номеру, псевдониму или метке.",
        "Стабильные ключи категорий, входящая папка ожидающих файлов и входящие проверки с действиями перевода.",
        "Обновления безопасности образа Docker и проверка размера AI-запросов.",
      ],
    },
  ),
  R(
    "0.6.0",
    "2026-11-26",
    {
      summary: "גרסה זו אינה שוחררה בנפרד; השינויים שלה, כולל מיגרציה 081, נכללו ב-0.7.0.",
      highlights: [
        "ייבוא v2 מאחורי דגל מרחב עבודה: זיהוי כותרות, מיפוי עמודות, רשת ניתנת לעריכה, כפילויות לפי שורה ומיפויים שמורים.",
        "חשבונות הם ישויות שמאחדים דף חשבון, קובץ וסנכרון לפי מספר, כינוי או תווית.",
        "מפתחות קטגוריה יציבים ותיבת קבצים ממתינים בתיקייה.",
      ],
      notes: ["הגרסה אינה מתויגת ואינה מופצת בנפרד; היא נכללת ב-0.7.0."],
    },
    {
      summary:
        "This version was not tagged or released separately; its changes, including migration 081, shipped in 0.7.0.",
      highlights: [
        "Import v2 behind a workspace flag: header detection, column remapping, an editable grid, per-row duplicate reasons and saved mappings.",
        "Accounts as entities that join a statement, a file and a sync by number, alias or label.",
        "Stable category keys and a pending folder inbox.",
      ],
      notes: ["This version is not tagged or distributed separately; it is included in 0.7.0."],
    },
    {
      summary:
        "Эта версия не выпускалась отдельно; её изменения, включая миграцию 081, вошли в 0.7.0.",
      highlights: [
        "Импорт v2 за флагом рабочего пространства: определение заголовков, переименование столбцов, редактируемая таблица, причины дублей по строкам и сохранённые схемы.",
        "Счета как сущности, объединяющие выписку, файл и синхронизацию по номеру, псевдониму или метке.",
        "Стабильные ключи категорий и входящая папка ожидающих файлов.",
      ],
      notes: ["Версия не помечена тегом и не распространяется отдельно; она входит в 0.7.0."],
    },
  ),
  R(
    "0.5.0",
    "2026-11-24",
    {
      summary:
        "שלושה בתי השקעות נוספים, כלי MCP עם קריאה בלבד ושבעה כלים נוספים, התראות טלגרם על בנק שנופל ותיקוני סנכרון וגיבוי.",
      highlights: [
        "אלטשולר שחם, פניקס savings ו-Excellence Trade מסונכרנים בעצמם, כל מוצר כנכס נפרד.",
        "MCP נשאר בקריאה בלבד כשהמנעול פעיל, ומקבל שבעה כלים נוספים.",
        "טלגרם מתריע כשחיבור בנק נשאר למטה, ו-One Zero מציג את היתרה.",
        "בנקאות פתוחה קוראת היסטוריה ארוכה דף אחר דף, וייבוא מתיקייה פועל לכל מרחב עבודה.",
        "סנכרונים שהוחמצו משלימים אחרי שינה או הפעלה מחדש, עם ניסיונות חוזרים ותפוגת ניתוק נקייה.",
      ],
    },
    {
      summary:
        "Three more investment houses, MCP read-only access with seven more tools, Telegram alerts when a bank stays down, and sync and backup fixes.",
      highlights: [
        "Altshuler Shaham, Phoenix savings and pension, and Excellence Trade sync on their own, each product as its own asset.",
        "MCP stays read-only while the app lock is on and gains seven more tools.",
        "Telegram reminds you when a bank connection stays down, and One Zero shows the account balance.",
        "Open banking reads long histories page by page, and folder import runs per workspace.",
        "Missed syncs catch up after sleep or restart, with retries and clean interruption handling.",
      ],
    },
    {
      summary:
        "Три новых инвестиционных дома, MCP только для чтения с семью новыми инструментами, уведомления Telegram о недоступном банке и исправления синхронизации и копий.",
      highlights: [
        "Altshuler Shaham, Phoenix и Excellence Trade синхронизируются самостоятельно, каждый продукт как отдельный актив.",
        "MCP остаётся только для чтения при включённой блокировке и получает семь новых инструментов.",
        "Telegram напоминает, если подключение банка не работает, а One Zero показывает баланс счёта.",
        "Open banking читает длинную историю постранично, а импорт из папки работает для каждого пространства.",
        "Пропущенные синхронизации догоняют после сна или перезапуска, с повторами и корректной обработкой сбоя.",
      ],
    },
  ),
  R(
    "0.4.0",
    "2026-11-22",
    {
      summary:
        "Docker שומר את הנתונים בנפח קבוע, האתר מקבל דמו חי ציבורי, ונתיבי התאמה לגרסאות עתיקות מוסרים.",
      highlights: [
        "התקנת Docker קיימת מעבירה את הנתונים לנפח `penny-data` פעם אחת, ורק אחרי שהאפליקציה עולה בריאה.",
        "דמו חי ציבורי ב-Vercel עם משק בית מדומה שמאפס את עצמו ואינו נוגע בבנק, ב-AI או בטלגרם.",
        "האתר מסביר מה Penny עושה, משווה לאפליקציות בישראל עם מקורות, ומציין מה עוד לא מספיק טוב.",
      ],
    },
    {
      summary:
        "Docker keeps data in a persistent volume, the site gets a public live demo, and compatibility paths older than 0.1.0 are removed.",
      highlights: [
        "Upgrading a Docker install moves data into a `penny-data` volume once, and removes the old volume only after the app is healthy.",
        "A public live demo on Vercel with a made-up household that resets itself and touches no bank, AI or Telegram.",
        "The website explains what Penny does, compares it with Israeli money apps with sources, and lists what is not good enough yet.",
      ],
    },
    {
      summary:
        "Docker хранит данные в постоянном томе, сайт получает публичное живое демо, а пути совместимости старых версий удалены.",
      highlights: [
        "Обновление Docker один раз переносит данные в том `penny-data` и удаляет старый том только после успешного запуска.",
        "Публичное демо на Vercel с вымышленным домохозяйством, которое само сбрасывается и не обращается к банку, AI или Telegram.",
        "Сайт объясняет возможности Penny, сравнивает с израильскими приложениями со ссылками и перечисляет недостатки.",
      ],
    },
  ),
  R(
    "0.3.0",
    "2026-11-22",
    {
      summary:
        "שלוש מיגרציות חדשות: דפי חשבון מ-PDF ותמונה, זיכרון מיפוי עמודות, הוספה מהירה מהטלפון וניקוי כפילויות.",
      highlights: [
        "קוראים דף חשבון מ-PDF או מתמונה אל אותה תצוגה מקדימה עם חשבון, כפילויות, קטגוריות וביטול.",
        "החשיפה זוכרת עמודות שמיפיתם קודם, והיסטוריית ייבוא מציגה כל ייבוא עם ביטול.",
        "מפתח נפרד לכל טלפון להוספת הוצאה מקיצור דרך, וקוד QR לגישה מהטלפון.",
        "הודעות כרטיס דרך טלגרם מתמזגות עם שורת הבנק בפעם הבאה, ומסך ניקוי מטפל בכפילויות, חיובים שלא נסגרו ותיאורים מעוררי ספק.",
      ],
    },
    {
      summary:
        "Three migrations: PDF and image statements, remembered column mappings, quick add from the phone and a cleanup screen.",
      highlights: [
        "Read a bank or card statement from a PDF or a photo into the same preview with account, duplicates, categories and undo.",
        "Import remembers columns you mapped before, and import history lists every import with undo.",
        "A separate revocable key per phone for quick add from a shortcut, and a QR code for phone access.",
        "Card texts through Telegram merge with the bank's row on the next sync, and a cleanup screen handles duplicates, unsettled charges and vague descriptions.",
      ],
    },
    {
      summary:
        "Три миграции: выписки из PDF и фото, запоминание столбцов, быстрый ввод с телефона и экран очистки.",
      highlights: [
        "Чтение банковской или карточной выписки из PDF или фото в тот же предпросмотр со счётом, дублями, категориями и отменой.",
        "Импорт запоминает ранее сопоставленные столбцы, а история показывает каждый импорт с отменой.",
        "Отдельный отзываемый ключ для каждого телефона и QR-код для доступа с телефона.",
        "SMS-сообщения о списаниях через Telegram сливаются со строкой банка при следующей синхронизации, а экран очистки разбирает дубли и неясные описания.",
      ],
    },
  ),
  R(
    "0.2.1",
    "2026-11-22",
    {
      summary:
        "תיקוני אבטחה, פרטיות והתקנה: קישורים בדסקטופ, עדכונים חתומים, בידוד מרחבי עבודה והרשאות.",
      highlights: [
        "האפליקציה בודקת את המקור האמיתי של קישור לפני פתיחה, ומעבירה רק קישורי רשת ומייל למערכת.",
        "עדכון ב-Windows מותקן רק כשסכום הביקורת נמצא ברשימה חתומה במפתח השחרור.",
        "תנועה יכולה לקבל קטגוריה רק ממרחב העבודה שלה, ונוסחאות בטבלה מנוטרלות בייצוא CSV.",
        "גיבוי משוחזר אינו שומר טלגרם או נתיב תיקיית ייבוא; בנקאות פתוחה שולחת טוקן רק ב-HTTPS; סיסמאות ויומנים מוסתרים טוב יותר.",
        "ספק AI בענן דורש הסכמה מפורשת.",
      ],
    },
    {
      summary:
        "Security, privacy and install fixes: desktop links, signed updates, workspace isolation and permissions.",
      highlights: [
        "The app checks a link's real origin before opening it inside the window, and only hands web and mail links to the system.",
        "Windows installs an update only when the checksum list carries a valid signature from the release key.",
        "A transaction can only take a category from its own workspace, and spreadsheet-like text is neutralised in CSV exports.",
        "A restored backup no longer keeps its Telegram link or import-folder path; open banking sends its token over HTTPS only; secrets are redacted better in logs.",
        "Turning on a cloud AI provider asks for explicit consent.",
      ],
    },
    {
      summary:
        "Исправления безопасности, приватности и установки: ссылки на компьютере, подписанные обновления, изоляция пространств и права доступа.",
      highlights: [
        "Приложение проверяет реальный источник ссылки перед открытием в окне и передаёт системе только веб- и почтовые ссылки.",
        "Windows ставит обновление только если список контрольных сумм подписан ключом выпуска.",
        "Операция может получить категорию только из своего пространства, а похожие на формулы ячейки обезвреживаются в CSV.",
        "Восстановленная копия больше не хранит ссылку Telegram и путь папки импорта; open banking передаёт токен только по HTTPS; секреты лучше скрываются в журналах.",
        "Включение облачного AI требует явного согласия.",
      ],
    },
  ),
  R(
    "0.2.0",
    "2026-11-21",
    {
      summary:
        "המהפך הגדול: מראה חדש בשלוש ערכות נושא, „כסף על השולחן”, לוח מלא, כל החשבונות במקום אחד, פיצול עם אנשים ותקציב מעטפות — ועוד.",
      highlights: [
        "מראה חדש עם שלוש ערכות נושא, תפריט צד קבוע, סרגל עליון אחד עם חיפוש, הוספה, סנכרון, התראות והגדרות.",
        "„כסף על השולחן”: מספר שנתי אחד לכל מה שהבדיקות מצאו — עמלות, רבית מינוס, מט״ח, מנויים, כסף לא פעיל, החזר מס, דמי פנסיה וביטוחים חופפים — עם מה לעשות וסימון כבוצע.",
        "לוח בית מלא באריחים שאפשר להסתיר, עץ חשבונות עם סכומים לפי קבוצה ודף לכל חשבון, הלוואות, השקעות ועסקאות פרטיות.",
        "פיצול הוצאות עם אנשים והתחשבנות לפי אדם, תקציב מעטפות, מצב חודש לפי יום משכורת ותקציב לפי חבר משק בית.",
        "מעקב ניקוד אשראי, עדכון עצמי ל-Windows, קטגוריזציה בלי AI לפי מילון וזיכרון סוחרים, ו„למה ההוצאה השתנתה” לפי סוחר.",
        "תיקוני נכונות: חיובים בראש חודש, חיובי Max שלא נספרים פעמיים, תוכניות תשלומים ותחזיות כרטיס.",
        "אזור ביטוחים, פנסיה, בנקאות פתוחה, טלגרם, גיבוי מוצפן אוטומטי, קובץ תמיכה, ייצוא OFX ודמו עשיר.",
      ],
    },
    {
      summary:
        "The big overhaul: a new look with three themes, Money on the table, a full dashboard, all accounts in one place, splitting with people and envelope budgeting — and more.",
      highlights: [
        "A new look with three themes, a fixed side menu, one top bar with search, add, sync, notifications and settings.",
        "Money on the table: one yearly figure for everything the checks found — fees, overdraft interest, foreign currency, subscriptions, idle cash, tax refund, pension and study-fund fees and overlapping insurance — with what to do and a done mark.",
        "A full dashboard of show-or-hide tiles, an accounts tree with group totals and a page per account, loans, investments and private venture deals.",
        "Splitting expenses with people and settling per person, envelope budgeting, a month that can start on salary day and budgets per member.",
        "Credit score tracking, Windows self-update, categorisation without AI from a merchant dictionary and memory, and “why spending changed” per merchant.",
        "Correctness fixes: charges on the 1st, Max bills not counted twice, installments and card forecasts.",
        "Insurance, pension, open banking, Telegram, automatic encrypted backups, a support file, OFX export and a richer demo.",
      ],
    },
    {
      summary:
        "Большое обновление: новый вид с тремя темами, «Деньги на столе», полная панель, все счета в одном месте, разделение расходов и бюджеты-конверты — и многое другое.",
      highlights: [
        "Новый вид с тремя темами, постоянное боковое меню и одна верхняя панель с поиском, добавлением, синхронизацией, уведомлениями и настройками.",
        "«Деньги на столе»: одна годовая сумма по всем находкам — комиссии, процент овердрафта, валюта, подписки, простаивающие деньги, возврат налога, комиссии пенсии и пересечения страховок — с действием и отметкой о выполнении.",
        "Полная панель с настраиваемыми плитками, дерево счетов с итогами по группам и страница каждого счёта, кредиты, инвестиции и частные сделки.",
        "Разделение расходов с людьми и расчёт по каждому, бюджеты-конверты, месяц с зарплатного дня и бюджеты по участникам.",
        "Отслеживание кредитного рейтинга, самообновление Windows, категоризация без AI по словарю и памяти продавцов и «почему расходы изменились» по продавцам.",
        "Исправления: списания первого числа, счета Max без двойного учёта, рассрочки и прогнозы карт.",
        "Страхование, пенсия, open banking, Telegram, автоматические зашифрованные копии, файл поддержки, экспорт OFX и более богатое демо.",
      ],
    },
  ),
  R(
    "0.1.0",
    "2026-11-14",
    {
      summary: "הגרסה הציבורית הראשונה של Penny.",
      highlights: [
        "תוכנה מקומית בקוד פתוח לניהול כספי משק הבית.",
        "הנתונים נשמרים אצלכם, לא בשרת של הפרויקט.",
      ],
    },
    {
      summary: "The first public release of Penny.",
      highlights: [
        "Local open-source software for managing household finances.",
        "Your data stays with you, not on a project server.",
      ],
    },
    {
      summary: "Первый публичный выпуск Penny.",
      highlights: [
        "Локальная программа с открытым кодом для управления финансами домохозяйства.",
        "Ваши данные остаются у вас, а не на сервере проекта.",
      ],
    },
  ),
];

export default RELEASES;
