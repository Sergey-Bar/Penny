// What's New page copy, in three languages. The release body is the English CHANGELOG; the chrome is localized.
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export default function whatsNew({ releases, latest, VERSION, UI, REPO }) {
  const version = latest?.version ?? VERSION;
  const timeline = () =>
    releases
      .map(
        (r) =>
          `<section id="v-${esc(r.version)}"><h3>${esc(r.version)}${r.date ? ` — ${r.date}` : ""}</h3>${r.html}</section>`,
      )
      .join("\n");

  return {
    slug: "whats-new",
    updated: latest?.date ?? "2026-12-16",
    version,
    he: {
      title: "מה חדש",
      desc: "כל גרסאות Penny, לפי תאריך, עם קישור לאימות ההורדה וליומן השינויים המלא.",
      h1: "מה חדש ב-Penny",
      lead: `הגרסה האחרונה: ${version}. כל גרסה עם התאריך שלה, קישור לאימות ורשימת שינויים.`,
      short: [
        `הגרסה האחרונה שפורסמה היא ${version}.`,
        "הגרסאות חתומות וניתנות לאימות מול SHA256SUMS.",
        "יומן השינויים המלא באנגלית; הכותרות והתאריכים זהים.",
        "גרסה שאינה מסומנת כגרסה יציבה עשויה להיות בטא.",
      ],
      sections: [
        {
          h: `גרסה ${version} — עיקרי השינויים`,
          html: "<ul><li>שמונה תחומי v2.2 — Recap, Planned, Rules, Categories, Preferences, Payees, Currencies ו-Settings — עברו ל-PostgreSQL עם RLS, audit והשוואת SQLite/Postgres.</li><li>משטחי v3 חדשים: /v3/recap, /v3/planned, /v3/rules ו-/v3/categories, עם API ו-OpenAPI.</li><li>כל כתיבה כותבת שורת audit; 212 קבצי legacy נשארו ב-register המצטמצם.</li><li>ספירת שימוש פסבדונימית: פעימה יומית אחת עם חמישה שדות, כיבוי בהגדרות, קולקטור Cloudflare Worker + D1 עם HMAC ו-400 יום.</li></ul>",
        },

        { h: "גרסאות", html: `<p>${UI.he.changelogNote}</p>` + timeline() },
        {
          h: "איך משוחררת גרסה",
          html: `<p>גרסאות עוקבות אחר SemVer. כל גרסה מפורסמת עם תג חתום, <code>SHA256SUMS.txt</code>, חתימה, SLSA provenance ו-SBOM. קובץ ההתקנה אינו חתום בקוד; אמתו לפני הרצה.</p><p><a href="verify.html">אימות הורדה</a> · <a href="${REPO}/releases">כל הגרסאות ב-GitHub</a></p>`,
        },
        {
          h: "מה זה אומר בשבילכם",
          html: "<p>עדכנו רק אחרי אימות. אם גרסה חדשה נכשלה, אפשר לחזור לגרסה קודמת ולשחזר מגיבוי.</p>",
        },
      ],
      related: ["verify", "roadmap", "trust"],
    },
    en: {
      title: "What's new",
      desc: "Every Penny release by date, with links to verify the download and to the full changelog.",
      h1: "What's new in Penny",
      lead: `Latest release: ${version}. Every release with its date, a verification link and the changes.`,
      short: [
        `The latest published version is ${version}.`,
        "Releases are signed and can be verified against SHA256SUMS.",
        "The full changelog is in English; headings and dates match.",
        "A version not marked stable may be beta.",
      ],
      sections: [
        {
          h: `Highlights in ${version}`,
          html: "<ul><li>Eight v2.2 domains — Recap, Planned, Rules, Categories, Preferences, Payees, Currencies and Settings — now read and write PostgreSQL with workspace RLS, audit and SQLite/Postgres parity.</li><li>New v3 surfaces: /v3/recap, /v3/planned, /v3/rules and /v3/categories, with APIs and OpenAPI.</li><li>Every write adds an audit row; 212 legacy files remain in the shrink-only register.</li><li>Pseudonymous usage count: one heartbeat a day with five fields, opt-out in Settings; Cloudflare Worker + D1, HMAC, 400 days and rounded aggregates.</li></ul>",
        },

        { h: "Releases", html: `<p>${UI.en.changelogNote}</p>` + timeline() },
        {
          h: "How releases work",
          html: `<p>Versions follow SemVer. Each release ships with a signed tag, <code>SHA256SUMS.txt</code>, a signature, SLSA provenance and an SBOM. The installer is not code-signed; verify it before running.</p><p><a href="verify.html">Verify a download</a> · <a href="${REPO}/releases">all releases on GitHub</a></p>`,
        },
        {
          h: "What this means for you",
          html: "<p>Upgrade only after verifying. If a new version fails, roll back to the previous one and restore from a backup.</p>",
        },
      ],
      related: ["verify", "roadmap", "trust"],
    },
    ru: {
      title: "Что нового",
      desc: "Все выпуски Penny по дате, со ссылкой на проверку загрузки и полным списком изменений.",
      h1: "Что нового в Penny",
      lead: `Последний выпуск: ${version}. Каждый выпуск с датой, ссылкой на проверку и списком изменений.`,
      short: [
        `Последняя опубликованная версия — ${version}.`,
        "Выпуски подписаны и проверяются по SHA256SUMS.",
        "Полный список изменений на английском; заголовки и даты совпадают.",
        "Версия без отметки стабильной может быть бета.",
      ],
      sections: [
        {
          h: `Главное в ${version}`,
          html: "<ul><li>Восемь доменов v2.2 — Recap, Planned, Rules, Categories, Preferences, Payees, Currencies и Settings — теперь читают и пишут PostgreSQL с RLS, аудитом и паритетом SQLite/Postgres.</li><li>Новые поверхности v3: /v3/recap, /v3/planned, /v3/rules и /v3/categories с API и OpenAPI.</li><li>Каждая запись добавляет строку аудита; 212 legacy-файлов остаются в сокращающемся реестре.</li><li>Псевдонимный счётчик: одна отправка в день с пятью полями, отключение в настройках; Cloudflare Worker + D1, HMAC, 400 дней и округлённые агрегаты.</li></ul>",
        },

        { h: "Выпуски", html: `<p>${UI.ru.changelogNote}</p>` + timeline() },
        {
          h: "Как выходят выпуски",
          html: `<p>Версии следуют SemVer. Каждый выпуск содержит подписанный тег, <code>SHA256SUMS.txt</code>, подпись, SLSA provenance и SBOM. Установщик не подписан кодом; проверьте его перед запуском.</p><p><a href="verify.html">Проверка загрузки</a> · <a href="${REPO}/releases">все выпуски на GitHub</a></p>`,
        },
        {
          h: "Что это значит для вас",
          html: "<p>Обновляйтесь только после проверки. Если новая версия не работает, вернитесь к предыдущей и восстановите из резервной копии.</p>",
        },
      ],
      related: ["verify", "roadmap", "trust"],
    },
  };
}
