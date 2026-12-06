import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { NormalizedRow } from "@/lib/import/types";

let getDb: typeof import("@/server/db/index").getDb;
let resolveAccount: typeof import("@/server/db/queries/accounts").resolveAccount;
let createLegacySyncRun: typeof import("@/server/db/queries/imports").createLegacySyncRun;
let previewImport: typeof import("@/server/lib/import/preview").previewImport;
let getAllCategories: typeof import("@/server/db/queries/categories").getAllCategories;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-preview-branch-"));
  getDb = (await import("@/server/db/index")).getDb;
  ({ resolveAccount } = await import("@/server/db/queries/accounts"));
  ({ createLegacySyncRun } = await import("@/server/db/queries/imports"));
  ({ previewImport } = await import("@/server/lib/import/preview"));
  ({ getAllCategories } = await import("@/server/db/queries/categories"));
});

const row = (overrides: Record<string, unknown> = {}) => ({
  rowIndex: 1,
  date: "2024-05-05",
  processedDate: "2024-05-05",
  description: "Branch row",
  amount: 100,
  kind: "expense" as const,
  signedAmount: -100,
  refund: false,
  accountId: 1,
  categoryId: null,
  categorySource: "none" as const,
  tags: [] as string[],
  owner: null,
  businessSharePct: 0,
  memo: null,
  originalAmount: 100,
  originalCurrency: "ILS",
  installmentNumber: null,
  installmentTotal: null,
  identifier: null,
  balance: null,
  kindSource: "sign" as const,
  confidence: 0.9,
  reasons: [] as NormalizedRow["reasons"],
  ...overrides,
});

function account(provider: string, number: string) {
  return resolveAccount(1, {
    provider,
    kind: "bank",
    number,
    label: `Preview ${number}`,
    create: true,
  })!.account;
}

function insertStored(input: {
  accountId: number;
  accountNumber: string;
  date: string;
  description: string;
  amount: number;
  kind?: "expense" | "income" | "transfer";
}) {
  const run = createLegacySyncRun(1, "preview");
  getDb()
    .prepare(
      `INSERT INTO transactions
         (workspace_id, account_number, account_id, date, processed_date, original_amount,
          original_currency, charged_amount, description, type, status, provider, sync_run_id,
          dedup_hash, dedup_sequence, kind)
       VALUES (1, ?, ?, ?, ?, ?, 'ILS', ?, ?, 'normal', 'completed', 'leumi', ?, ?, 0, ?)`,
    )
    .run(
      input.accountNumber,
      input.accountId,
      input.date,
      input.date,
      input.amount,
      input.amount,
      input.description,
      run,
      `stored-${input.accountId}-${input.date}-${input.description}`,
      input.kind ?? "expense",
    );
}

function insertRule(value: string, kind: string | null, categoryId: number | null) {
  return Number(
    getDb()
      .prepare(
        "INSERT INTO rules (workspace_id, field, op, value, category_id, kind) VALUES (1, 'merchant', 'contains', ?, ?, ?)",
      )
      .run(value, categoryId, kind).lastInsertRowid,
  );
}

describe("preview account handling", () => {
  it("reports every row as an error when there is no destination account", () => {
    const rows = [row({ rowIndex: 1, accountId: 1 }), row({ rowIndex: 2, accountId: 1 })];
    for (const accountId of [null, 999_999]) {
      const result = previewImport(1, accountId, rows);
      expect(result.summary.errors).toBe(2);
      expect(result.summary.ready).toBe(0);
      expect(result.rows.every((r) => r.status === "error" && r.code === "accountMissing")).toBe(
        true,
      );
    }
  });

  it("returns an empty summary for no rows", () => {
    const acc = account("leumi", "preview-empty");
    const result = previewImport(1, acc.id, []);
    expect(result.rows).toEqual([]);
    expect(result.summary).toMatchObject({ ready: 0, errors: 0, byAccount: [] });
  });
});

describe("preview statuses and summary", () => {
  it("mixes transfer, refund, income, repeated, fatal and possible-duplicate rows", () => {
    const acc = account("leumi", "preview-mixed");
    insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-05-04",
      description: "Coffee Shop TLV",
      amount: -100,
    });

    const result = previewImport(1, acc.id, [
      row({
        rowIndex: 1,
        accountId: acc.id,
        description: "Transfer Out",
        amount: 30,
        kind: "transfer",
        signedAmount: -30,
      }),
      row({
        rowIndex: 2,
        accountId: acc.id,
        description: "Refund Shop",
        amount: 50,
        refund: true,
        signedAmount: 50,
      }),
      row({
        rowIndex: 3,
        accountId: acc.id,
        description: "Salary",
        amount: 500,
        kind: "income",
        signedAmount: 500,
      }),
      row({
        rowIndex: 4,
        accountId: acc.id,
        description: "",
        amount: 10,
        signedAmount: -10,
      }),
      row({
        rowIndex: 5,
        accountId: acc.id,
        description: "Coffee Shop TLV Center",
        date: "2024-05-05",
        amount: 100,
        signedAmount: -100,
      }),
      row({
        rowIndex: 6,
        accountId: acc.id,
        description: "Refund Shop",
        amount: 50,
        refund: true,
        signedAmount: 50,
      }),
    ]);

    expect(result.rows.map((r) => r.status)).toEqual([
      "valid",
      "valid",
      "valid",
      "error",
      "possibleDuplicate",
      "valid",
    ]);
    expect(result.rows[3]).toMatchObject({ status: "error", code: "descriptionMissing" });
    expect(result.rows[4].reasons.map((r) => r.code)).toContain("possibleDuplicate");
    expect(result.rows[5].reasons.map((r) => r.code)).toContain("repeated");
    expect(result.summary).toMatchObject({
      ready: 4,
      duplicates: 0,
      possibleDuplicates: 1,
      errors: 1,
      transfers: 30,
      income: 500,
      expenses: -100,
      net: 600,
    });
    expect(result.summary.needsReview).toBeGreaterThan(0);
    expect(result.summary.autoCategorized).toBeGreaterThan(0);
    expect(result.summary.byAccount).toEqual([{ accountId: acc.id, count: 4, net: 570 }]);
  });

  it("flags a valid row whose reasons ask for review", () => {
    const acc = account("leumi", "preview-review");
    const result = previewImport(1, acc.id, [
      row({
        rowIndex: 1,
        accountId: acc.id,
        description: "Sign ambiguous shop",
        reasons: [{ code: "signAmbiguous" }],
      }),
    ]);
    expect(result.summary.needsReview).toBe(1);
  });

  it("marks a stored identical row as a duplicate", () => {
    const acc = account("leumi", "preview-duplicate");
    insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-06-01",
      description: "Same Shop",
      amount: -100,
    });
    const result = previewImport(1, acc.id, [
      row({
        rowIndex: 1,
        accountId: acc.id,
        date: "2024-06-01",
        description: "Same Shop",
      }),
    ]);
    expect(result.summary.duplicates).toBe(1);
    expect(result.rows[0]).toMatchObject({ status: "duplicate", code: "duplicate" });
    expect(result.rows[0].reasons.map((r) => r.code)).toContain("duplicate");
  });

  it("applies a rule kind unless the user chose the kind", () => {
    const acc = account("leumi", "preview-rules");
    const kindRule = insertRule("Rule kind merchant", "income", null);
    const categoryRule = insertRule(
      "Rule category merchant",
      null,
      getAllCategories(1, "expense")[0].id,
    );
    try {
      const result = previewImport(1, acc.id, [
        row({ rowIndex: 1, accountId: acc.id, description: "Rule kind merchant" }),
        row({
          rowIndex: 2,
          accountId: acc.id,
          description: "Rule kind merchant",
          kindSource: "user",
        }),
        row({ rowIndex: 3, accountId: acc.id, description: "Rule category merchant" }),
      ]);
      expect(result.rows[0]).toMatchObject({ kind: "income", kindSource: "rule" });
      expect(result.rows[1]).toMatchObject({ kind: "expense", kindSource: "user" });
      expect(result.rows[2]).toMatchObject({ kind: "expense", kindSource: "sign" });
    } finally {
      getDb().prepare("DELETE FROM rules WHERE id IN (?, ?)").run(kindRule, categoryRule);
    }
  });

  it("resolves valid and unknown category ids", () => {
    const acc = account("leumi", "preview-categories");
    const category = getAllCategories(1, "expense").find((c) => c.kind === "expense")!;
    const result = previewImport(1, acc.id, [
      row({
        rowIndex: 1,
        accountId: acc.id,
        description: "Categorized shop",
        categoryId: category.id,
        categorySource: "user",
      }),
      row({
        rowIndex: 2,
        accountId: acc.id,
        description: "Unknown category shop",
        categoryId: 999_999,
        categorySource: "user",
      }),
    ]);
    expect(result.rows[0].categoryId).toBe(category.id);
    expect(result.rows[0].categorySource).toBe("user");
    expect(result.rows[1].reasons.map((r) => r.code)).toContain("categoryUnknown");
  });
});
