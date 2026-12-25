import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let getDb: typeof import("@/server/db").getDb;
let ledger: typeof import("@/server/household/external-payments");
let createWorkspace: typeof import("@/server/db/queries/workspaces").createWorkspace;
let ws = 1;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-external-"));
  getDb = (await import("@/server/db")).getDb;
  ledger = await import("@/server/household/external-payments");
  createWorkspace = (await import("@/server/db/queries/workspaces")).createWorkspace;
  ws = (getDb().prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
});

beforeEach(() => {
  getDb().prepare("DELETE FROM external_payments").run();
});

describe("external payments ledger", () => {
  it("tracks the full amount and the household share by category", () => {
    ledger.createExternalPayment(ws, {
      date: "2026-12-01",
      description: "School trip",
      category: "school",
      amount: 400,
      paidBy: "Grandma",
      householdSharePct: 50,
    });
    ledger.createExternalPayment(ws, {
      date: "2026-12-02",
      description: "Groceries",
      category: "food",
      amount: 200,
      paidBy: "Ex-partner",
      householdSharePct: 100,
    });
    const summary = ledger.externalPaymentSummary(ws);
    expect(summary).toMatchObject({ total: 600, householdShare: 400 });
    expect(summary.byCategory).toEqual([
      { category: "food", total: 200, householdShare: 200 },
      { category: "school", total: 400, householdShare: 200 },
    ]);
    expect(ledger.listExternalPayments(ws)[0]).toMatchObject({
      description: "Groceries",
      householdShare: 200,
    });
  });

  it("rejects bad dates, negative amounts and shares outside 0-100", () => {
    const base = {
      date: "2026-12-01",
      description: "X",
      amount: 10,
      paidBy: "Y",
    };
    expect(ledger.createExternalPayment(ws, { ...base, date: "01/12/2026" })).toBeNull();
    expect(ledger.createExternalPayment(ws, { ...base, date: "2026-02-30" })).toBeNull();
    expect(ledger.createExternalPayment(ws, { ...base, amount: -1 })).toBeNull();
    expect(
      ledger.createExternalPayment(ws, { ...base, amount: true as unknown as number }),
    ).toBeNull();
    expect(ledger.createExternalPayment(ws, { ...base, householdSharePct: 101 })).toBeNull();
    expect(
      ledger.createExternalPayment(ws, {
        ...base,
        householdSharePct: true as unknown as number,
      }),
    ).toBeNull();
  });

  it("deletes only in its workspace", () => {
    const payment = ledger.createExternalPayment(ws, {
      date: "2026-12-01",
      description: "X",
      amount: 10,
      paidBy: "Y",
    })!;
    const second = createWorkspace("External second").id;
    expect(ledger.deleteExternalPayment(second, payment.id)).toBe(false);
    expect(ledger.deleteExternalPayment(ws, payment.id)).toBe(true);
    expect(ledger.listExternalPayments(ws)).toEqual([]);
  });
});
