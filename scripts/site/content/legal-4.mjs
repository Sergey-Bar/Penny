// Security, accessibility, privacy rights, subprocessors and the trust center. Rendered by build-trust.mjs in he, en and ru.
const P = (slug, updated, version, he, en, ru) => ({ slug, updated, version, he, en, ru });

const PAGES = [
  P(
    "security",
    "2026-12-16",
    "1.0",
    {
      title: "אבטחה וגילוי פגיעויות",
      desc: "מודל האבטחה של Penny, מה מוגן ומה לא, אימות הורדות, גילוי פגיעויות באחריות, לוחות זמנים ו-security.txt.",
      h1: "אבטחה וגילוי פגיעויות",
      lead: "Penny מתוכננת להיות מקומית ומוצפנת, אבל אין אבטחה מושלמת. העמוד הזה מסביר מה מוגן, מה לא, ואיך לדווח על פגיעות.",
      short: [
        "הצפנה בזמן מנוחה, מנעול אפליקציה והאזנה מקומית כברירת מחדל.",
        "אין לנו גישה לנתונים או למפתחות שלכם.",
        "התקנה אינה חתומה בקוד; אמתו SHA-256.",
        "אין תעודות, ביקורת חיצונית או פרסום על פרסים על אבטחה.",
      ],
      sections: [
        {
          h: "מודל האבטחה",
          html: "<ul><li>מסד נתונים PostgreSQL (מוטמע או מופע עצמאי) שגיבוייו וסודותיו מוצפנים ב-AES-256-GCM.</li><li>קובץ מפתח בהרשאות 0600.</li><li>האזנה ל-127.0.0.1 כברירת מחדל; גישה מרחוק היא בחירה מודעת.</li><li>מנעול אפליקציה, מצב פרטיות ו-CSP/CSRF בצד האפליקציה.</li><li>קלט ופלט מוגבלים; אין טלמטריית תוכן.</li></ul>",
        },
        {
          h: "מה מוגן ומה לא",
          html: "<p>מוגן: הנתונים במנוחה, סיסמאות הבנק, והמפתח כשהוא מוצפן. לא מוגן: מחשב פרוץ, דיסק לא מוצפן, גיבוי לא מוצפן, קובץ מפתח שנגנב, או גישה מרחוק לא מאובטחת. אין הגנה מפני תוכנה זדונית במחשב.</p>",
        },
        {
          h: "אימות הורדות",
          html: '<p>כל גרסה מפורסמת עם <code>SHA256SUMS.txt</code> וחתימה, SLSA provenance ו-SBOM. ראו <a href="verify.html">אימות הורדה</a> לפקודות מדויקות. קובץ ההתקנה עצמו אינו חתום בקוד — זהו סיכון מוצהר.</p>',
        },
        {
          h: "גילוי פגיעויות",
          html: '<p>דווחו דרך <a href="https://github.com/Sergey-Bar/Penny/security/advisories/new">GitHub Security Advisories</a> או לכתובת <code>security@</code> אם היא זמינה. אין לפרסם פרטים לפני תיאום. אנחנו מתחייבים לאשר קבלה, לתעדף לפי חומרה, ולתאם פרסום תוך 90 יום.</p><p>Safe harbor: לא ננקוט צעדים משפטיים נגד מחקר שמכבד את המדיניות, אינו ניגש לנתוני משתמשים, אינו גורם נזק ואינו משבש שירות.</p>',
        },
        {
          h: "גרסות נתמכות ושקיפות",
          html: "<p>הגרסה הרצופה האחרונה נתמכת. גרסאות בטא עשויות שלא להיות נתמכות. פרסמו רק מה שאומת: אין תעודות ISO, אין ביקורת חיצונית ואין הבטחת פרס. פרטי הבדיקות (CodeQL, Trivy, ZAP, תלות נעולה) זמינים ב-.github/workflows.</p>",
        },
        {
          h: "מגבלות אירוח",
          html: "<p>האתר מתארח ב-GitHub Pages, שאינו מאפשר כותרות אבטחה כגון CSP, HSTS או frame-ancestors. זו מגבלה מוצהרת. האפליקציה מגדירה כותרות משלה.</p>",
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>הפעילו הצפנת דיסק מלאה, שמרו על סיסמה חזקה, גבו, ואמתו הורדות. אם המחשב נגוע, אין הצפנה שמגנה על הקלטה של סיסמאות.</p>",
        },
      ],
      related: ["risk", "verify", "privacy", "trust"],
    },
    {
      title: "Security and vulnerability disclosure",
      desc: "Penny's security model, what is protected and what is not, download verification, responsible disclosure, response targets and security.txt.",
      h1: "Security and vulnerability disclosure",
      lead: "Penny is designed to be local and encrypted, but no security is perfect. This page explains what is protected, what is not, and how to report a vulnerability.",
      short: [
        "Encryption at rest, app lock and local-only binding by default.",
        "We have no access to your data or keys.",
        "The installer is not code-signed; verify the SHA-256.",
        "No certifications, external audit or bug-bounty claims.",
      ],
      sections: [
        {
          h: "Security model",
          html: "<ul><li>PostgreSQL database (embedded or self-hosted) with encrypted backups and secrets using AES-256-GCM.</li><li>A key file with 0600 permissions.</li><li>Binds to 127.0.0.1 by default; remote access is a deliberate choice.</li><li>App lock, privacy mode and CSP/CSRF on the app side.</li><li>Limited input and output; no content telemetry.</li></ul>",
        },
        {
          h: "What is protected and what is not",
          html: "<p>Protected: data at rest, bank passwords, and the key when encrypted. Not protected: a compromised computer, an unencrypted disk, an unencrypted backup, a stolen key file, or unprotected remote access. There is no defence against malware on the computer.</p>",
        },
        {
          h: "Verifying downloads",
          html: '<p>Each release ships with <code>SHA256SUMS.txt</code> and a signature, SLSA provenance and an SBOM. See <a href="verify.html">verify a download</a> for exact commands. The installer itself is not code-signed — that is a disclosed risk.</p>',
        },
        {
          h: "Vulnerability disclosure",
          html: '<p>Report through <a href="https://github.com/Sergey-Bar/Penny/security/advisories/new">GitHub Security Advisories</a> or to <code>security@</code> if available. Do not publish details before coordination. We aim to acknowledge, triage by severity, and coordinate disclosure within 90 days.</p><p>Safe harbour: we will not take legal action against research that follows this policy, does not access user data, does not cause harm and does not disrupt the service.</p>',
        },
        {
          h: "Supported versions and transparency",
          html: "<p>The latest stable version is supported. Beta versions may not be. We publish only what is verified: no ISO certification, no external audit and no bug-bounty guarantee. Test details (CodeQL, Trivy, ZAP, pinned dependencies) are in .github/workflows.</p>",
        },
        {
          h: "Hosting limits",
          html: "<p>The site is on GitHub Pages, which cannot set security headers such as CSP, HSTS or frame-ancestors. This is a disclosed limitation. The app sets its own headers.</p>",
        },
        {
          h: "What this means for you",
          html: "<p>Enable full-disk encryption, keep a strong password, back up, and verify downloads. If the computer is infected, no encryption protects credentials as they are typed.</p>",
        },
      ],
      related: ["risk", "verify", "privacy", "trust"],
    },
    {
      title: "Безопасность и раскрытие уязвимостей",
      desc: "Модель безопасности Penny, что защищено и что нет, проверка загрузок, ответственное раскрытие, сроки ответа и security.txt.",
      h1: "Безопасность и раскрытие уязвимостей",
      lead: "Penny спроектирована локальной и зашифрованной, но идеальной безопасности не бывает. Страница объясняет, что защищено, что нет и как сообщить об уязвимости.",
      short: [
        "Шифрование при хранении, блокировка приложения и локальная привязка по умолчанию.",
        "У нас нет доступа к вашим данным или ключам.",
        "Установщик не подписан кодом; проверьте SHA-256.",
        "Никаких заявлений о сертификации, внешнем аудите или bug bounty.",
      ],
      sections: [
        {
          h: "Модель безопасности",
          html: "<ul><li>База данных PostgreSQL (встроенная или собственная), резервные копии и секреты зашифрованы AES-256-GCM.</li><li>Файл ключа с правами 0600.</li><li>Привязка к 127.0.0.1 по умолчанию; удалённый доступ — осознанный выбор.</li><li>Блокировка приложения, режим конфиденциальности и CSP/CSRF на стороне приложения.</li><li>Ограниченный ввод и вывод; телеметрии содержимого нет.</li></ul>",
        },
        {
          h: "Что защищено и что нет",
          html: "<p>Защищено: данные при хранении, банковские пароли и ключ в зашифрованном виде. Не защищено: заражённый компьютер, незашифрованный диск, незашифрованная резервная копия, украденный файл ключа или незащищённый удалённый доступ. Защиты от вредоносного ПО на компьютере нет.</p>",
        },
        {
          h: "Проверка загрузок",
          html: '<p>Каждый выпуск содержит <code>SHA256SUMS.txt</code> и подпись, SLSA provenance и SBOM. Точные команды — в разделе <a href="verify.html">проверка загрузки</a>. Сам установщик не подписан кодом — это раскрытый риск.</p>',
        },
        {
          h: "Раскрытие уязвимостей",
          html: '<p>Сообщайте через <a href="https://github.com/Sergey-Bar/Penny/security/advisories/new">GitHub Security Advisories</a> или на <code>security@</code>, если он доступен. Не публикуйте детали до согласования. Мы стремимся подтвердить получение, оценить по серьёзности и согласовать раскрытие в течение 90 дней.</p><p>Safe harbour: мы не будем преследовать исследование, которое соблюдает политику, не обращается к данным пользователей, не причиняет вред и не нарушает работу сервиса.</p>',
        },
        {
          h: "Поддерживаемые версии и прозрачность",
          html: "<p>Поддерживается последняя стабильная версия. Бета-версии могут не поддерживаться. Мы публикуем только проверенное: без сертификации ISO, внешнего аудита и гарантии bug bounty. Детали проверок (CodeQL, Trivy, ZAP, закреплённые зависимости) — в .github/workflows.</p>",
        },
        {
          h: "Ограничения хостинга",
          html: "<p>Сайт размещён на GitHub Pages, который не позволяет задавать заголовки безопасности, такие как CSP, HSTS или frame-ancestors. Это раскрытое ограничение. Приложение задаёт свои заголовки.</p>",
        },
        {
          h: "Что это значит для вас",
          html: "<p>Включите полное шифрование диска, используйте надёжный пароль, делайте копии и проверяйте загрузки. Если компьютер заражён, шифрование не защитит учётные данные в момент ввода.</p>",
        },
      ],
      related: ["risk", "verify", "privacy", "trust"],
    },
  ),
  P(
    "accessibility",
    "2026-12-16",
    "1.0",
    {
      title: "הצהרת נגישות",
      desc: "הצהרת הנגישות של Penny: יעד WCAG 2.2 AA ו-IS 5568, מה נבדק, מגבלות ידועות, דרך לדווח ותאריך בדיקה.",
      h1: "הצהרת נגישות",
      lead: "אנחנו שואפים שנגישות תהיה חלק מהמוצר, לא תוסף. זו ההצהרה שלנו לרבות מהדרישות, עם מגבלות ידועות ודרך לדווח.",
      short: [
        "יעד: WCAG 2.2 AA ו-IS 5568.",
        "תפריט נגישות, מקלדת, ניגודיות, עצירת אנימציות ופונט קריא.",
        "האתר נבדק ב-RTL ו-LTR; האפליקציה בכל מסך.",
        "מצב נוכחי: תאימות חלקית עד להשלמת בדיקה.",
      ],
      sections: [
        {
          h: "מחויבות ותקן",
          html: '<p>היעד הוא WCAG 2.2 AA ו-IS 5568 (ת"י 5568). האתר והאפליקציה נבדקים לפי היעד הזה. אין טענה לעמידה מלאה לפני סיום בדיקה.</p>',
        },
        {
          h: "אמצעים",
          html: "<ul><li>מבנה סמנטי, כותרות וקישור דילוג.</li><li>ניווט מקלדת ופוקוס נראה.</li><li>ניגודיות צבעים, גודל טקסט ופונט קריא.</li><li>עצירת אנימציות והעדפת reduced motion.</li><li>טבלאות עם caption ו-th scope.</li><li>תמיכה ב-RTL עברית וב-LTR אנגלית.</li></ul>",
        },
        {
          h: "מצב תאימות ומגבלות ידועות",
          html: "<p>המצב הוא <b>תאימות חלקית</b>. מגבלות ידועות: גרפים מורכבים, טבלאות רחבות, הגיית מונחים בעברית/רוסית בקורא מסך, ותוכן צד שלישי. אנחנו מתעדים אותן ולא מסתירים אותן.</p>",
        },
        {
          h: "בדיקות",
          html: "<p>בדיקות אוטומטיות (axe) על כל תבנית, בדיקות מקלדת, זום 200%, ריפלואו ב-320px, reduced motion ובדיקות קורא מסך. תוצאות ידועות מתועדות ב-e2e/a11y.spec.ts.</p>",
        },
        {
          h: "דיווח ופורמטים",
          html: '<p>דווחו על בעיה ב-<a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>, עם הדף, הדפדפן והפעולה. נאשר קבלה ונחזור עם הערכה. אפשר לבקש מידע בפורמט נגיש.</p>',
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אם משהו לא עובד עם מקלדת או קורא מסך, זה באג שאנחנו רוצים לדעת עליו. אין צורך בסביבה מיוחדת כדי לדווח.</p>",
        },
      ],
      related: ["privacy", "terms", "trust"],
    },
    {
      title: "Accessibility statement",
      desc: "Penny's accessibility statement: WCAG 2.2 AA and IS 5568 target, what was tested, known gaps, how to report and a review date.",
      h1: "Accessibility statement",
      lead: "We aim for accessibility to be part of the product, not an add-on. This statement covers the target, what was tested, known limits and how to report a problem.",
      short: [
        "Target: WCAG 2.2 AA and IS 5568.",
        "Accessibility menu, keyboard, contrast, stopped animations and a readable font.",
        "The site is tested in RTL and LTR; the app on every screen.",
        "Current status: partially conforms until the audit is complete.",
      ],
      sections: [
        {
          h: "Commitment and standard",
          html: "<p>The target is WCAG 2.2 AA and IS 5568. The site and app are tested against that target. We do not claim full conformance before the audit is complete.</p>",
        },
        {
          h: "Measures",
          html: "<ul><li>Semantic structure, headings and a skip link.</li><li>Keyboard navigation and visible focus.</li><li>Colour contrast, text size and a readable font.</li><li>Stopped animations and reduced-motion support.</li><li>Tables with caption and th scope.</li><li>RTL Hebrew and LTR English support.</li></ul>",
        },
        {
          h: "Conformance status and known gaps",
          html: "<p>The status is <b>partially conforms</b>. Known gaps: complex charts, wide tables, Hebrew/Russian term pronunciation in screen readers, and third-party content. We document these rather than hide them.</p>",
        },
        {
          h: "Testing",
          html: "<p>Automated axe checks on every template, keyboard-only runs, 200% zoom, 320px reflow, reduced motion and screen-reader spot checks. Known results are recorded in e2e/a11y.spec.ts.</p>",
        },
        {
          h: "Reporting and formats",
          html: '<p>Report a problem in <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a> with the page, browser and action. We acknowledge and respond with an estimate. You can ask for information in an accessible format.</p>',
        },
        {
          h: "What this means for you",
          html: "<p>If something does not work with a keyboard or a screen reader, that is a bug we want to know about. You do not need a special setup to report it.</p>",
        },
      ],
      related: ["privacy", "terms", "trust"],
    },
    {
      title: "Заявление о доступности",
      desc: "Заявление Penny о доступности: цель WCAG 2.2 AA и IS 5568, что проверено, известные ограничения, как сообщить и дата проверки.",
      h1: "Заявление о доступности",
      lead: "Мы хотим, чтобы доступность была частью продукта, а не дополнением. Заявление описывает цель, проверки, известные ограничения и способ сообщить о проблеме.",
      short: [
        "Цель: WCAG 2.2 AA и IS 5568.",
        "Меню доступности, клавиатура, контраст, остановка анимаций и читаемый шрифт.",
        "Сайт проверяется в RTL и LTR; приложение на каждом экране.",
        "Текущий статус: частичное соответствие до завершения аудита.",
      ],
      sections: [
        {
          h: "Обязательство и стандарт",
          html: "<p>Цель — WCAG 2.2 AA и IS 5568. Сайт и приложение проверяются по этой цели. Мы не заявляем о полном соответствии до завершения аудита.</p>",
        },
        {
          h: "Меры",
          html: "<ul><li>Семантическая структура, заголовки и ссылка пропуска.</li><li>Навигация с клавиатуры и видимый фокус.</li><li>Контраст цветов, размер текста и читаемый шрифт.</li><li>Остановка анимаций и поддержка reduced motion.</li><li>Таблицы с caption и th scope.</li><li>Поддержка RTL для иврита и LTR для английского.</li></ul>",
        },
        {
          h: "Статус и известные ограничения",
          html: "<p>Статус — <b>частичное соответствие</b>. Известные ограничения: сложные графики, широкие таблицы, произношение ивритских/русских терминов в экранных дикторах и сторонний контент. Мы документируем их, а не скрываем.</p>",
        },
        {
          h: "Проверки",
          html: "<p>Автоматические проверки axe на каждом шаблоне, работа только с клавиатуры, масштаб 200%, перекомпоновка при 320px, reduced motion и точечные проверки экранным диктором. Результаты записаны в e2e/a11y.spec.ts.</p>",
        },
        {
          h: "Сообщения и форматы",
          html: '<p>Сообщите о проблеме в <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>, указав страницу, браузер и действие. Мы подтвердим получение и ответим с оценкой. Можно запросить информацию в доступном формате.</p>',
        },
        {
          h: "Что это значит для вас",
          html: "<p>Если что-то не работает с клавиатуры или экранным диктором, это ошибка, о которой мы хотим знать. Для сообщения не нужна особая настройка.</p>",
        },
      ],
      related: ["privacy", "terms", "trust"],
    },
  ),
];

export default PAGES;
