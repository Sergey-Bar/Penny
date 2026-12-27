import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DocumentExtraction } from "@/lib/documents";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let repo: typeof import("@/server/documents/repository");
let bot: typeof import("@/server/bot/inbox");
let db: typeof import("@penny/db");
let testDb: TestDatabase;

const base = (kind: DocumentExtraction["kind"]): DocumentExtraction => ({
  kind,
  confidence: 0.9,
  evidence: [{ label: "file", quote: "x" }],
  fields: {},
  warnings: [],
  needsConsent: false,
  usedAI: false,
  manual: false,
});

const create = (kind: DocumentExtraction["kind"], extraction: DocumentExtraction) => {
  const created = repo.createInbox(1, {
    originalName: `${kind}.csv`,
    mime: "text/csv",
    buffer: Buffer.from(`date,description,amount\n2026-11-01,Shop,-10\n${Math.random()}`),
    kind,
  });
  repo.saveExtraction(1, created.document.id, {
    status: "needs_review",
    kind,
    confidence: 0.9,
    extraction,
  });
  return created.document.id;
};

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-bot-inbox-"));
  const sqlite = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(sqlite.getDb());
  testDb = await createTestDatabase("penny_bot_inbox_actions");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  db = await import("@penny/db");
  repo = await import("@/server/documents/repository");
  bot = await import("@/server/bot/inbox");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

const mirrorInPg = async (id: number, extraction: DocumentExtraction) => {
  const detail = repo.getInboxDetail(1, id);
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO document_inbox
       (id, workspace_id, file_name, original_name, mime, size, sha256, kind, status, confidence,
        extraction_json)
     VALUES ($1, 1, $2, $3, $4, $5, $6, $7, 'needs_review', $8, $9::jsonb)
     RETURNING id::text AS id`,
    [
      id,
      detail!.fileName,
      detail!.originalName,
      detail!.mime,
      detail!.size,
      `mirror-${id}`,
      extraction.kind,
      extraction.confidence,
      JSON.stringify(extraction),
    ],
  );
  return Number(row?.id);
};

describe("Telegram inbox callbacks", () => {
  it("edits, rejects, re-extracts and approves", async () => {
    const statement = create("statement", {
      ...base("statement"),
      transactions: [
        { date: "2026-11-01", description: "Shop", amount: 10, kind: "expense", confidence: 0.9 },
      ],
    });
    expect((await bot.inboxCallback(1, `d1:e:${statement}`))?.text).toContain("statement.csv");
    expect((await bot.inboxCallback(1, `d1:x:${statement}`))?.text).toContain("statement.csv");
    expect((await bot.inboxCallback(1, `d1:r:${statement}`))?.text).toContain("נדחה");
    expect(repo.getInboxDetail(1, statement)?.status).toBe("rejected");

    const receiptExtraction: DocumentExtraction = {
      ...base("receipt"),
      receipt: { merchant: "Cafe", date: "2026-11-02", amount: 22, transactionId: null },
    };
    const receipt = create("receipt", receiptExtraction);
    await mirrorInPg(receipt, receiptExtraction);
    const approved = await bot.inboxCallback(1, `d1:a:${receipt}`);
    expect(approved?.text).toContain("אושר");
    expect((await db.getInboxDocumentDetail(testDb.owner, "1", receipt))?.status).toBe("approved");
  });

  it("answers expired and unknown buttons calmly", async () => {
    expect(await bot.inboxCallback(1, "other:1")).toBeNull();
    expect((await bot.inboxCallback(1, "d1:a:0"))?.text).toContain("פג תוקף");
  });
});
