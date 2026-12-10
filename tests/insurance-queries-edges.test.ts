import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// L3: the insurance module stores policies, their documents and the premium-looking charges the
// page links them to. These cases cover policy CRUD, document validation and path handling, the
// category and match-pattern charge branches, and the totals/unlinked payload.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-insurance-queries-"));

let db: Database.Database;
let ins: typeof import("@/server/db/queries/insurance");
let ws = 0;
let other = 0;
let policyId = 0;
let archivedId = 0;
let docA: import("@/lib/types").InsuranceDocument;
let docB: import("@/lib/types").InsuranceDocument;
let seq = 0;

const today = new Date("2026-11-20T12:00:00");

function insertTxn(input: {
  workspace?: number;
  date: string;
  amount: number;
  description: string;
  account?: string;
  categoryId?: number | null;
  excluded?: boolean;
}): number {
  const workspace = input.workspace ?? ws;
  const run = db
    .prepare(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
       VALUES (?, 'manual', '2026-01-01', 'completed', '2026-01-01')`,
    )
    .run(workspace).lastInsertRowid;
  return Number(
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, category_id, is_excluded)
         VALUES (?, ?, ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'manual', ?,
                 ?, 'expense', ?, ?)`,
      )
      .run(
        workspace,
        input.account ?? "1000",
        input.date,
        input.date,
        input.amount,
        input.amount,
        input.description,
        run,
        `insurance-${seq++}`,
        input.categoryId ?? null,
        input.excluded ? 1 : 0,
      ).lastInsertRowid,
  );
}

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  ins = await import("@/server/db/queries/insurance");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  const categories = await import("@/server/db/queries/categories");
  ws = createWorkspace("Insurance").id;
  other = createWorkspace("Other insurance").id;

  policyId = ins.upsertInsurancePolicy(ws, {
    name: "Home policy",
    kind: "home",
    provider: "Clal",
    monthlyPremium: 100,
    renewalMonth: "2026-12",
    insured: "Dana",
    beneficiary: "The estate",
    policyNumber: "P1",
    paymentAccount: "1000",
    matchPattern: "הפניקס",
    startDate: "2025-01-01",
    endDate: "2026-12-15",
    coverage: 1_000_000,
    deductible: 500,
    agentName: "Agent",
    agentPhone: "050-0000000",
    notes: "note",
  })!;
  archivedId = ins.upsertInsurancePolicy(ws, {
    name: "Old car policy",
    kind: "car",
    provider: null,
    monthlyPremium: 10,
    archived: true,
  })!;

  docA = ins.addInsuranceDocument(ws, policyId, {
    name: "policy.pdf",
    mime: "application/pdf",
    data: Buffer.from("%PDF-1.4 home"),
  })!;
  docB = ins.addInsuranceDocument(ws, policyId, {
    name: "claim.png",
    mime: "image/png",
    data: Buffer.from("png-data"),
  })!;

  const insuranceId = categories.getCategoryByName(ws, "Insurance")!.id;
  const hebrewParent = categories.createParentCategory(ws, { name: "ביטוח", kind: "expense" });
  const hebrewChild = categories.createParentCategory(ws, {
    name: "כיסוי",
    kind: "expense",
    parentId: hebrewParent.id,
  });

  insertTxn({
    date: "2026-06-01",
    amount: -120,
    description: "הפניקס premium",
    account: "1000",
  });
  insertTxn({
    date: "2026-06-02",
    amount: -80,
    description: "הפניקס premium",
    account: "2000",
  });
  insertTxn({
    date: "2026-06-03",
    amount: -60,
    description: "monthly premium",
    account: "3000",
    categoryId: insuranceId,
  });
  insertTxn({
    date: "2026-06-04",
    amount: -40,
    description: "monthly",
    account: "4000",
    categoryId: hebrewChild.id,
  });
  insertTxn({
    date: "2026-06-05",
    amount: -500,
    description: "Groceries",
    account: "9000",
  });
  insertTxn({
    date: "2026-06-06",
    amount: -999,
    description: "insurance excluded",
    account: "9500",
    categoryId: insuranceId,
    excluded: true,
  });
  insertTxn({
    date: "2024-01-01",
    amount: -700,
    description: "insurance outside window",
    account: "9999",
    categoryId: insuranceId,
  });
});

describe("insurance payload", () => {
  it("returns empty lists for a workspace with no policies or charges", () => {
    const payload = ins.listInsurance(other, today);
    expect(payload.policies).toEqual([]);
    expect(payload.unlinked).toEqual([]);
    expect(payload.accounts).toEqual([]);
    expect(payload.totals).toEqual({
      count: 0,
      monthly: 0,
      paidLast12: 0,
      renewalsSoon: 0,
      documents: 0,
    });
  });

  it("lists policies with documents, matched payments and renewal flags", () => {
    const payload = ins.listInsurance(ws, today);
    expect(payload.policies.map((policy) => policy.id)).toEqual([policyId, archivedId]);

    const policy = payload.policies[0];
    expect(policy).toMatchObject({
      id: policyId,
      name: "Home policy",
      beneficiary: "The estate",
      archived: false,
      renewalSoon: true,
      payments: { last12: 120, count: 1, lastDate: "2026-06-01", lastAmount: 120 },
    });
    expect(policy.documents.map((document) => document.id).sort()).toEqual(
      [docA.id, docB.id].sort(),
    );
    expect(payload.policies.at(-1)).toMatchObject({ id: archivedId, archived: true });

    expect(payload.totals).toEqual({
      count: 1,
      monthly: 100,
      paidLast12: 120,
      renewalsSoon: 1,
      documents: 2,
    });
    expect(payload.accounts).toEqual(
      expect.arrayContaining(["1000", "2000", "3000", "4000", "9000", "9500", "9999"]),
    );
  });

  it("groups charges no active policy explains, largest first", () => {
    const payload = ins.listInsurance(ws, today);
    expect(payload.unlinked.map((charge) => charge.total)).toEqual([80, 60, 40]);
    expect(payload.unlinked[0]).toMatchObject({
      description: "הפניקס premium",
      account: "2000",
      count: 1,
    });
    expect(
      payload.unlinked.some(
        (charge) => charge.description === "הפניקס premium" && charge.account === "1000",
      ),
    ).toBe(false);
    expect(payload.unlinked.some((charge) => charge.description === "Groceries")).toBe(false);
  });
});

describe("insurance policies", () => {
  it("inserts, updates and scopes policy writes", () => {
    const id = ins.upsertInsurancePolicy(ws, {
      name: "Update me",
      kind: "other",
      provider: null,
      monthlyPremium: 10,
    })!;
    expect(id).toBeGreaterThan(0);

    expect(
      ins.upsertInsurancePolicy(ws, {
        id,
        name: "Updated policy",
        kind: "travel",
        provider: "Migdal",
        monthlyPremium: 25,
        renewalMonth: "2027-01",
        insured: "Household",
        notes: "updated",
        archived: true,
      }),
    ).toBe(id);
    expect(ins.listInsurance(ws, today).policies.find((policy) => policy.id === id)).toMatchObject({
      name: "Updated policy",
      kind: "travel",
      provider: "Migdal",
      monthlyPremium: 25,
      archived: true,
    });

    expect(
      ins.upsertInsurancePolicy(ws, {
        id: 999_999,
        name: "Missing",
        kind: "other",
        provider: null,
        monthlyPremium: 1,
      }),
    ).toBeNull();
    expect(
      ins.upsertInsurancePolicy(other, {
        id,
        name: "Foreign",
        kind: "other",
        provider: null,
        monthlyPremium: 1,
      }),
    ).toBeNull();

    expect(ins.deleteInsurancePolicy(other, id)).toBe(false);
    expect(ins.deleteInsurancePolicy(ws, id)).toBe(true);
    expect(ins.deleteInsurancePolicy(ws, id)).toBe(false);
  });

  it("sanitizes document names but keeps readable letters", () => {
    const safe = ins.safeFileName('a/b:c*?"<>|.pdf');
    expect(safe).not.toMatch(/[\\/:*?"<>|]/);
    expect(safe).not.toMatch(/\.pdf$/);
    expect(ins.safeFileName("")).toBe("document");
    expect(ins.safeFileName("ביטוח.pdf")).toBe("ביטוח");
  });
});

describe("insurance documents", () => {
  it("validates policy ownership, mime, size and empty files", () => {
    expect(
      ins.addInsuranceDocument(ws, 999_999, {
        name: "missing.pdf",
        mime: "application/pdf",
        data: Buffer.from("x"),
      }),
    ).toBeNull();
    expect(
      ins.addInsuranceDocument(other, policyId, {
        name: "foreign.pdf",
        mime: "application/pdf",
        data: Buffer.from("x"),
      }),
    ).toBeNull();
    expect(
      ins.addInsuranceDocument(ws, policyId, {
        name: "bad.html",
        mime: "text/html",
        data: Buffer.from("<p>x</p>"),
      }),
    ).toBeNull();
    expect(
      ins.addInsuranceDocument(ws, policyId, {
        name: "empty.pdf",
        mime: "application/pdf",
        data: Buffer.alloc(0),
      }),
    ).toBeNull();
    expect(
      ins.addInsuranceDocument(ws, policyId, {
        name: "huge.pdf",
        mime: "application/pdf",
        data: Buffer.alloc(ins.MAX_INSURANCE_FILE + 1),
      }),
    ).toBeNull();
  });

  it("reads a document and resolves only files inside its policy folder", () => {
    expect(ins.getInsuranceDocument(ws, docA.id)).toMatchObject({ id: docA.id });
    expect(ins.getInsuranceDocument(other, docA.id)).toBeNull();
    expect(ins.getInsuranceDocument(ws, 999_999)).toBeNull();

    expect(ins.insuranceDocumentFile(ws, docA)).toBeTruthy();
    expect(ins.insuranceDocumentFile(ws, { ...docA, fileName: "../outside.pdf" })).toBeNull();
    expect(ins.insuranceDocumentFile(ws, { ...docA, fileName: "not-on-disk.pdf" })).toBeNull();
  });

  it("changes a document kind and only accepts a claim status on a claim", () => {
    expect(ins.setInsuranceDocumentKind(other, docB.id, "claim")).toBe(false);
    expect(ins.setInsuranceDocumentKind(ws, 999_999, "claim")).toBe(false);
    expect(ins.setInsuranceDocumentKind(ws, docB.id, "claim")).toBe(true);

    expect(ins.setInsuranceDocumentClaimStatus(ws, docA.id, "approved")).toBe(false);
    expect(ins.setInsuranceDocumentClaimStatus(other, docB.id, "approved")).toBe(false);
    expect(ins.setInsuranceDocumentClaimStatus(ws, 999_999, "approved")).toBe(false);
    expect(ins.setInsuranceDocumentClaimStatus(ws, docB.id, "approved")).toBe(true);
    expect(ins.getInsuranceDocument(ws, docB.id)).toMatchObject({
      kind: "claim",
      claimStatus: "approved",
    });
  });

  it("does not show a soft-deleted premium as an unlinked charge", () => {
    const insuranceId = (
      db
        .prepare("SELECT id FROM categories WHERE workspace_id = ? AND name = ?")
        .get(ws, "Insurance") as { id: number }
    ).id;
    const id = insertTxn({
      date: "2026-06-05",
      amount: -25,
      description: "soft deleted premium",
      account: "5000",
      categoryId: insuranceId,
    });
    expect(ins.listInsurance(ws, today).unlinked.some((charge) => charge.total === 25)).toBe(true);

    db.prepare("UPDATE transactions SET deleted_at = '2026-06-06' WHERE id = ?").run(id);
    expect(ins.listInsurance(ws, today).unlinked.some((charge) => charge.total === 25)).toBe(false);
  });

  it("deletes a document and its file, and refuses a missing or foreign row", () => {
    expect(ins.deleteInsuranceDocument(other, docB.id)).toBe(false);
    expect(ins.deleteInsuranceDocument(ws, 999_999)).toBe(false);
    const file = ins.insuranceDocumentFile(ws, docB);
    expect(file).toBeTruthy();
    expect(ins.deleteInsuranceDocument(ws, docB.id)).toBe(true);
    expect(fs.existsSync(file!)).toBe(false);
    expect(ins.getInsuranceDocument(ws, docB.id)).toBeNull();
    expect(ins.deleteInsuranceDocument(ws, docB.id)).toBe(false);
  });
});
