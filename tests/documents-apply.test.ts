import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import type { DocumentExtraction } from "@/lib/documents";
import { parsePensionReport } from "@/lib/pension-report";
import { inboxFilePath } from "@/server/documents/repository";
import { getStoragePort } from "@/server/storage";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-apply-"));

let testDb: TestDatabase;
let apply: typeof import("@/server/documents/apply");
let db: typeof import("@penny/db");
let accountId = 0;

const inbox = async (
  workspaceId: number,
  kind: DocumentExtraction["kind"],
  extraction: DocumentExtraction,
) => {
  const fileName = `${kind}.csv`;
  const buffer = Buffer.from(`kind-${kind}-${randomUUID()}`);
  await getStoragePort().put(workspaceId, inboxFilePath(workspaceId, fileName), buffer, {
    contentType: "text/csv",
  });
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO document_inbox
       (workspace_id, file_name, original_name, mime, size, sha256, kind, status, confidence, extraction_json)
     VALUES ($1, $2, $3, 'text/csv', $4, $5, $6, 'needs_review', $7, $8::jsonb)
     RETURNING id::text AS id`,
    [
      workspaceId,
      fileName,
      fileName,
      buffer.length,
      randomUUID(),
      kind,
      extraction.confidence,
      JSON.stringify(extraction),
    ],
  );
  return Number(row?.id);
};

const base = (kind: DocumentExtraction["kind"]): DocumentExtraction => ({
  kind,
  confidence: 0.9,
  evidence: [],
  fields: {},
  warnings: [],
  needsConsent: false,
  usedAI: false,
  manual: false,
});

beforeAll(async () => {
  testDb = await createTestDatabase("penny_apply");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  db = await import("@penny/db");
  apply = await import("@/server/documents/apply");
  const created = await db.createImportAccount(testDb.owner, "1", {
    provider: "file",
    label: "Bank",
    number: "123",
    kind: "bank",
  });
  accountId = created.account.id;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("document apply", () => {
  it("imports a statement, is idempotent and can undo", async () => {
    const extraction: DocumentExtraction = {
      ...base("statement"),
      transactions: [
        { date: "2026-11-01", description: "Shop", amount: 10, kind: "expense", confidence: 0.9 },
      ],
    };
    const id = await inbox(1, "statement", extraction);
    const first = await apply.approveInbox(1, id, { accountId });
    expect(first.created.added).toBe(1);
    const again = await apply.approveInbox(1, id, { accountId });
    expect(again.created.added).toBe(1);
    expect((await db.getInboxDocumentDetail(testDb.owner, "1", id))?.status).toBe("approved");
    await apply.undoInbox(1, id);
    expect((await db.getInboxDocumentDetail(testDb.owner, "1", id))?.status).toBe("needs_review");
    const rows = await testDb.owner.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM transactions WHERE workspace_id = 1",
    );
    expect(rows?.n).toBe("0");
  });

  it("files a refund proposal as an expense credit, never income", async () => {
    const extraction: DocumentExtraction = {
      ...base("statement"),
      transactions: [
        {
          date: "2026-12-01",
          description: "Refund Shop",
          amount: 25,
          kind: "income",
          refund: true,
          confidence: 0.9,
        },
      ],
    };
    const id = await inbox(1, "statement", extraction);
    expect((await apply.approveInbox(1, id, { accountId })).created.added).toBe(1);
    const row = await testDb.owner.get<{
      kind: string;
      flowType: string;
      amount: number;
    }>(
      `SELECT kind, flow_type AS "flowType", charged_amount::float8 AS amount
         FROM transactions WHERE workspace_id = 1 AND description = 'Refund Shop'`,
    );
    expect(row).toEqual({ kind: "expense", flowType: "refund", amount: 25 });
    await apply.undoInbox(1, id);
  });

  it("refuses missing, rejected and empty proposals", async () => {
    await expect(apply.approveInbox(1, 99999)).rejects.toThrow();
    const empty = await inbox(1, "statement", base("statement"));
    await expect(apply.approveInbox(1, empty)).rejects.toThrow();
    expect(await db.rejectInboxDocument(testDb.owner, "1", empty)).toBe(true);
    await expect(apply.approveInbox(1, empty)).rejects.toThrow();
  });

  it("asks for an account when a statement could belong to more than one", async () => {
    await db.createImportAccount(testDb.owner, "1", {
      provider: "file",
      label: "Second",
      number: "456",
      kind: "bank",
    });
    const statement = await inbox(1, "statement", {
      ...base("statement"),
      transactions: [
        { date: "2026-11-01", description: "Shop", amount: 10, kind: "expense", confidence: 0.9 },
      ],
    });
    await expect(apply.approveInbox(1, statement)).rejects.toThrow();
  });

  it("creates an expense for an unmatched receipt", async () => {
    const extraction: DocumentExtraction = {
      ...base("receipt"),
      receipt: { merchant: "Cafe", date: "2026-11-02", amount: 22, transactionId: null },
    };
    const id = await inbox(1, "receipt", extraction);
    const result = await apply.approveInbox(1, id);
    expect(result.created.createdTransaction).toBe(true);
    expect(Number(result.created.transactionId)).toBeGreaterThan(0);
  });

  it("saves an insurance policy", async () => {
    const extraction: DocumentExtraction = {
      ...base("insurance_policy"),
      insurancePolicy: { name: "Life", kind: "life", monthlyPremium: 80 },
    };
    const id = await inbox(1, "insurance_policy", extraction);
    const result = await apply.approveInbox(1, id);
    expect(Number(result.created.policyId)).toBeGreaterThan(0);
  });

  it("imports a pension report", async () => {
    const parsed = parsePensionReport(
      JSON.parse(fs.readFileSync("public/pension-report.example.json", "utf8")),
    );
    if (typeof parsed === "string") throw new Error(parsed);
    const id = await inbox(1, "pension_report", { ...base("pension_report"), pension: parsed });
    const result = await apply.approveInbox(1, id);
    expect(Number(result.created.products)).toBeGreaterThan(0);
  });

  it("checks a tax form against the year pack", async () => {
    const extraction: DocumentExtraction = {
      ...base("tax_form"),
      taxForm: { year: 2026, form: "106", grossIncome: 100000 },
    };
    const id = await inbox(1, "tax_form", extraction);
    const result = await apply.approveInbox(1, id);
    expect(result.created.taxPack).toMatchObject({ year: 2026 });
    expect(String(result.created.note)).toContain("nothing was filed");
  });
});
