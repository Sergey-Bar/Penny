// What's New page metadata and UI labels, in three languages. Release notes live in whats-new-releases.mjs;
// build-trust checks that every released version in CHANGELOG.md has a note in every language.
export default function whatsNew({ latest }) {
  const version = latest?.version ?? "";
  return {
    slug: "whats-new",
    updated: latest?.date ?? "2026-12-16",
    version,
    layout: "whats-new",
    related: ["verify", "roadmap", "trust"],
    he: {
      title: "מה חדש",
      desc: `מה חדש ב-Penny: כל הגרסאות לפי סדר מהחדשה לישנה, עם תקציר ותיקים בשפה פשוטה. הגרסה האחרונה: ${version}.`,
      h1: "מה חדש ב-Penny",
      lead: "כל גרסה של Penny, מהחדשה לישנה, עם מה שהשתנה בשפה פשוטה. יומן השינויים הטכני המלא נמצא ב-GitHub.",
      latestLabel: "הגרסה האחרונה",
      latestBadge: "אחרונה",
      versionsAria: "בחירת גרסה",
      highlightsTitle: "{v} — עיקרי השינויים",
      fixesLabel: "תיקונים",
      notesLabel: "הערות",
      detailsLabel: "פירוט טכני ב-GitHub",
      verifyLink: "אימות הורדה",
      changelogLink: "יומן השינויים הטכני ב-GitHub",
      releasesLink: "כל הגרסאות ב-GitHub",
      rssLink: "RSS",
      howTitle: "איך משוחררת גרסה",
      howBody:
        "גרסאות עוקבות אחר מספור סמנטי. כל גרסה מפורסמת עם תג, רשימת סכומי ביקורת, חתימה, מקור בנייה ורשימת רכיבי תוכנה. קובץ ההתקנה אינו חתום בקוד — אמתו את סכום הביקורת לפני ההרצה.",
      meaningTitle: "מה זה אומר בשבילכם",
      meaningBody:
        "עדכנו רק אחרי אימות. אם גרסה חדשה נכשלה, אפשר לחזור לגרסה קודמת ולשחזר מגיבוי מוצפן.",
      indexHeadings: ["מה חדש", "גרסאות", "איך משוחררת גרסה", "מה זה אומר בשבילכם"],
    },
    en: {
      title: "What's new",
      desc: `What's new in Penny: every release from newest to oldest with a plain-language summary and fixes. Latest release: ${version}.`,
      h1: "What's new in Penny",
      lead: "Every Penny release, newest first, with what changed in plain language. The full technical changelog lives on GitHub.",
      latestLabel: "Latest release",
      latestBadge: "Latest",
      versionsAria: "Choose a version",
      highlightsTitle: "Highlights in {v}",
      fixesLabel: "Fixes",
      notesLabel: "Notes",
      detailsLabel: "Technical details on GitHub",
      verifyLink: "Verify a download",
      changelogLink: "Technical changelog on GitHub",
      releasesLink: "All releases on GitHub",
      rssLink: "RSS",
      howTitle: "How releases work",
      howBody:
        "Releases follow semantic versioning. Each release ships with a tag, a checksum list, a signature, build provenance and a software bill of materials. The installer is not code-signed — verify its checksum before running it.",
      meaningTitle: "What this means for you",
      meaningBody:
        "Update only after verifying. If a new version fails, roll back to the previous one and restore from an encrypted backup.",
      indexHeadings: ["What's new", "Releases", "How releases work", "What this means for you"],
    },
    ru: {
      title: "Что нового",
      desc: `Что нового в Penny: все выпуски от новых к старым с кратким описанием и исправлениями простым языком. Последний выпуск: ${version}.`,
      h1: "Что нового в Penny",
      lead: "Все выпуски Penny от новых к старым: что изменилось простым языком. Полный технический список изменений — на GitHub.",
      latestLabel: "Последний выпуск",
      latestBadge: "Новый",
      versionsAria: "Выбор версии",
      highlightsTitle: "Главное в {v}",
      fixesLabel: "Исправления",
      notesLabel: "Примечания",
      detailsLabel: "Технические подробности на GitHub",
      verifyLink: "Проверка загрузки",
      changelogLink: "Технический список изменений на GitHub",
      releasesLink: "Все выпуски на GitHub",
      rssLink: "RSS",
      howTitle: "Как выходят выпуски",
      howBody:
        "Версии следуют семантическому версионированию. Каждый выпуск содержит тег, список контрольных сумм, подпись, сведения о сборке и перечень компонентов. Установщик не подписан кодом — проверьте контрольную сумму перед запуском.",
      meaningTitle: "Что это значит для вас",
      meaningBody:
        "Обновляйтесь только после проверки. Если новая версия не работает, вернитесь к предыдущей и восстановите данные из зашифрованной копии.",
      indexHeadings: ["Что нового", "Выпуски", "Как выходят выпуски", "Что это значит для вас"],
    },
  };
}
