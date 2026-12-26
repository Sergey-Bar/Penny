import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let pg: TestDatabase;
beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-receipts-"));
  pg = await createTestDatabase("penny_receipts");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Receipts', 'receipts') ON CONFLICT DO NOTHING",
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

const ctx = (id: string | number) => ({ params: Promise.resolve({ id: String(id) }) });
const upload = (type: string, body = "%PDF-1.4 test") => {
  const form = new FormData();
  form.append("file", new File([body], "חשבונית מרץ.pdf", { type }));
  return new Request("http://127.0.0.1/api/x", { method: "POST", body: form });
};

describe("transaction receipts", () => {
  it("stores, lists, streams and deletes a receipt, and refuses bad input", async () => {
    const { getDb } = await import("@/server/db");
    const { getWorkspaceIdFromRequest } = await import("@/server/lib/workspace-context");
    const db = getDb();
    const ws = getWorkspaceIdFromRequest(new Request("http://127.0.0.1/"));
    const sync = Number(
      db
        .prepare(
          "INSERT INTO sync_runs (workspace_id,provider,status,scrape_from_date,started_at) VALUES (?,'hapoalim','completed','2026-01-01','2026-11-01')",
        )
        .run(ws).lastInsertRowid,
    );
    const txn = Number(
      db
        .prepare(
          "INSERT INTO transactions (workspace_id,account_number,date,processed_date,original_amount,original_currency,charged_amount,description,type,status,provider,sync_run_id,dedup_hash,kind) VALUES (?,'123','2026-11-01','2026-11-01',-100,'ILS',-100,'Shop','normal','completed','hapoalim',?,'r1','expense')",
        )
        .run(ws, sync).lastInsertRowid,
    );

    const list = await import("@/app/api/transactions/[id]/receipts/route");
    const one = await import("@/app/api/receipts/[id]/route");
    expect((await list.POST(upload("text/html"), ctx(txn))).status).toBe(415);
    expect((await list.POST(upload("application/pdf"), ctx(999999))).status).toBe(404);
    expect((await list.POST(upload("application/pdf"), ctx("abc"))).status).toBe(400);

    const created = await (await list.POST(upload("application/pdf"), ctx(txn))).json();
    expect(created.originalName).toBe("חשבונית מרץ.pdf");
    const { receipts } = await (await list.GET(new Request("http://127.0.0.1/"), ctx(txn))).json();
    expect(receipts).toHaveLength(1);

    const file = await one.GET(new Request("http://127.0.0.1/"), ctx(created.id));
    expect(file.headers.get("content-type")).toBe("application/pdf");
    expect(await file.text()).toBe("%PDF-1.4 test");

    // A restored backup may carry any mime; HTML must download, never render inline.
    const evilId = Number(
      db
        .prepare(
          "INSERT INTO transaction_receipts (workspace_id, transaction_id, file_name, original_name, mime, size) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run(ws, txn, "evil.html", "evil.html", "text/html", 27).lastInsertRowid,
    );
    const { dataDir } = await import("@/server/lib/data-dir");
    const folder = path.join(dataDir(), "receipts", String(ws), String(txn));
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "evil.html"), "<script>alert(1)</script>");
    const evil = await one.GET(new Request("http://127.0.0.1/"), ctx(evilId));
    expect(evil.headers.get("content-type")).toBe("application/octet-stream");
    expect(evil.headers.get("content-disposition")).toMatch(/^attachment;/);

    expect(
      (await one.DELETE(new Request("http://127.0.0.1/", { method: "DELETE" }), ctx(created.id)))
        .status,
    ).toBe(200);
    expect((await one.GET(new Request("http://127.0.0.1/"), ctx(created.id))).status).toBe(404);
  });
});
describe("receipt cleanup on batch undo", () => {
  it("removes receipt records in the undo transaction and deletes files after commit", async () => {
    const { createImportBatch, createLegacySyncRun, deleteImportBatch } =
      await import("@/server/db/queries/imports");
    const { createReceipt, receiptPathFor } = await import("@penny/db");
    const ws = 1;
    const sync = await createLegacySyncRun(ws, "undo.csv");
    const batchId = await createImportBatch({
      workspaceId: ws,
      accountId: null,
      syncRunId: sync,
      origin: "upload",
      fileName: "undo.csv",
    });
    const txn = Number(
      (
        await pg.owner.query(
          `INSERT INTO transactions (workspace_id,account_number,date,processed_date,original_amount,original_currency,charged_amount,description,type,status,provider,sync_run_id,dedup_hash,kind,origin,import_batch_id)
           VALUES ($1,'123','2026-11-01','2026-11-01',-100,'ILS',-100,'Shop','normal','completed','file',$2,'undo-r1','expense','file',$3)
           RETURNING id::text AS id`,
          [ws, sync, batchId],
        )
      ).rows[0].id,
    );
    const receipt = await createReceipt(pg.owner, String(ws), txn, {
      name: "receipt.pdf",
      mime: "application/pdf",
      size: 8,
    });
    const file = receiptPathFor(ws, receipt!)!;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "%PDF-1.4");
    expect(fs.existsSync(file)).toBe(true);

    const undone = await deleteImportBatch(ws, batchId);
    expect(undone.removed).toBe(1);
    const receipts = await pg.owner.query(
      "SELECT COUNT(*)::text AS n FROM transaction_receipts WHERE transaction_id = $1",
      [txn],
    );
    expect(Number(receipts.rows[0].n)).toBe(0);
    expect(fs.existsSync(file)).toBe(false);
    const queued = await pg.owner.query("SELECT COUNT(*)::text AS n FROM pending_file_cleanup");
    expect(Number(queued.rows[0].n)).toBe(0);
  });
});

describe("receipt cleanup on legacy and sheet undo", () => {
  it("removes receipt files when a legacy file import or a sheet save is undone", async () => {
    const { createLegacySyncRun, deleteFileImport, deleteSheetImport } =
      await import("@/server/db/queries/imports");
    const { createReceipt, receiptPathFor, createSheetManualTransaction, recordSheetImport } =
      await import("@penny/db");
    const ws = 1;

    const run = await createLegacySyncRun(ws, "legacy.csv");
    const legacy = Number(
      (
        await pg.owner.query(
          `INSERT INTO transactions (workspace_id,account_number,date,processed_date,original_amount,original_currency,charged_amount,description,type,status,provider,sync_run_id,dedup_hash,kind,origin)
           VALUES ($1,'legacy','2026-11-01','2026-11-01',-10,'ILS',-10,'Legacy','normal','completed','file',$2,'legacy-r1','expense','file')
           RETURNING id::text AS id`,
          [ws, run],
        )
      ).rows[0].id,
    );
    const legacyReceipt = await createReceipt(pg.owner, String(ws), legacy, {
      name: "legacy.pdf",
      mime: "application/pdf",
      size: 13,
    });
    const legacyFile = receiptPathFor(ws, legacyReceipt!)!;
    fs.mkdirSync(path.dirname(legacyFile), { recursive: true });
    fs.writeFileSync(legacyFile, "%PDF-1.4 legacy");
    expect(await deleteFileImport(ws, run)).toBe(1);
    const legacyReceipts = await pg.owner.query(
      "SELECT COUNT(*)::text AS n FROM transaction_receipts WHERE transaction_id = $1",
      [legacy],
    );
    expect(Number(legacyReceipts.rows[0].n)).toBe(0);
    expect(fs.existsSync(legacyFile)).toBe(false);

    const manual = await createSheetManualTransaction(pg.owner, String(ws), {
      kind: "expense",
      amount: 10,
      date: "2026-11-02",
      description: "Sheet row",
      account: "cash",
      categoryId: null,
      tags: [],
      owner: null,
      businessSharePct: 0,
      memo: null,
    });
    const sheetReceipt = await createReceipt(pg.owner, String(ws), manual, {
      name: "sheet.pdf",
      mime: "application/pdf",
      size: 13,
    });
    const sheetFile = receiptPathFor(ws, sheetReceipt!)!;
    fs.mkdirSync(path.dirname(sheetFile), { recursive: true });
    fs.writeFileSync(sheetFile, "%PDF-1.4 sheet");
    const importId = await recordSheetImport(pg.owner, String(ws), [manual], 0);
    expect(await deleteSheetImport(ws, importId)).toBe(1);
    const sheetReceipts = await pg.owner.query(
      "SELECT COUNT(*)::text AS n FROM transaction_receipts WHERE transaction_id = $1",
      [manual],
    );
    expect(Number(sheetReceipts.rows[0].n)).toBe(0);
    expect(fs.existsSync(sheetFile)).toBe(false);
  });
});

describe("receipt cleanup on manual trash and purge", () => {
  it("removes receipt records and files when a manual row is trashed or purged", async () => {
    const { createManualTransaction, deleteManualTransaction } =
      await import("@/server/db/queries/manual-transactions");
    const {
      createReceipt,
      receiptPathFor,
      softDeleteTransaction,
      purgeDeletedTransactions,
      processPendingFileCleanup,
    } = await import("@penny/db");
    const ws = 1;
    const writeReceipt = async (transactionId: number, name: string, body: string) => {
      const receipt = await createReceipt(pg.owner, String(ws), transactionId, {
        name,
        mime: "application/pdf",
        size: Buffer.byteLength(body),
      });
      const file = receiptPathFor(ws, receipt!)!;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, body);
      return file;
    };
    const make = () =>
      createManualTransaction(
        ws,
        { kind: "expense", amount: 10, date: "2026-11-01", description: "Manual receipt" },
        [],
        pg.owner,
      );

    const trashed = await make();
    const trashedFile = await writeReceipt(trashed, "trash.pdf", "%PDF-1.4 trash");
    await deleteManualTransaction(ws, trashed, pg.owner);
    expect(
      await pg.owner.get<{ n: string }>(
        "SELECT COUNT(*)::text AS n FROM transaction_receipts WHERE transaction_id = $1",
        [trashed],
      ),
    ).toEqual({ n: "0" });
    expect(fs.existsSync(trashedFile)).toBe(false);

    const purged = await make();
    const purgedFile = await writeReceipt(purged, "purge.pdf", "%PDF-1.4 purge");
    await softDeleteTransaction(pg.owner, String(ws), purged);
    await pg.owner.query(
      "UPDATE transactions SET deleted_at = now() - interval '40 days' WHERE workspace_id = $1 AND id = $2",
      [ws, purged],
    );
    expect(await purgeDeletedTransactions(pg.owner, String(ws), 30)).toBe(1);
    await processPendingFileCleanup(pg.owner, String(ws));
    expect(
      await pg.owner.get<{ n: string }>(
        "SELECT COUNT(*)::text AS n FROM transaction_receipts WHERE transaction_id = $1",
        [purged],
      ),
    ).toEqual({ n: "0" });
    expect(fs.existsSync(purgedFile)).toBe(false);
  });
});

describe("receipt cleanup fairness", () => {
  it("does not let permanently failing paths starve later cleanup entries", async () => {
    const { getDb } = await import("@/server/db");
    const { processFileCleanup } = await import("@/server/db/queries/receipts");
    const { dataDir } = await import("@/server/lib/data-dir");
    const db = getDb();
    db.prepare("DELETE FROM pending_file_cleanup").run();
    const root = path.join(dataDir(), "receipts");
    fs.mkdirSync(root, { recursive: true });
    for (let i = 0; i < 200; i++) {
      const blocked = path.join(root, `blocked-${i}`);
      fs.mkdirSync(blocked, { recursive: true });
      fs.writeFileSync(path.join(blocked, "child.txt"), "x");
      db.prepare("INSERT INTO pending_file_cleanup (path) VALUES (?)").run(blocked);
    }
    const removable = path.join(root, "removable.txt");
    fs.writeFileSync(removable, "x");
    db.prepare("INSERT INTO pending_file_cleanup (path) VALUES (?)").run(removable);

    expect(processFileCleanup(200)).toBe(0);
    expect(fs.existsSync(removable)).toBe(true);
    // The failed paths now have an attempt; the untouched entry is tried first next sweep.
    expect(processFileCleanup(200)).toBe(1);
    expect(fs.existsSync(removable)).toBe(false);
  });
});

describe("receipt cleanup path guard", () => {
  it("does not unlink files outside the receipts directory", async () => {
    const { getDb } = await import("@/server/db");
    const { processFileCleanup } = await import("@/server/db/queries/receipts");
    const victim = path.join(os.tmpdir(), `penny-cleanup-victim-${Date.now()}.txt`);
    fs.writeFileSync(victim, "keep me");
    getDb().prepare("INSERT INTO pending_file_cleanup (path) VALUES (?)").run(victim);
    processFileCleanup();
    expect(fs.existsSync(victim)).toBe(true);
    expect(
      getDb().prepare("SELECT COUNT(*) AS n FROM pending_file_cleanup WHERE path = ?").get(victim),
    ).toEqual({ n: 0 });
    fs.rmSync(victim, { force: true });
  });
});
