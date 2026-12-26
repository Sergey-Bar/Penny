import type { ErrorCode } from "../error-codes";
import { randomId } from "../random-id";
import { getActiveProfileIdSync, getActiveWorkspaceIdSync } from "../workspace-store";

const BASE = "";

function withWorkspaceHeader(init?: RequestInit): RequestInit {
  const wsId = getActiveWorkspaceIdSync();
  const headers = new Headers(init?.headers);
  if (wsId != null && !headers.has("x-workspace-id")) {
    headers.set("x-workspace-id", String(wsId));
  }
  const profileId = getActiveProfileIdSync();
  if (profileId != null && !headers.has("x-profile-id"))
    headers.set("x-profile-id", String(profileId));
  // Every first-party mutation carries a key so a retried request replays instead of repeating.
  const method = (init?.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD" && !headers.has("idempotency-key")) {
    headers.set("idempotency-key", randomId());
  }
  return { ...init, headers };
}

/** Error messages in the UI's language. Server details are mostly English, so in Hebrew we explain by status instead. */
export const ERRORS = {
  he: {
    network: "אין חיבור לשרת של Penny. ודאו שהאפליקציה פועלת ונסו שוב.",
    400: "חלק מהפרטים לא תקינים. בדקו אותם ונסו שוב.",
    401: "צריך להתחבר מחדש. רעננו את הדף.",
    403: "אין הרשאה לפעולה הזאת.",
    404: "לא מצאנו את מה שחיפשתם. ייתכן שזה נמחק.",
    409: "הנתונים השתנו בינתיים. רעננו את הדף ונסו שוב.",
    syncBusy: "סנכרון כבר רץ עכשיו. נסו שוב בעוד רגע.",
    locked: "האפליקציה נעולה. הזינו את הקוד כדי להמשיך.",
    signInRequired: "צריך לבחור משתמש מחדש. רעננו את הדף.",
    badJson: "הבקשה לא נשלחה כמו שצריך. רעננו את הדף ונסו שוב.",
    dbBusy: "הנתונים נשמרים כרגע. חכו רגע ונסו שוב.",
    diskFull: "אין מספיק מקום פנוי בדיסק, ולכן השינוי לא נשמר. פנו מקום ונסו שוב.",
    dbCorrupt: "קובץ הנתונים פגום. שחזרו מגיבוי דרך ההגדרות.",
    dbUnavailable:
      "אי אפשר לפתוח את קובץ הנתונים או לכתוב אליו. בדקו שיש הרשאת כתיבה לתיקיית הנתונים והפעילו מחדש את האפליקציה.",
    streamLost: "החיבור נקטע לפני שהפעולה הסתיימה. בדקו ש־Penny פועלת ונסו שוב.",

    ownerRequired: "רק הבעלים של Penny יכול לבצע את הפעולה הזאת.",
    workspaceDenied: "אין הרשאה לסביבה הזאת.",
    duplicateName: "כבר קיים פריט בשם הזה. בחרו שם אחר.",
    lastProfile: "אי אפשר למחוק את הפרופיל האחרון. הוסיפו פרופיל חדש קודם.",
    lastWorkspace: "אי אפשר למחוק את הסביבה האחרונה.",
    hasChildren: "לקטגוריה הזאת יש תתי־קטגוריות. מחקו אותן קודם.",
    targetMissing: "הקטגוריה שאליה משייכים כבר לא קיימת.",
    notLeafTarget: "אפשר לבחור רק קטגוריה ראשית בתור הורה.",
    kindMismatch: "אי אפשר לשים קטגוריית הוצאה תחת קטגוריית הכנסה, או להיפך.",
    selfParent: "קטגוריה לא יכולה להיות ההורה של עצמה.",
    childHasChildren: "לקטגוריה הזאת כבר יש תתי־קטגוריות, ולכן אי אפשר להעביר אותה.",
    weakPassphrase: "השתמשו בסיסמה של לפחות 8 תווים.",
    badPassphrase: "סיסמה שגויה או קובץ גיבוי פגום.",
    invalidBackup: "הקובץ אינו גיבוי v3 תקין.",
    backupUnavailable: "גיבוי ושחזור אינם זמינים כי חיבור הבעלים של PostgreSQL לא מוגדר.",
    backupFailed: "לא ניתן ליצור את הגיבוי.",
    restoreFailed: "לא ניתן לשחזר את הגיבוי.",
    confirmRequired: "האישור לא תאם. שום דבר לא שוחזר.",
    backupFileRequired: "בחרו קובץ גיבוי .pennyv3.",
    backupTooLarge: "קובץ הגיבוי גדול מדי.",
    dockerPortMapping: "בהתקנת Docker הגישה נקבעת לפי מיפוי הפורט ב-compose, לא במתג הזה.",
    postgresNotConfigured: "מסד הנתונים של v3 לא מוגדר.",
    demoReadOnly: "הפעולה הזאת כבויה בהדגמה, והנתונים כאן הם לדוגמה.",
    migrationsPending: "צריך להשלים מיגרציות של מסד הנתונים.",
    schemaMismatch: "גרסת סכימת מסד הנתונים אינה תואמת.",
    conflictMoved: "הרשומה השתנתה שוב. רעננו ובדקו מחדש.",

    429: "יותר מדי ניסיונות. חכו רגע ונסו שוב.",
    server: "משהו השתבש אצלנו. נסו שוב בעוד רגע.",
  },
  en: {
    network: "Can't reach the Penny server. Make sure the app is running and try again.",
    400: "Some details aren't valid. Check them and try again.",
    401: "Please sign in again. Refresh the page.",
    403: "You don't have permission for this.",
    404: "We couldn't find that. It may have been deleted.",
    409: "The data changed meanwhile. Refresh the page and try again.",
    syncBusy: "A sync is already running. Try again in a moment.",
    locked: "The app is locked. Enter your code to continue.",
    signInRequired: "Please choose a user again. Refresh the page.",
    badJson: "The request didn't go through properly. Refresh the page and try again.",
    dbBusy: "Your data is being saved right now. Wait a moment and try again.",
    diskFull: "The disk is full, so the change wasn't saved. Free up some space and try again.",
    dbCorrupt: "The data file is damaged. Restore from a backup in Settings.",
    dbUnavailable:
      "The data file can't be opened or written. Check that the data folder is writable, then restart the app.",
    streamLost:
      "The connection dropped before it finished. Check that Penny is running and try again.",

    ownerRequired: "Only the owner of Penny can do this.",
    workspaceDenied: "You don't have access to this workspace.",
    duplicateName: "Something with that name already exists. Pick another name.",
    lastProfile: "The last profile can't be deleted. Add another profile first.",
    lastWorkspace: "The last workspace can't be deleted.",
    hasChildren: "This category has subcategories. Delete them first.",
    targetMissing: "The category you're moving it under no longer exists.",
    notLeafTarget: "Only a top-level category can be the parent.",
    kindMismatch: "An expense category can't sit under an income category, or the other way round.",
    selfParent: "A category can't be its own parent.",
    childHasChildren: "This category already has subcategories, so it can't be moved.",
    weakPassphrase: "Use a passphrase of at least 8 characters.",
    badPassphrase: "Wrong passphrase or corrupted backup file.",
    invalidBackup: "This file is not a valid Penny v3 backup.",
    backupUnavailable:
      "Backup and restore are unavailable because the PostgreSQL owner connection is not configured.",
    backupFailed: "The backup could not be created.",
    restoreFailed: "The backup could not be restored.",
    confirmRequired: "The confirmation did not match. Nothing was restored.",
    backupFileRequired: "Choose a .pennyv3 backup file first.",
    backupTooLarge: "The backup file is too large.",
    dockerPortMapping:
      "In a Docker install, access is controlled by the compose port mapping, not this switch.",
    postgresNotConfigured: "The v3 database is not configured.",
    demoReadOnly: "This action is off in the demo; the data here is sample data.",
    migrationsPending: "Database migrations need to be applied.",
    schemaMismatch: "The database schema version does not match this build.",
    conflictMoved: "The record changed again. Refresh and review it again.",

    429: "Too many attempts. Wait a moment and try again.",
    server: "Something went wrong on our side. Try again in a moment.",
  },
  ru: {
    network:
      "Не удаётся связаться с сервером Penny. Убедитесь, что приложение запущено, и повторите.",
    400: "Некоторые данные неверны. Проверьте их и повторите.",
    401: "Войдите снова. Обновите страницу.",
    403: "У вас нет прав на это действие.",
    404: "Не найдено. Возможно, запись была удалена.",
    409: "Данные изменились. Обновите страницу и повторите.",
    syncBusy: "Синхронизация уже выполняется. Повторите через мгновение.",
    locked: "Приложение заблокировано. Введите код, чтобы продолжить.",
    signInRequired: "Выберите пользователя снова. Обновите страницу.",
    badJson: "Запрос не прошёл как надо. Обновите страницу и повторите.",
    dbBusy: "Данные сейчас сохраняются. Подождите мгновение и повторите.",
    diskFull:
      "На диске не хватает места, поэтому изменение не сохранено. Освободите место и повторите.",
    dbCorrupt: "Файл данных повреждён. Восстановите его из резервной копии в настройках.",
    dbUnavailable:
      "Не удаётся открыть или записать файл данных. Проверьте права на папку данных и перезапустите приложение.",
    streamLost: "Соединение оборвалось до завершения. Проверьте, что Penny запущена, и повторите.",
    ownerRequired: "Это может сделать только владелец Penny.",
    workspaceDenied: "У вас нет доступа к этому рабочему пространству.",
    duplicateName: "Объект с таким названием уже существует. Выберите другое название.",
    lastProfile: "Последний профиль удалить нельзя. Сначала добавьте новый профиль.",
    lastWorkspace: "Последнее рабочее пространство удалить нельзя.",
    hasChildren: "У этой категории есть подкатегории. Сначала удалите их.",
    targetMissing: "Категория, куда вы переносите, больше не существует.",
    notLeafTarget: "Родителем может быть только категория верхнего уровня.",
    kindMismatch: "Категория расходов не может быть внутри категории доходов, и наоборот.",
    selfParent: "Категория не может быть родителем самой себя.",
    childHasChildren: "У этой категории уже есть подкатегории, поэтому её нельзя перенести.",
    weakPassphrase: "Используйте фразу не короче 8 символов.",
    badPassphrase: "Неверная фраза или повреждённый файл резервной копии.",
    invalidBackup: "Это не корректная резервная копия Penny v3.",
    backupUnavailable: "Резервные копии недоступны: не настроено подключение владельца PostgreSQL.",
    backupFailed: "Не удалось создать резервную копию.",
    restoreFailed: "Не удалось восстановить резервную копию.",
    confirmRequired: "Подтверждение не совпало. Ничего не восстановлено.",
    backupFileRequired: "Сначала выберите файл .pennyv3.",
    backupTooLarge: "Файл резервной копии слишком большой.",
    dockerPortMapping:
      "В установке Docker доступ определяется публикацией порта в compose, а не этим переключателем.",
    postgresNotConfigured: "База данных v3 не настроена.",
    demoReadOnly: "В демоверсии это действие отключено, данные здесь — пример.",
    migrationsPending: "Нужно применить миграции базы данных.",
    schemaMismatch: "Версия схемы базы данных не соответствует этой сборке.",
    conflictMoved: "Запись снова изменилась. Обновите и проверьте ещё раз.",
    429: "Слишком много попыток. Подождите мгновение и повторите.",
    server: "Что-то пошло не так на нашей стороне. Повторите через мгновение.",
  },
  fr: {
    network:
      "Impossible de joindre le serveur Penny. Vérifiez que l’application fonctionne et réessayez.",
    400: "Certaines informations ne sont pas valides. Vérifiez-les et réessayez.",
    401: "Reconnectez-vous. Actualisez la page.",
    403: "Vous n’avez pas l’autorisation pour cette action.",
    404: "Élément introuvable. Il a peut-être été supprimé.",
    409: "Les données ont changé entre-temps. Actualisez la page et réessayez.",
    syncBusy: "Une synchronisation est déjà en cours. Réessayez dans un instant.",
    locked: "L’application est verrouillée. Saisissez votre code pour continuer.",
    signInRequired: "Choisissez à nouveau un utilisateur. Actualisez la page.",
    badJson: "La requête n’est pas passée correctement. Actualisez la page et réessayez.",
    dbBusy: "Vos données sont en cours d’enregistrement. Patientez un instant et réessayez.",
    diskFull:
      "Le disque est plein, la modification n’a pas été enregistrée. Libérez de l’espace et réessayez.",
    dbCorrupt: "Le fichier de données est endommagé. Restaurez une sauvegarde dans Réglages.",
    dbUnavailable:
      "Le fichier de données ne peut pas être ouvert ni modifié. Vérifiez les droits du dossier de données puis redémarrez l’application.",
    streamLost:
      "La connexion s’est interrompue avant la fin. Vérifiez que Penny fonctionne et réessayez.",
    ownerRequired: "Seul le propriétaire de Penny peut faire cela.",
    workspaceDenied: "Vous n’avez pas accès à cet espace de travail.",
    duplicateName: "Un élément de ce nom existe déjà. Choisissez un autre nom.",
    lastProfile: "Le dernier profil ne peut pas être supprimé. Ajoutez d’abord un autre profil.",
    lastWorkspace: "Le dernier espace de travail ne peut pas être supprimé.",
    hasChildren: "Cette catégorie a des sous-catégories. Supprimez-les d’abord.",
    targetMissing: "La catégorie de destination n’existe plus.",
    notLeafTarget: "Seule une catégorie de premier niveau peut être parente.",
    kindMismatch:
      "Une catégorie de dépenses ne peut pas être placée sous une catégorie de revenus, ni inversement.",
    selfParent: "Une catégorie ne peut pas être son propre parent.",
    childHasChildren: "Cette catégorie a déjà des sous-catégories et ne peut pas être déplacée.",
    weakPassphrase: "Utilisez une phrase secrète d’au moins 8 caractères.",
    badPassphrase: "Phrase secrète incorrecte ou fichier de sauvegarde corrompu.",
    invalidBackup: "Ce fichier n’est pas une sauvegarde Penny v3 valide.",
    backupUnavailable:
      "La sauvegarde et la restauration sont indisponibles car la connexion propriétaire PostgreSQL n’est pas configurée.",
    backupFailed: "La sauvegarde n’a pas pu être créée.",
    restoreFailed: "La sauvegarde n’a pas pu être restaurée.",
    confirmRequired: "La confirmation ne correspond pas. Rien n’a été restauré.",
    backupFileRequired: "Choisissez d’abord un fichier .pennyv3.",
    backupTooLarge: "Le fichier de sauvegarde est trop volumineux.",
    dockerPortMapping:
      "Dans une installation Docker, l’accès est contrôlé par le mappage de ports compose, pas par ce commutateur.",
    postgresNotConfigured: "La base de données v3 n’est pas configurée.",
    demoReadOnly: "Cette action est désactivée dans la démo ; les données sont des exemples.",
    migrationsPending: "Les migrations de la base de données doivent être appliquées.",
    schemaMismatch: "La version du schéma de la base de données ne correspond pas à cette version.",
    conflictMoved: "L’enregistrement a encore changé. Actualisez et vérifiez à nouveau.",
    429: "Trop de tentatives. Patientez un instant et réessayez.",
    server: "Un problème est survenu de notre côté. Réessayez dans un instant.",
  },
} as const;

/** Machine codes the API and the proxy send; they are never shown as they are. */
/** A failed request: `status` lets callers tell a user error from a broken server. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | "network",
    readonly code?: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** A server `code` the app words itself; anything else falls back to the status text. */
const CODE_MESSAGES: Record<string, keyof typeof ERRORS.he> &
  Record<ErrorCode, keyof typeof ERRORS.he> = {
  locked: "locked",
  "sign-in-required": "signInRequired",
  "sync-running": "syncBusy",
  bad_json: "badJson",
  bad_money: 400,
  db_busy: "dbBusy",
  disk_full: "diskFull",
  db_corrupt: "dbCorrupt",
  db_unavailable: "dbUnavailable",
  "owner-required": "ownerRequired",
  "workspace-access-denied": "workspaceDenied",
  "duplicate-name": "duplicateName",
  "last-profile": "lastProfile",
  "last-workspace": "lastWorkspace",
  "has-children": "hasChildren",
  "not-found": 404,
  "target-not-found": "targetMissing",
  "not-leaf-target": "notLeafTarget",
  "kind-mismatch": "kindMismatch",
  "self-parent": "selfParent",
  "child-has-children": "childHasChildren",
  weak_passphrase: "weakPassphrase",
  bad_passphrase: "badPassphrase",
  invalid_backup: "invalidBackup",
  backup_missing: "invalidBackup",
  backup_unavailable: "backupUnavailable",
  backup_failed: "backupFailed",
  restore_failed: "restoreFailed",
  confirm_required: "confirmRequired",
  backup_file_required: "backupFileRequired",
  backup_too_large: "backupTooLarge",
  docker_port_mapping: "dockerPortMapping",
  postgres_not_configured: "postgresNotConfigured",
  migrations_pending: "migrationsPending",
  schema_version_mismatch: "schemaMismatch",
  conflict_moved: "conflictMoved",
  demo_read_only: "demoReadOnly",
};

export const uiLang = (): "he" | "en" | "ru" | "fr" => {
  if (typeof document === "undefined") return "he";
  const lang = document.documentElement.lang;
  return lang === "en" || lang === "ru" || lang === "fr" ? lang : "he";
};

/** Picks a message the user can read: the server's own text when it is in the UI language, else one by status. */
export function friendlyError(status: number | "network", body = "", lang = uiLang()): string {
  let detail = body.trim();
  let serverCode = "";
  try {
    const j = JSON.parse(detail) as { error?: unknown; message?: unknown; code?: unknown };
    detail = String(j.error ?? j.message ?? "");
    serverCode = typeof j.code === "string" ? j.code : "";
  } catch {
    // Not JSON: the body is treated as plain text below.
  }
  const m = ERRORS[lang];
  // A machine code is an id, not copy: never show it as it is.
  const key = CODE_MESSAGES[(serverCode || detail).toLowerCase()];
  if (key) return m[key];
  const hebrew = /[֐-׿]/.test(detail);
  // In Russian the server's English copy is less useful than the status message; Hebrew text is
  // only accepted in Hebrew. Bare identifiers are never copy.
  const isCode = /^[a-z0-9_-]+$/.test(detail.replace(/\[[^\]]*\]/g, ""));
  const fits =
    detail &&
    detail.length < 200 &&
    !isCode &&
    !/^\s*</.test(detail) &&
    (lang === "he" ? hebrew : lang === "ru" ? /[а-яё]/i.test(detail) && !hebrew : !hebrew);
  if (fits) return detail;
  if (status === "network") return m.network;
  // 409 covers duplicates, in-use records and the sync lock; only the lock has its own wording.
  if (status === 409) return /sync/i.test(detail) && /running/i.test(detail) ? m.syncBusy : m[409];
  return status in m ? m[status as keyof typeof m] : status >= 500 ? m.server : m[400];
}

/** A first-party request that needs the raw Response (a file download or an event stream). */
export async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  return fetch(`${BASE}${url}`, withWorkspaceHeader(init)).catch(() => {
    throw new ApiError(friendlyError("network"), "network");
  });
}

export function rawFetch(url: string, init?: RequestInit): Promise<Response> {
  return fetch(`${BASE}${url}`, withWorkspaceHeader(init));
}

export async function fetchJSON<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(url, init);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let code: string | undefined;
    let details: unknown;
    try {
      const parsed = JSON.parse(text) as unknown;
      details = parsed;
      // A null or primitive body is still a JSON answer; keep it as details instead of
      // throwing while reading .code inside this try and losing both.
      if (parsed && typeof parsed === "object" && "code" in parsed) {
        const parsedCode = (parsed as { code?: unknown }).code;
        if (typeof parsedCode === "string") code = parsedCode;
      }
    } catch {
      // Not JSON; the friendly message handles the text.
    }
    throw new ApiError(friendlyError(res.status, text), res.status, code, details);
  }
  const raw = await res.text().catch(() => "");
  // A DELETE answers 204 with no body: that is success, not a parse error.
  if (!raw.trim()) return undefined as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new ApiError(friendlyError(res.status, raw), res.status);
  }
}

export const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
