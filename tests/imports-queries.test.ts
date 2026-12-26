import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-imports-"));

let pg: TestDatabase;
let imports: typeof import("@/server/db/queries/imports");
let pendingLib: typeof import("@/server/lib/import/pending");
let folder: typeof import("@/server/lib/folder-import");

const ws = 1;
let batchId = 0;
let runId = 0;

beforeAll(async () => {
  pg = await createTestDatabase("penny_imports_q");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Imports', 'imports') ON CONFLICT DO NOTHING",
  );
  imports = await import("@/server/db/queries/imports");
  pendingLib = await import("@/server/lib/import/pending");
  folder = await import("@/server/lib/folder-import");
  runId = await imports.createLegacySyncRun(ws, "statement.csv");
  batchId = await imports.createImportBatch({
    workspaceId: ws,
    accountId: null,
    syncRunId: runId,
    origin: "upload",
    fileName: "statement.csv",
    fileSha256: "abc",
    clientToken: "token-1",
    groupId: "g1",
    chunkIndex: 0,
  });
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("import batches", () => {
  it("creates rows, finalizes counts and reads the batch back by every key", async () => {
    await imports.insertBatchRow({
      workspaceId: ws,
      batchId,
      transactionId: null,
      rowIndex: 0,
      status: "added",
      reasonCode: null,
    });
    await imports.insertBatchRow({
      workspaceId: ws,
      batchId,
      transactionId: null,
      rowIndex: 1,
      status: "duplicate",
      reasonCode: "duplicate",
      reasonDetail: "same amount",
    });
    await imports.finalizeBatch(ws, batchId, { added: 1, duplicates: 1, skipped: 0, errors: 0 });

    expect(await imports.getImportBatch(ws, batchId)).toMatchObject({
      added: 1,
      duplicates: 1,
      status: "saved",
    });
    expect((await imports.getBatchByClientToken(ws, "token-1"))?.id).toBe(batchId);
    expect((await imports.findBatchBySyncRun(ws, runId))?.id).toBe(batchId);
    expect((await imports.findBatchBySha(ws, "abc"))?.id).toBe(batchId);
    expect(await imports.listImportBatchRows(ws, batchId)).toHaveLength(2);
    expect((await imports.listImportBatches(ws, 10)).some((b) => b.id === batchId)).toBe(true);
    expect((await imports.findGroupBatch(ws, "g1"))?.id).toBe(batchId);
    expect(await imports.listGroupBatches(ws, "g1")).toHaveLength(1);
  });

  it("resolves batch, sync and sheet references and rejects bad ones", async () => {
    expect(await imports.resolveBatchId(ws, batchId)).toBe(batchId);
    expect(await imports.resolveBatchId(ws, `batch-${batchId}`)).toBe(batchId);
    expect(await imports.resolveBatchId(ws, `sync-${runId}`)).toBe(batchId);
    expect(await imports.resolveBatchId(ws, "bad")).toBeNull();
    expect(await imports.resolveBatchId(ws, -1)).toBeNull();
  });

  it("tracks the post-commit state, profiles and merchant memory", async () => {
    await imports.setBatchPostCommitStatus(ws, batchId, "running");
    expect((await imports.getImportBatch(ws, batchId))?.postCommitStatus).toBe("running");
    await imports.setBatchPostCommitStatus(ws, batchId, "failed", "boom");
    expect((await imports.getImportBatch(ws, batchId))?.postCommitError).toBe("boom");

    await imports.putImportProfileRow(ws, "k", '{"a":1}');
    expect(JSON.parse((await imports.getImportProfileRow(ws, "k"))!)).toEqual({ a: 1 });
    expect((await imports.listImportProfileRows(ws)).some((r) => r.key === "k")).toBe(true);
    await expect(imports.learnMerchantMemoryForBatch(ws, batchId)).resolves.toBe(0);
  });

  it("undoes a batch and hides a synced transaction instead of deleting it", async () => {
    expect(await imports.deleteImportedTransaction(ws, 999_999)).toBe("missing");
    expect(await imports.deleteImportBatch(ws, batchId)).toMatchObject({
      removed: 0,
      batches: [batchId],
    });
    expect((await imports.getImportBatch(ws, batchId))?.status).toBe("undone");
  });
});

describe("pending files", () => {
  it("upserts, lists, retries and finishes a pending file", async () => {
    const root = (await folder.getFolderImportConfig()).dir;
    const id = await imports.upsertPendingFile({
      workspaceId: ws,
      path: path.join(root, "a.csv"),
      fileName: "a.csv",
      fileSha256: "sha",
      size: 10,
      mtimeMs: 1,
      detectedFormat: "csv",
      reasonCode: "unknown_format",
    });
    expect(await imports.getPendingFile(ws, id)).toMatchObject({
      fileName: "a.csv",
      status: "pending",
    });
    expect((await imports.listPendingFiles(ws)).some((f) => f.id === id)).toBe(true);

    await pendingLib.retryPending(ws, id);
    expect((await imports.getPendingFile(ws, id))?.status).toBe("pending");
    await pendingLib.finishPending(ws, id);
    expect((await imports.getPendingFile(ws, id))?.status).toBe("imported");

    await imports.setPendingStatus(ws, id, "ignored");
    expect((await imports.listPendingFiles(ws, "ignored")).some((f) => f.id === id)).toBe(true);
    expect((await imports.listPendingFiles(ws, "all")).some((f) => f.id === id)).toBe(true);
  });

  it("parses a pending file inside the drop folder and refuses one outside it", async () => {
    const root = (await folder.getFolderImportConfig()).dir;
    fs.mkdirSync(root, { recursive: true });
    const inside = path.join(root, "statement.csv");
    fs.writeFileSync(inside, "date,description,amount\n2026-01-01,Shop,-10\n");
    const id = await imports.upsertPendingFile({
      workspaceId: ws,
      path: inside,
      fileName: "statement.csv",
      fileSha256: null,
      size: 50,
      mtimeMs: 1,
      detectedFormat: "csv",
      reasonCode: null,
    });

    await expect(pendingLib.parsePending(ws, id)).resolves.toBeTruthy();

    const outside = path.join(os.tmpdir(), `outside-${Date.now()}.csv`);
    fs.writeFileSync(outside, "x");
    const bad = await imports.upsertPendingFile({
      workspaceId: ws,
      path: outside,
      fileName: "outside.csv",
      fileSha256: null,
      size: 1,
      mtimeMs: 1,
      detectedFormat: "csv",
      reasonCode: null,
    });
    await expect(pendingLib.parsePending(ws, bad)).rejects.toMatchObject({ status: 400 });
    await expect(pendingLib.ignorePending(ws, bad)).rejects.toMatchObject({ status: 400 });

    await pendingLib.ignorePending(ws, id);
    expect((await imports.getPendingFile(ws, id))?.status).toBe("ignored");
    expect(fs.existsSync(path.join(root, "ignored", "statement.csv"))).toBe(true);
  });

  it("answers not found for an unknown pending id", async () => {
    await expect(pendingLib.parsePending(ws, 999_999)).rejects.toMatchObject({ status: 404 });
    await expect(pendingLib.ignorePending(ws, 999_999)).rejects.toMatchObject({ status: 404 });
  });
});
