import "server-only";

import { getDb } from "../index";
import {
  personLoanTotals,
  type PersonLoan,
  type PersonLoanDirection,
  type PersonLoanEvent,
  type PersonLoanEventInput,
  type PersonLoanInput,
  type PersonLoanTotals,
} from "@/lib/person-loans";

interface LoanRow {
  id: number;
  person: string;
  direction: PersonLoanDirection;
  principal: number;
  currency: string;
  start_date: string;
  note: string | null;
}

interface EventRow {
  id: number;
  loan_id: number;
  date: string;
  amount: number;
  kind: PersonLoanEvent["kind"];
  transaction_id: number | null;
  note: string | null;
}

function loanOf(row: LoanRow, events: PersonLoanEvent[]): PersonLoan {
  return {
    id: Number(row.id),
    person: String(row.person),
    direction: row.direction,
    principal: Number(row.principal),
    currency: String(row.currency),
    startDate: String(row.start_date),
    note: row.note,
    events,
  };
}

function eventOf(row: EventRow): PersonLoanEvent {
  return {
    id: Number(row.id),
    loanId: Number(row.loan_id),
    date: String(row.date),
    amount: Number(row.amount),
    kind: row.kind,
    transactionId: row.transaction_id == null ? null : Number(row.transaction_id),
    note: row.note,
  };
}

export function listPersonLoans(workspaceId: number): PersonLoan[] {
  const db = getDb();
  const loans = db
    .prepare(
      `SELECT id, person, direction, principal, currency, start_date, note
       FROM person_loans WHERE workspace_id = ? ORDER BY start_date DESC, id DESC`,
    )
    .all(workspaceId) as LoanRow[];
  if (loans.length === 0) return [];
  const events = db
    .prepare(
      `SELECT id, loan_id, date, amount, kind, transaction_id, note
       FROM person_loan_events WHERE workspace_id = ? ORDER BY date, id`,
    )
    .all(workspaceId) as EventRow[];
  const byLoan = new Map<number, PersonLoanEvent[]>();
  for (const event of events) {
    const list = byLoan.get(event.loan_id) ?? [];
    list.push(eventOf(event));
    byLoan.set(event.loan_id, list);
  }
  return loans.map((row) => loanOf(row, byLoan.get(row.id) ?? []));
}

export function createPersonLoan(workspaceId: number, input: PersonLoanInput): number {
  return Number(
    getDb()
      .prepare(
        `INSERT INTO person_loans (workspace_id, person, direction, principal, currency, start_date, note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        workspaceId,
        input.person,
        input.direction,
        input.principal,
        input.currency,
        input.startDate,
        input.note,
      ).lastInsertRowid,
  );
}

export function updatePersonLoan(workspaceId: number, id: number, input: PersonLoanInput): boolean {
  return (
    getDb()
      .prepare(
        `UPDATE person_loans
         SET person = ?, direction = ?, principal = ?, currency = ?, start_date = ?, note = ?
         WHERE id = ? AND workspace_id = ?`,
      )
      .run(
        input.person,
        input.direction,
        input.principal,
        input.currency,
        input.startDate,
        input.note,
        id,
        workspaceId,
      ).changes > 0
  );
}

export function deletePersonLoan(workspaceId: number, id: number): boolean {
  const db = getDb();
  const remove = db.transaction(() => {
    db.prepare("DELETE FROM person_loan_events WHERE loan_id = ? AND workspace_id = ?").run(
      id,
      workspaceId,
    );
    return db
      .prepare("DELETE FROM person_loans WHERE id = ? AND workspace_id = ?")
      .run(id, workspaceId).changes;
  });
  return remove() > 0;
}

export function addPersonLoanEvent(
  workspaceId: number,
  input: PersonLoanEventInput,
): number | null {
  const db = getDb();
  const loan = db
    .prepare("SELECT 1 FROM person_loans WHERE id = ? AND workspace_id = ?")
    .get(input.loanId, workspaceId);
  if (!loan) return null;
  if (input.transactionId != null) {
    const txn = db
      .prepare("SELECT 1 FROM transactions WHERE id = ? AND workspace_id = ?")
      .get(input.transactionId, workspaceId);
    if (!txn) return null;
  }
  return Number(
    db
      .prepare(
        `INSERT INTO person_loan_events
           (workspace_id, loan_id, date, amount, kind, transaction_id, note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        workspaceId,
        input.loanId,
        input.date,
        input.amount,
        input.kind,
        input.transactionId,
        input.note,
      ).lastInsertRowid,
  );
}

export function deletePersonLoanEvent(workspaceId: number, id: number): boolean {
  return (
    getDb()
      .prepare("DELETE FROM person_loan_events WHERE id = ? AND workspace_id = ?")
      .run(id, workspaceId).changes > 0
  );
}

export function personLoanSummary(workspaceId: number): PersonLoanTotals {
  return personLoanTotals(listPersonLoans(workspaceId));
}
