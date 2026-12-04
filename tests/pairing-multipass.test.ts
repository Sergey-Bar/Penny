import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { reconcileFlows } from "@/server/finance/pairing";

let sequence = 0;

function txn(input: {
  account: string;
  date: string;
  amount: number;
  description: string;
  kind: "expense" | "income" | "transfer";
  flowType: "expense" | "income" | "transfer_internal" | null;
}) {
  sequence += 1;
  return Number(
    holder.db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, flow_type)
         VALUES (1, ?, ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'hapoalim', 1, ?, ?, ?)`,
      )
      .run(
        input.account,
        input.date,
        input.date,
        input.amount,
        input.amount,
        input.description,
        `pair-${sequence}`,
        input.kind,
        input.flowType,
      ).lastInsertRowid,
  );
}

const row = (id: number) =>
  holder.db
    .prepare(
      "SELECT flow_type, linked_txn_id AS linked, transfer_pair_id AS pair FROM transactions WHERE id = ?",
    )
    .get(id) as { flow_type: string; linked: number | null; pair: number | null };

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys=ON");
  holder.db
    .prepare(
      "INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date) VALUES (1, 'hapoalim', datetime('now'), 'completed', '2026-01-01')",
    )
    .run();
});

afterEach(() => holder.db.close());

describe("reconcileFlows across syncs", () => {
  it("links a repayment to a drawdown that was labelled in an earlier pass", () => {
    const drawdown = txn({
      account: "B1",
      date: "2026-01-01",
      amount: 20_000,
      description: "הלוואה",
      kind: "transfer",
      flowType: "income",
    });
    reconcileFlows(1);
    expect(row(drawdown)).toMatchObject({ flow_type: "loan_drawdown", linked: null });

    const repayment = txn({
      account: "B1",
      date: "2026-01-10",
      amount: -900,
      description: "החזר הלוואה",
      kind: "expense",
      flowType: "expense",
    });
    expect(reconcileFlows(1).loansLinked).toBe(1);
    expect(row(repayment)).toMatchObject({ flow_type: "loan_repayment", linked: drawdown });
  });

  it("does not pair an already paired transfer recipient with a real payment", () => {
    txn({
      account: "B1",
      date: "2026-02-01",
      amount: 2_000,
      description: "העברה מבנק",
      kind: "income",
      flowType: "income",
    });
    txn({
      account: "A1",
      date: "2026-02-02",
      amount: -2_000,
      description: "העברה לבנק",
      kind: "expense",
      flowType: "expense",
    });
    expect(reconcileFlows(1).transfersPaired).toBe(1);

    const payment = txn({
      account: "C1",
      date: "2026-02-03",
      amount: -2_000,
      description: "קבלן",
      kind: "expense",
      flowType: "expense",
    });
    expect(reconcileFlows(1).transfersPaired).toBe(0);
    expect(row(payment)).toMatchObject({ flow_type: "expense", pair: null });
  });
});
