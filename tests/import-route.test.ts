import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let pg: TestDatabase;
let POST: typeof import("@/app/api/import/route").POST;
let GET: typeof import("@/app/api/import/route").GET;
let DELETE: typeof import("@/app/api/import/route").DELETE;

const req = (body: unknown) =>
  new Request("http://127.0.0.1/api/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-import-"));
  pg = await createTestDatabase("penny_import_route");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Import', 'import') ON CONFLICT DO NOTHING",
  );
  await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind) VALUES
       (1, $1, '#000000', 'expense'), (1, $2, '#000000', 'income')
     ON CONFLICT DO NOTHING`,
    ["\u05d0\u05d5\u05db\u05dc", "\u05de\u05e9\u05db\u05d5\u05e8\u05ea"],
  );
  (await import("@/server/db")).getDb();
  ({ POST, GET, DELETE } = await import("@/app/api/import/route"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("/api/import", () => {
  it("keeps a card refund as an expense, flags it for review and skips it on re-import", async () => {
    const rows = [
      { date: "2024-02-01", description: "\u05e7\u05e4\u05d4", amount: -12.5 },
      {
        date: "2024-02-02",
        description: "\u05d6\u05d9\u05db\u05d5\u05d9 \u05d1\u05d9\u05ea \u05e2\u05e1\u05e7",
        amount: 20,
      },
    ];
    const account = "\u05d9\u05e9\u05e8\u05d0\u05db\u05e8\u05d8 1234";
    const res = await POST(req({ account, rows, source: "card" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.added).toBe(2);
    expect(body.needsReview).toBe(2);

    const stored = (
      await pg.owner.query(
        `SELECT description, kind, needs_review AS review FROM transactions
          WHERE account_number = $1 ORDER BY date`,
        [account],
      )
    ).rows as { description: string; kind: string; review: boolean }[];
    // A refund on a card statement must stay a (negative) expense, never income.
    expect(stored).toEqual([
      { description: "\u05e7\u05e4\u05d4", kind: "expense", review: true },
      {
        description: "\u05d6\u05d9\u05db\u05d5\u05d9 \u05d1\u05d9\u05ea \u05e2\u05e1\u05e7",
        kind: "expense",
        review: true,
      },
    ]);

    const again = await POST(req({ account, rows, source: "card" }));
    const duplicate = await again.json();
    expect(duplicate.added).toBe(0);
    expect(duplicate.duplicates).toBe(2);

    const undo = await DELETE(
      new Request(`http://127.0.0.1/api/import?batch=${body.batchId}`, { method: "DELETE" }),
    );
    expect((await undo.json()).removed).toBe(2);
  });

  it.each([false, true])("undoes a history row with import v2 enabled: %s", async (v2) => {
    vi.stubEnv("PENNY_IMPORT_V2", "1");
    try {
      const account = `History undo ${v2}`;
      const fileName = `history-${v2}.csv`;
      const res = await POST(
        req({
          account,
          fileName,
          rows: [{ date: "2025-06-01", description: "Test charge", amount: -42 }],
        }),
      );
      const saved = await res.json();
      expect(saved).toMatchObject({ added: 1 });
      const history = await GET(new Request("http://127.0.0.1/api/import"));
      const entry = (await history.json()).imports.find(
        (row: { fileName: string }) => row.fileName === fileName,
      );
      expect(entry.undoRef).toBe(`sync-${entry.id}`);
      expect(entry.id).not.toBe(saved.batchId);
      vi.stubEnv("PENNY_IMPORT_V2", v2 ? "1" : "");
      const undo = await DELETE(
        new Request(`http://127.0.0.1/api/import?batch=${entry.undoRef}`, { method: "DELETE" }),
      );
      expect(await undo.json()).toMatchObject(v2 ? { removed: 1, keptAdopted: 0 } : { removed: 1 });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("treats a positive bank row as income", async () => {
    const account = "\u05d1\u05e0\u05e7 \u05d4\u05e4\u05d5\u05e2\u05dc\u05d9\u05dd 999";
    const res = await POST(
      req({
        account,
        rows: [
          {
            date: "2024-03-01",
            description: "\u05de\u05e9\u05db\u05d5\u05e8\u05ea",
            amount: 9000,
          },
        ],
        source: "bank",
      }),
    );
    expect((await res.json()).added).toBe(1);
    const row = (
      await pg.owner.query("SELECT kind FROM transactions WHERE account_number = $1", [account])
    ).rows[0] as { kind: string };
    expect(row.kind).toBe("income");
  });

  it("resumes the same v2 batch when the retry names it", async () => {
    vi.stubEnv("PENNY_IMPORT_V2", "1");
    try {
      const account = "Recovery 4242";
      const rows = [{ date: "2025-07-01", description: "Recovery row", amount: -31 }];
      const first = await POST(req({ account, rows, source: "bank" }));
      expect(first.status).toBe(200);
      const saved = (await first.json()) as { batchId: number; added: number };
      expect(saved.added).toBe(1);
      await pg.owner.query(
        "UPDATE import_batches SET post_commit_status = 'failed' WHERE id = $1",
        [saved.batchId],
      );

      const retry = await POST(req({ account, rows, source: "bank", batchId: saved.batchId }));
      expect(retry.status).toBe(200);
      const resumed = (await retry.json()) as { batchId: number; added: number };
      expect(resumed.batchId).toBe(saved.batchId);
      const count = await pg.owner.query(
        "SELECT COUNT(*)::text AS n FROM transactions WHERE import_batch_id = $1",
        [saved.batchId],
      );
      expect(Number(count.rows[0].n)).toBe(1);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
