import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createAccount,
  createPgClient,
  ensureWorkspace,
  getTodaySummary,
  runPostgresMigrations,
  withWorkspace,
  type SqlClient,
} from "../../packages/db/src";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

interface InsertInput {
  description: string;
  charged: string;
  original?: string;
  originalCurrency?: string;
  chargedCurrency?: string;
  flow?: "expense" | "income" | "refund" | "transfer_internal";
  kind?: "expense" | "income" | "transfer";
  status?: "completed" | "pending";
  categoryId?: number | null;
  owner?: string | null;
  businessShare?: number;
  excluded?: boolean;
  deleted?: boolean;
  needsReview?: boolean;
  linkedTxnId?: string | null;
  date?: string;
}

describe("v3 money golden fixtures", () => {
  let postgres: TestPostgres;
  let dbName = "";
  let client: SqlClient;
  let account = "";
  let food = 0;
  let home = 0;
  let salary = 0;

  const insert = (tx: SqlClient, input: InsertInput) =>
    tx.get<{ id: string }>(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, category_id, provider,
          sync_run_id, dedup_hash, kind, flow_type, owner, business_share_pct, is_excluded,
          needs_review, deleted_at, linked_txn_id)
       VALUES (1, $1, $2, $2, $3, $4, $5, $6, $7, 'normal', $8, $9, 'bench', $10, $11, $12,
               $13, $14, $15, $16, $17, $18, $19)
       RETURNING id::text AS id`,
      [
        account,
        input.date ?? "2026-12-10",
        input.original ?? input.charged,
        input.originalCurrency ?? "ILS",
        input.charged,
        input.chargedCurrency ?? "ILS",
        input.description,
        input.status ?? "completed",
        input.categoryId ?? null,
        "1",
        `golden-${input.description}-${Math.random()}`,
        input.kind ?? "expense",
        input.flow ?? "expense",
        input.owner ?? "Dana",
        input.businessShare ?? 0,
        input.excluded ?? false,
        input.needsReview ?? false,
        input.deleted ? new Date().toISOString() : null,
        input.linkedTxnId ?? null,
      ],
    );

  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_money_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 6 });
    await runPostgresMigrations(client);
    const workspace = await ensureWorkspace(client, { name: "Home", slug: "home" });
    expect(workspace.workspaceId).toBe("1");
    account = (await createAccount(client, "1", { label: "Bank" })).number;
    const categories = await withWorkspace(client, "1", (tx) =>
      tx.all<{ id: string; name: string; kind: string }>(
        "SELECT id::text AS id, name, kind FROM categories WHERE workspace_id = 1 ORDER BY id",
      ),
    );
    food = Number(categories.find((c) => c.kind === "expense")?.id);
    home = Number(categories.filter((c) => c.kind === "expense")[1]?.id);
    salary = Number(categories.find((c) => c.kind === "income")?.id);
    await withWorkspace(client, "1", (tx) =>
      tx.query(
        `INSERT INTO sync_runs
           (workspace_id, provider, started_at, status, scrape_from_date, completed_at)
         VALUES (1, 'bench', now(), 'completed', CURRENT_DATE - 30, now())`,
      ),
    );

    await withWorkspace(client, "1", async (tx) => {
      const expense = await insert(tx, {
        description: "Groceries",
        charged: "-100.00",
        categoryId: food,
      });
      await insert(tx, {
        description: "Business lunch",
        charged: "-100.00",
        businessShare: 20,
      });
      const split = await insert(tx, { description: "Split shop", charged: "-90.00" });
      await tx.query(
        `INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents)
         VALUES ($1, 0, $2, 6000), ($1, 1, $3, 3000)`,
        [split!.id, food, home],
      );
      await insert(tx, {
        description: "Salary",
        charged: "5000.00",
        flow: "income",
        kind: "income",
        categoryId: salary,
      });
      await insert(tx, {
        description: "Refund",
        charged: "20.00",
        flow: "refund",
        linkedTxnId: expense!.id,
      });
      await insert(tx, {
        description: "Transfer out",
        charged: "-300.00",
        flow: "transfer_internal",
        kind: "transfer",
      });
      await insert(tx, {
        description: "Transfer in",
        charged: "300.00",
        flow: "transfer_internal",
        kind: "transfer",
      });
      await insert(tx, {
        description: "US converted",
        original: "100.00",
        originalCurrency: "USD",
        charged: "-370.00",
      });
      await insert(tx, {
        description: "US unconverted",
        original: "50.00",
        originalCurrency: "USD",
        charged: "-50.00",
        chargedCurrency: "USD",
      });
      await insert(tx, { description: "Pending", charged: "-40.00", status: "pending" });
      await insert(tx, { description: "Deleted", charged: "-50.00", deleted: true });
      await insert(tx, { description: "Excluded", charged: "-60.00", excluded: true });
      await insert(tx, { description: "Duplicate", charged: "-100.00", excluded: true });
      await insert(tx, { description: "Joint food", charged: "-30.00", owner: "Yossi" });
      await insert(tx, {
        description: "Joint home",
        charged: "-20.00",
        owner: "Yossi",
        categoryId: home,
      });
      await insert(tx, { description: "Needs review", charged: "-15.00", needsReview: true });
      await tx.query(
        `INSERT INTO account_balances (workspace_id, provider, account_number, balance, as_of)
         VALUES (1, 'bench', $1, 1234.56, '2026-12-10')`,
        [account],
      );
    });
  });

  afterAll(async () => {
    await client?.close();
    if (dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
  });

  it("normalizes sign, refunds, splits, business share, FX and joint rows across the views", async () => {
    const rows = await withWorkspace(client, "1", (tx) =>
      tx.all<{
        description: string;
        spend: string;
        personal_amount: string;
        category_id: string | null;
        owner: string;
        flow_type: string;
      }>(
        `SELECT description, spend::text, personal_amount::text, category_id::text, owner, flow_type
           FROM v_spend_rows WHERE workspace_id = 1 ORDER BY description`,
      ),
    );
    const byDescription = new Map(rows.map((row) => [row.description, row]));
    const spendByDescription = new Map<string, number>();
    for (const row of rows) {
      spendByDescription.set(
        row.description,
        (spendByDescription.get(row.description) ?? 0) + Number(row.spend),
      );
    }
    expect(spendByDescription.get("Groceries")).toBe(100);
    expect(spendByDescription.get("Business lunch")).toBe(80);
    expect(spendByDescription.get("Split shop")).toBe(90);
    expect(Number(byDescription.get("Refund")?.spend)).toBe(-20);
    expect(Number(byDescription.get("Refund")?.category_id)).toBe(food);
    expect(Number(byDescription.get("US converted")?.spend)).toBe(370);
    expect(Number(byDescription.get("Needs review")?.spend)).toBe(15);
    expect(byDescription.get("US unconverted")).toBeUndefined();
    expect(byDescription.get("Pending")).toBeUndefined();
    expect(byDescription.get("Deleted")).toBeUndefined();
    expect(byDescription.get("Excluded")).toBeUndefined();
    expect(byDescription.get("Transfer out")).toBeUndefined();
    expect(byDescription.get("Joint food")?.owner).toBe("Yossi");
    expect(Number(byDescription.get("Joint food")?.spend)).toBe(30);
    expect(Number(rows.reduce((sum, row) => sum + Number(row.spend), 0))).toBe(685);

    const splitRows = (
      await withWorkspace(client, "1", (tx) =>
        tx.all<{ charged_amount: string; personal_amount: string; category_id: string }>(
          `SELECT charged_amount::text, personal_amount::text, category_id::text
             FROM category_transactions WHERE description = 'Split shop'`,
        ),
      )
    ).sort((a, b) => Number(a.charged_amount) - Number(b.charged_amount));
    expect(splitRows.map((row) => Number(row.charged_amount))).toEqual([-60, -30]);
    expect(splitRows.map((row) => Number(row.personal_amount))).toEqual([-60, -30]);
    expect(Number(splitRows[0]?.category_id)).toBe(food);
    expect(Number(splitRows[1]?.category_id)).toBe(home);

    const transfers = await withWorkspace(client, "1", (tx) =>
      tx.all<{ cash_amount: string }>(
        `SELECT cash_amount::text FROM v_cash_rows
          WHERE workspace_id = 1 AND kind = 'transfer' ORDER BY transaction_id`,
      ),
    );
    expect(transfers.map((row) => Number(row.cash_amount))).toEqual([0, 0]);

    const income = await withWorkspace(client, "1", (tx) =>
      tx.get<{ total: string }>(
        "SELECT COALESCE(SUM(personal_amount), 0)::text AS total FROM v_income_rows WHERE workspace_id = 1",
      ),
    );
    expect(Number(income?.total)).toBe(5000);
  });

  it("makes the Today summary match the views and keeps the manual balance authoritative", async () => {
    const summary = await getTodaySummary(client, "1", { from: "2026-12-01", to: "2026-12-31" });
    expect(summary.month).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
      income: "5000.00",
      expense: "685.00",
      net: "4315.00",
    });
    expect(summary.accounts[0]?.balance).toBe("1234.56");
    const generated = await withWorkspace(client, "1", (tx) =>
      tx.get<{ personal_amount: string }>(
        "SELECT personal_amount::text FROM transactions WHERE description = 'Business lunch'",
      ),
    );
    expect(Number(generated?.personal_amount)).toBe(-80);
  });
});
