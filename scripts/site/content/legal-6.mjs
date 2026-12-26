// Trust-adjacent pages: about, contact, status, pricing, verify, licenses, roadmap. Rendered by build-trust.mjs.
const P = (slug, updated, version, he, en, ru) => ({ slug, updated, version, he, en, ru });
// Yearly prices of the paid plans, as listed on compare.html (checked 22 November 2026). One source for all three languages.
const PRICE_ROWS = [
  { name: "RiseUp", perYear: 528 },
  { name: "Moneytor", perYear: 490, plan: "premium" },
  { name: "FamilyBiz", perYear: 349.9, plan: "premium" },
  { name: "Shavve", perYear: 199, plan: "pro" },
];

const PAGES = [
  P(
    "about",
    "2026-12-16",
    "1.0",
    {
      title: "אודות Penny",
      desc: "מי מחזיק ב-Penny, למה היא נבנתה, איך היא ממומנת, אילו שפות יש ואיך מאמתים את הטענות.",
      h1: "אודות Penny",
      lead: "Penny נבנתה על ידי מחזיק יחיד בישראל, מתוך רצון שנתוני הכסף של משק בית יישארו אצל משק הבית. זו תמצית מי, למה ואיך.",
      short: [
        "מחזיק יחיד, ישראלי, בלי חברה ובלי רישיון פיננסי.",
        "המימון: תרומות, שותפים אופציונליים ועבודה עצמית.",
        "האתר והאפליקציה פתוחים תחת MIT.",
        "אפשר לאמת כל טענה ב-GitHub ובמרכז האמון.",
      ],
      sections: [
        {
          h: "מי",
          html: "<p>Penny מפותחת ומתוחזקת על ידי מחזיק יחיד בישראל (Sergey-Bar). אין חברה, אין צוות משפטי ואין רישיון של מוסד פיננסי. זו הסיבה שהמסמכים באתר כתובים בזהירות ואינם מוצגים כביקורת משפטית.</p>",
        },
        {
          h: "למה",
          html: "<p>רוב הכלים הפיננסיים דורשים מסירת נתונים לשרת. Penny בונה את ההפך: מסד מקומי, גיבוי שאתם שולטים בו, וספירה מצומצמת שאפשר לכבות. המטרה היא תמונה אחת של משק הבית, לא עוד חשבון ענן.</p>",
        },
        {
          h: "מימון ושקיפות",
          html: "<p>הפרויקט מתקיים מעבודה עצמית, תרומות אופציונליות וקישורי שותפים מסומנים. תשלום שותף אינו משפיע על סינון, דירוג או המלצה. אין פרסומות באתר ואין מכירת מידע.</p>",
        },
        {
          h: "שפות",
          html: '<p>האתר זמין בעברית, אנגלית ורוסית. עמודי התוכן והמחשבונים תורגמו לרוסית בעזרת כלי תרגום, עם הערת "תרגום אוטומטי" בכל עמוד; עברית ואנגלית נכתבות ביד. סקירה אנושית של המונחים הפיננסיים ברוסית נמשכת.</p>',
        },
        {
          h: "איך מאמתים",
          html: '<p>קוד המקור ב-<a href="https://github.com/Sergey-Bar/Penny">GitHub</a>, הגרסאות עם חתימות, והראיות מרוכזות ב<a href="trust.html">מרכז האמון</a>. אם טענה חסרה מקור, אפשר לפתוח תקלה.</p>',
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אתם יכולים לבדוק את הקוד, להריץ אותו לבד, ולתרום. אין כאן הבטחה של מוצר ארגוני — יש תוכנה קטנה ושקופה.</p>",
        },
      ],
      related: ["trust", "pricing", "contact"],
    },
    {
      title: "About Penny",
      desc: "Who maintains Penny, why it was built, how it is funded, which languages exist and how to verify the claims.",
      h1: "About Penny",
      lead: "Penny is built by one maintainer in Israel, from a wish that a household's money data stay with the household. This is who, why and how.",
      short: [
        "One Israeli maintainer, no company, no financial licence.",
        "Funding: donations, optional partners and own work.",
        "The site and app are open under MIT.",
        "Every claim can be checked on GitHub and in the trust center.",
      ],
      sections: [
        {
          h: "Who",
          html: "<p>Penny is developed and maintained by one person in Israel (Sergey-Bar). There is no company, no legal team and no financial-institution licence. That is why the documents here are written conservatively and are not presented as a legal audit.</p>",
        },
        {
          h: "Why",
          html: "<p>Most financial tools ask you to hand data to a server. Penny builds the opposite: a local database, backups you control, and a small optional count you can turn off. The goal is one household picture, not another cloud account.</p>",
        },
        {
          h: "Funding and transparency",
          html: "<p>The project runs on own work, optional donations and marked affiliate links. A partner payment does not affect filtering, ranking or a recommendation. There are no ads and no sale of information.</p>",
        },
        {
          h: "Languages",
          html: '<p>The site is available in Hebrew, English and Russian. Product and calculator pages were translated with a translation service and carry an "automatic translation" note on every page; Hebrew and English are written by hand. Human review of the Russian financial terms is ongoing.</p>',
        },
        {
          h: "How to verify",
          html: '<p>Source code on <a href="https://github.com/Sergey-Bar/Penny">GitHub</a>, signed releases, and evidence collected in the <a href="trust.html">trust center</a>. If a claim lacks a source, open an issue.</p>',
        },
        {
          h: "What this means for you",
          html: "<p>You can read the code, run it yourself and contribute. There is no enterprise product promise here — there is small, transparent software.</p>",
        },
      ],
      related: ["trust", "pricing", "contact"],
    },
    {
      title: "О Penny",
      desc: "Кто сопровождает Penny, зачем она создана, как финансируется, какие есть языки и как проверить утверждения.",
      h1: "О Penny",
      lead: "Penny создаёт один сопровождающий в Израиле, из желания, чтобы данные о деньгах домохозяйства оставались у домохозяйства. Здесь — кто, зачем и как.",
      short: [
        "Один сопровождающий из Израиля, без компании и финансовой лицензии.",
        "Финансирование: пожертвования, необязательные партнёры и собственный труд.",
        "Сайт и приложение открыты под MIT.",
        "Любое утверждение можно проверить на GitHub и в центре доверия.",
      ],
      sections: [
        {
          h: "Кто",
          html: "<p>Penny разрабатывает и сопровождает один человек в Израиле (Sergey-Bar). Нет компании, юридической команды и лицензии финансового учреждения. Поэтому документы здесь написаны осторожно и не выдаются за юридический аудит.</p>",
        },
        {
          h: "Зачем",
          html: "<p>Большинство финансовых инструментов просят отдать данные серверу. Penny делает наоборот: локальная база, резервные копии под вашим контролем и небольшой необязательный счётчик, который можно отключить. Цель — единая картина домохозяйства, а не ещё одна облачная учётная запись.</p>",
        },
        {
          h: "Финансирование и прозрачность",
          html: "<p>Проект существует за счёт собственного труда, необязательных пожертвований и помеченных партнёрских ссылок. Партнёрская оплата не влияет на фильтрацию, рейтинг или рекомендацию. Рекламы и продажи сведений нет.</p>",
        },
        {
          h: "Языки",
          html: "<p>Сайт доступен на иврите, английском и русском. Продуктовые страницы и калькуляторы переведены сервисом перевода и несут пометку «Автоматический перевод» на каждой странице; иврит и английский написаны вручную. Проверка русских финансовых терминов носителем продолжается.</p>",
        },
        {
          h: "Как проверить",
          html: '<p>Исходный код на <a href="https://github.com/Sergey-Bar/Penny">GitHub</a>, подписанные выпуски и доказательства в <a href="trust.html">центре доверия</a>. Если у утверждения нет источника, откройте issue.</p>',
        },
        {
          h: "Что это значит для вас",
          html: "<p>Вы можете читать код, запускать его и участвовать. Обещания корпоративного продукта здесь нет — есть небольшая прозрачная программа.</p>",
        },
      ],
      related: ["trust", "pricing", "contact"],
    },
  ),
  P(
    "contact",
    "2026-12-21",
    "1.1",
    {
      title: "יצירת קשר",
      desc: "איך ליצור קשר עם Penny: תמיכה ב-GitHub Issues, קהילה בטלגרם ובדיסקורד, פרטיות, אבטחה, זמני תגובה ומה לא לשלוח.",
      h1: "יצירת קשר",
      lead: "אין מוקד טלפוני ואין דואר שיווקי. יש ערוצים פתוחים, וציפיות תגובה סבירות.",
      short: [
        "תמיכה ושאלות: GitHub Issues.",
        "קהילת משתמשים ומפתחים: טלגרם ודיסקורד.",
        "אבטחה: GitHub Security Advisories.",
        "אל תשלחו סיסמאות בנק, דפי חשבון או נתונים פיננסיים.",
        "אין SLA; התגובה היא בהתנדבות.",
      ],
      sections: [
        {
          h: "תמיכה ושאלות",
          html: '<p>פתחו <a href="https://github.com/Sergey-Bar/Penny/issues">Issue</a> עם הדף, הדפדפן, הגרסה והשלב. שאלות על התקנה, סנכרון, ייבוא או נתונים מתקבלות שם.</p>',
        },
        {
          h: "קהילת משתמשים ומפתחים",
          html: '<p>קבוצת הטלגרם ושרת הדיסקורד המשותפים למשתמשים ולמפתחים. שם אפשר לשאול, להציע רעיונות ולדבר על Penny.</p><ul><li><a href="https://t.me/+BVmk9Ai6pwUxNGRk" target="_blank" rel="noopener noreferrer">קהילה בטלגרם</a></li><li><a href="https://discord.gg/uazs6VBD8" target="_blank" rel="noopener noreferrer">קהילה בדיסקורד</a></li></ul>',
        },
        {
          h: "פרטיות",
          html: "<p>לשאלות פרטיות, כתבו ב-Issue בלי נתונים אישיים, או השתמשו ב-<code>privacy@</code> אם הכתובת זמינה. אין חשבון אצלנו, ולכן אין שחזור סיסמה או גישה לנתונים.</p>",
        },
        {
          h: "אבטחה",
          html: '<p>דווחו על פגיעות ב-<a href="https://github.com/Sergey-Bar/Penny/security/advisories/new">GitHub Security Advisories</a>. פרטים ב<a href="security.html">מדיניות האבטחה</a>.</p>',
        },
        {
          h: "זמני תגובה",
          html: "<p>אנחנו משתדלים לאשר קבלה תוך 3 ימי עבודה ולמיין לפי חומרה. אין SLA ואין מוקד 24/7. אל תסתמכו על התגובה לצורך תשלום דחוף.</p>",
        },
        {
          h: "מה לא לשלוח",
          html: "<p>אל תשלחו סיסמאות, קודי חד-פעמי, מספרי חשבון, דפי בנק, צילומי מסך עם סכומים או קובץ נתונים. אם צריך אבחון, השתמשו בקובץ האבחון של האפליקציה, שאינו כולל סכומים או שמות.</p>",
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>הערוץ הציבורי הוא המקום הנכון לרוב הבעיות, והוא גם עוזר לאחרים. למידע רגיש, העדיפו דיווח אבטחה פרטי.</p>",
        },
      ],
      related: ["trust", "security", "privacy"],
    },
    {
      title: "Contact",
      desc: "How to contact Penny: support on GitHub Issues, the Telegram and Discord community, privacy, security, response expectations and what not to send.",
      h1: "Contact",
      lead: "There is no call centre and no marketing email. There are open channels and reasonable response expectations.",
      short: [
        "Support and questions: GitHub Issues.",
        "User and developer community: Telegram and Discord.",
        "Security: GitHub Security Advisories.",
        "Do not send bank passwords, statements or financial data.",
        "There is no SLA; responses are voluntary.",
      ],
      sections: [
        {
          h: "Support and questions",
          html: '<p>Open an <a href="https://github.com/Sergey-Bar/Penny/issues">issue</a> with the page, browser, version and step. Questions about install, sync, import or data belong there.</p>',
        },
        {
          h: "User and developer community",
          html: '<p>A shared Telegram group and Discord server for users and developers. Ask questions, suggest ideas and talk about Penny.</p><ul><li><a href="https://t.me/+BVmk9Ai6pwUxNGRk" target="_blank" rel="noopener noreferrer">Telegram community</a></li><li><a href="https://discord.gg/uazs6VBD8" target="_blank" rel="noopener noreferrer">Discord community</a></li></ul>',
        },
        {
          h: "Privacy",
          html: "<p>For privacy questions, open an issue without personal data, or use <code>privacy@</code> if the address is available. There is no account with us, so there is no password reset or access to data.</p>",
        },
        {
          h: "Security",
          html: '<p>Report a vulnerability through <a href="https://github.com/Sergey-Bar/Penny/security/advisories/new">GitHub Security Advisories</a>. Details in the <a href="security.html">security policy</a>.</p>',
        },
        {
          h: "Response expectations",
          html: "<p>We aim to acknowledge within 3 working days and triage by severity. There is no SLA and no 24/7 desk. Do not rely on a reply for an urgent payment.</p>",
        },
        {
          h: "What not to send",
          html: "<p>Do not send passwords, one-time codes, account numbers, bank statements, screenshots with amounts or the data file. If diagnostics are needed, use the app's diagnostic file, which excludes amounts and names.</p>",
        },
        {
          h: "What this means for you",
          html: "<p>The public channel is the right place for most problems, and it helps others. For sensitive information, prefer a private security report.</p>",
        },
      ],
      related: ["trust", "security", "privacy"],
    },
    {
      title: "Контакты",
      desc: "Как связаться с Penny: поддержка в GitHub Issues, сообщество в Telegram и Discord, конфиденциальность, безопасность, сроки ответа и что не отправлять.",
      h1: "Контакты",
      lead: "Нет колл-центра и маркетинговой почты. Есть открытые каналы и разумные сроки ответа.",
      short: [
        "Поддержка и вопросы: GitHub Issues.",
        "Сообщество пользователей и разработчиков: Telegram и Discord.",
        "Безопасность: GitHub Security Advisories.",
        "Не отправляйте банковские пароли, выписки и финансовые данные.",
        "SLA нет; ответы добровольные.",
      ],
      sections: [
        {
          h: "Поддержка и вопросы",
          html: '<p>Откройте <a href="https://github.com/Sergey-Bar/Penny/issues">issue</a>, указав страницу, браузер, версию и шаг. Вопросы об установке, синхронизации, импорте и данных — туда.</p>',
        },
        {
          h: "Сообщество пользователей и разработчиков",
          html: '<p>Общая группа в Telegram и сервер в Discord для пользователей и разработчиков. Задавайте вопросы, предлагайте идеи и обсуждайте Penny.</p><ul><li><a href="https://t.me/+BVmk9Ai6pwUxNGRk" target="_blank" rel="noopener noreferrer">Сообщество в Telegram</a></li><li><a href="https://discord.gg/uazs6VBD8" target="_blank" rel="noopener noreferrer">Сообщество в Discord</a></li></ul>',
        },
        {
          h: "Конфиденциальность",
          html: "<p>По вопросам конфиденциальности откройте issue без персональных данных или напишите на <code>privacy@</code>, если адрес доступен. У нас нет учётной записи, поэтому нет сброса пароля и доступа к данным.</p>",
        },
        {
          h: "Безопасность",
          html: '<p>Сообщите об уязвимости через <a href="https://github.com/Sergey-Bar/Penny/security/advisories/new">GitHub Security Advisories</a>. Подробности — в <a href="security.html">политике безопасности</a>.</p>',
        },
        {
          h: "Сроки ответа",
          html: "<p>Мы стремимся подтвердить получение за 3 рабочих дня и отсортировать по серьёзности. SLA и круглосуточной поддержки нет. Не полагайтесь на ответ для срочного платежа.</p>",
        },
        {
          h: "Что не отправлять",
          html: "<p>Не отправляйте пароли, одноразовые коды, номера счетов, банковские выписки, скриншоты с суммами или файл данных. Если нужна диагностика, используйте диагностический файл приложения — без сумм и имён.</p>",
        },
        {
          h: "Что это значит для вас",
          html: "<p>Публичный канал подходит для большинства проблем и помогает другим. Для чувствительной информации выбирайте приватный отчёт о безопасности.</p>",
        },
      ],
      related: ["trust", "security", "privacy"],
    },
  ),
  P(
    "status",
    "2026-12-16",
    "1.0",
    {
      title: "מצב השירות",
      desc: "ל-Penny אין שירות מרכזי. מה יכול להיכשל: GitHub, הדמו, בדיקת עדכון, נתוני שוק, AI וטלגרם. בלי SLA.",
      h1: "מצב השירות",
      lead: 'ל-Penny אין שרת מרכזי שמחזיק את הנתונים שלכם. לכן אין "מצב מערכת" אחד, אבל יש תלויות חיצוניות שאפשר לבדוק.',
      short: [
        "אין שירות מרכזי ואין מסד נתונים שלנו.",
        "GitHub מארח את האתר וההורדות.",
        "נתוני שוק, AI וטלגרם תלויים בספק.",
        "אין SLA ואין פיצוי.",
      ],
      sections: [
        {
          h: "מה לא תלוי בנו",
          html: "<p>האפליקציה רצה מקומית. אם GitHub נופל, האפליקציה ממשיכה לעבוד, למעט בדיקת עדכון והורדות. אם ספק AI נופל, AI מפסיק; שאר האפליקציה ממשיכה.</p>",
        },
        {
          h: "מה יכול להיכשל",
          html: "<ul><li>GitHub Pages/API — האתר, ההורדות ובדיקת הגרסה.</li><li>קולקטור הספירה (Cloudflare) — ספירה בלבד; אין השפעה על הנתונים.</li><li>נתוני שוק — שערים ומדדים.</li><li>ספק AI או Telegram — רק אם הפעלתם.</li><li>הדמו הציבורי — לא הנתונים שלכם.</li></ul>",
        },
        {
          h: "איך בודקים",
          html: '<p>בדקו את <a href="https://www.githubstatus.com">סטטוס GitHub</a> ואת סטטוס הספק הרלוונטי. אם ההורדה נכשלה, נסו שוב או הורידו מגרסה קודמת.</p>',
        },
        {
          h: "תקלות ואירועים",
          html: "<p>אין היסטוריית אירועים פומבית נפרדת. תקלות מדווחות ב-GitHub Issues, ודיווחי אבטחה מטופלים בערוץ הפרטי. אין התחייבות לזמן תיקון.</p>",
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אם האתר למטה, האפליקציה עדיין עובדת. אם נתוני שוק חסרים, המספרים באפליקציה נשארים; רק העדכון נעצר.</p>",
        },
      ],
      related: ["trust", "security", "contact"],
    },
    {
      title: "Service status",
      desc: "Penny has no central service. What can fail: GitHub, the demo, update check, market data, AI and Telegram. No SLA.",
      h1: "Service status",
      lead: "Penny has no central server holding your data. So there is no single status page, but there are external dependencies you can check.",
      short: [
        "No central service and no database of ours.",
        "GitHub hosts the site and downloads.",
        "Market data, AI and Telegram depend on their provider.",
        "No SLA and no compensation.",
      ],
      sections: [
        {
          h: "What does not depend on us",
          html: "<p>The app runs locally. If GitHub is down, the app keeps working, except the update check and downloads. If an AI provider is down, AI stops; the rest of the app keeps working.</p>",
        },
        {
          h: "What can fail",
          html: "<ul><li>GitHub Pages/API — the site, downloads and version check.</li><li>The usage collector (Cloudflare) — the count only; no effect on your data.</li><li>Market data — rates and indices.</li><li>An AI provider or Telegram — only if you enabled it.</li><li>The public demo — not your data.</li></ul>",
        },
        {
          h: "How to check",
          html: '<p>Check <a href="https://www.githubstatus.com">GitHub status</a> and the status of the relevant provider. If a download failed, retry or use the previous release.</p>',
        },
        {
          h: "Incidents",
          html: "<p>There is no separate public incident history. Bugs are reported in GitHub Issues, and security reports are handled privately. There is no commitment to a fix time.</p>",
        },
        {
          h: "What this means for you",
          html: "<p>If the site is down, the app still works. If market data is missing, the figures in the app remain; only the refresh stops.</p>",
        },
      ],
      related: ["trust", "security", "contact"],
    },
    {
      title: "Статус сервиса",
      desc: "У Penny нет центрального сервиса. Что может отказать: GitHub, демо, проверка обновлений, рыночные данные, AI и Telegram. Без SLA.",
      h1: "Статус сервиса",
      lead: "У Penny нет центрального сервера с вашими данными. Поэтому нет единой страницы статуса, но есть внешние зависимости, которые можно проверить.",
      short: [
        "Нет центрального сервиса и нашей базы данных.",
        "GitHub размещает сайт и загрузки.",
        "Рыночные данные, AI и Telegram зависят от поставщика.",
        "SLA и компенсации нет.",
      ],
      sections: [
        {
          h: "Что не зависит от нас",
          html: "<p>Приложение работает локально. Если GitHub недоступен, приложение продолжает работать, кроме проверки обновлений и загрузок. Если поставщик AI недоступен, AI останавливается; остальное работает.</p>",
        },
        {
          h: "Что может отказать",
          html: "<ul><li>GitHub Pages/API — сайт, загрузки и проверка версии.</li><li>Сборщик счётчика (Cloudflare) — только счётчик; на ваши данные не влияет.</li><li>Рыночные данные — курсы и индексы.</li><li>Поставщик AI или Telegram — только если включили.</li><li>Публичное демо — не ваши данные.</li></ul>",
        },
        {
          h: "Как проверить",
          html: '<p>Проверьте <a href="https://www.githubstatus.com">статус GitHub</a> и статус нужного поставщика. Если загрузка не удалась, повторите или возьмите предыдущий выпуск.</p>',
        },
        {
          h: "Инциденты",
          html: "<p>Отдельной публичной истории инцидентов нет. Ошибки сообщаются в GitHub Issues, отчёты о безопасности обрабатываются приватно. Обязательства по времени исправления нет.</p>",
        },
        {
          h: "Что это значит для вас",
          html: "<p>Если сайт недоступен, приложение работает. Если рыночных данных нет, цифры в приложении остаются; останавливается только обновление.</p>",
        },
      ],
      related: ["trust", "security", "contact"],
    },
  ),
  P(
    "pricing",
    "2026-12-16",
    "1.0",
    {
      title: "מחיר",
      desc: 'Penny חינמית: 0 ש"ח, רישיון MIT, בלי מנוי. עלויות אופציונליות: AI בענן, אחסון, חשמל. אין עלויות נסתרות.',
      h1: "מחיר",
      lead: "Penny עצמה חינמית. אין מנוי ואין תשלום חובה. יש עלויות אופציונליות של ספקים חיצוניים.",
      price: {
        label: "המחיר של Penny",
        own: "0 ₪",
        ownNote: "לשנה, לכל משק הבית. בלי מנוי, בלי כרטיס אשראי ובלי הרשמה.",
        cta: "הורדה בחינם",
        othersTitle: "מחיר לשנה באפליקציות בתשלום",
        plans: { premium: "פרימיום", pro: "Pro" },
        rows: PRICE_ROWS,
        note: "נבדק ב-22 בנובמבר 2026, לפי המחירון באתר של כל שירות. לחלק מהשירותים יש גם מסלול חינמי מוגבל, ויש שירותים חינמיים נוספים.",
        compare: "להשוואה המלאה",
      },
      short: [
        'התוכנה: 0 ש"ח, רישיון MIT.',
        "אין מנוי, אין תשלום חובה ואין נעילה.",
        "AI בענן, אחסון וגיבוי ענן — בתשלום הספק.",
        "קישורי שותפים מסומנים ולא משפיעים על דירוג.",
      ],
      sections: [
        {
          h: "מה כלול",
          html: "<p>התוכנה, האתר והמחשבונים חינמיים. אפשר להוריד, להריץ, לשנות ולהפיץ תחת MIT, בלי תשלום לפרויקט.</p>",
        },
        {
          h: "עלויות אופציונליות",
          html: "<ul><li>ספק AI בענן — לפי השימוש אצל הספק.</li><li>אחסון או שרת אם מריצים Docker בענן.</li><li>גיבוי ענן — לפי הספק.</li><li>חשמל ומחשב.</li></ul>",
        },
        {
          h: "למה חינם",
          html: "<p>הפרויקט קטן וממומן מתרומות, שותפים אופציונליים ועבודה עצמית. אין פרסומות ואין מכירת מידע. המודל לא דורש נעילה.</p>",
        },
        {
          h: "שותפים",
          html: "<p>חלק מהקישורים באתר הם קישורי שותפים. אנחנו עשויים לקבל תשלום על פעולה, אבל הדירוג והסינון אינם מושפעים. הפירוט במדיניות הפרטיות ובעמודי ההשוואה.</p>",
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אם אתם לא משתמשים ב-AI בענן או באחסון חיצוני, העלות היא אפס. אם אתם כן, בדקו את מחיר הספק לפני שימוש.</p>",
        },
      ],
      related: ["about", "trust", "terms"],
    },
    {
      title: "Pricing",
      desc: "Penny is free: ₪0, MIT licence, no subscription. Optional costs: cloud AI, hosting, electricity. No hidden fees.",
      h1: "Pricing",
      lead: "Penny itself is free. There is no subscription and no mandatory payment. Optional third-party costs may apply.",
      price: {
        label: "Penny's price",
        own: "₪0",
        ownNote:
          "per year, for the whole household. No subscription, no credit card and no sign-up.",
        cta: "Free download",
        othersTitle: "Yearly price of paid apps",
        plans: { premium: "Premium", pro: "Pro" },
        rows: PRICE_ROWS,
        note: "Checked on 22 November 2026, from each service's own price list. Some of them also have a limited free plan, and other free services exist.",
        compare: "Full comparison",
      },
      short: [
        "The software: ₪0, MIT licence.",
        "No subscription, no mandatory payment, no lock-in.",
        "Cloud AI, hosting and cloud backup cost their provider's price.",
        "Affiliate links are marked and do not affect ranking.",
      ],
      sections: [
        {
          h: "What is included",
          html: "<p>The software, the site and the calculators are free. You can download, run, modify and distribute under MIT, with no payment to the project.</p>",
        },
        {
          h: "Optional costs",
          html: "<ul><li>A cloud AI provider — priced by the provider.</li><li>Hosting or a server if you run Docker in the cloud.</li><li>Cloud backup — priced by the provider.</li><li>Electricity and a computer.</li></ul>",
        },
        {
          h: "Why free",
          html: "<p>The project is small and funded by donations, optional partners and own work. There are no ads and no sale of information. The model does not require lock-in.</p>",
        },
        {
          h: "Partners",
          html: "<p>Some links on the site are affiliate links. We may be paid for an action, but ranking and filtering are not affected. Details are in the privacy policy and the comparison pages.</p>",
        },
        {
          h: "What this means for you",
          html: "<p>If you do not use cloud AI or external hosting, the cost is zero. If you do, check the provider's price before use.</p>",
        },
      ],
      related: ["about", "trust", "terms"],
    },
    {
      title: "Цена",
      desc: "Penny бесплатна: ₪0, лицензия MIT, без подписки. Необязательные расходы: облачный AI, хостинг, электричество. Без скрытых платежей.",
      h1: "Цена",
      lead: "Сама Penny бесплатна. Подписки и обязательного платежа нет. Возможны необязательные расходы у сторонних поставщиков.",
      price: {
        label: "Цена Penny",
        own: "₪0",
        ownNote: "в год, на всю семью. Без подписки, без банковской карты и без регистрации.",
        cta: "Скачать бесплатно",
        othersTitle: "Цена платных приложений за год",
        plans: { premium: "Премиум", pro: "Pro" },
        rows: PRICE_ROWS,
        note: "Проверено 22 ноября 2026 года по прайс-листу каждого сервиса. У некоторых есть и ограниченный бесплатный тариф; существуют и другие бесплатные сервисы.",
        compare: "Полное сравнение",
      },
      short: [
        "Программа: ₪0, лицензия MIT.",
        "Без подписки, обязательных платежей и привязки.",
        "Облачный AI, хостинг и облачные копии — по цене поставщика.",
        "Партнёрские ссылки помечены и не влияют на рейтинг.",
      ],
      sections: [
        {
          h: "Что включено",
          html: "<p>Программа, сайт и калькуляторы бесплатны. Можно скачать, запускать, изменять и распространять под MIT без оплаты проекту.</p>",
        },
        {
          h: "Необязательные расходы",
          html: "<ul><li>Облачный поставщик AI — по его тарифу.</li><li>Хостинг или сервер, если запускать Docker в облаке.</li><li>Облачная резервная копия — по тарифу поставщика.</li><li>Электричество и компьютер.</li></ul>",
        },
        {
          h: "Почему бесплатно",
          html: "<p>Проект небольшой и финансируется пожертвованиями, необязательными партнёрами и собственным трудом. Рекламы и продажи сведений нет. Модель не требует привязки.</p>",
        },
        {
          h: "Партнёры",
          html: "<p>Некоторые ссылки на сайте — партнёрские. Мы можем получить оплату за действие, но рейтинг и фильтрация не меняются. Подробности — в политике конфиденциальности и на страницах сравнения.</p>",
        },
        {
          h: "Что это значит для вас",
          html: "<p>Если вы не используете облачный AI и внешний хостинг, расходы нулевые. Если используете, проверьте цену поставщика.</p>",
        },
      ],
      related: ["about", "trust", "terms"],
    },
  ),
  P(
    "verify",
    "2026-12-16",
    "1.0",
    {
      title: "אימות הורדה",
      desc: "איך מאמתים הורדה של Penny: sha256sum, חתימה, gh attestation verify, SBOM ואזהרת התקנה לא חתומה.",
      h1: "אימות הורדה",
      lead: "קובץ ההתקנה אינו חתום בקוד. לפני הרצה, אמתו את ה-SHA-256 ואת מקור הגרסה. הפקודות כאן קצרות.",
      short: [
        "השוו SHA-256 ל-SHA256SUMS.txt.",
        "בדקו חתימה ו-SLSA provenance.",
        "SBOM מפרט את התלויות.",
        "אל תריצו קובץ שלא אומת.",
      ],
      sections: [
        {
          h: "הורידו את הקבצים",
          html: "<p>הורידו את קובץ ההתקנה, <code>SHA256SUMS.txt</code> והחתימה מאותו עמוד גרסה. אל תורידו ממירור לא רשמי.</p>",
        },
        {
          h: "חשבו והשוו",
          html: "<pre><code>sha256sum -c SHA256SUMS.txt</code></pre><p>ב-Windows: <code>certutil -hashfile FILE SHA256</code> והשוו ידנית. אם השורה לא תואמת, מחקו את הקובץ.</p>",
        },
        {
          h: "חתימה ו-provenance",
          html: '<pre><code>gh attestation verify FILE --repo Sergey-Bar/Penny</code></pre><p>אם החתימה או ה-provenance לא מתאימים, אל תריצו. פרטים ב-<a href="security.html">מדיניות האבטחה</a>.</p>',
        },
        {
          h: "SBOM",
          html: "<p>ה-SBOM מפרט את התלויות והגרסאות. השתמשו בו כדי לבדוק רכיבים לפני התקנה בסביבה רגישה.</p>",
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אימות לוקח דקה ומצמצם סיכון של קובץ מזויף. אם אינכם יכולים לאמת, השתמשו במחשב נפרד או המתינו לגרסה חתומה.</p>",
        },
      ],
      related: ["security", "risk", "trust"],
    },
    {
      title: "Verify a download",
      desc: "How to verify a Penny download: sha256sum, signature, gh attestation verify, SBOM and the unsigned-installer warning.",
      h1: "Verify a download",
      lead: "The installer is not code-signed. Before running it, verify the SHA-256 and the release source. The commands here are short.",
      short: [
        "Compare the SHA-256 with SHA256SUMS.txt.",
        "Check the signature and SLSA provenance.",
        "The SBOM lists dependencies.",
        "Do not run a file you could not verify.",
      ],
      sections: [
        {
          h: "Download the files",
          html: "<p>Download the installer, <code>SHA256SUMS.txt</code> and the signature from the same release page. Do not use an unofficial mirror.</p>",
        },
        {
          h: "Compute and compare",
          html: "<pre><code>sha256sum -c SHA256SUMS.txt</code></pre><p>On Windows: <code>certutil -hashfile FILE SHA256</code> and compare manually. If the line does not match, delete the file.</p>",
        },
        {
          h: "Signature and provenance",
          html: '<pre><code>gh attestation verify FILE --repo Sergey-Bar/Penny</code></pre><p>If the signature or provenance does not match, do not run it. Details in the <a href="security.html">security policy</a>.</p>',
        },
        {
          h: "SBOM",
          html: "<p>The SBOM lists dependencies and versions. Use it to inspect components before installing in a sensitive environment.</p>",
        },
        {
          h: "What this means for you",
          html: "<p>Verification takes a minute and reduces the risk of a tampered file. If you cannot verify, use a separate computer or wait for a signed release.</p>",
        },
      ],
      related: ["security", "risk", "trust"],
    },
    {
      title: "Проверка загрузки",
      desc: "Как проверить загрузку Penny: sha256sum, подпись, gh attestation verify, SBOM и предупреждение о неподписанном установщике.",
      h1: "Проверка загрузки",
      lead: "Установщик не подписан кодом. Перед запуском проверьте SHA-256 и источник выпуска. Команды здесь короткие.",
      short: [
        "Сравните SHA-256 с SHA256SUMS.txt.",
        "Проверьте подпись и SLSA provenance.",
        "SBOM перечисляет зависимости.",
        "Не запускайте непроверенный файл.",
      ],
      sections: [
        {
          h: "Скачайте файлы",
          html: "<p>Скачайте установщик, <code>SHA256SUMS.txt</code> и подпись с той же страницы выпуска. Не используйте неофициальное зеркало.</p>",
        },
        {
          h: "Вычислите и сравните",
          html: "<pre><code>sha256sum -c SHA256SUMS.txt</code></pre><p>В Windows: <code>certutil -hashfile FILE SHA256</code> и сравните вручную. Если строка не совпадает, удалите файл.</p>",
        },
        {
          h: "Подпись и provenance",
          html: '<pre><code>gh attestation verify FILE --repo Sergey-Bar/Penny</code></pre><p>Если подпись или provenance не совпадают, не запускайте. Подробности — в <a href="security.html">политике безопасности</a>.</p>',
        },
        {
          h: "SBOM",
          html: "<p>SBOM перечисляет зависимости и версии. Используйте его для проверки компонентов перед установкой в чувствительной среде.</p>",
        },
        {
          h: "Что это значит для вас",
          html: "<p>Проверка занимает минуту и снижает риск подменённого файла. Если проверить нельзя, используйте отдельный компьютер или дождитесь подписанного выпуска.</p>",
        },
      ],
      related: ["security", "risk", "trust"],
    },
  ),
  P(
    "licenses",
    "2026-12-16",
    "1.0",
    {
      title: "רישיונות והודעות",
      desc: "רישיון MIT של Penny, תלות PolyForm Noncommercial, הודעות צד שלישי, גופנים וטבלת תלויות.",
      h1: "רישיונות והודעות",
      lead: "הקוד של Penny עצמו ברישיון MIT. רכיב צד שלישי אחד — @sergienko4/israeli-bank-scrapers — מופץ ברישיון PolyForm Noncommercial, שאינו רישיון קוד פתוח ומגביל שימוש מסחרי.",
      short: [
        "Penny: MIT, כולל אחריות מוגבלת.",
        "תלות סקרייפינג אחת: PolyForm Noncommercial (לא קוד פתוח; שימוש מסחרי מוגבל).",
        "גופנים: OFL.",
        "רכיבים: רישיונותיהם; ראו package-lock.json ו-NOTICE.md.",
        "אין אחריות על רכיבי צד שלישי.",
      ],
      sections: [
        {
          h: "MIT",
          html: '<p>הקוד ב-<a href="https://github.com/Sergey-Bar/Penny/blob/main/LICENSE">LICENSE</a>. מותר להשתמש, לשנות ולהפיץ, עם שמירת הודעת הזכויות. אין אחריות.</p>',
        },
        {
          h: "תלות Noncommercial",
          html: '<p><code>@sergienko4/israeli-bank-scrapers</code> (לסקרייפינג Isracard ו-Max) מופץ תחת <a href="https://polyformproject.org/licenses/noncommercial/1.0.0">PolyForm Noncommercial 1.0.0</a>. זהו רישיון source-available, לא רישיון קוד פתוח, והוא מגביל שימוש או הפצה מסחריים. שימוש מסחרי מחייב רישיון נפרד מבעל החבילה. הנוסח המלא והודעת הזכויות ב-<a href="https://github.com/Sergey-Bar/Penny/blob/main/licenses/PolyForm-Noncommercial-1.0.0.txt">licenses/PolyForm-Noncommercial-1.0.0.txt</a>.</p>',
        },
        {
          h: "הודעות צד שלישי",
          html: '<p>הודעות ורישיונות של רכיבים מרוכזים ב-<a href="https://github.com/Sergey-Bar/Penny/blob/main/NOTICE.md">NOTICE.md</a>. הטבלה המלאה נגזרת מ-<code>package-lock.json</code>.</p>',
        },
        {
          h: "גופנים ורכיבים",
          html: "<ul><li>Rubik — SIL Open Font License.</li><li>israeli-bank-scrapers — MIT.</li><li>@sergienko4/israeli-bank-scrapers — PolyForm Noncommercial 1.0.0.</li></ul><p>השמות והסימנים שייכים לבעליהם.</p>",
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אם אתם מפיצים גרסה משלכם, שמרו על ההודעות ועמדו ברישיונות הרכיבים. שימוש או הפצה מסחריים עשויים להיות מוגבלים בגלל תלות ה-Noncommercial. שינוי השם נדרש לפי תנאי השימוש.</p>",
        },
      ],
      related: ["terms", "trust", "about"],
    },
    {
      title: "Licenses and notices",
      desc: "Penny's MIT licence, the PolyForm Noncommercial dependency, third-party notices, fonts and the dependency table.",
      h1: "Licenses and notices",
      lead: "Penny's own code is MIT-licensed. One third-party component — @sergienko4/israeli-bank-scrapers — is under the PolyForm Noncommercial licence, which is not an open-source licence and restricts commercial use.",
      short: [
        "Penny: MIT, with a warranty disclaimer.",
        "One scraping dependency: PolyForm Noncommercial (not open source; commercial use restricted).",
        "Fonts: OFL.",
        "Components: their licences; see package-lock.json and NOTICE.md.",
        "No warranty for third-party components.",
      ],
      sections: [
        {
          h: "MIT",
          html: '<p>The code is in <a href="https://github.com/Sergey-Bar/Penny/blob/main/LICENSE">LICENSE</a>. Use, modify and distribute it, keeping the copyright notice. No warranty.</p>',
        },
        {
          h: "Noncommercial dependency",
          html: '<p><code>@sergienko4/israeli-bank-scrapers</code> (used for Isracard and Max card scraping) is under the <a href="https://polyformproject.org/licenses/noncommercial/1.0.0">PolyForm Noncommercial License 1.0.0</a>. This is a source-available licence, not an open-source licence, and it restricts commercial use and distribution. Commercial use requires a separate licence from the package maintainer. The full text and required notice are in <a href="https://github.com/Sergey-Bar/Penny/blob/main/licenses/PolyForm-Noncommercial-1.0.0.txt">licenses/PolyForm-Noncommercial-1.0.0.txt</a>.</p>',
        },
        {
          h: "Third-party notices",
          html: '<p>Component notices and licences are collected in <a href="https://github.com/Sergey-Bar/Penny/blob/main/NOTICE.md">NOTICE.md</a>. The full table is derived from <code>package-lock.json</code>.</p>',
        },
        {
          h: "Fonts and components",
          html: "<ul><li>Rubik — SIL Open Font License.</li><li>israeli-bank-scrapers — MIT.</li><li>@sergienko4/israeli-bank-scrapers — PolyForm Noncommercial 1.0.0.</li></ul><p>Names and marks belong to their owners.</p>",
        },
        {
          h: "What this means for you",
          html: "<p>If you distribute your own build, keep the notices and comply with component licences. The noncommercial dependency may restrict commercial use or distribution. A rename is required by the terms of use.</p>",
        },
      ],
      related: ["terms", "trust", "about"],
    },
    {
      title: "Лицензии и уведомления",
      desc: "Лицензия MIT Penny, зависимость PolyForm Noncommercial, уведомления третьих сторон, шрифты и таблица зависимостей.",
      h1: "Лицензии и уведомления",
      lead: "Собственный код Penny распространяется по лицензии MIT. Один сторонний компонент — @sergienko4/israeli-bank-scrapers — распространяется по лицензии PolyForm Noncommercial, которая не является открытой и ограничивает коммерческое использование.",
      short: [
        "Penny: MIT, с отказом от гарантий.",
        "Одна зависимость для скрапинга: PolyForm Noncommercial (не открытая лицензия; коммерческое использование ограничено).",
        "Шрифты: OFL.",
        "Компоненты: их лицензии; см. package-lock.json и NOTICE.md.",
        "Гарантий для сторонних компонентов нет.",
      ],
      sections: [
        {
          h: "MIT",
          html: '<p>Код в <a href="https://github.com/Sergey-Bar/Penny/blob/main/LICENSE">LICENSE</a>. Используйте, изменяйте и распространяйте, сохраняя уведомление об авторских правах. Гарантий нет.</p>',
        },
        {
          h: "Зависимость Noncommercial",
          html: '<p><code>@sergienko4/israeli-bank-scrapers</code> (используется для скрапинга Isracard и Max) распространяется по <a href="https://polyformproject.org/licenses/noncommercial/1.0.0">PolyForm Noncommercial License 1.0.0</a>. Это лицензия с доступным исходным кодом (source-available), а не открытая лицензия; она ограничивает коммерческое использование и распространение. Для коммерческого использования требуется отдельная лицензия от сопровождающего пакета. Полный текст и обязательное уведомление — в <a href="https://github.com/Sergey-Bar/Penny/blob/main/licenses/PolyForm-Noncommercial-1.0.0.txt">licenses/PolyForm-Noncommercial-1.0.0.txt</a>.</p>',
        },
        {
          h: "Уведомления третьих сторон",
          html: '<p>Уведомления и лицензии компонентов собраны в <a href="https://github.com/Sergey-Bar/Penny/blob/main/NOTICE.md">NOTICE.md</a>. Полная таблица строится из <code>package-lock.json</code>.</p>',
        },
        {
          h: "Шрифты и компоненты",
          html: "<ul><li>Rubik — SIL Open Font License.</li><li>israeli-bank-scrapers — MIT.</li><li>@sergienko4/israeli-bank-scrapers — PolyForm Noncommercial 1.0.0.</li></ul><p>Названия и знаки принадлежат их владельцам.</p>",
        },
        {
          h: "Что это значит для вас",
          html: "<p>Если вы распространяете свою сборку, сохраняйте уведомления и соблюдайте лицензии компонентов. Зависимость Noncommercial может ограничивать коммерческое использование или распространение. Смена названия требуется условиями использования.</p>",
        },
      ],
      related: ["terms", "trust", "about"],
    },
  ),
  P(
    "roadmap",
    "2026-12-16",
    "1.0",
    {
      title: "מפת דרכים",
      desc: "מפת הדרכים של Penny: עכשיו, הבא, אחר כך, מה נשלח ומה לא נעשה בלי רישיון. אינה התחייבות.",
      h1: "מפת דרכים",
      lead: "מה אנחנו עובדים עליו עכשיו, מה הלאה, ומה במכוון לא נעשה. זו תמצית; המסמך המלא ב-ROADMAP.md.",
      short: [
        "אינה התחייבות לתאריך או לתכולה.",
        "עכשיו: יציבות, פרטיות, תרגום ובדיקות.",
        "הבא: שיפור סנכרון, נגישות ותיעוד.",
        "לא נעשה בלי רישיון: ניהול כספים, תשלומים וייעוץ אישי.",
      ],
      sections: [
        {
          h: "עכשיו",
          html: "<ul><li>ייצוב הסנכרון והייבוא.</li><li>השלמת התיעוד והתרגום.</li><li>בדיקות נגישות וביצועים.</li><li>שקיפות משפטית ואמון.</li></ul>",
        },
        {
          h: "הבא",
          html: "<ul><li>שיפור דיוק התחזית והתקציב.</li><li>הרחבת כיסוי הבנקים והקבצים.</li><li>כלים לפנסיה, מס ומשכנתא.</li><li>סקירה אנושית של התרגום הרוסי ומונחי הכספים.</li></ul>",
        },
        {
          h: "אחר כך",
          html: "<ul><li>שיתוף פעולה בקהילה.</li><li>ממשק תוספים וכלים למפתחים.</li><li>דוחות שקיפות שנתיים.</li></ul>",
        },
        {
          h: "מה נשלח",
          html: '<p>גרסאות שפורסמו מתועדות ב<a href="whats-new.html">מה חדש</a> וב-CHANGELOG.md. אין הבטחה שגרסה עתידית תגיע.</p>',
        },
        {
          h: "מה לא נעשה בלי רישיון",
          html: "<ul><li>החזקת כספים או תשלומים.</li><li>ייעוץ פיננסי אישי או ניהול תיקים.</li><li>בנקאות פתוחה כספק.</li><li>אשראי או ביטוח כסוכן.</li></ul>",
        },
        {
          h: "איך משפיעים",
          html: "<p>פתחו Issue, הצטרפו ל-Discussions, תרמו קוד או תרגום. אין התחייבות לכל בקשה.</p>",
        },
      ],
      related: ["about", "trust", "whats-new"],
    },
    {
      title: "Roadmap",
      desc: "Penny's roadmap: now, next, later, what shipped and what we will not do without a licence. Not a commitment.",
      h1: "Roadmap",
      lead: "What we are working on now, what comes next, and what we deliberately will not do. This is a summary; the full document is ROADMAP.md.",
      short: [
        "Not a commitment to a date or scope.",
        "Now: stability, privacy, translation and tests.",
        "Next: better sync, accessibility and docs.",
        "Not doing without a licence: custody, payments and personal advice.",
      ],
      sections: [
        {
          h: "Now",
          html: "<ul><li>Stabilise sync and import.</li><li>Complete documentation and translation.</li><li>Accessibility and performance tests.</li><li>Legal and trust transparency.</li></ul>",
        },
        {
          h: "Next",
          html: "<ul><li>Improve forecast and budget accuracy.</li><li>Broaden bank and file coverage.</li><li>Pension, tax and mortgage tools.</li><li>Native review of the Russian translation and money terms.</li></ul>",
        },
        {
          h: "Later",
          html: "<ul><li>Community collaboration.</li><li>A connector API and developer tools.</li><li>Annual transparency reports.</li></ul>",
        },
        {
          h: "Shipped",
          html: '<p>Released versions are documented in <a href="whats-new.html">What\'s new</a> and CHANGELOG.md. There is no promise that a future version will ship.</p>',
        },
        {
          h: "Not doing without a licence",
          html: "<ul><li>Holding funds or making payments.</li><li>Personal financial advice or portfolio management.</li><li>Open banking as a provider.</li><li>Credit or insurance as an agent.</li></ul>",
        },
        {
          h: "How to influence",
          html: "<p>Open an issue, join Discussions, contribute code or a translation. There is no commitment to every request.</p>",
        },
      ],
      related: ["about", "trust", "whats-new"],
    },
    {
      title: "План развития",
      desc: "План Penny: сейчас, далее, позже, что выпущено и что мы не будем делать без лицензии. Не обязательство.",
      h1: "План развития",
      lead: "Над чем мы работаем сейчас, что дальше и что мы сознательно не делаем. Это краткая версия; полный документ — ROADMAP.md.",
      short: [
        "Не обязательство по срокам или объёму.",
        "Сейчас: стабильность, конфиденциальность, перевод и тесты.",
        "Далее: синхронизация, доступность и документация.",
        "Не делаем без лицензии: хранение средств, платежи и личные консультации.",
      ],
      sections: [
        {
          h: "Сейчас",
          html: "<ul><li>Стабилизация синхронизации и импорта.</li><li>Завершение документации и перевода.</li><li>Тесты доступности и производительности.</li><li>Правовая прозрачность и доверие.</li></ul>",
        },
        {
          h: "Далее",
          html: "<ul><li>Точность прогноза и бюджета.</li><li>Расширение покрытия банков и файлов.</li><li>Инструменты пенсии, налогов и ипотеки.</li><li>Проверка русского перевода и финансовых терминов носителем.</li></ul>",
        },
        {
          h: "Позже",
          html: "<ul><li>Сотрудничество с сообществом.</li><li>API коннекторов и инструменты разработчика.</li><li>Ежегодные отчёты о прозрачности.</li></ul>",
        },
        {
          h: "Выпущено",
          html: '<p>Выпущенные версии описаны в <a href="whats-new.html">Что нового</a> и CHANGELOG.md. Обещания будущего выпуска нет.</p>',
        },
        {
          h: "Не делаем без лицензии",
          html: "<ul><li>Хранение средств и платежи.</li><li>Личные финансовые консультации и управление портфелем.</li><li>Открытый банкинг как поставщик.</li><li>Кредит или страхование как агент.</li></ul>",
        },
        {
          h: "Как повлиять",
          html: "<p>Откройте issue, присоединяйтесь к Discussions, внесите код или перевод. Обязательства по каждому запросу нет.</p>",
        },
      ],
      related: ["about", "trust", "whats-new"],
    },
  ),
];

export default PAGES;
