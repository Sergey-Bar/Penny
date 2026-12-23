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
      desc: `מה השתנה בכל גרסה של Penny, בשפה פשוטה, מהחדשה לישנה. הגרסה האחרונה: ${version}.`,
      h1: "מה חדש ב-Penny",
      lead: "מה אפשר לעשות עכשיו ומה תוקן, בשפה פשוטה. בחרו גרסה מהרשימה.",
      latestLabel: "הגרסה האחרונה",
      latestBadge: "אחרונה",
      versionsAria: "בחירת גרסה",
      highlightsTitle: "מה השתנה ב-{v}",
      fixesLabel: "תיקונים",
      notesLabel: "הערות",
      detailsLabel: "הפירוט הטכני ב-GitHub",
      verifyLink: "אימות הורדה",
      changelogLink: "הפירוט הטכני המלא",
      releasesLink: "כל הגרסאות ב-GitHub",
      rssLink: "RSS",
      howTitle: "איך יוצאת גרסה",
      howBody:
        "מספר ראשון שמתחלף אומר שינוי גדול. מספר אחרון שמתחלף אומר תיקונים. לכל גרסה מצורפת רשימה חתומה, שבעזרתה מוודאים שהקובץ מקורי. קובץ ההתקנה עצמו לא חתום בחתימת קוד, ולכן כדאי לבדוק אותו לפני שמריצים.",
      meaningTitle: "איך מעדכנים בבטחה",
      meaningBody:
        "מגבים, בודקים את הקובץ ואז מעדכנים. אם משהו השתבש, חוזרים לגרסה הקודמת ומשחזרים מהגיבוי המוצפן.",
      indexHeadings: ["מה חדש", "גרסאות", "איך יוצאת גרסה", "איך מעדכנים בבטחה"],
    },
    en: {
      title: "What's new",
      desc: `What changed in every Penny release, in plain words, newest first. Latest release: ${version}.`,
      h1: "What's new in Penny",
      lead: "What you can do now and what was fixed, in plain words. Pick a version from the list.",
      latestLabel: "Latest release",
      latestBadge: "Latest",
      versionsAria: "Choose a version",
      highlightsTitle: "What changed in {v}",
      fixesLabel: "Fixes",
      notesLabel: "Notes",
      detailsLabel: "Technical details on GitHub",
      verifyLink: "Verify a download",
      changelogLink: "The full technical changelog",
      releasesLink: "All releases on GitHub",
      rssLink: "RSS",
      howTitle: "How releases work",
      howBody:
        "A new first number means a big change. A new last number means fixes. Every release comes with a signed list you can use to check that your file is the original. The installer itself is not code-signed, so check it before you run it.",
      meaningTitle: "How to update safely",
      meaningBody:
        "Back up, check the file, then update. If something goes wrong, go back to the previous version and restore from your encrypted backup.",
      indexHeadings: ["What's new", "Releases", "How releases work", "How to update safely"],
    },
    ru: {
      title: "Что нового",
      desc: `Что изменилось в каждой версии Penny, простыми словами, от новых к старым. Последний выпуск: ${version}.`,
      h1: "Что нового в Penny",
      lead: "Что теперь можно делать и что исправлено, простыми словами. Выберите версию в списке.",
      latestLabel: "Последний выпуск",
      latestBadge: "Новый",
      versionsAria: "Выбор версии",
      highlightsTitle: "Что изменилось в {v}",
      fixesLabel: "Исправления",
      notesLabel: "Примечания",
      detailsLabel: "Технические подробности на GitHub",
      verifyLink: "Проверка загрузки",
      changelogLink: "Полный технический список",
      releasesLink: "Все выпуски на GitHub",
      rssLink: "RSS",
      howTitle: "Как выходят выпуски",
      howBody:
        "Меняется первое число — большие изменения. Меняется последнее — исправления. К каждому выпуску приложен подписанный список, по которому можно проверить, что файл оригинальный. Сам установщик не подписан, поэтому проверьте его перед запуском.",
      meaningTitle: "Как обновляться безопасно",
      meaningBody:
        "Сделайте копию, проверьте файл и обновите. Если что-то пошло не так, вернитесь к прежней версии и восстановите данные из зашифрованной копии.",
      indexHeadings: ["Что нового", "Выпуски", "Как выходят выпуски", "Как обновляться безопасно"],
    },
  };
}
