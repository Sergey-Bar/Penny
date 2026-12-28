import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// L3: transaction query edge cases. The happy paths are covered by transactions-queries.test.ts;
// these tests pin the filters, wildcard escaping, pagination guards and reversible delete rules
// that decide what the dashboard and review inbox see.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-txn-edges-"));

let db: Database.Database;
let t: typeof import("@/server/db/queries/transactions");
let ws = 0;
let other = 0;
let ingest = 0;
let runId = 0;
let ingestRun = 0;
let credentialId = 0;
let cardCredentialId = 0;
let groceryId = 0;
let otherWorkspaceCategoryId = 0;
let seq = 0;
const ids: Record<string, number> = {};
const from = "2026-01-01";
const to = "2026-01-31";

type Insert = {
  workspace?: number;
  account: string;
  date: string;
  amount: number;
  description: string;
  kind?: "expense" | "income" | "transfer";
  provider?: string;
  credentialId?: number | null;
  categoryId?: number | null;
  needsReview?: boolean;
  excluded?: boolean;
  status?: "completed" | "pending";
  installmentNumber?: number | null;
  installmentTotal?: number | null;
  owner?: string | null;
  identifier?: string | null;
  deletedAt?: string | null;
  run?: number;
};

function insert(input: Insert): number {
  return Number(
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, credential_id,
            sync_run_id, dedup_hash, kind, category_id, needs_review, is_excluded, owner, identifier,
            installment_number, installment_total, deleted_at)
         VALUES (?, ?, ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.workspace ?? ws,
        input.account,
        input.date,
        input.date,
        input.amount,
        input.amount,
        input.description,
        input.status ?? "completed",
        input.provider ?? "leumi",
        input.credentialId ?? null,
        input.run ?? runId,
        `edge-${input.workspace ?? ws}-${seq++}`,
        input.kind ?? (input.amount > 0 ? "income" : "expense"),
        input.categoryId ?? null,
        input.needsReview ? 1 : 0,
        input.excluded ? 1 : 0,
        input.owner ?? null,
        input.identifier ?? null,
        input.installmentNumber ?? null,
        input.installmentTotal ?? null,
        input.deletedAt ?? null,
      ).lastInsertRowid,
  );
}

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  t = await import("@/server/db/queries/transactions");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  const { ensureCategory } = await import("@/server/db/queries/categories");
  ws = createWorkspace("Edges").id;
  other = createWorkspace("Other edges").id;
  ingest = createWorkspace("Ingest edges").id;
  groceryId = ensureCategory(ws, "Groceries", "cart", "expense").id;
  const incomeId = ensureCategory(ws, "Salary", "briefcase", "income").id;
  otherWorkspaceCategoryId = ensureCategory(other, "Elsewhere", "circle", "expense").id;

  credentialId = Number(
    db
      .prepare(
        `INSERT INTO bank_credentials (workspace_id, provider, credentials_encrypted, iv, auth_tag)
         VALUES (?, 'leumi', ?, ?, ?)`,
      )
      .run(ws, Buffer.from("x"), Buffer.from("y"), Buffer.from("z")).lastInsertRowid,
  );
  cardCredentialId = Number(
    db
      .prepare(
        `INSERT INTO bank_credentials (workspace_id, provider, credentials_encrypted, iv, auth_tag)
         VALUES (?, 'max', ?, ?, ?)`,
      )
      .run(ws, Buffer.from("x"), Buffer.from("y"), Buffer.from("z")).lastInsertRowid,
  );
  runId = Number(
    db
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  ingestRun = Number(
    db
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ingest).lastInsertRowid,
  );

  ids.grocery = insert({
    account: "1001",
    date: "2026-01-10",
    amount: -100,
    description: "Supermarket 100%",
    categoryId: groceryId,
    credentialId,
    owner: "dana",
  });
  ids.cafe = insert({
    account: "1002",
    date: "2026-01-11",
    amount: -40,
    description: "Cafe_50%",
    provider: "max",
    credentialId: cardCredentialId,
  });
  ids.salary = insert({
    account: "1001",
    date: "2026-01-05",
    amount: 1_000,
    description: "Salary",
    kind: "income",
    categoryId: incomeId,
    credentialId,
  });
  ids.transfer = insert({
    account: "1001",
    date: "2026-01-06",
    amount: -200,
    description: "Card payment",
    kind: "transfer",
    credentialId,
  });
  ids.hidden = insert({
    account: "1002",
    date: "2026-01-12",
    amount: -30,
    description: "Hidden",
    provider: "max",
    credentialId: cardCredentialId,
    excluded: true,
  });
  ids.deleted = insert({
    account: "1001",
    date: "2026-01-13",
    amount: -20,
    description: "Deleted",
    credentialId,
    deletedAt: "2026-01-13 10:00:00",
  });
  ids.pending = insert({
    account: "1001",
    date: "2026-01-14",
    amount: -15,
    description: "Pending",
    credentialId,
    status: "pending",
  });
  ids.installment = insert({
    account: "1002",
    date: "2026-01-15",
    amount: -90,
    description: "Phone",
    provider: "max",
    credentialId: cardCredentialId,
    categoryId: groceryId,
    installmentNumber: 2,
    installmentTotal: 12,
  });
  ids.cafeX = insert({
    account: "1002",
    date: "2026-01-16",
    amount: -50,
    description: "CafeX",
    provider: "max",
    credentialId: cardCredentialId,
  });
  ids.flagged = insert({
    account: "1002",
    date: "2026-01-17",
    amount: -70,
    description: "Flagged",
    provider: "max",
    credentialId: cardCredentialId,
    needsReview: true,
  });
});

describe("transaction filters", () => {
  it("returns nothing outside the requested range", () => {
    const page = t.queryTransactions(ws, { from: "2025-01-01", to: "2025-01-31" } as never);
    expect(page).toEqual({ transactions: [], total: 0 });
  });

  it("treats % and _ in a search as literal characters", () => {
    const percent = t.queryTransactions(ws, { search: "100%", limit: 10 } as never);
    expect(percent.transactions.map((r) => r.id)).toEqual([ids.grocery]);

    const underscore = t.queryTransactions(ws, { search: "Cafe_", limit: 10 } as never);
    expect(underscore.transactions.map((r) => r.description)).toEqual(["Cafe_50%"]);
  });

  it("filters by one category, many categories and kind", () => {
    const one = t.queryTransactions(ws, { from, to, category: groceryId, limit: 10 } as never);
    expect(one.transactions.every((r) => r.categoryId === groceryId)).toBe(true);

    const many = t.queryTransactions(ws, {
      from,
      to,
      categoryIds: [groceryId],
      limit: 10,
    } as never);
    expect(many.transactions.map((r) => r.id).sort()).toEqual(
      [ids.grocery, ids.installment].sort(),
    );

    const emptyIds = t.queryTransactions(ws, {
      from,
      to,
      categoryIds: [],
      category: groceryId,
      limit: 10,
    } as never);
    expect(emptyIds.transactions).toHaveLength(2);

    const income = t.queryTransactions(ws, { from, to, kind: "income" } as never);
    expect(income.transactions.map((r) => r.id)).toEqual([ids.salary]);
    const expenses = t.queryTransactions(ws, { from, to, kind: "expense", limit: 50 } as never);
    expect(expenses.transactions.some((r) => r.kind === "income")).toBe(false);
  });

  it("filters by provider, credential, account, tag, trash and review state", () => {
    const byProvider = t.queryTransactions(ws, {
      from,
      to,
      provider: "max",
      limit: 50,
    } as never);
    expect(byProvider.transactions.every((r) => r.provider === "max")).toBe(true);

    const byCredentials = t.queryTransactions(ws, {
      from,
      to,
      credentialIds: [cardCredentialId],
      limit: 50,
    } as never);
    expect(byCredentials.transactions.every((r) => r.credentialId === cardCredentialId)).toBe(true);
    const legacyCredential = t.queryTransactions(ws, {
      from,
      to,
      credentialId,
      limit: 50,
    } as never);
    expect(legacyCredential.transactions.every((r) => r.credentialId === credentialId)).toBe(true);

    const account = t.queryTransactions(ws, {
      from,
      to,
      accountNumber: "1001",
      limit: 50,
    } as never);
    expect(account.transactions.every((r) => r.accountNumber === "1001")).toBe(true);

    t.setTransactionTags(ws, ids.grocery, ["family"]);
    const tagged = t.queryTransactions(ws, { from, to, tag: "family" } as never);
    expect(tagged.transactions.map((r) => r.id)).toEqual([ids.grocery]);

    const hidden = t.queryTransactions(ws, {
      from,
      to,
      hiddenOnly: true,
    } as never);
    expect(hidden.transactions.map((r) => r.id)).toEqual([ids.hidden]);

    const review = t.queryTransactions(ws, {
      from,
      to,
      needsReview: true,
      limit: 50,
    } as never);
    const reviewIds = review.transactions.map((r) => r.id);
    expect(reviewIds).toContain(ids.flagged);
    expect(reviewIds).toContain(ids.cafe);
    expect(reviewIds).not.toContain(ids.hidden);
    expect(reviewIds).not.toContain(ids.transfer);
  });

  it("matches the row owner or the account default owner", () => {
    const owned = t.queryTransactions(ws, {
      from,
      to,
      owner: { id: "dana", accounts: ["1002"] },
      limit: 50,
    } as never);
    const ownedIds = owned.transactions.map((r) => r.id);
    expect(ownedIds).toContain(ids.grocery);
    expect(ownedIds).toContain(ids.cafe);
    expect(ownedIds).not.toContain(ids.salary);
  });

  it("clamps limits and offsets and falls back from an unknown sort", () => {
    const zero = t.queryTransactions(ws, { from, to, limit: 0 } as never);
    expect(zero.transactions).toHaveLength(1);

    const huge = t.queryTransactions(ws, { from, to, limit: 999 } as never);
    expect(huge.transactions.length).toBeLessThanOrEqual(200);

    const nan = t.queryTransactions(ws, {
      from,
      to,
      limit: Number.NaN,
      offset: Number.NaN,
    } as never);
    expect(nan.transactions.length).toBeGreaterThan(0);

    const allowed = t.queryTransactions(ws, {
      from,
      to,
      sort: "charged_amount",
      order: "asc",
      limit: 3,
    } as never);
    expect(allowed.transactions).toHaveLength(3);
    expect(allowed.transactions[0].chargedAmount).toBeLessThanOrEqual(
      allowed.transactions[1].chargedAmount,
    );

    const fallback = t.queryTransactions(ws, {
      from,
      to,
      sort: "not-a-field",
      limit: 2,
    } as never);
    expect(fallback.transactions[0].date >= fallback.transactions[1].date).toBe(true);
  });
});

describe("summary and review helpers", () => {
  it("returns an empty summary for a period with no rows", () => {
    const summary = t.getTransactionsSummary(ws, "2024-01-01", "2024-01-31");
    expect(summary.income).toEqual({ total: 0, count: 0, largest: null });
    expect(summary.expense).toEqual({ total: 0, count: 0, largest: null });
    expect(summary.topMerchants).toEqual([]);
    expect(summary.pendingReviewCount).toBe(0);
  });

  it("summarises by kind and applies credential filters", () => {
    const all = t.getTransactionsSummary(ws, from, to);
    expect(all.income.total).toBe(1_000);
    expect(all.expense.total).toBeGreaterThan(0);
    expect(all.income.largest?.id).toBe(ids.salary);
    expect(all.expense.largest?.id).toBe(ids.grocery);
    expect(all.net).toBe(all.income.total - all.expense.total);

    const onlyCard = t.getTransactionsSummary(ws, from, to, {
      credentialIds: [cardCredentialId],
    });
    expect(onlyCard.income.count).toBe(0);
    expect(onlyCard.expense.count).toBeGreaterThan(0);
    const legacy = t.getTransactionsSummary(ws, from, to, { credentialId });
    expect(legacy.income.count).toBe(1);
  });

  it("keeps soft-deleted rows out of the summary and the review counts", () => {
    const before = t.getTransactionsSummary(ws, from, to);
    const reviewBefore =
      t.getNeedsReviewCountByCategory(ws, from, to).find((row) => row.categoryId === groceryId)
        ?.count ?? 0;

    const id = insert({
      account: "1001",
      date: "2026-01-19",
      amount: -25,
      description: "Soft-deleted summary row",
      credentialId,
      categoryId: groceryId,
      needsReview: true,
    });
    const withRow = t.getTransactionsSummary(ws, from, to);
    expect(withRow.expense.total - before.expense.total).toBe(25);
    expect(withRow.expense.count - before.expense.count).toBe(1);

    t.softDeleteTransaction(ws, id);
    const after = t.getTransactionsSummary(ws, from, to);
    expect(after.expense.total).toBe(before.expense.total);
    expect(after.expense.count).toBe(before.expense.count);
    expect(
      t.getNeedsReviewCountByCategory(ws, from, to).find((row) => row.categoryId === groceryId)
        ?.count ?? 0,
    ).toBe(reviewBefore);

    expect(t.restoreTransaction(ws, id)).toBe(true);
  });

  it("returns no categorization rows for an empty id list and skips generic descriptions", async () => {
    expect(t.getTransactionsForCategorization(ws, [])).toEqual([]);
    const generic = await import("@/server/lib/generic-descriptions");
    generic.addGenericPattern(ws, "cafe");
    expect(t.getTransactionsForCategorization(ws, [ids.cafe]).some((r) => r.id === ids.cafe)).toBe(
      false,
    );
    generic.removeGenericPattern(ws, "cafe");
  });

  it("protects a user category from batch AI updates and stores reasons", () => {
    t.updateTransactionCategory(ws, ids.cafe, groceryId, "user");
    t.batchUpdateCategories(ws, [
      {
        id: ids.cafe,
        categoryId: otherWorkspaceCategoryId,
        origin: "ai",
        confidence: 0.9,
        reasons: { because: "test" },
      },
    ]);
    expect(t.getTransactionContext(ws, ids.cafe)?.categoryId).toBe(groceryId);

    t.batchUpdateCategories(ws, [
      {
        id: ids.cafeX,
        categoryId: groceryId,
        origin: "ai",
        aiConfidence: 0.4,
        reasons: "plain reason",
      },
    ]);
    expect(t.getTransactionContext(ws, ids.cafeX)?.categoryId).toBe(groceryId);

    t.updateTransactionCategory(other, ids.grocery, otherWorkspaceCategoryId, "user");
    expect(t.getTransactionContext(ws, ids.grocery)?.categoryId).toBe(groceryId);

    t.batchUpdateCategories(ws, [
      { id: ids.pending, categoryId: groceryId, origin: null, confidence: null, reasons: null },
    ]);
    expect(t.getTransactionContext(ws, ids.pending)?.categoryId).toBe(groceryId);
  });

  it("updates review state and tags, including missing rows", () => {
    expect(t.setTransactionTags(ws, 999_999, ["x"])).toBe(false);
    expect(t.setTransactionTags(ws, ids.cafeX, ["one", "two"])).toBe(true);
    expect(t.getTagRows(ws).filter((r) => r.tag === "one")).toHaveLength(1);

    t.renameTag(ws, "one", "two");
    expect(t.getTagRows(ws).some((r) => r.tag === "two")).toBe(true);
    expect(t.getTagRows(ws).every((r) => r.tag !== "one")).toBe(true);
    expect(t.deleteTag(ws, "two")).toBeGreaterThan(0);

    t.setTransactionNeedsReview(ws, ids.cafeX, true);
    t.batchSetNeedsReview(ws, []);
    t.batchSetNeedsReview(ws, [{ id: ids.cafeX, needsReview: false }]);
    expect(t.getTransactionContext(ws, ids.cafeX)).not.toBeNull();
    expect(t.getTransactionContext(ws, 999_999)).toBeNull();
  });
});

describe("ingestion identity and file imports", () => {
  const raw = {
    accountNumber: "5000",
    date: "2026-02-01",
    processedDate: "2026-02-01",
    originalAmount: -12,
    originalCurrency: "ILS",
    chargedAmount: -12,
    description: "Coffee",
    type: "normal" as const,
    status: "completed" as const,
  };

  it("inserts a pending row and completes it in place", async () => {
    const pending = await t.insertTransactions(
      ingest,
      [{ ...raw, status: "pending" }],
      "leumi",
      credentialId,
      ingestRun,
    );
    expect(pending).toEqual({ added: 1, updated: 0 });

    const completed = await t.insertTransactions(
      ingest,
      [{ ...raw, status: "completed" }],
      "leumi",
      credentialId,
      ingestRun,
    );
    expect(completed).toEqual({ added: 0, updated: 1 });
    const rows = t.queryTransactions(ingest, { from: "2026-02-01", to: "2026-02-28" } as never);
    expect(rows.transactions).toHaveLength(1);
    expect(rows.transactions[0].status).toBe("completed");
  });

  it("reuses a cached account and falls back to a legacy hash when accounts are ambiguous", async () => {
    const first = await t.insertTransactions(
      ingest,
      [
        { ...raw, accountNumber: "6000", description: "One" },
        { ...raw, accountNumber: "6000", description: "Two" },
      ],
      "leumi",
      credentialId,
      ingestRun,
    );
    expect(first.added).toBe(2);

    for (const currency of ["ILS", "USD"]) {
      db.prepare(
        `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
         VALUES (?, 'leumi', 'bank', '7000', ?, ?)`,
      ).run(ingest, `Ambiguous ${currency}`, currency);
    }
    const ambiguous = await t.insertTransactions(
      ingest,
      [{ ...raw, accountNumber: "7000", description: "Ambiguous" }],
      "leumi",
      credentialId,
      ingestRun,
    );
    expect(ambiguous.added).toBe(1);
    expect(
      db
        .prepare(
          "SELECT account_id AS accountId FROM transactions WHERE workspace_id = ? AND description = 'Ambiguous'",
        )
        .get(ingest),
    ).toMatchObject({ accountId: null });
  });

  it("keeps only copies whose identifier does not already exist under another hash", async () => {
    expect(t.withoutKnownIdentifiers(ingest, credentialId, "leumi", [raw])).toEqual([raw]);

    const known = { ...raw, accountNumber: "8000", identifier: "abc" };
    await t.insertTransactions(ingest, [known], "leumi", credentialId, ingestRun);
    expect(t.withoutKnownIdentifiers(ingest, credentialId, "leumi", [raw, known])).toHaveLength(2);
    expect(t.withoutKnownIdentifiers(ingest, credentialId, "leumi", [known])).toHaveLength(1);
    expect(
      t.withoutKnownIdentifiers(ingest, credentialId, "leumi", [
        { ...known, description: "Different", chargedAmount: -99, originalAmount: -99 },
      ]),
    ).toHaveLength(0);
  });

  it("imports, lists, flags and undoes a statement batch", async () => {
    const rows = [
      { date: "2026-03-01", description: "Shop", amount: -50, seq: 0 },
      { date: "2026-03-02", description: "Refund", amount: 20, seq: 1 },
    ];
    const first = await t.insertFileImport(ws, "9000", rows, "card", "march.csv");
    expect(first.added).toBe(2);

    const again = await t.insertFileImport(ws, "9000", rows, "card");
    expect(again.added).toBe(0);

    const listed = t.listFileImports(ws);
    expect(listed.some((file) => file.id === first.batchId)).toBe(true);
    expect(t.countBatchCategories(ws, first.batchId)).toEqual({ total: 2, categorized: 0 });
    expect(t.flagBatchForReview(ws, first.batchId)).toBe(2);
    expect(
      (await t.storedForImport(ws, "9000", "2026-03-01", "2026-03-02")).length,
    ).toBeGreaterThan(0);

    expect(t.deleteFileImport(ws, first.batchId)).toBe(2);
    expect(t.countBatchCategories(ws, first.batchId).total).toBe(0);
  });

  it("returns no stored rows for a matched statement account with no history", async () => {
    for (const currency of ["ILS", "USD"]) {
      db.prepare(
        `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
         VALUES (?, 'file', 'bank', '9100', ?, ?)`,
      ).run(ws, `File ${currency}`, currency);
    }
    expect(await t.storedForImport(ws, "9100", "2026-03-01", "2026-03-31", "bank")).toEqual([]);
  });
});

describe("cash, settle and trash", () => {
  it("creates one cash run and deletes only cash rows", () => {
    const first = t.insertCashExpense(ws, 12.5, "Coffee", "2026-01-20", null);
    const second = t.insertCashExpense(ws, 5, "Bus", "2026-01-21", "dana");
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(0);
    expect(
      db
        .prepare("SELECT COUNT(*) AS n FROM sync_runs WHERE workspace_id = ? AND provider = 'cash'")
        .get(ws),
    ).toMatchObject({ n: 1 });
    expect(t.deleteCashExpense(ws, first)).toBe(true);
    expect(t.deleteCashExpense(ws, first)).toBe(false);
    expect(t.deleteCashExpense(ws, second)).toBe(true);
  });

  it("adds, lists and deletes settle entries", () => {
    const id = t.addSettleEntry(ws, "Dana", "2026-01-20", -30);
    expect(t.listSettleEntries(ws).some((entry) => entry.id === id)).toBe(true);
    expect(t.deleteSettleEntry(ws, id)).toBe(true);
    expect(t.deleteSettleEntry(ws, id)).toBe(false);
  });

  it("soft deletes, restores and purges a transaction", () => {
    const id = insert({
      account: "1001",
      date: "2026-01-22",
      amount: -10,
      description: "Trash me",
      credentialId,
    });
    expect(t.softDeleteTransaction(ws, id)).toBe(true);
    expect(t.softDeleteTransaction(ws, id)).toBe(false);
    expect(t.queryTransactions(ws, { from, to, search: "Trash me" } as never).total).toBe(0);
    expect(t.listDeletedTransactions(ws).some((row) => row.id === id)).toBe(true);

    expect(t.restoreTransaction(ws, id)).toBe(true);
    expect(t.restoreTransaction(ws, id)).toBe(false);
    expect(t.listDeletedTransactions(ws).some((row) => row.id === id)).toBe(false);

    t.softDeleteTransaction(ws, id);
    db.prepare("UPDATE transactions SET deleted_at = datetime('now', '-40 days') WHERE id = ?").run(
      id,
    );
    expect(t.purgeDeletedTransactions(ws, 30)).toBeGreaterThan(0);
    expect(t.purgeDeletedTransactions(ws, 30)).toBe(0);
  });

  it("reads tags, owners, currencies, merchants, accounts and wallet rows", () => {
    t.setTransactionTags(ws, ids.grocery, ["family"]);
    t.setTransactionOwner(ws, ids.grocery, "dana");
    expect(t.getTagRows(ws).some((row) => row.tag === "family")).toBe(true);
    expect(t.getOwnerRows(ws, from, to).some((row) => row.owner === "dana")).toBe(true);
    expect(t.getCurrencyUsage(ws).some((row) => row.currency === "ILS")).toBe(true);
    expect(t.getMerchantRows(ws).some((row) => row.merchant === "Supermarket 100%")).toBe(true);
    expect(t.getAccountNumbers(ws).map((row) => row.accountNumber)).toContain("1001");
    expect(Array.isArray(t.getWalletRows(ws, from))).toBe(true);
    expect(t.getChildRows(ws, from, to).length).toBeGreaterThan(0);
  });
});

it("matches exact billed amounts, direction and ILS while preserving text search", () => {
  const base = { account: "amount-filter", date: "2025-03-09", description: "Synthetic example" };
  const debit = insert({ ...base, amount: -1234.56 });
  const credit = insert({ ...base, amount: 1234.56 });
  const fx = insert({ ...base, amount: -1234.56 });
  db.prepare("update transactions set charged_currency='USD' where id=?").run(fx);
  insert({ ...base, amount: 1234.57 });
  const text = insert({ ...base, amount: 1, description: "Ref 1234.56" });
  const find = (search: string) =>
    t
      .queryTransactions(ws, { accountNumber: base.account, search, limit: 50 })
      .transactions.map((x) => x.id)
      .sort();
  expect(find("1234.56")).toEqual([text, debit, credit, fx].sort());
  expect(find("=1,234.56")).toEqual([debit, credit, fx].sort());
  expect(find("−₪1,234.56")).toEqual([debit]);
  expect(find("+1234.56")).toEqual([credit]);
  expect(find("=1234.5")).toEqual([]);
  expect(find("Ref 1234.56")).toEqual([text]);
});

it("keeps amount matches scoped to visible rows and handles zero, aliases and malformed input", () => {
  const base = { account: "amount-scope", date: "2025-03-12", description: "Example", amount: 0 };
  const zero = insert(base);
  db.prepare("UPDATE transactions SET charged_currency = ' NIS ' WHERE id = ?").run(zero);
  insert({ ...base, workspace: other });
  insert({ ...base, deletedAt: "2025-03-15" });
  insert({ ...base, account: "private-scope" });
  const find = (search: string) =>
    t.queryTransactions(ws, {
      search,
      from: base.date,
      to: base.date,
      excludeAccountNumbers: ["private-scope"],
    });
  expect(find("0").total).toBe(1);
  expect(find("=\u200f0.00\u00a0₪").transactions.map((row) => row.id)).toEqual([zero]);
  expect(find("₪0₪").total).toBe(0);
  expect(find("=0.000").total).toBe(0);
  expect(find("0".repeat(50)).total).toBe(0);
});
