import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapAppRole,
  createAccount,
  createAsset,
  createManualTransaction,
  createPgClient,
  ensureWorkspace,
  exportWorkspaceData,
  listTransactions,
  runPostgresMigrations,
  type SqlClient,
} from "../../packages/db/src";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

describe("v3 child tables: RLS, export and search", () => {
  let postgres: TestPostgres;
  let dbName = "";
  let client: SqlClient;
  const txn: Record<string, number> = {};

  async function seed(workspaceId: string, description: string): Promise<void> {
    const account = await createAccount(client, workspaceId, { label: `Cash ${workspaceId}` });
    const { id } = await createManualTransaction(client, workspaceId, {
      accountNumber: account.number,
      date: "2026-12-01",
      description,
      amount: "10.00",
      kind: "expense",
      categoryId: null,
    });
    txn[workspaceId] = id;
    await client.query(
      "INSERT INTO transaction_allocations (transaction_id, position, amount_cents) VALUES ($1, 0, 1000)",
      [id],
    );
    const asset = await createAsset(client, workspaceId, { name: "Car", value: "1000.00" });
    await client.query(
      "INSERT INTO asset_snapshots (asset_id, date, value_ils) VALUES ($1, '2026-12-01', 1000)",
      [asset.id],
    );
    const support = await client.get<{ id: string }>(
      `INSERT INTO child_support (workspace_id, payer, recipient, start_date, base_monthly)
       VALUES ($1, 'A', 'B', '2026-01-01', 100) RETURNING id::text AS id`,
      [workspaceId],
    );
    await client.query(
      "INSERT INTO child_support_payments (support_id, paid_at, amount) VALUES ($1, now(), 100)",
      [support?.id ?? null],
    );
  }

  const asApp = <T>(workspaceId: string, fn: (tx: SqlClient) => Promise<T>) =>
    client.transaction(async (tx) => {
      await tx.query("SET LOCAL ROLE penny_app");
      await tx.query("SELECT set_config('app.current_workspace', $1, true)", [workspaceId]);
      return fn(tx);
    });

  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_child_rls_${Date.now()}`;
    client = createPgClient({
      connectionString: await createDatabase(postgres.adminUrl, dbName),
      max: 4,
    });
    await runPostgresMigrations(client);
    await bootstrapAppRole(client);
    await ensureWorkspace(client, { name: "Home", slug: "home" });
    await ensureWorkspace(client, { name: "Other", slug: "other" });
    await seed("1", "Paid 50% upfront");
    await seed("2", "Other workspace");
    const account = await client.get<{ number: string }>(
      "SELECT number FROM accounts WHERE workspace_id = 1",
    );
    await createManualTransaction(client, "1", {
      accountNumber: account?.number ?? "",
      date: "2026-12-02",
      description: "Paid 5000 later",
      amount: "20.00",
      kind: "expense",
      categoryId: null,
    });
  });

  afterAll(async () => {
    await client?.close();
    if (dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
  });

  it("hides another workspace's child rows from the application role", async () => {
    const seen = await asApp("1", async (tx) => ({
      allocations: await tx.all<{ id: string }>(
        "SELECT transaction_id::text AS id FROM transaction_allocations",
      ),
      snapshots: (await tx.get<{ n: string }>("SELECT count(*)::text AS n FROM asset_snapshots"))
        ?.n,
      payments: (
        await tx.get<{ n: string }>("SELECT count(*)::text AS n FROM child_support_payments")
      )?.n,
    }));
    expect(seen).toEqual({
      allocations: [{ id: String(txn["1"]) }],
      snapshots: "1",
      payments: "1",
    });

    await expect(
      asApp("1", (tx) =>
        tx.query(
          "INSERT INTO transaction_allocations (transaction_id, position, amount_cents) VALUES ($1, 5, 1)",
          [txn["2"]],
        ),
      ),
    ).rejects.toThrow(/row-level security/i);
  });

  it("forces RLS on every child table of a workspace table", async () => {
    const rows = await client.all<{ table: string }>(
      `SELECT relname AS table FROM pg_class
        WHERE relname = ANY($1) AND relrowsecurity AND relforcerowsecurity ORDER BY relname`,
      [
        [
          "asset_snapshots",
          "child_support_payments",
          "goal_account_links",
          "goal_links",
          "import_batch_rows",
          "job_attempts",
          "manual_recurring_txns",
          "sheet_import_rows",
          "transaction_allocations",
          "transaction_tasks",
        ],
      ],
    );
    expect(rows).toHaveLength(10);
  });

  it("does not invent a transaction id for goal links or tasks", async () => {
    const identity = await client.all<{ table_name: string }>(
      `SELECT table_name FROM information_schema.columns
        WHERE table_name IN ('goal_links', 'transaction_tasks')
          AND column_name = 'transaction_id' AND is_identity = 'YES'`,
    );
    expect(identity).toEqual([]);
  });

  it("exports child rows scoped through their parent", async () => {
    const data = await exportWorkspaceData(client, "1");
    expect(data.tables.transaction_allocations).toEqual([
      { transaction_id: String(txn["1"]), position: 0, category_id: null, amount_cents: 1000 },
    ]);
    expect(data.tables.asset_snapshots).toHaveLength(1);
    expect(data.tables.child_support_payments).toHaveLength(1);
  });

  it("searches % and _ literally and tolerates a NaN limit", async () => {
    const percent = await listTransactions(client, "1", { search: "50%" });
    expect(percent.transactions.map((row) => row.description)).toEqual(["Paid 50% upfront"]);
    expect((await listTransactions(client, "1", { search: "_" })).total).toBe(0);
    const all = await listTransactions(client, "1", { limit: Number.NaN, offset: Number.NaN });
    expect(all.transactions).toHaveLength(2);
  });
});
