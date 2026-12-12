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

    429: "Too many attempts. Wait a moment and try again.",
    server: "Something went wrong on our side. Try again in a moment.",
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
};

export const uiLang = (): "he" | "en" =>
  typeof document !== "undefined" && document.documentElement.lang === "en" ? "en" : "he";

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
  // A bare identifier ("bad_request", "not_restartable") is a code, not copy: it falls through
  // to the status text, so every such code gets a readable message without an entry here.
  const isCode = /^[a-z0-9_-]+$/.test(detail);
  const fits =
    detail &&
    detail.length < 200 &&
    !isCode &&
    !/^\s*</.test(detail) &&
    (lang === "he" ? hebrew : !hebrew);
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
