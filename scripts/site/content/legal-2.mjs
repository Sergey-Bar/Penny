// Cookie/local-storage policy and terms of use. Rendered by scripts/site/build-trust.mjs in he, en and ru.
const P = (slug, updated, version, he, en, ru) => ({ slug, updated, version, he, en, ru });

const PAGES = [
  P(
    "cookies",
    "2026-12-23",
    "1.0",
    {
      title: "עוגיות ואחסון מקומי",
      desc: "מדיניות העוגיות של Penny: האתר לא משתמש בעוגיות, אילו מפתחות נשמרים בדפדפן, אילו עוגיות קיימות באפליקציה, ואיך למחוק אותן.",
      h1: "עוגיות ואחסון מקומי",
      lead: "האתר הזה לא משתמש בעוגיות ולכן אין באנר הסכמה. האפליקציה משתמשת בכמה עוגיות חיוניות בלבד. הטבלאות מפרטות כל מפתח.",
      short: [
        "האתר: אפס עוגיות, אפס כלי ניתוח, אפס פרסומות.",
        "העדפות תצוגה נשמרות ב-localStorage של הדפדפן.",
        "האפליקציה: עוגיית הפעלה ועוגיית שפה, חיוניות בלבד.",
        'אין מה למכור או לשתף, ולכן אין "Do Not Sell" שצריך להפעיל.',
      ],
      sections: [
        {
          h: "מהי עוגייה",
          html: "<p>עוגייה היא קובץ קטן שהאתר מבקש מהדפדפן לשמור. אחסון מקומי (localStorage/sessionStorage) דומה אך נשאר בדפדפן ואינו נשלח לשרת בכל בקשה. המדיניות מפרטת את שניהם.</p>",
        },
        {
          h: "האתר: אפס עוגיות",
          html: '<p>אין עוגיות, אין פיקסלים ואין סקריפטים של צד שלישי. אין באנר כי אין מה להסכים לו.</p><div class="table-scroll"><table><caption>מפתחות מקומיים באתר</caption><thead><tr><th scope="col">מפתח</th><th scope="col">מטרה</th><th scope="col">סוג</th><th scope="col">משך</th></tr></thead><tbody><tr><th scope="row"><code>penny.site.theme</code></th><td>ערכת נושא</td><td>localStorage</td><td>עד מחיקה</td></tr><tr><th scope="row"><code>penny.site.lang</code></th><td>בחירת שפה</td><td>localStorage</td><td>עד מחיקה</td></tr><tr><th scope="row"><code>penny.site.motion</code></th><td>עצירת אנימציות</td><td>localStorage</td><td>עד מחיקה</td></tr><tr><th scope="row"><code>penny.a11y.*</code></th><td>הגדרות נגישות באתר</td><td>localStorage</td><td>עד מחיקה</td></tr></tbody></table></div>',
        },
        {
          h: "האפליקציה",
          html: "<ul><li><code>penny_session</code> — עוגיית הפעלה. HttpOnly, SameSite=Strict, בזיכרון, ו-Secure מעל HTTPS. חיונית לכניסה ולמנעול.</li><li><code>NEXT_LOCALE</code> — שפת הממשק. חיונית לתצוגה.</li><li>עוגיית מצב פרטיות — שומרת אם מצב הפרטיות פעיל.</li></ul><p>כולן חיוניות, ולכן אין באנר הסכמה. אפשר למחוק אותן בהגדרות הדפדפן; הפעלה מחדש תיצור אותן שוב.</p>",
        },
        {
          h: "צדדים שלישיים",
          html: "<p>אין עוגיות צד שלישי באתר. GitHub עשוי לקבוע עוגיות ב-github.com, ורשתות שותפים עשויות לקבוע עוגייה אחרי לחיצה על קישור שותף. אלה כפופים למדיניות שלהם. אין פיקסל שותפים באתר.</p>",
        },
        {
          h: "שליטה ומחיקה",
          html: "<p>אפשר לנקות נתוני אתר בהגדרות הדפדפן, או להשתמש במצב פרטי. באפליקציה אפשר לנקות עוגיות על ידי התנתקות או איפוס. GPC/DNT: אין מעקב, ולכן אין מה לעצור.</p>",
        },
        {
          h: "עתיד",
          html: "<p>כל תוספת של אנליטיקה, תוסף, פרסום, בדיקת A/B או וידאו חיצוני תחייב מנהל הסכמה, עדכון המדיניות ובדיקה מחודשת. לא נוסיף אותן בשקט.</p>",
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אם אתם רואים בקשה לעוגייה באתר הזה, היא אינה שלנו — בדקו את המקור. באפליקציה, ניקוי עוגיות מנתק אתכם ומחייב כניסה מחדש.</p>",
        },
      ],
      related: ["privacy", "privacy-rights", "trust"],
    },
    {
      title: "Cookies and local storage",
      desc: "Penny's cookie policy: the site uses no cookies, which keys are stored in the browser, which app cookies exist, and how to clear them.",
      h1: "Cookies and local storage",
      lead: "This site uses no cookies, so there is no consent banner. The app uses a few essential cookies only. The tables list every key.",
      short: [
        "Website: zero cookies, zero analytics, zero ads.",
        "Display preferences are stored in the browser's localStorage.",
        "App: a session cookie and a locale cookie, essential only.",
        "There is nothing to sell or share, so there is no 'Do Not Sell' to trigger.",
      ],
      sections: [
        {
          h: "What a cookie is",
          html: "<p>A cookie is a small file a site asks the browser to store. Local storage (localStorage/sessionStorage) is similar but stays in the browser and is not sent with every request. This policy covers both.</p>",
        },
        {
          h: "Website: zero cookies",
          html: '<p>No cookies, no pixels and no third-party scripts. There is no banner because there is nothing to consent to.</p><div class="table-scroll"><table><caption>Local keys on the site</caption><thead><tr><th scope="col">Key</th><th scope="col">Purpose</th><th scope="col">Type</th><th scope="col">Lifetime</th></tr></thead><tbody><tr><th scope="row"><code>penny.site.theme</code></th><td>Theme</td><td>localStorage</td><td>Until cleared</td></tr><tr><th scope="row"><code>penny.site.lang</code></th><td>Language choice</td><td>localStorage</td><td>Until cleared</td></tr><tr><th scope="row"><code>penny.site.motion</code></th><td>Stop animations</td><td>localStorage</td><td>Until cleared</td></tr><tr><th scope="row"><code>penny.a11y.*</code></th><td>Site accessibility settings</td><td>localStorage</td><td>Until cleared</td></tr></tbody></table></div>',
        },
        {
          h: "The app",
          html: "<ul><li><code>penny_session</code> — session cookie. HttpOnly, SameSite=Strict, in-memory, and Secure over HTTPS. Essential for sign-in and the app lock.</li><li><code>NEXT_LOCALE</code> — interface language. Essential for display.</li><li>Privacy-mode cookie — stores whether privacy mode is on.</li></ul><p>All are essential, so there is no consent banner. You can clear them in browser settings; restarting the app creates them again.</p>",
        },
        {
          h: "Third parties",
          html: "<p>No third-party cookies on this site. GitHub may set cookies on github.com, and affiliate networks may set a cookie after you click an affiliate link. Those follow their own policies. There is no affiliate pixel on this site.</p>",
        },
        {
          h: "Control and clearing",
          html: "<p>Clear site data in your browser settings, or use a private window. In the app, clear cookies by signing out or resetting. GPC/DNT: there is no tracking, so there is nothing to stop.</p>",
        },
        {
          h: "Future",
          html: "<p>Any analytics, embed, ad, A/B test or remote video would require a consent manager, a policy update and a fresh review. We will not add them silently.</p>",
        },
        {
          h: "What this means for you",
          html: "<p>If you see a cookie prompt on this site, it is not ours — check the source. In the app, clearing cookies signs you out and requires signing in again.</p>",
        },
      ],
      related: ["privacy", "privacy-rights", "trust"],
    },
    {
      title: "Cookie и локальное хранилище",
      desc: "Политика cookie Penny: сайт не использует cookie, какие ключи хранятся в браузере, какие cookie есть в приложении и как их удалить.",
      h1: "Cookie и локальное хранилище",
      lead: "Этот сайт не использует cookie, поэтому баннера согласия нет. Приложение использует только несколько необходимых cookie. В таблицах перечислены все ключи.",
      short: [
        "Сайт: ноль cookie, ноль аналитики, ноль рекламы.",
        "Настройки отображения хранятся в localStorage браузера.",
        "Приложение: cookie сессии и cookie языка, только необходимые.",
        "Продавать или передавать нечего, поэтому «Do Not Sell» включать не нужно.",
      ],
      sections: [
        {
          h: "Что такое cookie",
          html: "<p>Cookie — небольшой файл, который сайт просит браузер сохранить. Локальное хранилище (localStorage/sessionStorage) похоже, но остаётся в браузере и не отправляется с каждым запросом. Политика описывает оба варианта.</p>",
        },
        {
          h: "Сайт: ноль cookie",
          html: '<p>Нет cookie, пикселей и сторонних скриптов. Баннера нет, потому что соглашаться не с чем.</p><div class="table-scroll"><table><caption>Локальные ключи на сайте</caption><thead><tr><th scope="col">Ключ</th><th scope="col">Назначение</th><th scope="col">Тип</th><th scope="col">Срок</th></tr></thead><tbody><tr><th scope="row"><code>penny.site.theme</code></th><td>Тема</td><td>localStorage</td><td>До очистки</td></tr><tr><th scope="row"><code>penny.site.lang</code></th><td>Выбор языка</td><td>localStorage</td><td>До очистки</td></tr><tr><th scope="row"><code>penny.site.motion</code></th><td>Остановка анимаций</td><td>localStorage</td><td>До очистки</td></tr><tr><th scope="row"><code>penny.a11y.*</code></th><td>Настройки доступности сайта</td><td>localStorage</td><td>До очистки</td></tr></tbody></table></div>',
        },
        {
          h: "Приложение",
          html: "<ul><li><code>penny_session</code> — cookie сессии. HttpOnly, SameSite=Strict, в памяти, Secure через HTTPS. Необходима для входа и блокировки.</li><li><code>NEXT_LOCALE</code> — язык интерфейса. Необходим для отображения.</li><li>Cookie режима конфиденциальности — хранит, включён ли режим.</li></ul><p>Все они необходимые, поэтому баннера согласия нет. Их можно удалить в настройках браузера; при перезапуске приложение создаст их снова.</p>",
        },
        {
          h: "Третьи стороны",
          html: "<p>На сайте нет сторонних cookie. GitHub может устанавливать cookie на github.com, а партнёрские сети могут установить cookie после перехода по партнёрской ссылке. Они действуют по своим политикам. Партнёрского пикселя на сайте нет.</p>",
        },
        {
          h: "Контроль и удаление",
          html: "<p>Очистите данные сайта в настройках браузера или используйте приватное окно. В приложении очистка cookie выполняется выходом или сбросом. GPC/DNT: отслеживания нет, останавливать нечего.</p>",
        },
        {
          h: "Будущее",
          html: "<p>Любая аналитика, встраивание, реклама, A/B-тест или внешнее видео потребуют менеджера согласия, обновления политики и новой проверки. Мы не добавим их молча.</p>",
        },
        {
          h: "Что это значит для вас",
          html: "<p>Если на этом сайте появляется запрос cookie, он не наш — проверьте источник. В приложении очистка cookie завершает сеанс и требует повторного входа.</p>",
        },
      ],
      related: ["privacy", "privacy-rights", "trust"],
    },
  ),
  P(
    "terms",
    "2026-12-16",
    "2.0",
    {
      title: "תנאי שימוש",
      desc: "תנאי השימוש של Penny: רישיון MIT, מה מותר ואסור, חיבורי בנק, גיבויים, אחריות, הגבלת אחריות, זכויות צרכן, דין ישראלי ויצירת קשר.",
      h1: "תנאי שימוש",
      lead: "אלה תנאי השימוש באתר ובאפליקציה. הקוד של Penny עצמו ניתן ברישיון MIT; רכיב סקרייפינג אחד (PolyForm Noncommercial) מגביל שימוש מסחרי. התנאים כאן מסבירים את השימוש באתר ובשירותים האופציונליים.",
      short: [
        "התוכנה ברישיון MIT. השימוש על אחריותכם.",
        "Penny אינה שירות פיננסי, ייעוץ או שירות מידע פיננסי מורשה.",
        "מותר להשתמש בחשבונות שלכם בלבד, לא כאלה של אחרים.",
        "אין אחריות ואין פיצוי; זכויות צרכניות מחייבות נשמרות.",
      ],
      sections: [
        {
          h: "קבלה והגדרות",
          html: '<p>בשימוש באתר או באפליקציה אתם מסכימים לתנאים. אם אינכם מסכימים, אל תשתמשו. "התוכנה" היא קוד Penny; "האתר" הוא העמודים האלה; "אנחנו" הוא מפעיל הפרויקט היחיד.</p>',
        },
        {
          h: "רישיון MIT וסימנים",
          html: '<p>הקוד של Penny ניתן תחת <a href="https://github.com/Sergey-Bar/Penny/blob/main/LICENSE">רישיון MIT</a>, כולל שימוש, שינוי והפצה, בכפוף לשמירת הודעת הזכויות. החבילה <code>@sergienko4/israeli-bank-scrapers</code> מופצת תחת PolyForm Noncommercial 1.0.0 — לא רישיון קוד פתוח — ושימוש או הפצה מסחריים עשויים להיות מוגבלים; ראו <a href="licenses.html">רישיונות</a>. התנאים אינם מעניקים רישיון לסימן המסחרי "Penny" או ללוגו. פורקים חייבים לשנות שם ומיתוג.</p>',
        },
        {
          h: "לא שירות פיננסי",
          html: '<p>Penny אינה שירות פיננסי, אינה מחזיקה בכספים, אינה מבצעת תשלומים, אינה מנהלת תיקים ואינה נותנת ייעוץ פיננסי, מס, פנסיוני או השקעות. אין לה רישיון של רשות ניירות ערך, בנק ישראל או רשות שוק ההון. פרטים ב<a href="disclaimer.html">הצהרת המעמד המשפטי</a>.</p>',
        },
        {
          h: "שימוש מותר ואסור",
          html: "<ul><li>מותר: שימוש אישי ומשפחתי בחשבונות שלכם.</li><li>אסור: גישה לחשבונות של אחרים, עקיפת בקרות בנק, הפעלה כשירות לאחרים, מכירה מחדש, שימוש בלתי חוקי או עומס על שרתים.</li><li>אסור: הסרת אזהרות, הטבעת מוצר, או הצגת Penny כמורשית או כקשורה לרגולטור.</li></ul>",
        },
        {
          h: "חיבורי בנק וצדדים שלישיים",
          html: "<p>אתם אחראים לסיסמאות, להרשאות ולעמידה בתנאי הבנק. משיכת נתונים מאתר הבנק עלולה להיות מנוגדת לתנאיו. השתמשו בחשבונות שלכם, במחשב שלכם, ולא כשירות. ספקים אופציונליים כפופים לתנאיהם.</p>",
        },
        {
          h: "נתונים, גיבויים ו-AI",
          html: "<p>הנתונים והגיבויים באחריותכם. אין לנו גישה ואין שחזור. AI הוא אופציונלי; עם ספק ענן, הטקסט הנבחר יוצא למחשב אחר בתנאי אותו ספק, והתוצאות עלולות להיות שגויות.</p>",
        },
        {
          h: "עדכונים, בטא והתקנה",
          html: '<p>אנו עשויים לפרסם עדכונים, כולל בטא, ללא התחייבות לזמינות. קובץ ההתקנה אינו חתום בקוד; יש לאמת SHA-256 לפני הרצה. ראו <a href="verify.html">אימות הורדה</a>.</p>',
        },
        {
          h: "אחריות והגבלת אחריות",
          html: '<p>התוכנה והאתר ניתנים "כפי שהם", בלי אחריות מפורשת או משתמעת, כולל התאמה למטרה. במידה המרבית המותרת בחוק, לא נהיה אחראים לנזק עקיף, תוצאתי או כספי. אין הגבלה על אחריות שאינה ניתנת להגבלה, וזכויות צרכניות מחייבות נשמרות.</p>',
        },
        {
          h: "פיצוי, דין וסעיפים",
          html: "<p>אתם מפצים אותנו בגין שימוש לרעה או הפרה של תנאים. הדין הישראלי חל, בכפוף לזכויות מחייבות במקום מושבכם. אם סעיף בטל, השאר נשארים בתוקף. שינויים יפורסמו עם תאריך חדש.</p>",
        },
        {
          h: "יצירת קשר",
          html: '<p>שאלות: <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>. פרטיות: <a href="privacy.html">מדיניות הפרטיות</a>. אבטחה: <a href="security.html">מדיניות האבטחה</a>.</p>',
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>אתם מריצים את התוכנה על אחריותכם, ואתם האחראים לגיבוי, לסיסמאות ולעמידה בתנאי הבנק. אם אינכם בטוחים לגבי השימוש בבנק, בדקו את תנאי הבנק או התייעצו עם איש מקצוע.</p>",
        },
      ],
      related: ["disclaimer", "privacy", "risk", "licenses"],
    },
    {
      title: "Terms of use",
      desc: "Penny's terms of use: MIT licence, what is allowed and forbidden, bank connections, backups, warranty, liability, consumer rights, Israeli law and contact.",
      h1: "Terms of use",
      lead: "These terms cover the website and the app. Penny's own code is under the MIT licence; one scraping dependency (PolyForm Noncommercial) restricts commercial use. These terms explain use of the site and optional services.",
      short: [
        "The software is MIT-licensed. Use it at your own risk.",
        "Penny is not a financial service, advice or a licensed financial information service.",
        "Use your own accounts only, never someone else's.",
        "No warranty and no compensation; mandatory consumer rights are preserved.",
      ],
      sections: [
        {
          h: "Acceptance and definitions",
          html: "<p>By using the site or the app you accept these terms. If you do not accept them, do not use them. 'The software' is Penny's code; 'the site' is these pages; 'we' is the individual maintainer of the project.</p>",
        },
        {
          h: "MIT licence and marks",
          html: '<p>Penny\'s code is released under the <a href="https://github.com/Sergey-Bar/Penny/blob/main/LICENSE">MIT licence</a>, including use, modification and distribution, provided the copyright notice is kept. The <code>@sergienko4/israeli-bank-scrapers</code> package is under PolyForm Noncommercial 1.0.0 — not an open-source licence — and commercial use or distribution may be restricted; see <a href="licenses.html">licenses</a>. These terms grant no licence to the &quot;Penny&quot; trademark or logo. Forks must rename and rebrand.</p>',
        },
        {
          h: "Not a financial service",
          html: '<p>Penny is not a financial service, does not hold funds, does not make payments, does not manage portfolios and does not provide financial, tax, pension or investment advice. It has no licence from the Israel Securities Authority, the Bank of Israel or the Capital Market Authority. See the <a href="disclaimer.html">legal status notice</a>.</p>',
        },
        {
          h: "Acceptable and forbidden use",
          html: "<ul><li>Allowed: personal and family use with your own accounts.</li><li>Forbidden: accessing someone else's accounts, bypassing bank controls, running it as a service for others, resale, unlawful use or overloading servers.</li><li>Forbidden: removing warnings, impersonating the product, or presenting Penny as licensed or affiliated with a regulator.</li></ul>",
        },
        {
          h: "Bank connections and third parties",
          html: "<p>You are responsible for credentials, permissions and compliance with your bank's terms. Scraping data from a bank website may breach its terms. Use your own accounts, on your own computer, not as a service. Optional providers are governed by their own terms.</p>",
        },
        {
          h: "Data, backups and AI",
          html: "<p>Data and backups are your responsibility. We have no access and no recovery. AI is optional; with a cloud provider, the selected text leaves your computer under that provider's terms, and outputs may be wrong.</p>",
        },
        {
          h: "Updates, beta and installation",
          html: '<p>We may publish updates, including beta, without a commitment to availability. The installer is not code-signed; verify the SHA-256 before running it. See <a href="verify.html">verify a download</a>.</p>',
        },
        {
          h: "Warranty and liability",
          html: "<p>The software and site are provided 'as is', without express or implied warranty, including fitness for a purpose. To the maximum extent permitted by law, we are not liable for indirect, consequential or financial loss. Liability that cannot be limited is not limited, and mandatory consumer rights are preserved.</p>",
        },
        {
          h: "Indemnity, law and severability",
          html: "<p>You indemnify us for misuse or breach of these terms. Israeli law applies, subject to mandatory rights where you live. If one clause is void, the rest remain. Changes will be posted with a new date.</p>",
        },
        {
          h: "Contact",
          html: '<p>Questions: <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>. Privacy: <a href="privacy.html">privacy policy</a>. Security: <a href="security.html">security policy</a>.</p>',
        },
        {
          h: "What this means for you",
          html: "<p>You run the software at your own risk, and you are responsible for backups, credentials and compliance with your bank's terms. If you are unsure about bank use, check your bank's terms or ask a professional.</p>",
        },
      ],
      related: ["disclaimer", "privacy", "risk", "licenses"],
    },
    {
      title: "Условия использования",
      desc: "Условия использования Penny: лицензия MIT, что разрешено и запрещено, банковские подключения, резервные копии, гарантии, ответственность, права потребителя, израильское право и контакты.",
      h1: "Условия использования",
      lead: "Эти условия касаются сайта и приложения. Собственный код Penny распространяется по лицензии MIT; одна зависимость для скрапинга (PolyForm Noncommercial) ограничивает коммерческое использование. Условия объясняют использование сайта и необязательных сервисов.",
      short: [
        "Программа распространяется по лицензии MIT. Используйте её на свой риск.",
        "Penny не является финансовой услугой, консультацией или лицензированной финансовой информационной службой.",
        "Используйте только свои счета, никогда чужие.",
        "Гарантий и компенсаций нет; обязательные права потребителя сохраняются.",
      ],
      sections: [
        {
          h: "Принятие и определения",
          html: "<p>Используя сайт или приложение, вы принимаете эти условия. Если не принимаете — не используйте. «Программа» — код Penny; «сайт» — эти страницы; «мы» — единственный сопровождающий проект.</p>",
        },
        {
          h: "Лицензия MIT и обозначения",
          html: '<p>Код Penny выпущен по <a href="https://github.com/Sergey-Bar/Penny/blob/main/LICENSE">лицензии MIT</a>, включая использование, изменение и распространение при сохранении уведомления об авторских правах. Пакет <code>@sergienko4/israeli-bank-scrapers</code> распространяется по PolyForm Noncommercial 1.0.0 — это не открытая лицензия — и коммерческое использование или распространение может быть ограничено; см. <a href="licenses.html">лицензии</a>. Условия не дают лицензию на товарный знак или логотип «Penny». Форки обязаны сменить название и бренд.</p>',
        },
        {
          h: "Не финансовая услуга",
          html: '<p>Penny не является финансовой услугой, не хранит средства, не проводит платежи, не управляет портфелями и не даёт финансовых, налоговых, пенсионных или инвестиционных консультаций. У неё нет лицензии Управления ценных бумаг Израиля, Банка Израиля или Управления рынка капитала. См. <a href="disclaimer.html">уведомление о правовом статусе</a>.</p>',
        },
        {
          h: "Разрешённое и запрещённое использование",
          html: "<ul><li>Разрешено: личное и семейное использование со своими счетами.</li><li>Запрещено: доступ к чужим счетам, обход банковских контролей, запуск как сервиса для других, перепродажа, незаконное использование или перегрузка серверов.</li><li>Запрещено: удаление предупреждений, выдача продукта за другой, представление Penny как лицензированной или связанной с регулятором.</li></ul>",
        },
        {
          h: "Банковские подключения и третьи стороны",
          html: "<p>Вы отвечаете за учётные данные, разрешения и соблюдение условий банка. Сбор данных с сайта банка может нарушать его условия. Используйте свои счета, на своём компьютере, не как сервис. Необязательные поставщики действуют по своим условиям.</p>",
        },
        {
          h: "Данные, резервные копии и AI",
          html: "<p>Данные и резервные копии — ваша ответственность. У нас нет доступа и восстановления. AI необязателен; с облачным поставщиком выбранный текст покидает ваш компьютер на его условиях, а результаты могут быть ошибочными.</p>",
        },
        {
          h: "Обновления, бета и установка",
          html: '<p>Мы можем выпускать обновления, включая бета, без обязательства доступности. Установщик не подписан кодом; проверьте SHA-256 перед запуском. См. <a href="verify.html">проверка загрузки</a>.</p>',
        },
        {
          h: "Гарантии и ответственность",
          html: "<p>Программа и сайт предоставляются «как есть», без явных или подразумеваемых гарантий, включая пригодность для цели. В максимально допустимой законом степени мы не отвечаем за косвенные, последующие или финансовые убытки. Ответственность, которую нельзя ограничить, не ограничивается, а обязательные права потребителя сохраняются.</p>",
        },
        {
          h: "Возмещение, право и делимость",
          html: "<p>Вы возмещаете нам ущерб за злоупотребление или нарушение условий. Применяется израильское право с учётом обязательных прав по месту жительства. Если пункт недействителен, остальные сохраняются. Изменения публикуются с новой датой.</p>",
        },
        {
          h: "Контакты",
          html: '<p>Вопросы: <a href="https://github.com/Sergey-Bar/Penny/issues">GitHub Issues</a>. Конфиденциальность: <a href="privacy.html">политика конфиденциальности</a>. Безопасность: <a href="security.html">политика безопасности</a>.</p>',
        },
        {
          h: "Что это значит для вас",
          html: "<p>Вы запускаете программу на свой риск и отвечаете за резервные копии, учётные данные и соблюдение условий банка. Если не уверены насчёт банка, проверьте его условия или спросите специалиста.</p>",
        },
      ],
      related: ["disclaimer", "privacy", "risk", "licenses"],
    },
  ),
];

export default PAGES;
