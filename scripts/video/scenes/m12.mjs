import { DISCLAIMER, STABLE_LINKS } from "../claims.mjs";

const production = {
  id: "M12",
  qualifiers: ["demo-data", "unsigned-installer", "beta-connection", "preview-before-save"],
  requiredDisclaimer: true,
  theme: "light",
  cta: { download: STABLE_LINKS.download },
  scenes: [
    {
      id: "start",
      seconds: 10,
      kicker: { he: "התקנה", en: "Install" },
      title: { he: "מההורדה ועד מסך הבית.", en: "From download to home screen." },
      body: {
        he: "Penny למחשב שלכם — Windows, macOS או Linux.",
        en: "Penny for your computer — Windows, macOS or Linux.",
      },
      caption: {
        he: "Penny מותקנת על המחשב שלכם — Windows, macOS או Linux. נעבור על הצעדים מההורדה ועד מסך הבית.",
        en: "Penny installs on your computer — Windows, macOS or Linux. Here are the steps from download to home screen.",
      },
      visual: { kind: "card", icon: "download" },
    },
    {
      id: "download",
      seconds: 15,
      kicker: { he: "שלב 1", en: "Step 1" },
      title: { he: "בוחרים את הקובץ למחשב שלכם.", en: "Pick the file for your computer." },
      body: {
        he: "ההורדה תמיד מהעמוד הרשמי: אישור GitHub, הקובץ העדכני.",
        en: "Always download from the official page: the GitHub release with the latest file.",
      },
      caption: {
        he: "מורידים מהעמוד הרשמי של ההפצות ב-GitHub. בוחרים את הקובץ המתאים למחשב, ואם לא בטוחים — קוראים את מדריך ההתקנה.",
        en: "Download from the official GitHub releases page. Pick the file for your computer, and if unsure, read the install guide.",
      },
      visual: {
        kind: "url",
        url: "github.com/Sergey-Bar/Penny/releases/latest",
        chips: [
          { he: "Windows:Penny-Setup-<version>.exe", en: "Windows: Penny-Setup-<version>.exe" },
          { he: "macOS: DMG (לא חתום)", en: "macOS: DMG (unsigned)" },
          { he: "Linux / Docker", en: "Linux / Docker" },
        ],
      },
    },
    {
      id: "unsigned",
      seconds: 15,
      kicker: { he: "שלב 2", en: "Step 2" },
      title: {
        he: "אזהרת Windows? המתקין אינו חתום.",
        en: "Windows warning? The installer is unsigned.",
      },
      body: {
        he: "בדקו שהקובץ הורד מהעמוד הרשמי. אל תכבו אנטי־וירוס או הגנות מערכת.",
        en: "Check that the file came from the official page. Do not disable antivirus or system protections.",
      },
      caption: {
        he: "Windows עשויה להציג אזהרה כי המתקין אינו חתום. בדקו שהקובץ הורד מהעמוד הרשמי של Penny. אל תכבו אנטי־וירוס.",
        en: "Windows may show a warning because the installer is unsigned. Check that the file came from Penny's official page. Do not disable antivirus.",
      },
      visual: { kind: "warning", label: { he: "המתקין אינו חתום", en: "Unsigned installer" } },
    },
    {
      id: "first-run",
      seconds: 10,
      kicker: { he: "שלב 3", en: "Step 3" },
      title: { he: "פותחים ובוחרים מי משתמש.", en: "Open it and pick who's using it." },
      body: {
        he: "פרופילים נפרדים לבני הבית, על אותו מחשב.",
        en: "Separate profiles for household members, on the same computer.",
      },
      caption: {
        he: "אחרי הפתיחה בוחרים פרופיל. לכל בן בית יש פרופיל משלו על אותו מחשב.",
        en: "After opening, pick a profile. Each household member has their own profile on the same computer.",
      },
      visual: {
        kind: "shot",
        shot: "profiles",
        label: { he: "מי משתמש?", en: "Who's using?" },
        standalone: true,
      },
      badge: true,
    },
    {
      id: "local",
      seconds: 15,
      kicker: { he: "איפה הנתונים", en: "Where data lives" },
      title: { he: "הכל נשמר על המחשב שלכם.", en: "Everything is stored on your computer." },
      body: {
        he: "בלי חשבון ענן. אפשר לייצא גיבוי ולשחזר.",
        en: "No cloud account. You can export a backup and restore it.",
      },
      caption: {
        he: "הנתונים נשמרים על המחשב שלכם, בלי חשבון ענן. אפשר לייצא גיבוי מוצפן ולשחזר אותו.",
        en: "Your data is stored on your computer, with no cloud account. You can export an encrypted backup and restore it.",
      },
      visual: {
        kind: "shot",
        shot: "privacy",
        label: { he: "פרטיות ואבטחה", en: "Privacy and security" },
      },
      badge: true,
    },
    {
      id: "connect-or-import",
      seconds: 10,
      kicker: { he: "שלב 4", en: "Step 4" },
      title: { he: "מחברים מקור או מייבאים קובץ.", en: "Connect a source or import a file." },
      body: {
        he: "חיבור פתוח בגרסת בטא, עם תצוגה מקדימה. ייבוא קובץ תמיד זמין.",
        en: "An open connection in beta, with a preview. File import always works.",
      },
      caption: {
        he: "מחברים מקור או מייבאים קובץ — בבחירתכם. חיבורים בגרסת בטא, ורואים תצוגה מקדימה לפני שמירה. ייבוא קובץ תמיד זמין.",
        en: "Connect a source or import a file — your choice. Connections are in beta, and you see a preview before saving. File import always stays available.",
      },
      visual: {
        kind: "end",
        shot: "connections",
        links: [
          { label: { he: "הורדה", en: "Download" }, value: STABLE_LINKS.download },
          { label: { he: "מדריך ההתקנה", en: "Install guide" }, value: STABLE_LINKS.installGuide },
        ],
      },
      badge: true,
      disclaimer: true,
      footnote: DISCLAIMER,
    },
  ],
};

export default production;
