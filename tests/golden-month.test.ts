import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

/**
 * A "golden" month for a typical Israeli household, with totals worked out by hand. Every money screen reads
 * these same facts, so if a change to the pipeline moves any of them, this test says so.
 */
const txn = (
  accountNumber: string,
  description: string,
  chargedAmount: number,
  date: string,
  status: "completed" | "pending" = "completed",
) => ({ accountNumber, description, chargedAmount, date, status });

let pg: TestDatabase;
const ws = 1;
let facts: typeof import("@/server/finance/facts");

beforeAll(async () => {
  pg = await createTestDatabase("penny_golden_month");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  facts = await import("@/server/finance/facts");
  const { reconcileFlows } = await import("@/server/finance/pairing");
  await pg.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Golden', 'golden')");
  const cred = async (provider: string) =>
    (await pg.owner.get<{ id: number }>(
      `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
         VALUES (1, $1, $1, '\\x00'::bytea, '\\x00'::bytea, '\\x00'::bytea) RETURNING id::int AS id`,
      [provider],
    ))!.id;
  const bank = await cred("hapoalim");
  const card = await cred("isracard");
  let seq = 0;
  const insert = async (
    provider: string,
    credentialId: number,
    rows: ReturnType<typeof txn>[],
    kindFor: (row: ReturnType<typeof txn>) => string = (r) =>
      provider === "hapoalim" && r.chargedAmount > 0 ? "income" : "expense",
  ) => {
    const run = (await pg.owner.get<{ id: number }>(
      `INSERT INTO sync_runs (workspace_id, provider, credential_id, started_at, status, scrape_from_date)
         VALUES (1, $1, $2, '2026-10-01', 'completed', '2026-10-01') RETURNING id::int AS id`,
      [provider, credentialId],
    ))!.id;
    for (const r of rows)
      await pg.owner.query(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            credential_id, dedup_hash, kind)
         VALUES (1, $1, ($2::timestamptz AT TIME ZONE 'Asia/Jerusalem')::date,
           ($2::timestamptz AT TIME ZONE 'Asia/Jerusalem')::date, $3, 'ILS', $3, 'ILS', $4, 'normal',
           $5, $6, $7, $8, $9, $10)`,
        [
          r.accountNumber,
          r.date,
          r.chargedAmount,
          r.description,
          r.status,
          provider,
          run,
          credentialId,
          `golden-${++seq}`,
          kindFor(r),
        ],
      );
  };

  // The card company first, as a sync does when both are connected.
  await insert("isracard", card, [
    txn("C1", "שופרסל", -1_200, "2026-10-03"),
    txn("C1", "פז", -400, "2026-10-10"),
    txn("C1", "נייק", -50, "2026-10-15"),
    txn("C1", "זיכוי שופרסל", 200, "2026-10-20"),
    txn("C1", "רמן לוי", -300, "2026-10-30", "pending"),
  ]);

  await insert(
    "hapoalim",
    bank,
    [
      txn("B1", "משכורת", 14_000, "2026-10-01"),
      txn("B1", "ישראכרט", -1_450, "2026-10-02"), // last month's card bill: its charges arrive from the card company
      txn("B1", "ועד בית", -250, "2026-10-05"),
      txn("B1", "ארנונה", -600, "2026-10-12"),
      // Banks send Israeli midnight as a UTC instant: this is rent on 1 November, not 31 October.
      txn("B1", "שכר דירה", -5_000, "2026-10-31T22:00:00.000Z"),
    ],
    (r) => (r.description === "ישראכרט" ? "transfer" : r.chargedAmount > 0 ? "income" : "expense"),
  );

  await reconcileFlows(pg.owner, ws);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("golden month", () => {
  it("counts the salary as income and each shekel of spending once", async () => {
    const m = await facts.cashBetween(pg.owner, ws, "2026-10-01", "2026-10-31");
    expect(m.income).toBe(14_000);
    // 1,200 + 400 + 50 − 200 refund + 250 + 600. The card bill is not spending again, and the pending charge isn't final.
    expect(m.spend).toBe(2_300);
    expect(m.net).toBe(11_700);
  });

  it("puts a charge on the 1st in its Israeli month", async () => {
    expect((await facts.cashBetween(pg.owner, ws, "2026-11-01", "2026-11-30")).spend).toBe(5_000);
  });

  it("stores Israeli calendar days independent of the server timezone", async () => {
    const row = await pg.owner.get<{ day: string }>(
      "SELECT (('2026-09-30T21:00:00Z'::timestamptz AT TIME ZONE 'Asia/Jerusalem')::date)::text AS day",
    );
    expect(row?.day).toBe("2026-10-01");
  });
});
