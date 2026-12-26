/** Private loans with family and friends: pure balance and validation, no money movement. */

import { isCalendarDate } from "./dates";
import { shekels } from "./money";

export const PERSON_LOAN_DIRECTIONS = ["lent", "borrowed"] as const;
export type PersonLoanDirection = (typeof PERSON_LOAN_DIRECTIONS)[number];

export const PERSON_LOAN_EVENT_KINDS = ["repayment", "forgiveness"] as const;
export type PersonLoanEventKind = (typeof PERSON_LOAN_EVENT_KINDS)[number];

export interface PersonLoanEvent {
  id: number;
  loanId: number;
  date: string;
  amount: number;
  kind: PersonLoanEventKind;
  transactionId: number | null;
  note: string | null;
}

export interface PersonLoan {
  id: number;
  person: string;
  direction: PersonLoanDirection;
  principal: number;
  currency: string;
  startDate: string;
  note: string | null;
  events: PersonLoanEvent[];
}

export interface PersonLoanBalance {
  repaid: number;
  forgiven: number;
  /** What is still owed or still to be collected; never negative. */
  outstanding: number;
  /** Money paid or forgiven beyond the principal. */
  overpaid: number;
}

const MAX_AMOUNT = 1e12;

function amount(value: unknown): number | null {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(n) && n >= 0 && n <= MAX_AMOUNT ? Math.round(n * 100) / 100 : null;
}

function text(value: unknown, max = 120): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

export interface PersonLoanInput {
  person: string;
  direction: PersonLoanDirection;
  principal: number;
  currency: string;
  startDate: string;
  note: string | null;
}

/** Validates a new or edited loan from untrusted input. Returns an error string on bad shape. */
export function parsePersonLoanInput(raw: unknown): PersonLoanInput | string {
  const row = (raw ?? {}) as Record<string, unknown>;
  const person = text(row.person, 80);
  if (!person) return "person is required";
  if (!(PERSON_LOAN_DIRECTIONS as readonly string[]).includes(String(row.direction)))
    return "direction must be lent or borrowed";
  const principal = amount(row.principal);
  if (principal == null || principal <= 0) return "principal must be positive";
  const currency =
    typeof row.currency === "string" && /^[A-Z]{3}$/.test(row.currency) ? row.currency : "ILS";
  if (!isCalendarDate(row.startDate)) return "startDate must be YYYY-MM-DD";
  return {
    person,
    direction: row.direction as PersonLoanDirection,
    principal,
    currency,
    startDate: row.startDate,
    note: text(row.note, 500),
  };
}

export interface PersonLoanEventInput {
  loanId: number;
  date: string;
  amount: number;
  kind: PersonLoanEventKind;
  transactionId: number | null;
  note: string | null;
}

/** Validates a repayment or forgiveness event. Returns an error string on bad shape. */
export function parsePersonLoanEventInput(raw: unknown): PersonLoanEventInput | string {
  const row = (raw ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(row.loanId) || Number(row.loanId) <= 0) return "loanId is required";
  if (!isCalendarDate(row.date)) return "date must be YYYY-MM-DD";
  const value = amount(row.amount);
  if (value == null || value <= 0) return "amount must be positive";
  if (!(PERSON_LOAN_EVENT_KINDS as readonly string[]).includes(String(row.kind)))
    return "kind must be repayment or forgiveness";
  const transactionId =
    row.transactionId == null
      ? null
      : Number.isInteger(row.transactionId) && Number(row.transactionId) > 0
        ? Number(row.transactionId)
        : null;
  return {
    loanId: Number(row.loanId),
    date: row.date,
    amount: value,
    kind: row.kind as PersonLoanEventKind,
    transactionId,
    note: text(row.note, 500),
  };
}

/** Outstanding = principal − repayments − forgiveness. Overpayment is reported, not clamped silently. */
export function personLoanBalance(
  loan: Pick<PersonLoan, "principal"> & { events: Pick<PersonLoanEvent, "amount" | "kind">[] },
): PersonLoanBalance {
  let repaid = 0;
  let forgiven = 0;
  for (const event of loan.events) {
    if (event.kind === "repayment") repaid += event.amount;
    else forgiven += event.amount;
  }
  const covered = repaid + forgiven;
  return {
    repaid: Math.round(repaid * 100) / 100,
    forgiven: Math.round(forgiven * 100) / 100,
    outstanding: Math.round(Math.max(0, loan.principal - covered) * 100) / 100,
    overpaid: Math.round(Math.max(0, covered - loan.principal) * 100) / 100,
  };
}

export interface PersonLoanTotals {
  lent: number;
  borrowed: number;
  net: number;
}

/** Outstanding by direction: lent is an asset, borrowed is a liability. */
export function personLoanTotals(loans: PersonLoan[]): PersonLoanTotals {
  let lent = 0;
  let borrowed = 0;
  for (const loan of loans) {
    const { outstanding } = personLoanBalance(loan);
    if (loan.direction === "lent") lent += outstanding;
    else borrowed += outstanding;
  }
  return {
    lent: Math.round(lent * 100) / 100,
    borrowed: Math.round(borrowed * 100) / 100,
    net: Math.round((lent - borrowed) * 100) / 100,
  };
}

/** A polite copy-ready reminder. Deliberately has no legal or collection language. */
export function personLoanReminderText(
  loan: Pick<PersonLoan, "person">,
  outstanding: number,
  locale: "he" | "en" | "ru" | "fr",
): string {
  const amount = shekels(Math.round(Math.max(0, outstanding)), locale);
  return locale === "he"
    ? `היי ${loan.person}, תזכורת ידידותית לגבי ${amount} שעדיין פתוחים מההלוואה. בלי לחץ, מתי שנוח לך.`
    : locale === "fr"
      ? `Bonjour ${loan.person}, un rappel amical concernant les ${amount} encore ouverts du prêt. Aucune pression, quand cela vous convient.`
      : `Hi ${loan.person}, a friendly reminder about the ${amount} still open from the loan. No pressure, whenever works for you.`;
}
