import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import type { ImportDraftRow, NormalizedRow } from "@/lib/import/types";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let pg: TestDatabase;
let accountsRoute: typeof import("@/app/api/import/accounts/route");
let parseRoute: typeof import("@/app/api/import/parse/route");
let previewRoute: typeof import("@/app/api/import/preview/route");
let saveRoute: typeof import("@/app/api/import/save/route");
let batchRoute: typeof import("@/app/api/import/batch/[id]/route");
let deleteBatch: typeof import("@/server/db/queries/imports").deleteImportBatch;
let normalizeImportRow: typeof import("@/lib/import/normalize").normalizeImportRow;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-import-routes-"));
  pg = await createTestDatabase("penny_import_v2_routes");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Routes', 'routes') ON CONFLICT DO NOTHING",
  );
  await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind) VALUES
       (1, 'Groceries', '#000000', 'expense'), (1, 'Salary', '#000000', 'income'),
       (1, $1, '#000000', 'expense'), (1, $2, '#000000', 'income')
     ON CONFLICT DO NOTHING`,
    ["\u05d0\u05d5\u05db\u05dc", "\u05de\u05e9\u05db\u05d5\u05e8\u05ea"],
  );
  (await import("@/server/db")).getDb();
  accountsRoute = await import("@/app/api/import/accounts/route");
  parseRoute = await import("@/app/api/import/parse/route");
  previewRoute = await import("@/app/api/import/preview/route");
  saveRoute = await import("@/app/api/import/save/route");
  batchRoute = await import("@/app/api/import/batch/[id]/route");
  deleteBatch = (await import("@/server/db/queries/imports")).deleteImportBatch;
  normalizeImportRow = (await import("@/lib/import/normalize")).normalizeImportRow;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

const json = (url: string, body: unknown) =>
  new Request(`http://127.0.0.1${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const CSV =
  "\u05ea\u05d0\u05e8\u05d9\u05da,\u05ea\u05d9\u05d0\u05d5\u05e8,\u05e1\u05db\u05d5\u05dd\n01/02/2024,\u05e9\u05d5\u05e4\u05e8\u05e1\u05dc,-84.90\n02/02/2024,\u05de\u05e9\u05db\u05d5\u05e8\u05ea,9000\n";

let accountNumber = 1234;
async function accountId(): Promise<number> {
  accountNumber += 1;
  const response = await accountsRoute.POST(
    json("/api/import/accounts", {
      action: "create",
      provider: "leumi",
      kind: "bank",
      number: String(accountNumber),
      label: `Leumi ${accountNumber}`,
    }),
  );
  const body = (await response.json()) as { account: { id: number } };
  return body.account.id;
}

function normalized(draft: ImportDraftRow, account: number): NormalizedRow {
  return normalizeImportRow(
    { ...draft, accountId: account },
    {
      dateOrder: "dmy",
      signConvention: "bankSigned",
      accountKind: "bank",
      accountId: account,
      accountCurrency: "ILS",
      today: "2026-11-26",
    },
  ).row!;
}

describe("import v2 routes", () => {
  it("rejects non-boolean import flag values", async () => {
    const flagRoute = await import("@/app/api/import/flag/route");
    for (const body of [{}, { enabled: "true" }, { enabled: 1 }, { enabled: null }]) {
      const response = await flagRoute.PUT(json("/api/import/flag", body));
      expect(response.status).toBe(400);
    }
  });

  it("treats null, array and non-JSON multipart options as defaults", async () => {
    for (const raw of ["null", "[]", "not json"]) {
      const form = new FormData();
      form.append(
        "file",
        new File([new TextEncoder().encode(CSV)], "leumi.csv", { type: "text/csv" }),
      );
      form.append("options", raw);
      const response = await parseRoute.POST(
        new Request("http://127.0.0.1/api/import/parse", { method: "POST", body: form }),
      );
      expect(response.status).toBe(200);
    }
  });

  it("parses an uploaded CSV into drafts", async () => {
    const form = new FormData();
    form.append(
      "file",
      new File([new TextEncoder().encode(CSV)], "leumi.csv", { type: "text/csv" }),
    );
    const account = await accountId();
    form.append("options", JSON.stringify({ limit: 10, accountId: account }));
    const response = await parseRoute.POST(
      new Request("http://127.0.0.1/api/import/parse", { method: "POST", body: form }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      parseId: string;
      account: { id: number };
      mapping: { date: number; description: number; amount: number };
      rows: { total: number; page: ImportDraftRow[] };
    };
    expect(body.parseId).toMatch(/^p_/);
    expect(body.mapping).toMatchObject({ date: 0, description: 1, amount: 2 });
    expect(body.account.id).toBe(account);
    expect(body.rows.total).toBe(2);
    expect(body.rows.page[0]).toMatchObject({
      date: "01/02/2024",
      description: "\u05e9\u05d5\u05e4\u05e8\u05e1\u05dc",
      accountId: null,
    });
  });

  it("rejects malformed save pendingId and balance before importing", async () => {
    const account = await accountId();
    const badAccount = await saveRoute.POST(json("/api/import/save", { accountId: -1, rows: [] }));
    expect(badAccount.status).toBe(400);
    expect(((await badAccount.json()) as { code: string }).code).toBe("accountMissing");
    const pending = await saveRoute.POST(
      json("/api/import/save", { accountId: account, rows: [], pendingId: true }),
    );
    expect(pending.status).toBe(400);
    expect(((await pending.json()) as { error: string }).error).toMatch(/pendingId/);
    const balance = await saveRoute.POST(
      json("/api/import/save", {
        accountId: account,
        rows: [],
        balance: { value: 1, asOf: "2026-02-30" },
      }),
    );
    expect(balance.status).toBe(400);
    expect(((await balance.json()) as { error: string }).error).toMatch(/balance/);
    const badChunk = await saveRoute.POST(
      json("/api/import/save", { accountId: account, rows: [], chunkIndex: 1.5 }),
    );
    expect(badChunk.status).toBe(400);
    expect(((await badChunk.json()) as { error: string }).error).toMatch(/chunkIndex/);
    const badSize = await saveRoute.POST(
      json("/api/import/save", { accountId: account, rows: [], fileSize: -1 }),
    );
    expect(badSize.status).toBe(400);
    expect(((await badSize.json()) as { error: string }).error).toMatch(/fileSize/);
  });

  it("previews, saves, reads and undoes a batch", async () => {
    const account = await accountId();
    const parseResponse = await parseRoute.POST(json("/api/import/parse", {}));
    expect(parseResponse.status).toBe(400);
    const badPending = await parseRoute.POST(json("/api/import/parse", { pendingId: true }));
    expect(badPending.status).toBe(400);
    expect(((await badPending.json()) as { error: string }).error).toMatch(/pendingId/);

    const form = new FormData();
    form.append(
      "file",
      new File([new TextEncoder().encode(CSV)], "leumi.csv", { type: "text/csv" }),
    );
    const parsed = (await (
      await parseRoute.POST(
        new Request("http://127.0.0.1/api/import/parse", { method: "POST", body: form }),
      )
    ).json()) as { rows: { page: ImportDraftRow[] } };
    const rows = parsed.rows.page.map((draft) => normalized(draft, account));

    const preview = await previewRoute.POST(
      json("/api/import/preview", { accountId: account, rows }),
    );
    expect(preview.status).toBe(200);
    const previewBody = (await preview.json()) as {
      summary: { ready: number; autoCategorized: number };
    };
    expect(previewBody.summary.ready).toBe(2);
    expect(previewBody.summary.autoCategorized).toBeGreaterThanOrEqual(1);
    const negativeAccount = await previewRoute.POST(
      json("/api/import/preview", { accountId: -1, rows }),
    );
    expect(negativeAccount.status).toBe(400);
    expect(((await negativeAccount.json()) as { code: string }).code).toBe("accountMissing");

    const savedResponse = await saveRoute.POST(
      json("/api/import/save", {
        accountId: account,
        origin: "upload",
        fileName: "leumi.csv",
        fileSha256: "abc123",
        clientToken: "route-token",
        rows,
      }),
    );
    expect(savedResponse.status).toBe(200);
    const saved = (await savedResponse.json()) as { batchId: number; added: number };
    expect(saved.added).toBe(2);

    const duplicate = await saveRoute.POST(
      json("/api/import/save", {
        accountId: account,
        origin: "upload",
        fileName: "leumi.csv",
        fileSha256: "abc123",
        rows,
      }),
    );
    expect(duplicate.status).toBe(409);
    expect((await duplicate.json()).code).toBe("alreadyImported");

    const resumeForm = new FormData();
    resumeForm.append(
      "file",
      new File([new TextEncoder().encode(CSV)], "resume.csv", { type: "text/csv" }),
    );
    const resumeParsed = (await (
      await parseRoute.POST(
        new Request("http://127.0.0.1/api/import/parse", { method: "POST", body: resumeForm }),
      )
    ).json()) as { rows: { page: ImportDraftRow[] } };
    const resumeRows = resumeParsed.rows.page.map((draft) => normalized(draft, account));
    const resumeBody = {
      accountId: account,
      origin: "upload",
      fileName: "resume.csv",
      fileSha256: "resume-sha",
      rows: resumeRows,
    };
    const firstSave = await saveRoute.POST(json("/api/import/save", resumeBody));
    expect(firstSave.status).toBe(200);
    const firstBatch = (await firstSave.json()) as { batchId: number };
    await pg.owner.query("UPDATE import_batches SET post_commit_status = 'failed' WHERE id = $1", [
      firstBatch.batchId,
    ]);
    const resume = await saveRoute.POST(json("/api/import/save", resumeBody));
    expect(resume.status).toBe(200);
    expect((await resume.json()).batchId).toBe(firstBatch.batchId);
    const status = (
      await pg.owner.query(
        "SELECT post_commit_status AS status FROM import_batches WHERE id = $1",
        [firstBatch.batchId],
      )
    ).rows[0] as { status: string };
    expect(status.status).toBe("completed");

    const context = { params: Promise.resolve({ id: String(saved.batchId) }) };
    const read = await batchRoute.GET(
      new Request(`http://127.0.0.1/api/import/batch/${saved.batchId}`),
      context,
    );
    expect(read.status).toBe(200);
    expect((await read.json()).batch.id).toBe(saved.batchId);

    const refused = await batchRoute.DELETE(
      new Request(`http://127.0.0.1/api/import/batch/${saved.batchId}`, { method: "DELETE" }),
      context,
    );
    expect(refused.status).toBe(400);

    const undone = await batchRoute.DELETE(
      new Request(`http://127.0.0.1/api/import/batch/${saved.batchId}?confirm=1`, {
        method: "DELETE",
      }),
      context,
    );
    expect((await undone.json()).removed).toBe(2);
    expect(deleteBatch).toBeTypeOf("function");
  });

  it("rejects a foreign workspace and a missing account", async () => {
    const missing = await previewRoute.POST(json("/api/import/preview", { rows: [] }));
    expect(missing.status).toBe(400);
    const { proxy } = await import("@/proxy");
    const { NextRequest } = await import("next/server");
    const response = await proxy(
      new NextRequest("http://127.0.0.1/api/import/preview", {
        method: "POST",
        headers: {
          host: "127.0.0.1",
          "Content-Type": "application/json",
          "x-workspace-id": "9999",
        },
        body: JSON.stringify({ accountId: 1, rows: [] }),
      }),
    );
    // An explicit unknown workspace is rejected instead of silently falling back to the real one.
    expect(response.status).toBe(403);
  });
});
