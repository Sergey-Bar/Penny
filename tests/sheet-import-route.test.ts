import { afterAll, beforeAll, describe, expect, it } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";
import type { SqlValue } from "@penny/db";

let pg: TestDatabase;
let POST: typeof import("@/app/api/import/sheet/route").POST;
let DELETE: typeof import("@/app/api/import/sheet/route").DELETE;
let GET: typeof import("@/app/api/import/sheet/route").GET;

const post = (body: unknown) =>
  new Request("http://127.0.0.1/api/import/sheet", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const row = (over: Record<string, unknown> = {}) => ({
  date: "2024-02-01",
  description: "\u05e7\u05e4\u05d4",
  amount: 12.5,
  kind: "expense",
  account: "cash",
  category: "",
  tags: [],
  owner: null,
  businessSharePct: 0,
  memo: null,
  ...over,
});

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-sheet-"));
  pg = await createTestDatabase("penny_sheet");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Sheet', 'sheet') ON CONFLICT DO NOTHING",
  );
  await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind) VALUES
       (1, $1, '#000000', 'expense'), (1, $2, '#000000', 'income')`,
    ["\u05d0\u05d5\u05db\u05dc", "\u05de\u05e9\u05db\u05d5\u05e8\u05ea"],
  );
  (await import("@/server/db")).getDb();
  ({ POST, DELETE, GET } = await import("@/app/api/import/sheet/route"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

const first = async (sql: string, params: SqlValue[] = []) =>
  typeof sql === "string" ? (await pg.owner.query(sql, params)).rows[0] : undefined;

describe("/api/import/sheet", () => {
  it("writes a cash row as a manual transaction and a bank row as a file batch", async () => {
    const res = await POST(
      post({
        rows: [
          row({
            category: "\u05d0\u05d5\u05db\u05dc",
            tags: ["\u05e7\u05e4\u05d4"],
            memo: "\u05e2\u05dd \u05d3\u05e0\u05d4",
            businessSharePct: 50,
            owner: null,
          }),
          row({
            date: "2024-02-02",
            description: "\u05de\u05e9\u05db\u05d5\u05e8\u05ea",
            amount: 9000,
            kind: "income",
            account: "\u05d1\u05e0\u05e7 \u05d4\u05e4\u05d5\u05e2\u05dc\u05d9\u05dd 999",
            category: "\u05de\u05e9\u05db\u05d5\u05e8\u05ea",
          }),
        ],
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      added: 2,
      duplicates: 0,
      errors: 0,
      categorized: 2,
      needsReview: 0,
    });
    expect(body.importId).toBeTypeOf("number");

    const cash = await first(
      `SELECT provider, kind, charged_amount::text AS amount, category_id::text AS "categoryId",
              needs_review AS review, business_share_pct AS business, memo
         FROM transactions WHERE description = $1`,
      ["\u05e7\u05e4\u05d4"],
    );
    expect(cash!).toMatchObject({
      provider: "cash",
      kind: "expense",
      review: false,
      memo: "\u05e2\u05dd \u05d3\u05e0\u05d4",
    });
    expect(Number(cash!.amount)).toBe(-12.5);
    expect(Number(cash!.business)).toBe(50);
    expect(Number(cash!.categoryId)).toBeGreaterThan(0);
    const tags = (
      await pg.owner.query(
        "SELECT tag FROM transaction_tags WHERE transaction_id IN (SELECT id FROM transactions WHERE description = $1)",
        ["\u05e7\u05e4\u05d4"],
      )
    ).rows as { tag: string }[];
    expect(tags.map((t) => t.tag)).toEqual(["\u05e7\u05e4\u05d4"]);

    const bank = await first(
      `SELECT provider, kind, charged_amount::text AS amount FROM transactions WHERE account_number = $1`,
      ["\u05d1\u05e0\u05e7 \u05d4\u05e4\u05d5\u05e2\u05dc\u05d9\u05dd 999"],
    );
    // A row on a real account joins the statement pipeline so the next sync adopts it, not doubles it.
    expect(bank!).toMatchObject({ provider: "file", kind: "income" });
    expect(Number(bank!.amount)).toBe(9000);

    const again = await POST(post({ rows: [row({ category: "\u05d0\u05d5\u05db\u05dc" })] }));
    const duplicate = await again.json();
    expect(duplicate).toMatchObject({ added: 0, duplicates: 1 });

    const undo = await DELETE(
      new Request(`http://127.0.0.1/api/import/sheet?import=${body.importId}`, {
        method: "DELETE",
      }),
    );
    expect((await undo.json()).removed).toBe(2);
    const left = await first(
      "SELECT COUNT(*)::text AS n FROM transactions WHERE description = ANY($1::text[])",
      [["\u05e7\u05e4\u05d4", "\u05de\u05e9\u05db\u05d5\u05e8\u05ea"]],
    );
    expect(Number(left!.n)).toBe(0);
  });

  it("dryRun checks without writing", async () => {
    const before = Number((await first("SELECT COUNT(*)::text AS n FROM transactions"))?.n);
    const res = await POST(
      post({ rows: [row({ description: "\u05d9\u05d1\u05e9" })], dryRun: true }),
    );
    const body = await res.json();
    expect(body).toMatchObject({ dryRun: true, ready: 1, duplicates: 0 });
    expect(Number((await first("SELECT COUNT(*)::text AS n FROM transactions"))?.n)).toBe(before);
  });

  it("fails the row, not the save, for a category of the wrong type", async () => {
    const res = await POST(
      post({ rows: [row({ category: "\u05de\u05e9\u05db\u05d5\u05e8\u05ea" })] }),
    );
    const body = await res.json();
    expect(body).toMatchObject({ added: 0, errors: 1 });
    expect(body.rows[0]).toMatchObject({ status: "error", code: "categoryKind" });
  });

  it("rejects an unknown category and a broken amount per row", async () => {
    const res = await POST(
      post({
        rows: [
          row({ category: "\u05dc\u05d0 \u05e7\u05d9\u05d9\u05de\u05ea" }),
          row({ amount: 0 }),
        ],
      }),
    );
    const body = await res.json();
    expect(body.errors).toBe(2);
    expect(body.rows.map((r: { code: string }) => r.code)).toEqual([
      "unknownCategory",
      "amountRequired",
    ]);
  });

  it("serves the pickers from GET", async () => {
    const res = await GET(new Request("http://127.0.0.1/api/import/sheet"));
    const body = await res.json();
    expect(
      body.categories.some((c: { name: string }) => c.name === "\u05d0\u05d5\u05db\u05dc"),
    ).toBe(true);
    expect(Array.isArray(body.members)).toBe(true);
  });

  it("rejects an impossible calendar date in a pasted row", async () => {
    const res = await POST(
      post({
        dryRun: true,
        rows: [row({ date: "2024-02-30", description: "תאריך לא קיים" })],
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ dryRun: true, ready: 0, errors: 1 });
    expect(body.rows[0]).toMatchObject({ status: "error", code: "dateInvalid" });
  });

  it("caps a paste at 500 rows", async () => {
    const rows = Array.from({ length: 501 }, (_, i) =>
      row({ description: `\u05e9\u05d5\u05e8\u05d4 ${i}` }),
    );
    expect((await POST(post({ rows }))).status).toBe(400);
  });
});
