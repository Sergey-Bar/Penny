import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

vi.mock("@/server/markets/portfolio", () => ({
  getAssetsPayload: vi.fn(async () => ({
    assets: [{ type: "cash", name: "Checking", isLiability: false, valueIls: 500 }],
  })),
}));

vi.mock("@/server/lib/date-utils", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, israelToday: () => "2026-03-15" };
});

let testDb: TestDatabase;
let runId = 0;
const ws = 1;

async function addTxn(
  date: string,
  amount: number,
  kind: "income" | "expense",
  description: string,
  opts: { type?: "normal" | "installments"; hash: string },
): Promise<void> {
  await testDb.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, flow_type)
     VALUES ($1, 'A1', $2::date, $2::date, $3, 'ILS', $3, 'ILS', $4, $5, 'completed', 'manual',
       $6, $7, $8, $8)`,
    [ws, date, amount, description, opts.type ?? "normal", runId, opts.hash, kind],
  );
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_cashflow_health");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Home', 'home')", [
    ws,
  ]);
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES ($1, 'manual', now(), 'completed', '2026-01-01') RETURNING id::text AS id`,
    [ws],
  );
  runId = Number(run?.id ?? 0);
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM transactions WHERE workspace_id = $1", [ws]);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("cashflow health route", () => {
  it("derives facts and signs from PostgreSQL transactions and liquid assets", async () => {
    await addTxn("2025-12-20", 1000, "income", "Salary", { hash: "ch-dec-i" });
    await addTxn("2025-12-21", -500, "expense", "Rent", { hash: "ch-dec-e" });
    await addTxn("2026-01-10", 1000, "income", "Salary", { hash: "ch-jan-i" });
    await addTxn("2026-01-12", -1200, "expense", "Living", { hash: "ch-jan-e" });
    await addTxn("2026-01-15", -50, "expense", "ריבית חובה", { hash: "ch-jan-od" });
    await addTxn("2026-02-10", 1000, "income", "Salary", { hash: "ch-feb-i" });
    await addTxn("2026-02-12", -1500, "expense", "Living", { hash: "ch-feb-e" });
    await addTxn("2026-02-15", -50, "expense", "ריבית חובה", { hash: "ch-feb-od" });
    await addTxn("2026-02-20", -30, "expense", "late fee", { hash: "ch-feb-late" });
    await addTxn("2026-03-05", -300, "expense", "Laptop", {
      hash: "ch-mar-inst",
      type: "installments",
    });
    await addTxn("2026-03-10", 5000, "income", "הלוואה בנקאית", { hash: "ch-mar-loan" });

    const { GET } = await import("@/app/api/cashflow-health/route");
    const response = await GET(
      new Request("http://localhost/api/cashflow-health", {
        headers: { "x-workspace-id": String(ws) },
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      hasData: boolean;
      facts: {
        overdraftMonths: number;
        installmentShare: number;
        newLoans: number;
        lateFees: number;
        liquid: number;
        deficitMonths: number;
      };
      signs: string[];
      level: string;
      monthsOfHistory: number;
      avgIncome: number;
    };
    expect(body.hasData).toBe(true);
    expect(body.monthsOfHistory).toBe(3);
    expect(body.avgIncome).toBe(1000);
    expect(body.facts.overdraftMonths).toBe(2);
    expect(body.facts.newLoans).toBe(1);
    expect(body.facts.lateFees).toBe(1);
    expect(body.facts.liquid).toBe(500);
    expect(body.facts.deficitMonths).toBe(2);
    expect(body.facts.installmentShare).toBeGreaterThan(0);
    expect(body.signs).toEqual(
      expect.arrayContaining(["overdraft", "loans", "lateFees", "noBuffer", "deficit"]),
    );
    expect(body.level).toBe("problem");
  });
});
