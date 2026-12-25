import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DocumentExtraction } from "@/lib/documents";

let db: typeof import("@/server/db");
let repo: typeof import("@/server/documents/repository");
let apply: typeof import("@/server/documents/apply");
let accounts: typeof import("@/server/db/queries/accounts");
let workspaces: typeof import("@/server/db/queries/workspaces");
let manual: typeof import("@/server/db/queries/manual-transactions");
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

const inbox = (
  workspaceId: number,
  kind: DocumentExtraction["kind"],
  extraction: DocumentExtraction,
  options: { mime?: string; buffer?: Buffer } = {},
) => {
  const created = repo.createInbox(workspaceId, {
    originalName: `${kind}-${Math.random()}.pdf`,
    mime: options.mime ?? "text/csv",
    buffer: options.buffer ?? Buffer.from(`body-${kind}-${Math.random()}`),
    kind,
  });
  repo.saveExtraction(workspaceId, created.document.id, {
    status: "needs_review",
    kind,
    confidence: extraction.confidence,
    extraction,
  });
  return created.document.id;
};

const expense = (amount = 10) => ({
  date: "2026-11-01",
  description: "Shop",
  amount,
  kind: "expense",
  confidence: 0.9,
});

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-apply-branches-"));
  db = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db.getDb());
  repo = await import("@/server/documents/repository");
  apply = await import("@/server/documents/apply");
  accounts = await import("@/server/db/queries/accounts");
  workspaces = await import("@/server/db/queries/workspaces");
  manual = await import("@/server/db/queries/manual-transactions");
  accountId = accounts.createAccountResult(1, {
    provider: "file",
    label: "Bank",
    number: "123",
    kind: "bank",
  }).account.id;
});

describe("document apply branches", () => {
  it("signs income positively and falls back to the document confidence", () => {
    const solo = workspaces.createWorkspace("Solo");
    accounts.createAccountResult(solo.id, {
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
    const id = inbox(solo.id, "statement", extraction);
    const result = apply.approveInbox(solo.id, id);
    expect(result.created).toMatchObject({ added: 2, transactions: 2 });
    const rows = db
      .getDb()
      .prepare(
        "SELECT charged_amount AS amount, kind FROM transactions WHERE workspace_id = ? ORDER BY amount DESC",
      )
      .all(solo.id) as { amount: number; kind: string }[];
    expect(rows[0]).toMatchObject({ amount: 100, kind: "income" });
    expect(rows[1]).toMatchObject({ amount: -20, kind: "expense" });
  });

  it("validates the requested account and requires transactions", () => {
    const statement = inbox(1, "statement", base({ transactions: [expense()] }));
    expect(apply.approveInbox(1, statement, { accountId }).created).toMatchObject({ added: 1 });

    const wrongAccount = inbox(1, "statement", base({ transactions: [expense()] }));
    expect(() => apply.approveInbox(1, wrongAccount, { accountId: 999999 })).toThrow(/account/);

    const empty = inbox(1, "statement", base());
    expect(() => apply.approveInbox(1, empty, { accountId })).toThrow(/no transactions/);
  });

  it("refuses a pension report without products", () => {
    const id = inbox(1, "pension_report", base({ kind: "pension_report" }));
    expect(() => apply.approveInbox(1, id)).toThrow(/pension/);
  });

  it("validates an insurance policy and attaches a PDF file", () => {
    const missing = inbox(1, "insurance_policy", base({ kind: "insurance_policy" }));
    expect(() => apply.approveInbox(1, missing)).toThrow(/name and a premium/);

    const badDate = inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Life", monthlyPremium: 80, startDate: "2026-02-30" },
      }),
    );
    expect(() => apply.approveInbox(1, badDate)).toThrow(/start date/);
    const badMonth = inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Life", monthlyPremium: 80, renewalMonth: "2026-13" },
      }),
    );
    expect(() => apply.approveInbox(1, badMonth)).toThrow(/renewal month/);
    const negative = inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Life", monthlyPremium: -5 },
      }),
    );
    expect(() => apply.approveInbox(1, negative)).toThrow(/monthly premium/);

    const noKind = inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Life", monthlyPremium: 80 },
      }),
    );
    expect(Number(apply.approveInbox(1, noKind).created.policyId)).toBeGreaterThan(0);

    const withFile = inbox(
      1,
      "insurance_policy",
      base({
        kind: "insurance_policy",
        insurancePolicy: { name: "Life", monthlyPremium: 80 },
      }),
      { mime: "application/pdf", buffer: Buffer.from(`%PDF-1.7 ${Math.random()}`) },
    );
    const created = apply.approveInbox(1, withFile).created;
    expect(Number(created.policyId)).toBeGreaterThan(0);
    expect(Number(created.documentId)).toBeGreaterThan(0);
  });

  it("rejects a bad receipt, creates a missing transaction and matches an existing one", () => {
    const bad = inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Cafe", date: "2026-11-02", amount: 0 },
      }),
    );
    expect(() => apply.approveInbox(1, bad)).toThrow(/merchant, date and amount/);

    const badDate = inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Cafe", date: "2026-02-30", amount: 22 },
      }),
    );
    expect(() => apply.approveInbox(1, badDate)).toThrow(/merchant, date and amount/);
    const badAmount = inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Cafe", date: "2026-11-02", amount: true as unknown as number },
      }),
    );
    expect(() => apply.approveInbox(1, badAmount)).toThrow(/merchant, date and amount/);
    const badLink = inbox(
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
    expect(() => apply.approveInbox(1, badLink)).toThrow(/invalid receipt transaction/);

    const missing = inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Cafe", date: "2026-11-02", amount: 22, transactionId: 999999 },
      }),
    );
    expect(apply.approveInbox(1, missing).created.createdTransaction).toBe(true);

    const existingId = manual.createManualTransaction(
      db.getDb(),
      1,
      { kind: "expense", amount: 22, date: "2026-11-02", description: "Cafe", account: "cash" },
      [],
    );
    const matched = inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Cafe", date: "2026-11-02", amount: 22, transactionId: existingId },
      }),
    );
    const matchedResult = apply.approveInbox(1, matched).created;
    expect(matchedResult.createdTransaction).toBe(false);
    expect(matchedResult.transactionId).toBe(existingId);
  });

  it("attaches a PDF receipt and removes it again on undo", () => {
    const id = inbox(
      1,
      "receipt",
      base({
        kind: "receipt",
        receipt: { merchant: "Cafe", date: "2026-11-02", amount: 22 },
      }),
      { mime: "application/pdf", buffer: Buffer.from(`%PDF-1.7 ${Math.random()}`) },
    );
    const created = apply.approveInbox(1, id).created;
    expect(Number(created.receiptId)).toBeGreaterThan(0);

    const undone = apply.undoInbox(1, id);
    expect(undone.kind).toBe("receipt");
    expect(repo.getInboxDetail(1, id)?.status).toBe("needs_review");
    expect(
      db
        .getDb()
        .prepare("SELECT COUNT(*) AS n FROM transaction_receipts WHERE workspace_id = 1")
        .get(),
    ).toEqual({ n: 0 });
  });

  it("handles a missing and an unknown tax year", () => {
    const missing = inbox(1, "tax_form", base({ kind: "tax_form" }));
    expect(() => apply.approveInbox(1, missing)).toThrow(/tax year/);

    const unknown = inbox(
      1,
      "tax_form",
      base({ kind: "tax_form", taxForm: { year: 1900, form: "106" } }),
    );
    const created = apply.approveInbox(1, unknown).created;
    expect(created.taxPack).toMatchObject({ year: 2027, status: "stale" });
    expect(created.note).toContain("No 1900 pack yet");

    const stale2027 = inbox(
      1,
      "tax_form",
      base({ kind: "tax_form", taxForm: { year: 2027, form: "106" } }),
    );
    const stale = apply.approveInbox(1, stale2027).created;
    expect(stale.taxPack).toMatchObject({ year: 2027, status: "stale" });
    expect(stale.note).toContain("No 2027 pack yet");
  });

  it("refuses a document with nothing to apply", () => {
    const id = inbox(1, "other", base({ kind: "other" }));
    expect(() => apply.approveInbox(1, id)).toThrow(/nothing to apply/);
  });

  it("refuses to undo missing or unapplied documents", () => {
    expect(() => apply.undoInbox(1, 999999)).toThrow(/not found/);
    const pending = inbox(1, "statement", base({ transactions: [expense()] }));
    expect(() => apply.undoInbox(1, pending)).toThrow(/not applied/);
  });
});
