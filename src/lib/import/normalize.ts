import { parseAmount } from "@/lib/csv";
import { israelToday, utcDay } from "@/lib/dates";
import { roundCents } from "@/lib/money";
import { classifyKind } from "@/lib/import/classify";
import { parseImportDate } from "@/lib/file-import";
import type {
  DateOrder,
  ImportDraftRow,
  ImportKind,
  ImportReason,
  NormalizedRow,
  SignConvention,
} from "@/lib/import/types";

function monthsMap(): Record<string, number> {
  return {
    jan: 1,
    feb: 2,
    mar: 3,
    apr: 4,
    may: 5,
    jun: 6,
    jul: 7,
    aug: 8,
    sep: 9,
    oct: 10,
    nov: 11,
    dec: 12,
    ינואר: 1,
    פברואר: 2,
    מרץ: 3,
    מרס: 3,
    אפריל: 4,
    מאי: 5,
    יוני: 6,
    יולי: 7,
    אוגוסט: 8,
    ספטמבר: 9,
    אוקטובר: 10,
    נובמבר: 11,
    דצמבר: 12,
  };
}

function relativeMap(): Record<string, number> {
  return {
    today: 0,
    היום: 0,
    yesterday: -1,
    אתמול: -1,
    tomorrow: 1,
    מחר: 1,
  };
}

const DAY_MS = 86_400_000;
const DIGITS = "0123456789";
const ASCII_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const WORD_CHARS = DIGITS + ASCII_LETTERS + "_";
const HEBREW_LETTERS = "אבגדהוזחטיךכלםמןנסעףפץצקרשת";

function isDigit(ch: string): boolean {
  return DIGITS.includes(ch);
}

function isSpace(ch: string): boolean {
  return ch.trim() === "";
}

function digitsOnly(text: string): boolean {
  if (text.length === 0) return false;
  for (const ch of text) if (!isDigit(ch)) return false;
  return true;
}

/** Every character is an ASCII digit and the length is inside [min, max]. */
function isDigits(text: string, min: number, max: number): boolean {
  return text.length >= min && text.length <= max && digitsOnly(text);
}

interface DigitRun {
  value: number;
  end: number;
}

/** Reads a greedy run of 1..max digits, or null when fewer than min were read. */
function readDigits(text: string, start: number, min: number, max: number): DigitRun | null {
  let end = start;
  while (isDigit(text[end]) && end - start < max) end++;
  if (end - start < min) return null;
  return { value: Number(text.slice(start, end)), end };
}

function digitRunEnd(text: string, start: number): number {
  let end = start;
  while (isDigit(text[end])) end++;
  return end;
}

function isWordChar(ch: string): boolean {
  return WORD_CHARS.includes(ch);
}

/** JavaScript's \b only knows ASCII word characters. */
function atWordBoundary(text: string, index: number): boolean {
  return !isWordChar(text[index]);
}

function isDateSeparator(ch: string): boolean {
  return "./-".includes(ch);
}

function isNamedSeparator(ch: string): boolean {
  return isDateSeparator(ch) || isSpace(ch);
}

function isMonthLetter(ch: string): boolean {
  return ASCII_LETTERS.includes(ch) || HEBREW_LETTERS.includes(ch);
}

/** Splits on single separator characters; every part must be non-empty ASCII digits. */
export function splitDate(text: string, separators: string): string[] | null {
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (!separators.includes(text[i])) continue;
    const part = text.slice(start, i);
    if (!digitsOnly(part)) return null;
    parts.push(part);
    start = i + 1;
  }
  const last = text.slice(start);
  if (!digitsOnly(last)) return null;
  parts.push(last);
  return parts;
}

/** The shape of a short or compact date token, regardless of calendar validity. */
export function isDateToken(text: string): boolean {
  if (isDigits(text, 8, 8)) return true;
  const parts = splitDate(text, "-/.");
  if (!parts) return false;
  if (parts.length === 2) return parts[0].length <= 4 && parts[1].length <= 2;
  return parts.length === 3 && parts[0].length <= 4 && parts[1].length <= 2 && parts[2].length <= 4;
}

function isoOf(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  // A month outside 1..12 rolls the year, so the year and day checks already prove the date.
  return dt.getUTCFullYear() === y && dt.getUTCDate() === d ? utcDay(dt) : null;
}

function parseRelative(text: string, today: string): string | undefined {
  const map = relativeMap();
  const key = text.toLowerCase();
  const relative = Object.hasOwn(map, key) ? map[key] : undefined;
  if (relative === undefined) return undefined;
  const base = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isFinite(base)) return undefined;
  return utcDay(new Date(base + relative * DAY_MS));
}

/** Excel serial: the 1900 system expects five integer digits, the 1904 system any count. */
function parseSerial(text: string, serial1904: boolean): string | null | undefined {
  const integerEnd = digitRunEnd(text, 0);
  if (integerEnd === 0) return undefined;
  if (!serial1904 && integerEnd !== 5) return undefined;
  let end = integerEnd;
  if (text[end] === ".") {
    const fractionEnd = digitRunEnd(text, end + 1);
    if (fractionEnd === end + 1) return undefined;
    end = fractionEnd;
  }
  if (end !== text.length) return undefined;
  const n = Math.floor(Number(text));
  const base = serial1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const day = utcDay(new Date(base + n * DAY_MS));
  return day >= "1900-01-01" && day <= "2100-12-31" ? day : null;
}

/** Matches `hh:mm`, optional `:ss`, optional `.ms` and optional `Z`/`±hh:mm` at the end. */
function matchesTimeSuffix(text: string, start: number): boolean {
  const hour = readDigits(text, start, 1, 2);
  if (!hour || text[hour.end] !== ":") return false;
  const minute = readDigits(text, hour.end + 1, 2, 2);
  if (!minute) return false;
  let i = minute.end;
  if (text[i] === ":") {
    const second = readDigits(text, i + 1, 2, 2);
    if (!second) return false;
    i = second.end;
  }
  if (text[i] === ".") {
    const fractionEnd = digitRunEnd(text, i + 1);
    if (fractionEnd === i + 1) return false;
    i = fractionEnd;
  }
  if (text[i] === "Z") i += 1;
  else if (text[i] === "+" || text[i] === "-") {
    const offsetHour = readDigits(text, i + 1, 2, 2);
    if (!offsetHour) return false;
    i = offsetHour.end;
    if (text[i] === ":") i += 1;
    const offsetMinute = readDigits(text, i, 2, 2);
    if (!offsetMinute) return false;
    i = offsetMinute.end;
  }
  return i === text.length;
}

function stripTimeSuffix(text: string): string {
  // A time separated by a space still parses: the space is a word boundary and the suffix is
  // ignored. Only an explicit "T" joins the time to the date and must be cut off.
  for (let i = text.indexOf("T"); i >= 0; i = text.indexOf("T", i + 1)) {
    let timeStart = i;
    while (timeStart < text.length) {
      const ch = text[timeStart];
      if (ch !== "T" && !isSpace(ch)) break;
      timeStart++;
    }
    if (matchesTimeSuffix(text, timeStart)) return text.slice(0, i);
  }
  return text;
}

function parseIsoParts(text: string): string | null | undefined {
  const year = readDigits(text, 0, 4, 4);
  if (!year || !isDateSeparator(text[year.end])) return undefined;
  const month = readDigits(text, year.end + 1, 1, 2);
  if (!month || !isDateSeparator(text[month.end])) return undefined;
  const day = readDigits(text, month.end + 1, 1, 2);
  if (!day || !atWordBoundary(text, day.end)) return undefined;
  return isoOf(year.value, month.value, day.value);
}

function parseNamedParts(text: string): string | null | undefined {
  const day = readDigits(text, 0, 1, 2);
  if (!day) return undefined;
  let i = day.end;
  const firstSeparator = i;
  while (i < text.length && isNamedSeparator(text[i])) i++;
  if (i === firstSeparator) return undefined;
  const monthStart = i;
  while (i < text.length && isMonthLetter(text[i])) i++;
  const monthText = text.slice(monthStart, i).toLowerCase();
  const secondSeparator = i;
  while (i < text.length && isNamedSeparator(text[i])) i++;
  if (i === secondSeparator) return undefined;
  const yearEnd = digitRunEnd(text, i);
  const yearLength = yearEnd - i;
  if ((yearLength !== 2 && yearLength !== 4) || !atWordBoundary(text, yearEnd)) return undefined;
  const month = monthsMap()[monthText];
  if (month === undefined) return undefined;
  const year =
    yearLength === 2 ? 2000 + Number(text.slice(i, yearEnd)) : Number(text.slice(i, yearEnd));
  return isoOf(year, month, day.value);
}

function parseNumericParts(text: string, order: DateOrder): string | null | undefined {
  const first = readDigits(text, 0, 1, 2);
  if (!first || !isDateSeparator(text[first.end])) return undefined;
  const second = readDigits(text, first.end + 1, 1, 2);
  if (!second || !isDateSeparator(text[second.end])) return undefined;
  const yearStart = second.end + 1;
  const yearEnd = digitRunEnd(text, yearStart);
  const yearLength = yearEnd - yearStart;
  if ((yearLength !== 2 && yearLength !== 4) || !atWordBoundary(text, yearEnd)) return undefined;
  const year =
    yearLength === 2
      ? 2000 + Number(text.slice(yearStart, yearEnd))
      : Number(text.slice(yearStart, yearEnd));
  const dmy = isoOf(year, second.value, first.value);
  const mdy = isoOf(year, first.value, second.value);
  if (order === "mdy") return mdy ?? dmy;
  if (order === "ymd") return dmy;
  return dmy ?? mdy;
}

function parseShortParts(text: string, order: DateOrder, today: string): string | null | undefined {
  const first = readDigits(text, 0, 1, 2);
  if (!first || !isDateSeparator(text[first.end])) return undefined;
  const second = readDigits(text, first.end + 1, 1, 2);
  if (!second || second.end !== text.length) return undefined;
  const day = order === "mdy" ? second.value : first.value;
  const month = order === "mdy" ? first.value : second.value;
  const year = Number(today.slice(0, 4));
  const thisYear = isoOf(year, month, day);
  const base = Date.parse(`${today}T00:00:00Z`);
  const cutoff = Number.isFinite(base) ? utcDay(new Date(base + 14 * DAY_MS)) : null;
  if (thisYear && cutoff && thisYear <= cutoff) return thisYear;
  return isoOf(year - 1, month, day);
}

export interface RobustDateOptions {
  order?: DateOrder;
  today?: string;
  /** Excel's 1904 date system (Mac). */
  serial1904?: boolean;
}

/**
 * One date parser for statements and pasted sheets: ISO, day/month/year in either order,
 * dd-MMM-yy (English or Hebrew month), a serial number (1900 or 1904 epoch), a time suffix, and
 * today/yesterday. Returns YYYY-MM-DD or null.
 */
export function parseImportDateRobust(
  raw: string | null | undefined,
  options: RobustDateOptions = {},
): string | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  const order = options.order ?? "dmy";
  const today = options.today ?? israelToday();

  const relative = parseRelative(text, today);
  if (relative !== undefined) return relative;

  const serial = parseSerial(text, options.serial1904 === true);
  if (serial !== undefined) return serial;

  const datePart = stripTimeSuffix(text);

  const iso = parseIsoParts(datePart);
  if (iso !== undefined) return iso;

  const named = parseNamedParts(datePart);
  if (named !== undefined) return named;

  const numeric = parseNumericParts(datePart, order);
  if (numeric !== undefined) return numeric;

  const short = parseShortParts(datePart, order, today);
  if (short !== undefined) return short;

  // Last resort: the shared statement parser (covers ISO dates with trailing text).
  return parseImportDate(text);
}

export interface NormalizeContext {
  dateOrder: DateOrder;
  signConvention: SignConvention;
  accountKind: "bank" | "card" | "other";
  accountId: number;
  accountCurrency: string;
  today?: string;
  serial1904?: boolean;
  hasCardCoverage?: boolean;
  hasTransferPair?: boolean;
  ruleKind?: ImportKind | null;
  allPositive?: boolean;
}

export interface NormalizeExtras {
  debit?: string | null;
  credit?: string | null;
}

export interface NormalizeResult {
  row: NormalizedRow | null;
  reasons: ImportReason[];
}

function cleanText(value: string, max: number): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function signedFor(kind: ImportKind, amount: number, refund: boolean, rawSigned: number): number {
  if (kind === "expense") return refund ? amount : -amount;
  if (kind === "income") return amount;
  return rawSigned < 0 ? -amount : amount;
}

/**
 * Draft row -> normalised row, or reasons that block it. The sign convention is applied here so
 * every later stage sees one shape: an absolute amount, a kind, and a signed amount for balances.
 */
export function normalizeImportRow(
  draft: ImportDraftRow,
  context: NormalizeContext,
  extras: NormalizeExtras = {},
): NormalizeResult {
  const reasons: ImportReason[] = [];
  const date = parseImportDateRobust(draft.date, {
    order: context.dateOrder,
    today: context.today,
    serial1904: context.serial1904,
  });
  if (!draft.date.trim()) reasons.push({ code: "dateMissing", field: "date" });
  else if (!date) reasons.push({ code: "dateInvalid", field: "date" });
  else if (date < "1990-01-01" || date > "2100-12-31")
    reasons.push({ code: "dateInvalid", field: "date" });

  let description = cleanText(draft.description, 200);
  if (!description) {
    description = cleanText(draft.identifier ?? "", 200);
    if (!description) description = "ללא תיאור";
    reasons.push({ code: "descriptionMissing", field: "description" });
  }

  const debitRaw = extras.debit !== undefined ? extras.debit : (draft.debit ?? null);
  const creditRaw = extras.credit !== undefined ? extras.credit : (draft.credit ?? null);
  const debit = debitRaw == null || debitRaw === "" ? null : parseAmount(debitRaw);
  const credit = creditRaw == null || creditRaw === "" ? null : parseAmount(creditRaw);
  const hasDebitCredit =
    extras.debit !== undefined ||
    extras.credit !== undefined ||
    draft.debit !== undefined ||
    draft.credit !== undefined;
  let debitCreditKind: "expense" | "income" | null = null;
  if (hasDebitCredit) {
    if (debit != null && credit != null) {
      reasons.push({ code: "debitCredit", detail: "both" });
      debitCreditKind = Math.abs(credit) - Math.abs(debit) >= 0 ? "income" : "expense";
    } else if (debit != null) debitCreditKind = "expense";
    else if (credit != null) debitCreditKind = "income";
  }

  let rawSigned: number | null = null;
  if (hasDebitCredit) {
    const d = debit == null ? null : Math.abs(debit);
    const c = credit == null ? null : Math.abs(credit);
    if (d != null || c != null) rawSigned = (c ?? 0) - (d ?? 0);
  }
  // A row with debit/credit columns can still be edited in the amount cell; when both raw cells
  // are blank, use the edited amount instead of declaring the row invalid.
  const debitBlank = debitRaw == null || debitRaw.trim() === "";
  const creditBlank = creditRaw == null || creditRaw.trim() === "";
  if (rawSigned == null && debitBlank && creditBlank) {
    const parsed = parseAmount(draft.amount);
    if (parsed != null) {
      const explicit = draft.kind;
      if (explicit === "expense") rawSigned = -Math.abs(parsed);
      else if (explicit === "income") rawSigned = Math.abs(parsed);
      else rawSigned = parsed;
    }
  }

  if (!draft.amount.trim() && !hasDebitCredit) {
    reasons.push({ code: "amountMissing", field: "amount" });
  } else if (rawSigned == null) {
    reasons.push({ code: "amountInvalid", field: "amount" });
  } else if (rawSigned === 0) {
    reasons.push({ code: "amountZero", field: "amount" });
  }

  const amount = rawSigned == null ? 0 : roundCents(Math.abs(rawSigned));
  if (amount > 100_000_000) reasons.push({ code: "amountRange", field: "amount" });

  const explicit = draft.kind;
  const classified = classifyKind({
    description,
    rawSigned: rawSigned ?? 0,
    amount,
    explicitKind: explicit,
    debitCreditKind,
    accountKind: context.accountKind,
    signConvention: context.signConvention,
    hasCardCoverage: context.hasCardCoverage === true,
    hasTransferPair: context.hasTransferPair === true,
    ruleKind: context.ruleKind ?? null,
    allPositive: context.allPositive,
  });

  const processedDate =
    parseImportDateRobust(draft.processedDate ?? "", {
      order: context.dateOrder,
      today: context.today,
      serial1904: context.serial1904,
    }) ??
    date ??
    "";

  const originalAmountRaw = draft.originalAmount ? parseAmount(draft.originalAmount) : null;
  const currency = (draft.originalCurrency ?? "").trim().toUpperCase();
  const originalAmount = originalAmountRaw == null ? null : roundCents(Math.abs(originalAmountRaw));
  const originalCurrency =
    originalAmount == null ? context.accountCurrency : currency || context.accountCurrency;
  if (originalAmount != null && !currency) reasons.push({ code: "currencyMissing" });

  const installmentNumber = parseCount(draft.installmentNumber);
  const installmentTotal = parseCount(draft.installmentTotal);
  if (installmentTotal != null && installmentTotal > 1)
    reasons.push({ code: "installments", detail: String(installmentTotal) });

  const balance = draft.balance == null ? null : parseAmount(draft.balance);

  const fatal = reasons.some((r) =>
    [
      "dateMissing",
      "dateInvalid",
      "amountMissing",
      "amountInvalid",
      "amountZero",
      "amountRange",
    ].includes(r.code),
  );
  if (fatal) return { row: null, reasons };

  const allReasons: ImportReason[] = [...reasons, ...classified.reasons];
  if (allReasons.some((r) => r.code === "signAmbiguous"))
    allReasons.push({ code: "kindAmbiguous" });

  return {
    row: {
      rowIndex: draft.rowIndex,
      date: date!,
      processedDate: processedDate || date!,
      description,
      amount,
      kind: classified.kind,
      signedAmount: roundCents(
        signedFor(classified.kind, amount, classified.refund, rawSigned ?? 0),
      ),
      refund: classified.refund,
      accountId: draft.accountId ?? context.accountId,
      categoryId: draft.categoryId,
      categorySource: draft.categoryId != null ? "user" : "none",
      tags: draft.tags,
      owner: draft.owner,
      businessSharePct: draft.businessSharePct,
      memo: draft.memo ? cleanText(draft.memo, 500) : null,
      originalAmount: originalAmount ?? amount,
      originalCurrency,
      installmentNumber,
      installmentTotal,
      identifier: draft.identifier ? cleanText(draft.identifier, 100) : null,
      balance: balance == null ? null : roundCents(balance),
      kindSource: classified.kindSource,
      confidence: classified.confidence,
      reasons: allReasons,
    },
    reasons: allReasons,
  };
}

function parseCount(value: number | null): number | null {
  if (value == null) return null;
  const n = Math.trunc(value);
  return Number.isFinite(n) && n > 0 && n < 1000 ? n : null;
}
