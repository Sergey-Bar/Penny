import { afterAll, beforeAll, describe, expect, it } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

// Every overlap case between two statement files for the same account.
let pg: TestDatabase;
let POST: typeof import("@/app/api/import/route").POST;
let DELETE: typeof import("@/app/api/import/route").DELETE;

const req = (body: unknown) =>
  new Request("http://127.0.0.1/api/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const row = (date: string, description: string, amount: number) => ({ date, description, amount });
const importRows = async (account: string, rows: unknown[], extra: Record<string, unknown> = {}) =>
  (await (await POST(req({ account, rows, ...extra }))).json()) as {
    added: number;
    duplicates: number;
    ready: number;
    batchId: number | null;
  };
const count = async (account: string) => {
  const result = await pg.owner.query(
    "SELECT COUNT(*)::text AS n FROM transactions WHERE account_number = $1",
    [account],
  );
  return Number(result.rows[0].n);
};

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-import-combo-"));
  pg = await createTestDatabase("penny_import_combo");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Combos', 'combos') ON CONFLICT DO NOTHING",
  );
  (await import("@/server/db")).getDb();
  ({ POST, DELETE } = await import("@/app/api/import/route"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

const LAUMI = "\u05dc\u05d0\u05d5\u05de\u05d9 111";
const HAPOALIM = "\u05d4\u05e4\u05d5\u05e2\u05dc\u05d9\u05dd 222";
const MEZUMAN = "\u05de\u05d6\u05d5\u05de\u05df 333";
const DISCOUNT = "\u05d3\u05d9\u05e1\u05e7\u05d5\u05e0\u05d8 444";
const SUPER = "\u05e1\u05d5\u05e4\u05e8";

describe("statement import: addition, duplication and overlap", () => {
  it("adds a first file, then skips the whole file when it is imported again", async () => {
    const rows = [row("2025-01-02", SUPER, -100), row("2025-01-03", "\u05d3\u05dc\u05e7", -200)];
    expect(await importRows(LAUMI, rows)).toMatchObject({ added: 2, duplicates: 0 });
    expect(await importRows(LAUMI, rows)).toMatchObject({
      added: 0,
      duplicates: 2,
      ready: 0,
    });
    expect(await count(LAUMI)).toBe(2);
  });

  it("adds only the new rows of a file that overlaps the previous one", async () => {
    const first = [
      row("2025-02-01", "\u05e9\u05db\u05e8 \u05d3\u05d9\u05e8\u05d4", -4000),
      row("2025-02-02", "\u05d7\u05e9\u05de\u05dc", -300),
    ];
    await importRows(HAPOALIM, first);
    const second = [
      row("2025-02-02", "\u05d7\u05e9\u05de\u05dc", -300), // already there
      row("2025-02-10", "\u05d0\u05d9\u05e0\u05d8\u05e8\u05e0\u05d8", -90),
      row("2025-02-11", "\u05de\u05d9\u05dd", -140),
    ];
    const res = await importRows(HAPOALIM, second);
    expect(res).toMatchObject({ added: 2, duplicates: 1 });
    expect(await count(HAPOALIM)).toBe(4);
  });

  it("keeps two genuinely identical charges and only dedupes the matching copies", async () => {
    const twice = [
      row("2025-03-01", "\u05e7\u05e4\u05d4", -12),
      row("2025-03-01", "\u05e7\u05e4\u05d4", -12),
    ];
    expect(await importRows(MEZUMAN, twice)).toMatchObject({ added: 2 });
    // Re-importing the same pair: both are matches, one copy per stored row, so nothing is added.
    expect(await importRows(MEZUMAN, twice)).toMatchObject({ added: 0, duplicates: 2 });
    // A third identical charge after the fact is a new charge, not a duplicate of a used pair.
    expect(await importRows(MEZUMAN, [row("2025-03-01", "\u05e7\u05e4\u05d4", -12)])).toMatchObject(
      {
        added: 0,
        duplicates: 1,
      },
    );
    expect(await count(MEZUMAN)).toBe(2);
  });

  it("keeps a posting one day later for review instead of dropping it", async () => {
    await importRows(DISCOUNT, [row("2025-04-10", "\u05d1\u05d9\u05d8\u05d5\u05d7", -250)]);
    const shifted = await importRows(DISCOUNT, [
      row("2025-04-11", "\u05d1\u05d9\u05d8\u05d5\u05d7", -250),
    ]);
    expect(shifted).toMatchObject({ added: 1, duplicates: 0 });
    const flagged = (
      await pg.owner.query(
        'SELECT needs_review AS "needsReview" FROM transactions WHERE account_number = $1 AND date = $2',
        [DISCOUNT, "2025-04-11"],
      )
    ).rows[0] as { needsReview: boolean };
    expect(flagged.needsReview).toBe(true);
  });

  it("keeps a foreign-currency statement in its own currency instead of calling it ILS", async () => {
    await pg.owner.query(
      `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
       VALUES (1, 'file', 'bank', 'USD Account', 'USD Account', 'USD')`,
    );
    const result = await importRows("USD Account", [row("2025-08-01", "Shop USD", -20)], {
      currency: "USD",
    });
    expect(result).toMatchObject({ added: 1 });
    const stored = (
      await pg.owner.query(
        `SELECT charged_currency AS "chargedCurrency", original_currency AS "originalCurrency",
                needs_review AS "needsReview"
           FROM transactions WHERE account_number = 'USD Account' AND date = '2025-08-01'`,
      )
    ).rows[0];
    expect(stored).toEqual({
      chargedCurrency: "USD",
      originalCurrency: "USD",
      needsReview: true,
    });
  });

  it("does not dedupe by description alone: a different amount is a different charge", async () => {
    await importRows("mercantile 555", [row("2025-05-05", SUPER, -50)]);
    expect(await importRows("mercantile 555", [row("2025-05-05", SUPER, -50)])).toMatchObject({
      added: 0,
      duplicates: 1,
    });
    expect(await importRows("mercantile 555", [row("2025-05-05", SUPER, -51)])).toMatchObject({
      added: 1,
      duplicates: 0,
    });
  });

  it("never crosses accounts: the same statement in two accounts is kept twice", async () => {
    const rows = [row("2025-06-01", "\u05de\u05e0\u05d5\u05d9", -30)];
    expect(await importRows("\u05db\u05e8\u05d8\u05d9\u05e1 \u05d0", rows)).toMatchObject({
      added: 1,
    });
    expect(await importRows("\u05db\u05e8\u05d8\u05d9\u05e1 \u05d1", rows)).toMatchObject({
      added: 1,
    });
    expect(await count("\u05db\u05e8\u05d8\u05d9\u05e1 \u05d0")).toBe(1);
    expect(await count("\u05db\u05e8\u05d8\u05d9\u05e1 \u05d1")).toBe(1);
  });

  it("restores rows after an undo, then dedupes them again on re-import", async () => {
    const rows = [row("2025-07-01", "\u05ea\u05d9\u05e7\u05d5\u05df", -70)];
    const first = await importRows("\u05d1\u05e0\u05e7 666", rows);
    expect(first.added).toBe(1);
    await DELETE(
      new Request(`http://127.0.0.1/api/import?batch=${first.batchId}`, { method: "DELETE" }),
    );
    expect(await count("\u05d1\u05e0\u05e7 666")).toBe(0);
    expect(await importRows("\u05d1\u05e0\u05e7 666", rows)).toMatchObject({ added: 1 });
  });

  it("removes only its own batch when a later file overlapped it", async () => {
    const a = await importRows("\u05d1\u05e0\u05e7 777", [row("2025-08-01", "A", -10)]);
    const b = await importRows("\u05d1\u05e0\u05e7 777", [
      row("2025-08-01", "A", -10),
      row("2025-08-02", "B", -20),
    ]);
    expect(b).toMatchObject({ added: 1, duplicates: 1 });
    await DELETE(
      new Request(`http://127.0.0.1/api/import?batch=${b.batchId}`, { method: "DELETE" }),
    );
    const left = (
      await pg.owner.query(
        "SELECT description FROM transactions WHERE account_number = $1 ORDER BY description",
        ["\u05d1\u05e0\u05e7 777"],
      )
    ).rows as { description: string }[];
    expect(left.map((r) => r.description)).toEqual(["A"]);
    expect(a.added).toBe(1);
  });

  it("counts without writing on a dry run, and trims the account name", async () => {
    const rows = [row("2025-09-01", "\u05d1\u05d3\u05d9\u05e7\u05d4", -5)];
    expect(await importRows("  \u05d1\u05e0\u05e7 888  ", rows, { dryRun: true })).toMatchObject({
      ready: 1,
      added: 0,
      batchId: null,
    });
    expect(await count("\u05d1\u05e0\u05e7 888")).toBe(0);
    expect(await importRows("\u05d1\u05e0\u05e7 888", rows)).toMatchObject({ added: 1 });
    expect(await importRows("  \u05d1\u05e0\u05e7 888  ", rows)).toMatchObject({
      added: 0,
      duplicates: 1,
    });
  });

  it("rejects rows that cannot be a transaction", async () => {
    const bad = [
      [{ date: "2025-13-01", description: "x", amount: -5 }],
      [{ date: "2025-10-01", description: "x", amount: 0 }],
      [{ date: "2025-10-01", description: "  ", amount: -5 }],
      [{ date: "2024-10-01", description: "x", amount: 1e9 }],
    ];
    for (const rows of bad) {
      const res = await POST(req({ account: "\u05d1\u05e0\u05e7 999", rows }));
      expect(res.status).toBe(400);
    }
    expect((await POST(req({ account: "", rows: [row("2025-10-01", "x", -1)] }))).status).toBe(400);
    expect((await POST(req({ account: "\u05d1\u05e0\u05e7 999", rows: [] }))).status).toBe(400);
  });
});
