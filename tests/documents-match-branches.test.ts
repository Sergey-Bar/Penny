import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;
let db: typeof import("@penny/db");
let match: typeof import("@/server/documents/match");
const receipt = { merchant: "Cafe", date: "2026-11-04", amount: 100 };

beforeAll(async () => {
  testDb = await createTestDatabase("penny_match_branches");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (2, 'Other', 'other')");
  db = await import("@penny/db");
  match = await import("@/server/documents/match");
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM transactions WHERE workspace_id IN (1, 2)");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

const seedExpense = async (input: {
  workspaceId?: number;
  date: string;
  description: string;
  amount: number;
}) =>
  db.createManualTransactionLegacy(
    testDb.owner,
    String(input.workspaceId ?? 1),
    {
      kind: "expense",
      amount: input.amount,
      date: input.date,
      description: input.description,
      account: "cash",
    },
    [],
  );

describe("matchReceipt guards", () => {
  it("rejects an unparseable receipt date without querying", async () => {
    expect(await match.matchReceipt(1, { ...receipt, date: "not-a-date" })).toBeNull();
    expect(await match.matchReceipt(1, { ...receipt, date: "2026-02-30" })).toBeNull();
  });

  it("rejects a zero and a negative amount", async () => {
    expect(await match.matchReceipt(1, { ...receipt, amount: 0 })).toBeNull();
    expect(await match.matchReceipt(1, { ...receipt, amount: -5 })).toBeNull();
    expect(
      await match.matchReceipt(1, { ...receipt, amount: true as unknown as number }),
    ).toBeNull();
    expect(
      await match.matchReceipt(1, { ...receipt, merchant: undefined as unknown as string }),
    ).toBeNull();
  });

  it("returns null when no candidate rows exist", async () => {
    expect(await match.matchReceipt(1, receipt)).toBeNull();
  });

  it("queries the exact amount tolerance and three-day window", async () => {
    const inside = await seedExpense({
      date: "2026-11-04",
      description: "Cafe",
      amount: 98,
    });
    await seedExpense({ date: "2026-11-04", description: "Cafe", amount: 97 });
    await seedExpense({ date: "2026-11-08", description: "Cafe", amount: 100 });
    await seedExpense({ workspaceId: 2, date: "2026-11-04", description: "Cafe", amount: 100 });
    const rows = await db.findReceiptCandidates(testDb.owner, "1", {
      minAmount: 98,
      maxAmount: 102,
      from: "2026-11-01",
      to: "2026-11-07",
    });
    expect(rows.map((row) => row.id)).toEqual([inside]);
    expect(rows[0]).toMatchObject({ amount: 98, date: "2026-11-04" });
  });
});

describe("merchant scoring edge cases", () => {
  it("scores zero when the receipt has no usable tokens", async () => {
    await seedExpense({ date: "2026-11-04", description: "Cafe", amount: 100 });
    expect(await match.matchReceipt(1, { ...receipt, merchant: "A" })).toBeNull();
  });

  it("scores zero when the transaction has no usable tokens", async () => {
    await seedExpense({ date: "2026-11-04", description: "!!", amount: 100 });
    expect(await match.matchReceipt(1, receipt)).toBeNull();
  });

  it("skips a perfect amount and date when the merchant is unrelated", async () => {
    await seedExpense({ date: "2026-11-04", description: "Supermarket", amount: 100 });
    expect(await match.matchReceipt(1, receipt)).toBeNull();
  });

  it("matches shared words regardless of case and punctuation", async () => {
    const id = await seedExpense({
      date: "2026-11-04",
      description: "CAFE-TEL AVIV",
      amount: 100,
    });
    const candidate = await match.matchReceipt(1, { ...receipt, merchant: "cafe tel aviv" });
    expect(candidate).toMatchObject({ transactionId: id, amount: 100, date: "2026-11-04" });
    expect(candidate?.score).toBe(1);
  });
});

describe("candidate ranking", () => {
  it("skips low scores and keeps the best of several candidates", async () => {
    await seedExpense({ date: "2026-11-04", description: "Cafe", amount: 99 });
    const best = await seedExpense({ date: "2026-11-04", description: "Cafe", amount: 100 });
    await seedExpense({ date: "2026-11-04", description: "Cafe", amount: 99.5 });
    const candidate = await match.matchReceipt(1, receipt);
    expect(candidate).toMatchObject({ transactionId: best, amount: 100, score: 1 });
  });

  it("keeps the first candidate when a later one scores lower", async () => {
    const first = await seedExpense({ date: "2026-11-04", description: "Cafe", amount: 99 });
    await seedExpense({ date: "2026-11-04", description: "Cafe", amount: 99 });
    expect(await match.matchReceipt(1, receipt)).toMatchObject({ transactionId: first });
  });

  it("prefers the truly best candidate when both round to a perfect score", async () => {
    await seedExpense({ date: "2026-11-04", description: "Cafe", amount: 99.65 });
    const best = await seedExpense({ date: "2026-11-04", description: "Cafe", amount: 100 });
    expect(await match.matchReceipt(1, receipt)).toMatchObject({ transactionId: best, score: 1 });
  });

  it("clamps amount and date penalties at one", async () => {
    const best = await seedExpense({ date: "2026-11-04", description: "Cafe", amount: 99.9 });
    expect(await match.matchReceipt(1, receipt)).toMatchObject({ transactionId: best });
  });
});
