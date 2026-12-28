import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;
const ws = 1;
let facts: typeof import("@/server/finance/facts");
let reconcileFlows: typeof import("@/server/finance/pairing").reconcileFlows;
let result: import("@/server/finance/pairing").FlowReconcileResult;

const txn = (accountNumber: string, description: string, chargedAmount: number, date: string) => ({
  accountNumber,
  description,
  chargedAmount,
  date,
});

beforeAll(async () => {
  pg = await createTestDatabase("penny_pairing");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  facts = await import("@/server/finance/facts");
  ({ reconcileFlows } = await import("@/server/finance/pairing"));
  await pg.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Flows', 'flows')");
  const category = await pg.owner.get<{ id: number }>(
    `INSERT INTO categories (workspace_id, name, color, kind)
     VALUES (1, 'Shopping', '#fff', 'expense') RETURNING id::int AS id`,
  );
  const cred = async (provider: string) =>
    (await pg.owner.get<{ id: number }>(
      `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
         VALUES (1, $1, $1, '\\x00'::bytea, '\\x00'::bytea, '\\x00'::bytea) RETURNING id::int AS id`,
      [provider],
    ))!.id;
  const run = async (provider: string, credentialId: number) =>
    (await pg.owner.get<{ id: number }>(
      `INSERT INTO sync_runs (workspace_id, provider, credential_id, started_at, status, scrape_from_date)
         VALUES (1, $1, $2, '2026-10-01', 'completed', '2026-10-01') RETURNING id::int AS id`,
      [provider, credentialId],
    ))!.id;
  let seq = 0;
  const insert = async (
    provider: string,
    credentialId: number,
    syncRunId: number,
    rows: ReturnType<typeof txn>[],
    categoryId: number | null = null,
  ) => {
    for (const row of rows) {
      await pg.owner.query(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            credential_id, dedup_hash, kind, category_id)
         VALUES (1, $1, $2::date, $2::date, $3, 'ILS', $3, 'ILS', $4, 'normal', 'completed',
           $5, $6, $7, $8, $9, $10)`,
        [
          row.accountNumber,
          row.date,
          row.chargedAmount,
          row.description,
          provider,
          syncRunId,
          credentialId,
          `pair-${++seq}`,
          row.description.startsWith("זיכוי")
            ? "expense"
            : row.chargedAmount > 0
              ? "income"
              : "expense",
          categoryId,
        ],
      );
    }
  };

  const hapoalim = await cred("hapoalim");
  const leumi = await cred("leumi");
  const isracard = await cred("isracard");

  const runH = await run("hapoalim", hapoalim);
  await insert("hapoalim", hapoalim, runH, [
    txn("B1", "משכורת", 15000, "2026-11-01"),
    txn("B1", "העברה ללאומי", -1000, "2026-11-05"),
    txn("B1", "החזר הלוואה", -900, "2026-11-01"),
    txn("B1", "הלוואה", 20000, "2026-10-01"),
    // Equal salary and rent on the same day must never be read as one internal transfer.
    txn("B1", "משכורת אוגוסט", 4321, "2026-08-02"),
    // Equal amounts with no description evidence are left for a person, not silently paired.
    txn("B1", "abc", -777, "2026-08-03"),
  ]);

  const runL = await run("leumi", leumi);
  await insert("leumi", leumi, runL, [
    txn("L1", "העברה מהפועלים", 1000, "2026-11-06"),
    txn("L1", "שכר דירה", -4321, "2026-08-02"),
    txn("L1", "xyz", 777, "2026-08-03"),
  ]);

  const runC = await run("isracard", isracard);
  await insert(
    "isracard",
    isracard,
    runC,
    [txn("C1", "זארה", -500, "2026-10-20"), txn("C1", "זיכוי זארה", 500, "2026-10-25")],
    category!.id,
  );

  result = await reconcileFlows(pg.owner, ws);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

const row = async (description: string) => {
  const r = await pg.owner.get<{
    id: number;
    kind: string;
    flow_type: string;
    linked_txn_id: number | null;
    transfer_pair_id: number | null;
    needs_review: boolean;
  }>(
    `SELECT id::int AS id, kind, flow_type, linked_txn_id::int AS linked_txn_id,
            transfer_pair_id::int AS transfer_pair_id, needs_review
       FROM transactions WHERE workspace_id = $1 AND description = $2`,
    [ws, description],
  );
  return { ...r!, needsReview: r!.needs_review ? 1 : 0 };
};

describe("reconcileFlows", () => {
  it("pairs the two halves of a transfer and takes both out of income and spending", async () => {
    const out = await row("העברה ללאומי");
    const incoming = await row("העברה מהפועלים");
    expect(result.transfersPaired).toBe(1);
    expect(out.flow_type).toBe("transfer_internal");
    expect(incoming.flow_type).toBe("transfer_internal");
    expect(out.kind).toBe("transfer");
    expect(incoming.kind).toBe("transfer");
    expect(incoming.transfer_pair_id).toBe(out.id);
    expect(out.transfer_pair_id).toBe(out.id);
    expect(await facts.incomeBetween(pg.owner, ws, "2026-11-01", "2026-11-30")).toBe(15000);
    expect(await facts.spendBetween(pg.owner, ws, "2026-11-01", "2026-11-30")).toBe(900);
  });

  it("does not pair salary and rent that happen to share an amount", async () => {
    expect((await row("משכורת אוגוסט")).flow_type).toBe("income");
    expect((await row("שכר דירה")).flow_type).toBe("expense");
  });

  it("keeps an amount-and-date match without description evidence for review", async () => {
    const negative = await row("abc");
    const positive = await row("xyz");
    expect(negative.needsReview).toBe(1);
    expect(positive.needsReview).toBe(1);
    expect(negative.flow_type).toBe("expense");
    expect(positive.flow_type).toBe("income");
  });

  it("links a refund to its purchase so the month nets to zero instead of counting income", async () => {
    const purchase = await row("זארה");
    const refund = await row("זיכוי זארה");
    expect(result.refundsLinked).toBe(1);
    expect(refund.linked_txn_id).toBe(purchase.id);
    expect(await facts.spendBetween(pg.owner, ws, "2026-10-01", "2026-10-31")).toBe(0);
    expect(await facts.incomeBetween(pg.owner, ws, "2026-10-01", "2026-10-31")).toBe(0);
  });

  it("keeps borrowed money out of income and links the repayment to the loan", async () => {
    const drawdown = await row("הלוואה");
    const repayment = await row("החזר הלוואה");
    expect(drawdown.flow_type).toBe("loan_drawdown");
    expect(repayment.flow_type).toBe("loan_repayment");
    expect(repayment.linked_txn_id).toBe(drawdown.id);
    expect((await facts.cashBetween(pg.owner, ws, "2026-10-01", "2026-11-30")).income).toBe(15000);
  });
});

describe("one source of truth", () => {
  it("Home, Overview and the facts layer agree on the same month", async () => {
    const { getCashFlow } = await import("@/server/db/queries/home");
    const { getPeriodTotals } = await import("@/server/db/queries/overview");
    const home = await getCashFlow(ws, "2026-11-01", "2026-11-30");
    const overview = await getPeriodTotals(ws, {
      kind: "month",
      startMonth: 11,
      year: 2026,
      from: "2026-11-01",
      to: "2026-11-30",
      months: ["2026-11"],
    });
    const factsTotals = await facts.cashBetween(pg.owner, ws, "2026-11-01", "2026-11-30");
    expect(home).toEqual({
      income: factsTotals.income,
      expenses: factsTotals.spend,
      net: factsTotals.net,
    });
    expect(overview.income).toBe(factsTotals.income);
    expect(overview.expenses).toBe(factsTotals.spend);
    expect(overview.net).toBe(factsTotals.net);
  });
});

describe("flow totals", () => {
  it("assigns every row a flow type and the parts add up to the whole", async () => {
    const rows = await pg.owner.all<{ flow_type: string }>(
      "SELECT flow_type FROM transactions WHERE workspace_id = $1",
      [ws],
    );
    expect(
      rows.every((r) =>
        [
          "expense",
          "income",
          "refund",
          "transfer_internal",
          "loan_drawdown",
          "loan_repayment",
        ].includes(r.flow_type),
      ),
    ).toBe(true);
    const totals = await facts.flowTotals(pg.owner, ws);
    const sum = totals.reduce((s, f) => s + f.total, 0);
    expect(sum).toBeCloseTo(await facts.transactionsTotal(pg.owner, ws), 2);
  });

  it("is idempotent: a second pass links nothing new", async () => {
    expect(await reconcileFlows(pg.owner, ws)).toEqual({
      transfersPaired: 0,
      refundsLinked: 0,
      loansLinked: 0,
    });
  });
});
