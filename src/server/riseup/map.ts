import { createHash } from "node:crypto";
import type { ScrapedAccount, ScrapedTransaction } from "@/server/scrapers/types";
import type { RiseUpTransaction } from "./client";

/**
 * Pure mapping from RiseUp transactions to Penny's scraped rows. Every field is treated as data:
 * free-text fields are sanitized (control and bidi characters removed, whitespace collapsed) and
 * never interpreted as instructions, URLs or code.
 */

/** Rows without an accountNumberHash go to one explicit "unassigned" bucket, never a guessed account. */
export const RISEUP_UNASSIGNED_ACCOUNT = "riseup-unassigned";
const RISEUP_IDENTIFIER_PREFIX = "riseup:";

const DATE_RE = /^(\d{4}-\d{2}-\d{2})/;

/** Remove control and text-direction characters, collapse whitespace and cap the length. */
export function sanitizeRiseupText(value: unknown, maxLength = 200): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/** The date part of an Israel-time ISO timestamp; null when it is not a real calendar day. */
export function riseupDatePart(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = DATE_RE.exec(value.trim());
  if (!match) return null;
  const [year, month, day] = match[1].split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  return match[1];
}

function textField(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

/**
 * Stable synthetic account number: hash(from, sourceType, accountNumberHash). The hash is opaque
 * and is never presented as a real account number.
 */
export function riseupAccountNumber(txn: RiseUpTransaction): string {
  const accountHash = textField(txn.accountNumberHash);
  if (!accountHash) return RISEUP_UNASSIGNED_ACCOUNT;
  const identity = [textField(txn.source), textField(txn.sourceType), accountHash].join("|");
  const digest = createHash("sha256").update(identity).digest("hex").slice(0, 16);
  return `riseup-${digest}`;
}

function installmentOf(txn: RiseUpTransaction): { number: number; total: number } | undefined {
  if (txn.isInstallment !== true) return undefined;
  const number = Number(txn.installmentNumber);
  const total = Number(txn.totalNumberOfInstallments ?? txn.totalNumberOfPayments);
  if (!Number.isInteger(number) || !Number.isInteger(total)) return undefined;
  if (number < 1 || total < 2 || number > total) return undefined;
  return { number, total };
}

function memoOf(txn: RiseUpTransaction): string | undefined {
  const parts = [
    sanitizeRiseupText(txn.transactionCustomerComment, 200),
    sanitizeRiseupText(txn.paymentAppComment, 200),
    sanitizeRiseupText(txn.paymentAppAddressee, 100),
  ].filter(Boolean);
  const memo = parts.join(" · ").slice(0, 500);
  return memo || undefined;
}

/**
 * One RiseUp transaction -> one Penny row, or null when it cannot be placed (no stable id or no
 * usable date). Direction comes from `isIncome`; the sign of `amount` is never used.
 */
export function mapRiseUpTransaction(txn: RiseUpTransaction): ScrapedTransaction | null {
  const transactionId = textField(txn.transactionId);
  if (!transactionId) return null;
  const date = riseupDatePart(txn.transactionDate) ?? riseupDatePart(txn.billingDate);
  if (!date) return null;
  const processedDate = riseupDatePart(txn.billingDate) ?? date;
  const amount = Math.abs(Number(txn.amount));
  if (!Number.isFinite(amount)) return null;
  const signed = txn.isIncome === true ? amount : -amount;
  const description = sanitizeRiseupText(txn.businessName, 200) || "RiseUp transaction";
  const installments = installmentOf(txn);
  const row: ScrapedTransaction = {
    type: installments ? "installments" : "normal",
    identifier: `${RISEUP_IDENTIFIER_PREFIX}${transactionId}`,
    date,
    processedDate,
    originalAmount: signed,
    originalCurrency: "ILS",
    chargedAmount: signed,
    chargedCurrency: "ILS",
    description,
    memo: memoOf(txn),
    status: "completed",
  };
  if (installments) row.installments = installments;
  if (txn.isExcluded === true) row.excluded = true;
  return row;
}

export interface RiseUpScrapeMapping {
  accounts: ScrapedAccount[];
  /** Rows dropped because they had no stable id or no usable date. */
  skipped: number;
  total: number;
}

/** Group mapped transactions into synthetic accounts sorted by account number. */
export function mapRiseUpTransactions(transactions: RiseUpTransaction[]): RiseUpScrapeMapping {
  const byAccount = new Map<string, ScrapedTransaction[]>();
  let skipped = 0;
  for (const txn of transactions) {
    const mapped = mapRiseUpTransaction(txn);
    if (!mapped) {
      skipped += 1;
      continue;
    }
    const account = riseupAccountNumber(txn);
    const list = byAccount.get(account) ?? [];
    list.push(mapped);
    byAccount.set(account, list);
  }
  const accounts: ScrapedAccount[] = [...byAccount.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([accountNumber, rows]) => ({ accountNumber, transactions: rows }));
  return { accounts, skipped, total: transactions.length };
}

/** YYYY-MM for a date in Israel time (used for monthly cashflow requests). */
export function israelMonth(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

/** Inclusive list of YYYY-MM months from start to end (both in Israel time), capped. */
export function riseupMonthsBetween(start: Date, end: Date, cap = 24): string[] {
  const [startYear, startMonth] = israelMonth(start).split("-").map(Number);
  const [endYear, endMonth] = israelMonth(end).split("-").map(Number);
  const months: string[] = [];
  let year = endYear;
  let month = endMonth;
  // Walk backwards from the newest month to the oldest, then reverse for chronological order.
  while (year > startYear || (year === startYear && month >= startMonth)) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
    if (months.length >= cap) break;
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }
  return months.reverse();
}
