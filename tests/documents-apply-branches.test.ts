import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DocumentExtraction } from "@/lib/documents";
import { closeV3Databases } from "@/server/v3/db";
import { inboxFilePath } from "@/server/documents/repository";
import { getStoragePort } from "@/server/storage";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-apply-branches-"));

let testDb: TestDatabase;
let db: typeof import("@penny/db");
let apply: typeof import("@/server/documents/apply");
let accountId = 0;

const base = (overrides: Record<string, unknown> = {}): DocumentExtraction =>
  ({
    kind: "statement",
    confidence: 0.9,
    evidence: [],
    fields: {},
    warnings: [],
    needsConsent: false,
    usedAI: false,
    manual: false,
    ...overrides,
  }) as unknown as DocumentExtraction;

const inbox = async (
  workspaceId: number,
  kind: DocumentExtraction["kind"],
  extraction: DocumentExtraction,
  options: { mime?: string; buffer?: Buffer } = {},
) => {
  const fileName = `${kind}-${randomUUID()}.pdf`;
  const buffer = options.buffer ?? Buffer.from(`body-${kind}-${randomUUID()}`);
  await getStoragePort().put(workspaceId, inboxFilePath(workspaceId, fileName), buffer, {
    contentType: options.mime ?? "text/csv",
  });
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO document_inbox
       (workspace_id, file_name, original_name, mime, size, sha256, kind, status, confidence, extraction_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'needs_review', $8, $9::jsonb)
     RETURNING id::text AS id`,
    [
      workspaceId,
      fileName,
      fileName,
      options.mime ?? "text/csv",
      buffer.length,
      randomUUID(),
      kind,
      extraction.confidence,
      JSON.stringify(extraction),
    ],
  );
  return Number(row?.id);
};

const expense = (amount = 10) => ({
  date: "2026-11-01",
  description: "Shop",
  amount,
  kind: "expense",
  confidence: 0.9,
});

beforeAll(async () => {
  testDb = await createTestDatabase("penny_apply_branches");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  db = await import("@penny/db");
  apply = await import("@/server/documents/apply");
  accountId = (
    await db.createImportAccount(testDb.owner, "1", {
      provider: "file",
      label: "Bank",
      number: "123",
      kind: "bank",
    })
  ).account.id;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("document apply branches", () => {
  it("signs income positively and falls back to the document confidence", async () => {
    await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (2, 'Solo', 'solo')");
    await db.createImportAccount(testDb.owner, "2", {
      provider: "file",
      label: "Only",
      number: "1",
      kind: "bank",
    });
    const extraction = base({
      transactions: [
        { date: "2026-11-01", description: "Salary", amount: 100, kind: "income" },
        expense(20),
      ],
    });
    const id = await inbox(2, "statement", extraction);
    const result = await apply.approveInbox(2, id);
    expect(result.created).toMatchObject({ added: 2, transactions: 2 });
    const rows = await testDb.owner.all<{ amount: number; kind: string }>(
      `SELECT charged_amount::float8 AS amount, kind FROM transactions
        WHERE workspace_id = 2 ORDER BY amount DESC`,
    );
    expect(rows[0]).toMatchObject({ amount: 100, kind: "income" });
    expect(rows[1]).toMatchObject({ amount: -20, kind: "expense" });
  });

  it("validates the requested account and requires transactions", async () => {
    const statement = await inbox(1, "statement", base({ transactions: [expense()] }));
    expect((await apply.approveInbox(1, statement, { accountId })).created).toMatchObject({
      added: 1,
    });

    const wrongAccount = await inbox(1, "statement", base({ transactions: [expense()] }));
    await expect(apply.approveInbox(1, wrongAccount, { accountId: 999999 })).rejects.toThrow(
      /account/,
    );

    const empty = await inbox(1, "statement", base());
    await expect(apply.approveInbox(1, empty, { accountId })).rejects.toThrow(/no transactions/);
  });

  it("refuses a pension report without products", async () => {
    const id = await inbox(1, "pension_report", base({ kind: "pension_report" }));
    await expect(apply.approveInbox(1, id)).rejects.toThrow(/pension/);
  });

  it("validates an insurance policy and attaches a PDF file", async () => {
    const missing = await inbox(1, "insurance_policy", base({ kind: "insurance_policy" }));
    await expect(apply.approveInbox(1, missing)).rejects.toThrow(/name and a premium/);

    const badDate = await inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Life", monthlyPremium: 80, startDate: "2026-02-30" },
      }),
    );
    await expect(apply.approveInbox(1, badDate)).rejects.toThrow(/start date/);
    const badMonth = await inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Life", monthlyPremium: 80, renewalMonth: "2026-13" },
      }),
    );
    await expect(apply.approveInbox(1, badMonth)).rejects.toThrow(/renewal month/);
    const negative = await inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Life", monthlyPremium: -5 },
      }),
    );
    await expect(apply.approveInbox(1, negative)).rejects.toThrow(/monthly premium/);

    const noKind = await inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Life", monthlyPremium: 80 },
      }),
    );
    expect(Number((await apply.approveInbox(1, noKind)).created.policyId)).toBeGreaterThan(0);

    const withFile = await inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Life", monthlyPremium: 80 },
      }),
      { mime: "application/pdf", buffer: Buffer.from(`%PDF-1.7 ${randomUUID()}`) },
    );
    const created = (await apply.approveInbox(1, withFile)).created;
    expect(Number(created.policyId)).toBeGreaterThan(0);
    expect(Number(created.documentId)).toBeGreaterThan(0);
  });

  it("rejects a bad receipt, creates a missing transaction and matches an existing one", async () => {
    const bad = await inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Cafe", date: "2026-11-02", amount: 0 },
      }),
    );
    await expect(apply.approveInbox(1, bad)).rejects.toThrow(/merchant, date and amount/);

    const badDate = await inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Cafe", date: "2026-02-30", amount: 22 },
      }),
    );
    await expect(apply.approveInbox(1, badDate)).rejects.toThrow(/merchant, date and amount/);
    const badAmount = await inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Cafe", date: "2026-11-02", amount: true as unknown as number },
      }),
    );
    await expect(apply.approveInbox(1, badAmount)).rejects.toThrow(/merchant, date and amount/);
    const badLink = await inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: {
          merchant: "Cafe",
          date: "2026-11-02",
          amount: 22,
          transactionId: true as unknown as number,
        },
      }),
    );
    await expect(apply.approveInbox(1, badLink)).rejects.toThrow(/invalid receipt transaction/);

    const missing = await inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Cafe", date: "2026-11-02", amount: 22, transactionId: 999999 },
      }),
    );
    expect((await apply.approveInbox(1, missing)).created.createdTransaction).toBe(true);

    const existingId = await db.createManualTransactionLegacy(
      testDb.owner,
      "1",
      { kind: "expense", amount: 22, date: "2026-11-02", description: "Cafe", account: "cash" },
      [],
    );
    const matched = await inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Cafe", date: "2026-11-02", amount: 22, transactionId: existingId },
      }),
    );
    const matchedResult = (await apply.approveInbox(1, matched)).created;
    expect(matchedResult.createdTransaction).toBe(false);
    expect(matchedResult.transactionId).toBe(existingId);
  });

  it("attaches a PDF receipt and removes it again on undo", async () => {
    const id = await inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Cafe", date: "2026-11-02", amount: 22 },
      }),
      { mime: "application/pdf", buffer: Buffer.from(`%PDF-1.7 ${randomUUID()}`) },
    );
    const created = (await apply.approveInbox(1, id)).created;
    expect(Number(created.receiptId)).toBeGreaterThan(0);

    const undone = await apply.undoInbox(1, id);
    expect(undone.kind).toBe("receipt");
    expect((await db.getInboxDocumentDetail(testDb.owner, "1", id))?.status).toBe("needs_review");
    const count = await testDb.owner.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM transaction_receipts WHERE workspace_id = 1",
    );
    expect(Number(count?.n)).toBe(0);
  });

  it("handles a missing and an unknown tax year", async () => {
    const missing = await inbox(1, "tax_form", base({ kind: "tax_form" }));
    await expect(apply.approveInbox(1, missing)).rejects.toThrow(/tax year/);

    const unknown = await inbox(
      1,
      "tax_form",
      base({ kind: "tax_form", taxForm: { year: 1900, form: "106" } }),
    );
    const created = (await apply.approveInbox(1, unknown)).created;
    expect(created.taxPack).toMatchObject({ year: 2027, status: "stale" });
    expect(created.note).toContain("No 1900 pack yet");

    const stale2027 = await inbox(
      1,
      "tax_form",
      base({ kind: "tax_form", taxForm: { year: 2027, form: "106" } }),
    );
    const stale = (await apply.approveInbox(1, stale2027)).created;
    expect(stale.taxPack).toMatchObject({ year: 2027, status: "stale" });
    expect(stale.note).toContain("No 2027 pack yet");
  });

  it("refuses a document with nothing to apply", async () => {
    const id = await inbox(1, "other", base({ kind: "other" }));
    await expect(apply.approveInbox(1, id)).rejects.toThrow(/nothing to apply/);
  });

  it("refuses to undo missing or unapplied documents", async () => {
    await expect(apply.undoInbox(1, 999999)).rejects.toThrow(/not found/);
    const pending = await inbox(1, "statement", base({ transactions: [expense()] }));
    await expect(apply.undoInbox(1, pending)).rejects.toThrow(/not applied/);
  });
});
