// Small locale helper for the Electron shell. All surfaces (loading page, dialogs, errors) use
// these dictionaries so Chinese/Hebrew/English/Russian users never see a hardcoded language.

const LOCALES = ["he", "en", "ru", "fr"];

const MESSAGES = {
  he: {
    loadingTitle: "Penny מתחילה",
    loadingBody: "עוד רגע, טוענת את הנתונים שלכם.",
    stageStartingDb: "מפעילה את מסד הנתונים המקומי…",
    stageStartingServer: "מפעילה את שרת Penny…",
    stageWaitingReady: "ממתינה שמסד הנתונים יהיה מוכן…",
    stageLoadingApp: "טוענת את האפליקציה…",
    stageRetrying: "מנסה שוב…",
    waitingFor: "קוד:",
    retry: "ניסיון נוסף",
    quit: "יציאה",
    openLogs: "הצגת יומן",
    errorTitle: "Penny לא הצליחה להתחיל",
    missingFiles: "קבצי האפליקציה חסרים ({entry}). התקינו מחדש את Penny.",
    dbStartFailed: "Penny לא הצליחה להפעיל את מסד הנתונים המקומי.",
    timeoutTitle: "Penny לא הגיעה למצב מוכן בזמן",
    timeoutBody: "מסד הנתונים או השרת לא היו מוכנים תוך 10 דקות. בדקו את היומן ונסו שוב.",
    serverStopped: "Penny נעצרה unexpectedly (קוד {code}).",
    restart: "הפעלה מחדש",
    quitApp: "יציאה",
    detailsLog: "פרטים: {log}",
    versionMismatchTitle: "אי התאמה בין גרסת המעטפת לגרסת השרת",
    versionMismatchBody:
      "המעטפת היא גרסה {shell} והשרת מדווח על {server}. ייתכן שהעדכון לא הושלם; הורידו את הגרסה האחרונה והתקינו שוב.",
    migrationTitle: "Penny 3.0",
    migrationMessage: "הנתונים מגרסה 2.x הועברו ל-PostgreSQL.",
    migrationDetail: "{tables} טבלאות, {rows} רשומות. גיבוי נשמר בתיקיית הגיבויים.",
    migrationWarnings: "הערות בדיקה: {warnings}",
    continue: "המשך",
    updateReadyTitle: "גרסה {version} מוכנה",
    updateReadyDetail:
      "ההתקנה לוקחת כמה שניות והנתונים שלכם נשארים כמו שהם. עדכון אוטומטי זמין ב-Windows בלבד; ב-macOS/Linux הורידו את הגרסה החדשה מ-GitHub. בחרו 'אחר כך' כדי להתקין כשתסגרו את Penny.",
    updateNow: "הפעלה מחדש עכשיו",
    updateLater: "אחר כך",
    updateWindowsOnly: "עדכון אוטומטי זמין ב-Windows בלבד.",
  },
  en: {
    loadingTitle: "Penny is starting",
    loadingBody: "One moment, loading your data.",
    stageStartingDb: "Starting the local database…",
    stageStartingServer: "Starting the Penny server…",
    stageWaitingReady: "Waiting for the database to be ready…",
    stageLoadingApp: "Loading the app…",
    stageRetrying: "Retrying…",
    waitingFor: "Status:",
    retry: "Retry",
    quit: "Quit",
    openLogs: "Show log",
    errorTitle: "Penny could not start",
    missingFiles: "The app files are missing ({entry}). Reinstall Penny.",
    dbStartFailed: "Penny could not start its local database.",
    timeoutTitle: "Penny did not become ready in time",
    timeoutBody:
      "The database or server was not ready within 10 minutes. Check the log and try again.",
    serverStopped: "Penny stopped unexpectedly (code {code}).",
    restart: "Restart",
    quitApp: "Quit",
    detailsLog: "Details: {log}",
    versionMismatchTitle: "Shell and server versions differ",
    versionMismatchBody:
      "The shell is version {shell} and the server reports {server}. The update may not have finished; download the latest release and install it again.",
    migrationTitle: "Penny 3.0",
    migrationMessage: "Your 2.x data was moved to PostgreSQL.",
    migrationDetail: "{tables} tables, {rows} rows. A backup was kept in the backups folder.",
    migrationWarnings: "Verification notes: {warnings}",
    continue: "Continue",
    updateReadyTitle: "Penny {version} is ready",
    updateReadyDetail:
      "It installs in a few seconds and your data stays as it is. Automatic updates are Windows-only; on macOS/Linux download the new release from GitHub. Choose Later to install it when you close Penny.",
    updateNow: "Restart now",
    updateLater: "Later",
    updateWindowsOnly: "Automatic updates are Windows-only.",
  },
  ru: {
    loadingTitle: "Penny запускается",
    loadingBody: "Секунду, загружаем ваши данные.",
    stageStartingDb: "Запуск локальной базы данных…",
    stageStartingServer: "Запуск сервера Penny…",
    stageWaitingReady: "Ожидание готовности базы данных…",
    stageLoadingApp: "Загрузка приложения…",
    stageRetrying: "Повторная попытка…",
    waitingFor: "Статус:",
    retry: "Повторить",
    quit: "Выход",
    openLogs: "Открыть журнал",
    errorTitle: "Penny не удалось запустить",
    missingFiles: "Файлы приложения отсутствуют ({entry}). Переустановите Penny.",
    dbStartFailed: "Penny не удалось запустить локальную базу данных.",
    timeoutTitle: "Penny не стала готовой вовремя",
    timeoutBody: "База данных или сервер не были готовы за 10 минут. Проверьте журнал и повторите.",
    serverStopped: "Penny неожиданно остановилась (код {code}).",
    restart: "Перезапустить",
    quitApp: "Выход",
    detailsLog: "Подробности: {log}",
    versionMismatchTitle: "Версии оболочки и сервера различаются",
    versionMismatchBody:
      "Оболочка версии {shell}, сервер сообщает {server}. Обновление могло не завершиться; скачайте последний выпуск и установите заново.",
    migrationTitle: "Penny 3.0",
    migrationMessage: "Данные 2.x перенесены в PostgreSQL.",
    migrationDetail: "Таблиц: {tables}, строк: {rows}. Копия сохранена в папке резервных копий.",
    migrationWarnings: "Замечания проверки: {warnings}",
    continue: "Продолжить",
    updateReadyTitle: "Penny {version} готова",
    updateReadyDetail:
      "Установка занимает несколько секунд, данные не меняются. Автообновление работает только в Windows; в macOS/Linux скачайте новый выпуск с GitHub. Выберите «Позже», чтобы установить при закрытии Penny.",
    updateNow: "Перезапустить сейчас",
    updateLater: "Позже",
    updateWindowsOnly: "Автообновление доступно только в Windows.",
  },
  fr: {
    loadingTitle: "Penny démarre",
    loadingBody: "Un instant, chargement de vos données.",
    stageStartingDb: "Démarrage de la base de données locale…",
    stageStartingServer: "Démarrage du serveur Penny…",
    stageWaitingReady: "En attente de la base de données…",
    stageLoadingApp: "Chargement de l’application…",
    stageRetrying: "Nouvelle tentative…",
    waitingFor: "Statut :",
    retry: "Réessayer",
    quit: "Quitter",
    openLogs: "Afficher le journal",
    errorTitle: "Penny n’a pas pu démarrer",
    missingFiles: "Les fichiers de l’application sont manquants ({entry}). Réinstallez Penny.",
    dbStartFailed: "Penny n’a pas pu démarrer sa base de données locale.",
    timeoutTitle: "Penny n’est pas prête à temps",
    timeoutBody:
      "La base de données ou le serveur n’était pas prêt sous 10 minutes. Vérifiez le journal et réessayez.",
    serverStopped: "Penny s’est arrêtée inopinément (code {code}).",
    restart: "Redémarrer",
    quitApp: "Quitter",
    detailsLog: "Détails : {log}",
    versionMismatchTitle: "Les versions du shell et du serveur diffèrent",
    versionMismatchBody:
      "Le shell est en version {shell} et le serveur signale {server}. La mise à jour n’est peut-être pas terminée ; téléchargez la dernière version et installez-la à nouveau.",
    migrationTitle: "Penny 3.0",
    migrationMessage: "Vos données 2.x ont été déplacées vers PostgreSQL.",
    migrationDetail:
      "{tables} tables, {rows} lignes. Une sauvegarde a été conservée dans le dossier des sauvegardes.",
    migrationWarnings: "Remarques de vérification : {warnings}",
    continue: "Continuer",
    updateReadyTitle: "Penny {version} est prête",
    updateReadyDetail:
      "L’installation prend quelques secondes et vos données restent inchangées. Les mises à jour automatiques sont disponibles sous Windows ; sous macOS/Linux, téléchargez la nouvelle version depuis GitHub. Choisissez Plus tard pour l’installer à la fermeture de Penny.",
    updateNow: "Redémarrer maintenant",
    updateLater: "Plus tard",
    updateWindowsOnly: "Les mises à jour automatiques sont disponibles sous Windows uniquement.",
  },
};

function normalizeLocale(value) {
  const raw = String(value || "")
    .trim()
    .toLowerCase();
  if (raw.startsWith("he") || raw.startsWith("iw")) return "he";
  if (raw.startsWith("ru")) return "ru";
  if (raw.startsWith("fr")) return "fr";
  if (raw.startsWith("en")) return "en";
  return null;
}

/** Picks a supported locale from an explicit saved setting, the OS app locale, or env. */
function resolveLocale(appLocale, savedLocale, envLocale = process.env.PENNY_LOCALE) {
  return (
    normalizeLocale(savedLocale) || normalizeLocale(envLocale) || normalizeLocale(appLocale) || "en"
  );
}

function translate(locale, key, vars = {}) {
  const table = MESSAGES[normalizeLocale(locale) || "en"] || MESSAGES.en;
  const template = table[key] ?? MESSAGES.en[key] ?? key;
  return String(template).replace(/\{(\w+)\}/g, (_match, name) =>
    vars[name] === undefined ? "" : String(vars[name]),
  );
}

function dirFor(locale) {
  return normalizeLocale(locale) === "he" ? "rtl" : "ltr";
}

module.exports = {
  LOCALES,
  MESSAGES,
  normalizeLocale,
  resolveLocale,
  translate,
  dirFor,
};
