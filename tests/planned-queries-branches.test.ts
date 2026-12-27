import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// L3: planned expenses. The SQL helpers decide whether an item is manual/bank/card, when a card
// charges it, which real rows may match it, and what the payload aggregates.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-planned-branches-"));

let planned: typeof import("@/server/db/queries/planned");
let workspaces: typeof import("@/server/db/queries/workspaces");
let getDb: typeof import("@/server/db").getDb;

let seq = 0;

interface TxnFixture {
  account_number: string;
  date: string;
  processed_date: string;
  original_amount: number;
  original_currency: string;
  charged_amount: number;
  charged_currency: string;
  description: string;
  type: string;
  status: string;
  provider: string;
  kind: string;
  flow_type: string;
  is_excluded: number;
  installment_number: number | null;
  installment_total: number | null;
  category_id: number | null;
  owner: string | null;
  memo: string | null;
  dedup_hash: string;
  dedup_sequence: number;
}

const txnDefaults = (): TxnFixture => ({
  account_number: "1001",
  date: "2026-12-05",
  processed_date: "2026-12-05",
  original_amount: -100,
  original_currency: "ILS",
  charged_amount: -100,
  charged_currency: "ILS",
  description: "Shop",
  type: "normal",
  status: "completed",
  provider: "hapoalim",
  kind: "expense",
  flow_type: "expense",
  is_excluded: 0,
  installment_number: null,
  installment_total: null,
  category_id: null,
  owner: null,
  memo: null,
  dedup_hash: "",
  dedup_sequence: 0,
});

function addTxn(ws: number, runId: number, overrides: Partial<TxnFixture> = {}): number {
  const row = { ...txnDefaults(), ...overrides, dedup_hash: `p${++seq}` };
  const columns = Object.keys(row) as (keyof TxnFixture)[];
  return Number(
    getDb()
      .prepare(
        `INSERT INTO transactions (workspace_id, sync_run_id, ${columns.join(", ")})
         VALUES (?, ?, ${columns.map(() => "?").join(", ")})`,
      )
      .run(ws, runId, ...columns.map((column) => row[column])).lastInsertRowid,
  );
}

interface PlannedRow {
  description: string;
  amount: number;
  date: string;
  account: string | null;
  account_kind: string;
  installments: number;
  match_pattern: string | null;
  category_id: number | null;
  owner: string | null;
  notes: string | null;
  status: string;
  matched_txn_id: number | null;
  rejected_txn_ids: string | null;
}

function addPlannedRow(ws: number, overrides: Partial<PlannedRow> = {}): number {
  const row: PlannedRow = {
    description: "Planned",
    amount: 100,
    date: "2026-12-05",
    account: null,
    account_kind: "manual",
    installments: 1,
    match_pattern: null,
    category_id: null,
    owner: null,
    notes: null,
    status: "planned",
    matched_txn_id: null,
    rejected_txn_ids: null,
    ...overrides,
  };
  const columns = Object.keys(row) as (keyof PlannedRow)[];
  return Number(
    getDb()
      .prepare(
        `INSERT INTO planned_items (workspace_id, ${columns.join(", ")})
         VALUES (?, ${columns.map(() => "?").join(", ")})`,
      )
      .run(ws, ...columns.map((column) => row[column])).lastInsertRowid,
  );
}

function category(ws: number): number {
  return (
    getDb()
      .prepare("SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' LIMIT 1")
      .get(ws) as { id: number }
  ).id;
}

function newWorkspace(name: string): { ws: number; runId: number } {
  const ws = workspaces.createWorkspace(name).id;
  const runId = Number(
    getDb()
      .prepare(
        "INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at) VALUES (?, 'file', 'completed', '1970-01-01', '2026-01-01')",
      )
      .run(ws).lastInsertRowid,
  );
  return { ws, runId };
}

beforeAll(async () => {
  getDb = (await import("@/server/db")).getDb;
  getDb();
  planned = await import("@/server/db/queries/planned");
  workspaces = await import("@/server/db/queries/workspaces");
});

describe("planned item writes", () => {
  it("derives account kind, inserts, updates, deletes and changes status", () => {
    const { ws, runId } = newWorkspace("Planned writes");
    addTxn(ws, runId, { account_number: "B1", provider: "hapoalim", description: "Bank" });
    addTxn(ws, runId, { account_number: "C1", provider: "max", description: "Card" });

    expect(planned.accountExists(ws, "B1")).toBe(true);
    expect(planned.accountExists(ws, "missing")).toBe(false);

    const manual = planned.upsertPlanned(ws, {
      description: "Manual item",
      amount: 10,
      date: "2026-12-05",
      account: null,
      installments: 1,
      matchPattern: null,
      categoryId: null,
      owner: null,
      notes: null,
    });
    const noAccount = planned.upsertPlanned(ws, {
      description: "Unknown account",
      amount: 10,
      date: "2026-12-05",
      account: "NOPE",
      installments: 1,
      matchPattern: null,
      categoryId: null,
      owner: null,
      notes: null,
    });
    const bank = planned.upsertPlanned(ws, {
      description: "Bank item",
      amount: 20,
      date: "2026-12-06",
      account: "B1",
      installments: 1,
      matchPattern: "bank",
      categoryId: null,
      owner: null,
      notes: null,
    });
    const card = planned.upsertPlanned(ws, {
      description: "Card item",
      amount: 30,
      date: "2026-12-07",
      account: "C1",
      installments: 2,
      matchPattern: "card",
      categoryId: null,
      owner: null,
      notes: null,
    });
    expect(manual).not.toBeNull();
    expect(noAccount).not.toBeNull();
    expect(bank).not.toBeNull();
    expect(card).not.toBeNull();

    const kinds = getDb()
      .prepare("SELECT description, account_kind FROM planned_items WHERE workspace_id = ?")
      .all(ws) as { description: string; account_kind: string }[];
    expect(kinds).toEqual(
      expect.arrayContaining([
        { description: "Manual item", account_kind: "manual" },
        { description: "Unknown account", account_kind: "manual" },
        { description: "Bank item", account_kind: "bank" },
        { description: "Card item", account_kind: "card" },
      ]),
    );

    expect(
      planned.upsertPlanned(ws, {
        id: manual!,
        description: "Manual item renamed",
        amount: 11,
        date: "2026-12-05",
        account: null,
        installments: 1,
        matchPattern: null,
        categoryId: null,
        owner: null,
        notes: null,
      }),
    ).toBe(manual);
    expect(
      planned.upsertPlanned(ws, {
        id: 999_999,
        description: "Missing",
        amount: 1,
        date: "2026-12-05",
        account: null,
        installments: 1,
        matchPattern: null,
        categoryId: null,
        owner: null,
        notes: null,
      }),
    ).toBeNull();

    expect(planned.setPlannedStatus(ws, manual!, "cancelled")).toBe(true);
    expect(planned.setPlannedStatus(ws, 999_999, "cancelled")).toBe(false);
    expect(planned.deletePlanned(ws, manual!)).toBe(true);
    expect(planned.deletePlanned(ws, manual!)).toBe(false);
  });
});

describe("plannedPayload", () => {
  it("builds payments, candidates, overdue flags, accounts and totals", async () => {
    const { ws, runId } = newWorkspace("Planned payload");
    const cat = category(ws);
    const claimedTxn = addTxn(ws, runId, {
      account_number: "B1",
      provider: "hapoalim",
      description: "Claimed",
      date: "2026-12-04",
      charged_amount: -50,
    });
    addTxn(ws, runId, {
      account_number: "C1",
      provider: "max",
      description: "Shop Alpha",
      date: "2026-11-05",
      processed_date: "2026-12-10",
      charged_amount: -100,
      installment_number: 1,
    });
    addTxn(ws, runId, {
      account_number: "C1",
      provider: "max",
      description: "Shop Beta",
      date: "2026-12-03",
      processed_date: "2026-12-03",
      charged_amount: -100,
    });
    addTxn(ws, runId, {
      account_number: "C1",
      provider: "max",
      description: "Shop Gamma",
      date: "2026-12-04",
      processed_date: "2026-12-04",
      charged_amount: -100,
    });
    addTxn(ws, runId, {
      account_number: "C1",
      provider: "max",
      description: "Excluded",
      date: "2026-12-04",
      is_excluded: 1,
      charged_amount: -100,
    });
    addTxn(ws, runId, {
      account_number: "C1",
      provider: "max",
      description: "Pending",
      date: "2026-12-04",
      status: "pending",
      charged_amount: -100,
    });
    addTxn(ws, runId, {
      account_number: "C1",
      provider: "max",
      description: "Income",
      date: "2026-12-04",
      kind: "income",
      flow_type: "income",
      charged_amount: 100,
    });
    addTxn(ws, runId, {
      account_number: "C1",
      provider: "max",
      description: "Old",
      date: "2025-12-01",
      processed_date: "2026-01-10",
      charged_amount: -100,
    });

    const cardItem = addPlannedRow(ws, {
      description: "Card planned",
      amount: 100,
      date: "2026-12-05",
      account: "C1",
      account_kind: "card",
      installments: 2,
      match_pattern: "shop",
      category_id: cat,
      owner: "u1",
      notes: "note",
    });
    const manualItem = addPlannedRow(ws, {
      description: "Manual planned",
      amount: 60,
      date: "2026-11-20",
      account: null,
      account_kind: "manual",
    });
    addPlannedRow(ws, {
      description: "Matched planned",
      amount: 50,
      date: "2026-10-01",
      account: "C1",
      account_kind: "card",
      status: "matched",
      matched_txn_id: claimedTxn,
    });
    addPlannedRow(ws, {
      description: "Cancelled planned",
      amount: 10,
      date: "2026-12-06",
      status: "cancelled",
    });
    const overdueItem = addPlannedRow(ws, {
      description: "Overdue planned",
      amount: 30,
      date: "2026-01-01",
    });

    const payload = await planned.plannedPayload(ws, "2026-12-05", 10);
    expect(payload.items).toHaveLength(5);
    const card = payload.items.find((i) => i.id === cardItem)!;
    const manual = payload.items.find((i) => i.id === manualItem)!;
    const overdue = payload.items.find((i) => i.id === overdueItem)!;

    expect(card.payments).toHaveLength(2);
    expect(card.payments[0]).toMatchObject({
      n: 1,
      amount: 50,
      spendDate: "2027-01-10",
      chargeDate: "2027-01-10",
      chargeMonth: "2027-01",
    });
    expect(card.nextPayment?.chargeDate).toBe("2027-01-10");
    expect(card.candidates.map((c) => c.description).sort()).toEqual(["Shop Beta", "Shop Gamma"]);
    expect(card.overdue).toBe(false);
    expect(manual.candidates).toEqual([]);
    expect(manual.nextPayment).toBeNull();
    expect(overdue.overdue).toBe(true);
    expect(payload.totals).toEqual({ planned: 3, matched: 1, overdue: 1, upcoming: 140 });
    expect(payload.accounts).toEqual(
      expect.arrayContaining([
        { account: "B1", provider: "hapoalim", kind: "bank" },
        { account: "C1", provider: "max", kind: "card" },
      ]),
    );
  });

  it("reads rejected ids defensively and falls back for blank and missing accounts", async () => {
    const { ws } = newWorkspace("Planned json ids");
    const defensive = addPlannedRow(ws, {
      description: "Defensive",
      rejected_txn_ids: '["1",2,3.5,"x"]',
      account: "",
      account_kind: "manual",
    });
    const missing = addPlannedRow(ws, {
      description: "Missing account",
      account: "MISSING",
      account_kind: "manual",
    });

    const payload = await planned.plannedPayload(ws, "2026-12-05");
    const a = payload.items.find((i) => i.id === defensive)!;
    const b = payload.items.find((i) => i.id === missing)!;
    expect(a.rejectedTxnIds).toEqual([1, 2]);
    expect(a.account).toBeNull();
    expect(b.account).toBe("MISSING");
    expect(b.rejectedTxnIds).toEqual([]);
  });
});

describe("planned linking", () => {
  it("links an installment purchase and carries category, owner and notes", () => {
    const { ws, runId } = newWorkspace("Planned link");
    const cat = category(ws);
    const item = addPlannedRow(ws, {
      description: "Installments",
      amount: 300,
      date: "2026-12-05",
      account: "C1",
      account_kind: "card",
      installments: 3,
      category_id: cat,
      owner: "u1",
      notes: "memo",
    });
    const first = addTxn(ws, runId, {
      account_number: "C1",
      provider: "max",
      description: "Shop",
      date: "2026-12-04",
      charged_amount: -100,
      installment_total: 3,
    });
    const second = addTxn(ws, runId, {
      account_number: "C1",
      provider: "max",
      description: "Shop",
      date: "2026-12-04",
      charged_amount: -100,
      installment_total: 3,
      owner: "u2",
    });
    addTxn(ws, runId, {
      account_number: "C1",
      provider: "max",
      description: "Shop",
      date: "2026-11-01",
      charged_amount: -100,
      installment_total: 3,
    });

    expect(planned.linkPlanned(ws, item, first)).toBe(true);
    expect(
      getDb().prepare("SELECT status, matched_txn_id FROM planned_items WHERE id = ?").get(item),
    ).toMatchObject({ status: "matched", matched_txn_id: first });
    expect(
      getDb().prepare("SELECT category_id, owner, memo FROM transactions WHERE id = ?").get(first),
    ).toEqual({ category_id: cat, owner: "u1", memo: "memo" });
    expect(
      getDb().prepare("SELECT category_id, owner, memo FROM transactions WHERE id = ?").get(second),
    ).toEqual({ category_id: cat, owner: "u2", memo: "memo" });

    expect(planned.linkPlanned(ws, 999_999, first)).toBe(false);
    expect(planned.linkPlanned(ws, item, 999_999)).toBe(false);

    const plainItem = addPlannedRow(ws, {
      description: "Plain",
      amount: 20,
      date: "2026-12-05",
      account: "C1",
      account_kind: "card",
    });
    const plainTxn = addTxn(ws, runId, {
      account_number: "C1",
      provider: "max",
      description: "Plain",
      date: "2026-12-05",
      charged_amount: -20,
    });
    expect(planned.linkPlanned(ws, plainItem, plainTxn)).toBe(true);
    expect(
      getDb().prepare("SELECT status FROM planned_items WHERE id = ?").get(plainItem),
    ).toMatchObject({ status: "matched" });
  });

  it("unlinks and rejects candidates without duplicating ids", () => {
    const { ws } = newWorkspace("Planned unlink");
    const item = addPlannedRow(ws, {
      status: "matched",
      matched_txn_id: 10,
      rejected_txn_ids: "[10,20]",
    });
    expect(planned.unlinkPlanned(ws, 999_999)).toBe(false);
    expect(planned.unlinkPlanned(ws, item)).toBe(true);
    expect(
      getDb()
        .prepare("SELECT status, matched_txn_id, rejected_txn_ids FROM planned_items WHERE id = ?")
        .get(item),
    ).toEqual({ status: "planned", matched_txn_id: null, rejected_txn_ids: "[10,20]" });

    const broken = addPlannedRow(ws, {
      status: "matched",
      matched_txn_id: 5,
      rejected_txn_ids: "bad",
    });
    expect(planned.unlinkPlanned(ws, broken)).toBe(true);
    expect(
      getDb().prepare("SELECT rejected_txn_ids FROM planned_items WHERE id = ?").get(broken),
    ).toEqual({ rejected_txn_ids: "[5]" });

    const alreadyPlanned = addPlannedRow(ws, { status: "planned", rejected_txn_ids: "[7]" });
    expect(planned.unlinkPlanned(ws, alreadyPlanned)).toBe(true);
    expect(
      getDb()
        .prepare("SELECT rejected_txn_ids FROM planned_items WHERE id = ?")
        .get(alreadyPlanned),
    ).toEqual({ rejected_txn_ids: "[7]" });

    expect(planned.rejectCandidate(ws, 999_999, 1)).toBe(false);
    const reject = addPlannedRow(ws, { rejected_txn_ids: "[1]" });
    expect(planned.rejectCandidate(ws, reject, 2)).toBe(true);
    expect(planned.rejectCandidate(ws, reject, 1)).toBe(true);
    expect(
      getDb().prepare("SELECT rejected_txn_ids FROM planned_items WHERE id = ?").get(reject),
    ).toEqual({ rejected_txn_ids: "[1,2]" });
    const badReject = addPlannedRow(ws, { rejected_txn_ids: "bad" });
    expect(planned.rejectCandidate(ws, badReject, 3)).toBe(true);
    expect(
      getDb().prepare("SELECT rejected_txn_ids FROM planned_items WHERE id = ?").get(badReject),
    ).toEqual({ rejected_txn_ids: "[3]" });
  });

  it("matches unique candidates, counts ambiguous ones and handles an empty workspace", () => {
    const { ws, runId } = newWorkspace("Planned match");
    addTxn(ws, runId, {
      account_number: "A1",
      provider: "hapoalim",
      description: "Alpha shop",
      date: "2026-12-05",
      charged_amount: -100,
    });
    addTxn(ws, runId, {
      account_number: "A2",
      provider: "max",
      description: "Beta shop 1",
      date: "2026-12-06",
      charged_amount: -200,
    });
    addTxn(ws, runId, {
      account_number: "A2",
      provider: "max",
      description: "Beta shop 2",
      date: "2026-12-07",
      charged_amount: -200,
    });
    const unique = addPlannedRow(ws, {
      amount: 100,
      date: "2026-12-05",
      account: "A1",
      account_kind: "bank",
      match_pattern: "alpha",
    });
    const ambiguous = addPlannedRow(ws, {
      amount: 200,
      date: "2026-12-06",
      account: "A2",
      account_kind: "card",
      match_pattern: "beta",
    });
    const none = addPlannedRow(ws, {
      amount: 300,
      date: "2026-12-06",
      account: "A3",
      account_kind: "bank",
      match_pattern: "gamma",
    });

    expect(planned.matchPlanned(ws, "2026-12-05")).toEqual({ matched: 1, ambiguous: 1 });
    expect(
      getDb().prepare("SELECT status FROM planned_items WHERE id = ?").get(unique),
    ).toMatchObject({ status: "matched" });
    expect(
      getDb().prepare("SELECT status FROM planned_items WHERE id = ?").get(ambiguous),
    ).toMatchObject({ status: "planned" });
    expect(
      getDb().prepare("SELECT status FROM planned_items WHERE id = ?").get(none),
    ).toMatchObject({ status: "planned" });

    const empty = newWorkspace("Planned match empty");
    expect(planned.matchPlanned(empty.ws, "2026-12-05")).toEqual({ matched: 0, ambiguous: 0 });
  });

  it("computes spend between dates and forecast payments", () => {
    const { ws, runId } = newWorkspace("Planned spend");
    addTxn(ws, runId, {
      account_number: "C1",
      provider: "max",
      description: "Card charge",
      date: "2026-11-05",
      processed_date: "2026-12-10",
      charged_amount: -100,
    });
    addPlannedRow(ws, {
      description: "Manual past",
      amount: 60,
      date: "2026-11-20",
      account: null,
      account_kind: "manual",
    });
    addPlannedRow(ws, {
      description: "Card future",
      amount: 100,
      date: "2026-12-05",
      account: "C1",
      account_kind: "card",
      installments: 2,
    });
    addPlannedRow(ws, { description: "Matched", status: "matched", amount: 500 });

    expect(
      planned
        .plannedSpendBetween(ws, "2026-12-05", "2026-12-01", "2026-12-31")
        .map((p) => p.amount),
    ).toEqual([60]);
    expect(
      planned
        .plannedSpendBetween(ws, "2026-12-05", "2027-01-01", "2027-01-31")
        .map((p) => p.amount),
    ).toEqual([50]);
    expect(planned.plannedPaymentsForForecast(ws, "2026-12-05")).toHaveLength(3);

    const empty = newWorkspace("Planned spend empty");
    expect(planned.plannedSpendBetween(empty.ws, "2026-12-05", "2026-12-01", "2026-12-31")).toEqual(
      [],
    );
    expect(planned.plannedPaymentsForForecast(empty.ws, "2026-12-05")).toEqual([]);
  });
});
