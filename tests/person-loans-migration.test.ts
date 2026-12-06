import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";

const MIGRATION = path.join(process.cwd(), "src/server/db/migrations/110_person_loans.sql");
const dirs: string[] = [];
const databases: Database.Database[] = [];

afterEach(() => {
  for (const db of databases.splice(0)) db.close();
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("migration 110 person loans", () => {
  it("creates the ledger, its indexes and the cascade", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-person-loans-"));
    dirs.push(dir);
    const db = new Database(path.join(dir, "penny.db"));
    databases.push(db);
    db.pragma("foreign_keys = ON");
    db.exec(`
      CREATE TABLE workspaces (id INTEGER PRIMARY KEY);
      CREATE TABLE transactions (id INTEGER PRIMARY KEY);
      INSERT INTO workspaces (id) VALUES (1), (2);
      INSERT INTO transactions (id) VALUES (10);
    `);
    db.exec(fs.readFileSync(MIGRATION, "utf8"));

    const tables = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]
    ).map((row) => row.name);
    expect(tables).toContain("person_loans");
    expect(tables).toContain("person_loan_events");
    const indexes = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as { name: string }[]
    ).map((row) => row.name);
    expect(indexes).toEqual(
      expect.arrayContaining([
        "idx_person_loans_workspace",
        "idx_person_loan_events_workspace",
        "idx_person_loan_events_loan",
        "idx_person_loan_events_transaction",
      ]),
    );

    const loanId = Number(
      db
        .prepare(
          `INSERT INTO person_loans (workspace_id, person, direction, principal, start_date)
           VALUES (1, 'Dana', 'lent', 1000, '2026-01-01')`,
        )
        .run().lastInsertRowid,
    );
    db.prepare(
      `INSERT INTO person_loan_events (workspace_id, loan_id, date, amount, kind, transaction_id)
       VALUES (1, ?, '2026-02-01', 100, 'repayment', 10)`,
    ).run(loanId);

    db.prepare("DELETE FROM person_loans WHERE id = ?").run(loanId);
    expect(db.prepare("SELECT COUNT(*) AS n FROM person_loan_events").get()).toEqual({ n: 0 });
  });
});
