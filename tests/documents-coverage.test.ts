import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DocumentExtraction } from "@/lib/documents";
import { normalizeMerchant } from "@/lib/merchant-normalize";
import { parsePensionReport } from "@/lib/pension-report";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";
import { inboxFilePath } from "@/server/documents/repository";
import { getStoragePort } from "@/server/storage";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-documents-cov-"));

let testDb: TestDatabase;
let db: typeof import("@penny/db");
let apply: typeof import("@/server/documents/apply");
let save: typeof import("@/server/lib/import/save");
let fileAccount: { id: number; number: string; provider: string };
let manualAccount: { id: number; number: string; provider: string };
let cashAccount: { id: number; number: string; provider: string };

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
  extraction: DocumentExtraction | null,
  options: { mime?: string; buffer?: Buffer; fileName?: string; writeFile?: boolean } = {},
) => {
  const fileName = options.fileName ?? `${kind}-${randomUUID()}.pdf`;
  const buffer = options.buffer ?? Buffer.from(`body-${kind}-${randomUUID()}`);
  if (options.writeFile !== false && !options.fileName) {
    await getStoragePort().put(workspaceId, inboxFilePath(workspaceId, fileName), buffer, {
      contentType: options.mime ?? "text/csv",
    });
  }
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
      extraction?.confidence ?? 0,
      extraction === null ? null : JSON.stringify(extraction),
    ],
  );
  return Number(row?.id);
};

const expense = (description: string, overrides: Record<string, unknown> = {}) => ({
  date: "2026-02-10",
  description,
  amount: 10,
  kind: "expense",
  confidence: 0.9,
  ...overrides,
});

async function account(provider: string, label: string) {
  const created = await db.createImportAccount(testDb.owner, "1", {
    provider,
    label,
    number: `cov-${randomUUID().slice(0, 8)}`,
    kind: "bank",
  });
  return {
    id: created.account.id,
    number: created.account.number,
    provider: created.account.provider,
  };
}

async function insertRule(contains: string, actions: Record<string, unknown>) {
  await testDb.owner.query(
    `INSERT INTO rules (workspace_id, conditions_json, actions_json, match_mode, stop_on_match, priority, enabled)
     VALUES (1, $1::jsonb, $2::jsonb, 'all', true, 0, true)`,
    [
      JSON.stringify([{ field: "merchant", op: "contains", value: contains }]),
      JSON.stringify(actions),
    ],
  );
}

async function insertStored(input: {
  accountId: number;
  accountNumber: string;
  provider: string;
  date: string;
  description: string;
  amount: number;
  dedupHash: string;
  dedupSequence?: number;
}) {
  const run = await testDb.owner.query(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
     VALUES (1, $1, 'completed', '1970-01-01', '2026-01-01') RETURNING id::text AS id`,
    [input.provider],
  );
  const result = await testDb.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, account_id, date, processed_date, original_amount,
        original_currency, charged_amount, description, type, status, provider, sync_run_id,
        dedup_hash, dedup_sequence, kind)
     VALUES (1, $1, $2, $3, $3, $4, 'ILS', $4, $5, 'normal', 'completed', $6, $7, $8, $9, 'expense')
     RETURNING id::text AS id`,
    [
      input.accountNumber,
      input.accountId,
      input.date,
      input.amount,
      input.description,
      input.provider,
      Number(run.rows[0].id),
      input.dedupHash,
      input.dedupSequence ?? 0,
    ],
  );
  return Number(result.rows[0].id);
}

async function remember(workspaceId: number, merchant: string, categoryId: number, kind: string) {
  await testDb.owner.query(
    `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source)
     VALUES ($1, $2, $3, $4, 'user')
     ON CONFLICT (workspace_id, merchant_key) DO UPDATE SET category_id = excluded.category_id, kind = excluded.kind`,
    [workspaceId, normalizeMerchant(merchant), categoryId, kind],
  );
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_documents_cov");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home') ON CONFLICT DO NOTHING",
  );
  await testDb.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (2, 'Other', 'other') ON CONFLICT DO NOTHING",
  );
  db = await import("@penny/db");
  apply = await import("@/server/documents/apply");
  save = await import("@/server/lib/import/save");
  fileAccount = await account("file", "File Bank");
  manualAccount = await account("manual", "Manual Bank");
  cashAccount = await account("cash", "Cash Bank");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("documents apply coverage", () => {
  it("applies rule actions, memory parents, fatal rows, duplicates and transfers", async () => {
    const leaf = Number(
      (
        await testDb.owner.query(
          `INSERT INTO categories (workspace_id, name, color, kind)
           VALUES (1, 'Apply Leaf Cat', '#000000', 'expense') RETURNING id::text AS id`,
        )
      ).rows[0].id,
    );
    const parent = Number(
      (
        await testDb.owner.query(
          `INSERT INTO categories (workspace_id, name, color, kind, parent_id)
           VALUES (1, 'Apply Parent Cat', '#000000', 'expense', NULL) RETURNING id::text AS id`,
        )
      ).rows[0].id,
    );
    await testDb.owner.query(
      `INSERT INTO categories (workspace_id, name, color, kind, parent_id)
       VALUES (1, 'Apply Child Cat', '#000000', 'expense', $1)`,
      [parent],
    );
    const income = Number(
      (
        await testDb.owner.query(
          `INSERT INTO categories (workspace_id, name, color, kind)
           VALUES (1, 'Apply Income Cat', '#000000', 'income') RETURNING id::text AS id`,
        )
      ).rows[0].id,
    );
    const foreign = Number(
      (
        await testDb.owner.query(
          `INSERT INTO categories (workspace_id, name, color, kind)
           VALUES (2, 'Apply Foreign Cat', '#000000', 'expense') RETURNING id::text AS id`,
        )
      ).rows[0].id,
    );
    await remember(1, "ApplyLeafMemory row", leaf, "expense");
    await remember(1, "ApplyParentMemory row", parent, "expense");
    await remember(1, "ApplyMissingMemory row", foreign, "expense");
    await remember(1, "ApplyKindMismatch row", income, "expense");

    await insertRule("apply action rule", {
      addTags: ["apply-t1", "apply-t2"],
      removeTags: ["old-tag"],
      setOwner: null,
      setBusinessPct: 20,
      setNote: "rule note",
      setPayeeName: "Apply Rule Payee",
    });
    await insertRule("apply kind rule", {
      setCategory: leaf,
      setKind: "expense",
    });
    await insertRule("apply null note rule", {
      setNote: null,
      setPayeeName: "Null Note Payee",
    });
    await insertRule("apply empty payee rule", {
      setPayeeName: null,
      setNote: "stay",
    });
    await insertRule("apply refund rule", { setKind: "income" });

    const duplicateId = await insertStored({
      accountId: fileAccount.id,
      accountNumber: fileAccount.number,
      provider: fileAccount.provider,
      date: "2026-02-10",
      description: "Apply Exact Stored",
      amount: -100,
      dedupHash: "apply-exact-hash",
    });
    await insertStored({
      accountId: fileAccount.id,
      accountNumber: fileAccount.number,
      provider: fileAccount.provider,
      date: "2026-02-10",
      description: "Apply Possible Stored TLV",
      amount: -100,
      dedupHash: "apply-possible-hash",
    });
    await insertStored({
      accountId: fileAccount.id,
      accountNumber: fileAccount.number,
      provider: fileAccount.provider,
      date: "2026-02-10",
      description: "Apply Blank Hash Stored",
      amount: -7,
      dedupHash: "",
    });
    await insertStored({
      accountId: fileAccount.id,
      accountNumber: fileAccount.number,
      provider: fileAccount.provider,
      date: "2026-02-10",
      description: "Apply Shared Hash 1",
      amount: -7,
      dedupHash: "apply-shared-hash",
      dedupSequence: 0,
    });
    await insertStored({
      accountId: fileAccount.id,
      accountNumber: fileAccount.number,
      provider: fileAccount.provider,
      date: "2026-02-10",
      description: "Apply Shared Hash 2",
      amount: -7,
      dedupHash: "apply-shared-hash",
      dedupSequence: 4,
    });

    const extraction = base({
      transactions: [
        expense("apply action rule row", { amount: 100 }),
        expense("apply kind rule row", { amount: 100 }),
        expense("apply null note rule row", { amount: 100 }),
        expense("apply empty payee rule row", { amount: 100 }),
        expense("apply refund rule row", { amount: 100, refund: true }),
        expense("ApplyLeafMemory row", { amount: 100 }),
        expense("ApplyParentMemory row", { amount: 100 }),
        expense("ApplyMissingMemory row", { amount: 100 }),
        expense("ApplyKindMismatch row", { amount: 100 }),
        expense("ZZ No Rule Row", { amount: 100 }),
        expense("Apply Exact Stored", { amount: 100 }),
        expense("Apply Possible Stored TLV Center", { amount: 100 }),
        expense("", { amount: 100 }),
        expense("Apply Transfer Row", { amount: 100, kind: "transfer" }),
        expense("Apply Low Confidence Row", { amount: 100, confidence: 0.4 }),
      ],
    });
    const id = await inbox(1, "statement", extraction);
    const result = await apply.approveInbox(1, id, { accountId: fileAccount.id });
    expect(result.created.added).toBeGreaterThan(5);
    expect(result.created.duplicates).toBeGreaterThanOrEqual(1);
    expect(result.created.skipped).toBeGreaterThanOrEqual(1);

    const rows = (
      await testDb.owner.query(
        `SELECT description, memo, owner, business_share_pct::int AS "businessPct",
                origin, provider, memo_source AS "memoSource", category_id::text AS "categoryId",
                category_source AS "categorySource", category_origin AS "categoryOrigin",
                kind, kind_source AS "kindSource", needs_review AS "needsReview",
                is_excluded AS "isExcluded", import_batch_id::text AS "batchId"
           FROM transactions WHERE workspace_id = 1 AND account_id = $1`,
        [fileAccount.id],
      )
    ).rows as Record<string, unknown>[];

    const ruleRow = rows.find((r) => r.description === "Apply Rule Payee");
    expect(ruleRow).toMatchObject({
      memo: "rule note",
      owner: null,
      businessPct: 20,
      memoSource: "user",
      isExcluded: false,
    });
    const ruleId = Number(ruleRow?.batchId);
    expect(ruleId).toBeGreaterThan(0);
    const tags = (
      await testDb.owner.query(
        `SELECT t.tag FROM transaction_tags t
           JOIN transactions tx ON tx.id = t.transaction_id
          WHERE tx.import_batch_id = $1 AND tx.description = 'Apply Rule Payee'
          ORDER BY t.tag`,
        [result.created.batchId as number],
      )
    ).rows.map((row) => row.tag);
    expect(tags).toEqual(["apply-t1", "apply-t2"]);

    expect(rows.find((r) => r.description === "apply kind rule row")).toMatchObject({
      categoryId: String(leaf),
      categoryOrigin: "rule",
      kindSource: "rule",
    });
    expect(rows.find((r) => r.description === "Null Note Payee")).toMatchObject({ memo: "" });
    expect(rows.find((r) => r.description === "ApplyLeafMemory row")).toMatchObject({
      categoryId: String(leaf),
      categoryOrigin: "memory",
    });
    expect(rows.find((r) => r.description === "ApplyParentMemory row")).toMatchObject({
      categoryId: String(parent),
      categoryOrigin: "memory",
    });
    expect(rows.find((r) => r.description === "ApplyMissingMemory row")).toMatchObject({
      categoryId: null,
    });
    expect(rows.find((r) => r.description === "ApplyKindMismatch row")).toMatchObject({
      categoryId: null,
    });
    expect(rows.find((r) => r.description === "Apply Transfer Row")).toMatchObject({
      kind: "transfer",
      categoryId: null,
    });
    expect(rows.find((r) => r.description === "Apply Low Confidence Row")).toMatchObject({
      needsReview: true,
    });
    expect(rows.find((r) => r.description === "ZZ No Rule Row")).toMatchObject({
      categoryId: null,
      memoSource: "file",
    });
    expect(rows.some((r) => descriptionMatches(r, "Apply Exact Stored"))).toBe(true);
    expect(rows.some((r) => descriptionMatches(r, "apply refund rule row"))).toBe(true);
    expect(rows.some((r) => descriptionMatches(r, "apply empty payee rule row"))).toBe(false);
    expect(rows.some((r) => descriptionMatches(r, "Apply Possible Stored TLV Center"))).toBe(false);

    const duplicateRows = (
      await testDb.owner.query(
        `SELECT status, reason_detail AS detail FROM import_batch_rows
          WHERE batch_id = $1 AND status = 'duplicate'`,
        [result.created.batchId as number],
      )
    ).rows as { status: string; detail: string | null }[];
    expect(duplicateRows.some((r) => r.detail?.startsWith("matched "))).toBe(true);
    expect(duplicateId).toBeGreaterThan(0);
  });

  it("uses cash and manual accounts for origin, provider and memo source", async () => {
    const manualId = await inbox(
      1,
      "statement",
      base({ transactions: [expense("Manual account row")] }),
    );
    const manual = await apply.approveInbox(1, manualId, { accountId: manualAccount.id });
    const manualRow = await testDb.owner.get<Record<string, unknown>>(
      `SELECT provider, origin, memo_source AS "memoSource" FROM transactions
        WHERE import_batch_id = $1`,
      [manual.created.batchId as number],
    );
    expect(manualRow).toMatchObject({ provider: "cash", origin: "manual", memoSource: "user" });

    const cashId = await inbox(
      1,
      "statement",
      base({ transactions: [expense("Cash account row")] }),
    );
    const cash = await apply.approveInbox(1, cashId, { accountId: cashAccount.id });
    const cashRow = await testDb.owner.get<Record<string, unknown>>(
      `SELECT provider, origin FROM transactions WHERE import_batch_id = $1`,
      [cash.created.batchId as number],
    );
    expect(cashRow).toMatchObject({ provider: "cash", origin: "manual" });
  });

  it("falls back for pension report file/issuedAt and attaches insurance files safely", async () => {
    const rawPension = JSON.parse(
      fs.readFileSync("public/pension-report.example.json", "utf8"),
    ) as { file?: string; issuedAt?: string };
    delete rawPension.file;
    delete rawPension.issuedAt;
    const parsedPension = parsePensionReport(rawPension);
    if (typeof parsedPension === "string") throw new Error(parsedPension);
    const pensionId = await inbox(
      1,
      "pension_report",
      base({ kind: "pension_report", pension: parsedPension }),
    );
    const pension = await apply.approveInbox(1, pensionId);
    expect(Number(pension.created.products)).toBeGreaterThan(0);

    const missingFilePolicy = await inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Missing Doc", monthlyPremium: 10 },
      }),
      { mime: "application/pdf", fileName: "missing-file.pdf", writeFile: false },
    );
    const missingPolicy = await apply.approveInbox(1, missingFilePolicy);
    expect(missingPolicy.created.documentId).toBeNull();

    const badPathPolicy = await inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Bad Path", monthlyPremium: 10 },
      }),
      { mime: "application/pdf", fileName: "../escape.pdf", writeFile: false },
    );
    const badPath = await apply.approveInbox(1, badPathPolicy);
    expect(badPath.created.documentId).toBeNull();

    const gifBuffer = Buffer.from(`GIF89a ${randomUUID()}`);
    const gifPolicy = await inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Gif Policy", monthlyPremium: 10 },
      }),
      { mime: "image/gif", buffer: gifBuffer },
    );
    const gif = await apply.approveInbox(1, gifPolicy);
    expect(gif.created.documentId).toBeNull();
  });

  it("skips unsupported receipt attachment types", async () => {
    const gifBuffer = Buffer.from(`GIF89a ${randomUUID()}`);
    const id = await inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Gif Cafe", date: "2026-11-02", amount: 15 },
      }),
      { mime: "image/gif", buffer: gifBuffer },
    );
    const result = await apply.approveInbox(1, id);
    expect(result.created.receiptId).toBeNull();
    expect(result.created.createdTransaction).toBe(true);
  });

  it("processes pending cleanup rows, keeps balance warnings and rejects missing extraction", async () => {
    const id = await inbox(
      1,
      "statement",
      base({ transactions: [expense("Undo cleanup row", { date: "2026-03-01" })] }),
    );
    const approved = await apply.approveInbox(1, id, { accountId: fileAccount.id });
    const outside = path.join(process.env.PENNY_DATA_DIR!, "outside-keep.txt");
    fs.writeFileSync(outside, "keep");
    await testDb.owner.query(
      "INSERT INTO pending_file_cleanup (path) VALUES ($1) ON CONFLICT (path) DO NOTHING",
      [outside],
    );
    const inside = path.join(process.env.PENNY_DATA_DIR!, "receipts", "missing.txt");
    await testDb.owner.query(
      "INSERT INTO pending_file_cleanup (path) VALUES ($1) ON CONFLICT (path) DO NOTHING",
      [inside],
    );
    await apply.undoInbox(1, id);
    expect(fs.existsSync(outside)).toBe(true);
    const remaining = await testDb.owner.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM pending_file_cleanup WHERE path = ANY($1::text[])",
      [[outside, inside]],
    );
    expect(Number(remaining?.n)).toBe(0);
    expect(approved.created.added).toBe(1);

    const balanceAccount = await account("file", "Balance Bank");
    const saved = await save.saveImport({
      workspaceId: 1,
      accountId: balanceAccount.id,
      origin: "upload",
      rows: [
        {
          rowIndex: 1,
          date: "2026-03-02",
          processedDate: "2026-03-02",
          description: "Balance warning row",
          amount: 50,
          kind: "expense",
          signedAmount: -50,
          refund: false,
          accountId: balanceAccount.id,
          categoryId: null,
          categorySource: "none",
          tags: [],
          owner: null,
          businessSharePct: 0,
          memo: null,
          originalAmount: 50,
          originalCurrency: "ILS",
          installmentNumber: null,
          installmentTotal: null,
          identifier: null,
          balance: null,
          kindSource: "sign",
          confidence: 0.9,
          reasons: [],
        },
      ],
      balance: { value: 500, asOf: "2024-01-01" },
    });
    await testDb.owner.query(
      `UPDATE account_balances SET source = 'bank', as_of = '2024-06-01'
        WHERE workspace_id = 1 AND account_id = $1`,
      [balanceAccount.id],
    );
    const balanceDoc = await inbox(1, "statement", base());
    await db.markInboxAppliedDocument(testDb.owner, "1", balanceDoc, {
      batchId: saved.batchId,
    });
    const undone = await apply.undoInbox(1, balanceDoc);
    expect(String(undone.created.balanceWarning)).toContain("newer synced balance");

    const noExtraction = await inbox(1, "statement", null);
    await expect(apply.approveInbox(1, noExtraction)).rejects.toMatchObject({
      status: 409,
      code: "notExtracted",
    });
  });
});

function descriptionMatches(row: Record<string, unknown>, expected: string) {
  return String(row.description ?? "").toLowerCase() === expected.toLowerCase();
}
