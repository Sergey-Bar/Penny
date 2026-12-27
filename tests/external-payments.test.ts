import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let db: TestDatabase;
let ledger: typeof import("@/server/household/external-payments");
let ws = 1;

async function createWorkspaceRow(name: string, slug: string): Promise<number> {
  const row = await db.owner.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::text AS id",
    [name, slug],
  );
  return Number(row!.id);
}

beforeAll(async () => {
  db = await createTestDatabase("penny_external_payments");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  ws = await createWorkspaceRow("Home", "home");
  ledger = await import("@/server/household/external-payments");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await db.owner.query("DELETE FROM external_payments");
});

describe("external payments ledger", () => {
  it("tracks the full amount and the household share by category", async () => {
    await ledger.createExternalPayment(ws, {
      date: "2026-12-01",
      description: "School trip",
      category: "school",
      amount: 400,
      paidBy: "Grandma",
      householdSharePct: 50,
    });
    await ledger.createExternalPayment(ws, {
      date: "2026-12-02",
      description: "Groceries",
      category: "food",
      amount: 200,
      paidBy: "Ex-partner",
      householdSharePct: 100,
    });
    const summary = await ledger.externalPaymentSummary(ws);
    expect(summary).toMatchObject({ total: 600, householdShare: 400 });
    expect(summary.byCategory).toEqual([
      { category: "food", total: 200, householdShare: 200 },
      { category: "school", total: 400, householdShare: 200 },
    ]);
    expect((await ledger.listExternalPayments(ws))[0]).toMatchObject({
      description: "Groceries",
      householdShare: 200,
    });
  });

  it("rejects bad dates, negative amounts and shares outside 0-100", async () => {
    const base = {
      date: "2026-12-01",
      description: "X",
      amount: 10,
      paidBy: "Y",
    };
    expect(await ledger.createExternalPayment(ws, { ...base, date: "01/12/2026" })).toBeNull();
    expect(await ledger.createExternalPayment(ws, { ...base, date: "2026-02-30" })).toBeNull();
    expect(await ledger.createExternalPayment(ws, { ...base, amount: -1 })).toBeNull();
    expect(
      await ledger.createExternalPayment(ws, { ...base, amount: true as unknown as number }),
    ).toBeNull();
    expect(
      await ledger.createExternalPayment(ws, { ...base, householdSharePct: 101 }),
    ).toBeNull();
    expect(
      await ledger.createExternalPayment(ws, {
        ...base,
        householdSharePct: true as unknown as number,
      }),
    ).toBeNull();
  });

  it("deletes only in its workspace", async () => {
    const payment = (await ledger.createExternalPayment(ws, {
      date: "2026-12-01",
      description: "X",
      amount: 10,
      paidBy: "Y",
    }))!;
    const second = await createWorkspaceRow("External second", "external-second");
    expect(await ledger.deleteExternalPayment(second, payment.id)).toBe(false);
    expect(await ledger.deleteExternalPayment(ws, payment.id)).toBe(true);
    expect(await ledger.listExternalPayments(ws)).toEqual([]);
  });
});
