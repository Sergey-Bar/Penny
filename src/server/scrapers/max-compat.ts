import "server-only";

import { preparePage } from "./user-agent";

/** MAX plan names the scraper library maps itself; anything else must not abort the whole sync. */
const KNOWN_MAX_PLAN_NAMES = new Set([
  "רגילה",
  "חיוב עסקות מיידי",
  'אינטרנט/חו"ל',
  "תשלומים",
  "חיוב חודשי",
  "דחוי חודש",
  "דחוי לחיוב החודשי",
  "תשלום חודשי",
  "מימון לרכישה עתידית",
  "דחוי חודש תשלומים",
  "עסקת 30 פלוס",
  "דחוי חודשיים",
  "דחוי 2 ח' תשלומים",
  "חודשי + ריבית",
  "קרדיט",
  "קרדיט-מחוץ למסגרת",
  "סל מצטבר",
  "פריסת העסקה הדחויה",
  "כרטיס חליפי",
  "פרעון מוקדם",
  "דמי כרטיס",
  "חיוב ארנק מטח",
  "חלוקת חיוב חודשי",
]);

const MAX_NORMAL_PLAN = "רגילה";
const MAX_INSTALLMENTS_PLAN = "תשלומים";
const MAX_INSTALLMENTS_PLAN_IDS = new Set([2, 3]);
const MAX_LOGIN_SELECTOR = ".personal-area > a.go-to-personal-area";

type MaxRow = Record<string, unknown>;

function cleanedPlanName(planName: string): string {
  return planName.replace(/\t/g, " ").trim();
}

function resolvePlanName(row: MaxRow): string | null {
  if (typeof row.planName !== "string") return null;
  const cleaned = cleanedPlanName(row.planName);
  if (cleaned === "") return null;
  if (KNOWN_MAX_PLAN_NAMES.has(cleaned)) return cleaned === row.planName ? null : cleaned;
  const planTypeId = typeof row.planTypeId === "number" ? row.planTypeId : Number(row.planTypeId);
  return MAX_INSTALLMENTS_PLAN_IDS.has(planTypeId) ? MAX_INSTALLMENTS_PLAN : MAX_NORMAL_PLAN;
}

/**
 * Makes one MAX transaction row safe for the scraper library: an unknown plan name is mapped by
 * plan type instead of throwing, and a missing merchant name becomes an empty string.
 */
export function normalizeMaxTransactionRow(row: MaxRow): MaxRow {
  const planName = resolvePlanName(row);
  const merchantName = typeof row.merchantName === "string" ? row.merchantName : "";
  if (planName === null && row.merchantName === merchantName) return row;
  return {
    ...row,
    ...(planName === null ? {} : { planName }),
    merchantName,
  };
}

export function normalizeMaxTransactionsPayload(payload: unknown): unknown {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return payload;
  const result = (payload as { result?: unknown }).result;
  if (!result || typeof result !== "object" || Array.isArray(result)) return payload;
  const transactions = (result as { transactions?: unknown }).transactions;
  if (!Array.isArray(transactions)) return payload;

  let changed = false;
  const rows = transactions.map((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return row;
    const next = normalizeMaxTransactionRow(row as MaxRow);
    if (next !== row) changed = true;
    return next;
  });
  if (!changed) return payload;
  return { ...payload, result: { ...(result as object), transactions: rows } };
}

function normalizeMaxJsonText(text: string): string {
  if (!text.includes("transactions")) return text;
  try {
    const parsed: unknown = JSON.parse(text);
    const normalized = normalizeMaxTransactionsPayload(parsed);
    return normalized === parsed ? text : JSON.stringify(normalized);
  } catch {
    return text;
  }
}

/**
 * The library fetches MAX transactions with `page.evaluate` returning `[responseText, status]`.
 * Rewriting that text before the library maps rows keeps a single unknown plan name from failing
 * the whole provider sync, without modifying the installed package.
 */
export function rewriteMaxEvaluateResult(result: unknown): unknown {
  if (Array.isArray(result) && typeof result[0] === "string") {
    const text = normalizeMaxJsonText(result[0]);
    if (text === result[0]) return result;
    return [text, ...result.slice(1)];
  }
  return normalizeMaxTransactionsPayload(result);
}

/**
 * MAX's login page can be replaced by a bot check, which surfaces as a selector timeout. Later
 * library versions sign in through the API instead; the selector fixture still maps that legacy
 * failure to one clear state.
 */
export function isMaxLoginFailed(message: string): boolean {
  return (
    (message.includes("Waiting for selector") && message.includes(MAX_LOGIN_SELECTOR)) ||
    message.includes("Max API login")
  );
}

export async function prepareMaxPage(page: Parameters<typeof preparePage>[0]): Promise<void> {
  await preparePage(page);
  const target = page as Parameters<typeof preparePage>[0] & {
    evaluate?: (...args: unknown[]) => Promise<unknown>;
  };
  const original = target.evaluate;
  if (typeof original !== "function") return;
  target.evaluate = async (...args: unknown[]) =>
    rewriteMaxEvaluateResult(await original.apply(page, args));
}
