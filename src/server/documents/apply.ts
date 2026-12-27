import "server-only";

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  createInsuranceDocument,
  createManualTransactionLegacy,
  createReceipt,
  deleteImportBatch,
  deletePendingFileCleanup,
  deleteReceipt,
  failPendingFileCleanup,
  getAppSettings,
  getImportAccount,
  getInboxDocumentDetail,
  importPensionReportData,
  listAccounts,
  listImportCategories,
  listImportGenericPatterns,
  listPendingFileCleanup,
  listRules,
  lookupMerchantCategoriesBulk,
  markInboxAppliedDocument,
  receiptPathFor,
  recordInboxAudit,
  reopenInboxDocument,
  storedImportCandidates,
  transactionExists,
  upsertInsurancePolicy,
  writeDocumentStatementImport,
  type DocumentStatementRowInput,
  type ImportAccount,
  type SqlClient,
} from "@penny/db";
import { getTaxPack } from "@/lib/tax-pack";
import { isISODate } from "@penny/core/dates";
import { parsePolicyInput } from "@/server/lib/insurance-input";
import { finiteNumber, safePositiveInt } from "@/server/lib/api-input";
import { ApiError } from "@/server/lib/api-error";
import { dataDir } from "@/server/lib/data-dir";
import { computeDedupHash } from "@/server/lib/dedup";
import { normalizeMerchant } from "@/lib/merchant-normalize";
import { categorizeRow } from "@/lib/import/categorize";
import { matchStored, type DedupeRow, type StoredCandidate } from "@/lib/import/dedupe";
import { ruleKindSigned } from "@/lib/import/rule-kind";
import { isFatal, validateNormalizedRow } from "@/lib/import/validate";
import { applyRules, type RuleResult } from "@/server/rules/engine";
import { requireV3Database } from "@/server/v3/db";
import {
  reportAssetKey,
  reportAssetName,
  reportAssetType,
  reportDetails,
  type PensionReport,
} from "@/lib/pension-report";
import type { ImportCategory, ImportKind, NormalizedRow } from "@/lib/import/types";
import type {
  DocumentExtraction,
  DocumentKind,
  InboxApplyResult,
  InboxDetail,
  ProposedInsurancePolicy,
  ProposedReceipt,
  ProposedTaxForm,
  ProposedTransaction,
} from "@/lib/documents";

export interface ApproveEdits {
  accountId?: number;
  transactions?: ProposedTransaction[];
  insurancePolicy?: Partial<ProposedInsurancePolicy>;
  receipt?: Partial<ProposedReceipt>;
  taxForm?: Partial<ProposedTaxForm>;
}

const REVIEW_CODES = new Set([
  "signAmbiguous",
  "kindAmbiguous",
  "cardBillSuggested",
  "transferSuggested",
  "refundSuggested",
  "possibleDuplicate",
]);

const signedAmount = (row: ProposedTransaction) =>
  row.refund
    ? Math.abs(row.amount)
    : row.kind === "expense"
      ? -Math.abs(row.amount)
      : Math.abs(row.amount);

function normalizedRows(
  rows: ProposedTransaction[],
  accountId: number,
  confidence: number,
): NormalizedRow[] {
  return rows.map((row, index) => ({
    rowIndex: index + 1,
    date: row.date,
    processedDate: row.date,
    description: row.description.slice(0, 200),
    amount: Math.abs(row.amount),
    kind: row.refund ? "expense" : row.kind,
    signedAmount: signedAmount(row),
    refund: row.refund === true,
    accountId,
    categoryId: null,
    categorySource: "none",
    tags: [],
    owner: null,
    businessSharePct: 0,
    memo: null,
    originalAmount: null,
    originalCurrency: null,
    installmentNumber: null,
    installmentTotal: null,
    identifier: null,
    balance: null,
    kindSource: row.refund ? "user" : "default",
    confidence: row.confidence ?? confidence,
    reasons: row.refund ? [{ code: "refundSuggested", detail: "document" }] : [],
  }));
}

async function statementAccount(
  client: SqlClient,
  workspaceId: number,
  requested?: number,
): Promise<number> {
  const accounts = await listAccounts(client, String(workspaceId));
  if (requested != null) {
    const found = accounts.find((account) => account.id === requested);
    if (!found) throw new ApiError("account not found", 400, "accountMissing");
    return found.id;
  }
  if (accounts.length === 1) return accounts[0].id;
  throw new ApiError("choose an account for this statement", 400, "accountMissing");
}

interface RuleMatchForRow {
  categoryId: number | null;
  kind: ImportKind | null;
  actions: RuleResult | null;
}

async function applyStatement(
  client: SqlClient,
  workspaceId: number,
  detail: InboxDetail,
  extraction: DocumentExtraction,
  edits: ApproveEdits,
): Promise<Record<string, unknown>> {
  const transactions = edits.transactions ?? extraction.transactions ?? [];
  if (!transactions.length)
    throw new ApiError("this document has no transactions to import", 422, "noTransactions");
  const accountId = await statementAccount(client, workspaceId, edits.accountId);
  const ws = String(workspaceId);
  const account = await getImportAccount(client, ws, accountId);
  if (!account) throw new ApiError("account is required", 400, "accountMissing");

  const rowsInput = normalizedRows(transactions, accountId, extraction.confidence);
  const result = await saveStatementImport(client, ws, account, rowsInput, detail);
  return {
    added: result.added,
    duplicates: result.duplicates,
    skipped: result.skipped,
    batchId: result.batchId,
    accountId,
    transactions: transactions.length,
  };
}

async function saveStatementImport(
  client: SqlClient,
  workspaceId: string,
  account: ImportAccount,
  rowsInput: NormalizedRow[],
  detail: InboxDetail,
): Promise<{ batchId: number; added: number; duplicates: number; skipped: number }> {
  const members = (await getAppSettings(client, workspaceId)).household.members.map((m) => m.id);
  const rules = await listRules(client, workspaceId);
  const ruleMatches = new Map<number, RuleMatchForRow>();
  if (rules.length > 0) {
    rowsInput.forEach((row, index) => {
      const rule = applyRules(
        {
          description: row.description,
          chargedAmount: row.signedAmount,
          accountNumber: account.number,
        },
        rules,
      );
      if (rule)
        ruleMatches.set(index, {
          categoryId: rule.categoryId ?? null,
          kind: rule.kind ?? null,
          actions: rule,
        });
    });
  }
  const rows = rowsInput.map((row) => ({ ...row, tags: [...row.tags], reasons: [...row.reasons] }));
  rows.forEach((row, index) => {
    const rule = ruleMatches.get(index);
    if (!rule) return;
    const actions = rule.actions;
    if (actions) {
      if (actions.addTags?.length || actions.removeTags?.length) {
        const removed = new Set((actions.removeTags ?? []).map((tag) => tag.trim()));
        const tags = row.tags.filter((tag) => !removed.has(tag.trim()));
        for (const tag of actions.addTags ?? []) {
          const clean = tag.trim();
          if (clean && !tags.includes(clean)) tags.push(clean);
        }
        row.tags = tags.slice(0, 20);
      }
      if (actions.owner !== undefined) row.owner = actions.owner;
      if (actions.businessPct !== undefined) row.businessSharePct = actions.businessPct;
      if (actions.note !== undefined) row.memo = actions.note ?? "";
      if (actions.payeeName !== undefined) row.description = actions.payeeName ?? "";
    }
    if (!rule.kind) return;
    if (row.kindSource === "user") return;
    row.kind = rule.kind;
    row.kindSource = "rule";
    row.signedAmount = ruleKindSigned(row, rule.kind);
  });

  const allCategoryRows = await listImportCategories(client, workspaceId);
  const leafCategoryRows = await listImportCategories(client, workspaceId, { leavesOnly: true });
  const toCategory = (row: {
    id: number;
    name: string;
    kind: "expense" | "income";
    key: string | null;
  }): ImportCategory => ({ id: row.id, name: row.name, kind: row.kind, key: row.key });
  const categories = leafCategoryRows.map(toCategory);
  const allCategories = allCategoryRows.map(toCategory);
  const memory = await lookupMerchantCategoriesBulk(
    client,
    workspaceId,
    rows.map((row) => row.description),
  );
  const patterns = await listImportGenericPatterns(client, workspaceId);
  const memoryCategories = [...categories];
  const known = new Set(categories.map((category) => category.id));
  for (const remembered of memory.values()) {
    if (known.has(remembered.categoryId)) continue;
    const parent = allCategories.find((category) => category.id === remembered.categoryId);
    if (!parent || parent.kind !== remembered.kind) continue;
    memoryCategories.push(parent);
    known.add(parent.id);
  }
  const categoryKinds = new Map(allCategories.map((category) => [category.id, category.kind]));

  const validation = rows.map((row) =>
    validateNormalizedRow(row, {
      memberIds: members,
      categoryKind: (id) => categoryKinds.get(id) ?? null,
      accountExists: (id) => id === account.id,
    }),
  );
  const dedupeRows: DedupeRow[] = rows.map((row) => ({
    accountId: account.id,
    date: row.date,
    description: row.description,
    signedAmount: row.signedAmount,
    identifier: row.identifier,
    installmentNumber: row.installmentNumber,
    installmentTotal: row.installmentTotal,
  }));
  const dates = rows.map((row) => row.date).sort((a, b) => a.localeCompare(b));
  const stored: StoredCandidate[] = dates.length
    ? await storedImportCandidates(
        client,
        workspaceId,
        account.id,
        account.number,
        dates[0],
        dates[dates.length - 1],
      )
    : [];
  const matches = matchStored(dedupeRows, stored);
  const decisions = new Map<number, ReturnType<typeof categorizeRow>>();
  rows.forEach((row, index) => {
    const rule = ruleMatches.get(index) ?? null;
    const decision = categorizeRow(
      {
        description: row.description,
        kind: row.kind,
        refund: row.refund,
        categoryId: row.categoryId,
        ruleCategoryId: rule?.categoryId ?? null,
        memory: memory.get(row.description) ?? null,
        aiCategoryId: null,
        userGenericPatterns: patterns,
      },
      { categories, memoryCategories },
    );
    decisions.set(index, decision);
  });

  const provider =
    account.provider === "cash" || account.provider === "manual" || account.isManual
      ? "cash"
      : "file";
  const origin = provider === "cash" ? "manual" : "file";
  const hashCounts = new Map<string, number>();
  for (const candidate of stored) {
    if (!candidate.dedupHash) continue;
    const next = (candidate.dedupSequence ?? 0) + 1;
    if (next > (hashCounts.get(candidate.dedupHash) ?? 0))
      hashCounts.set(candidate.dedupHash, next);
  }

  const prepared: DocumentStatementRowInput[] = [];
  rows.forEach((row, index) => {
    const reasons = validation[index];
    if (isFatal(reasons)) {
      prepared.push({
        rowIndex: row.rowIndex,
        status: "error",
        reasonCode: reasons.find((reason) => isFatal([reason]))?.code ?? "error",
        reasonDetail: reasons.map((reason) => reason.code).join(","),
      });
      return;
    }
    const match = matches[index];
    if (match.status === "possibleDuplicate") {
      prepared.push({
        rowIndex: row.rowIndex,
        status: "skipped",
        reasonCode: "possibleDuplicate",
      });
      return;
    }
    if (match.status === "duplicate") {
      prepared.push({
        rowIndex: row.rowIndex,
        status: "duplicate",
        reasonCode: "duplicate",
        reasonDetail: match.matchedId ? `matched ${match.matchedId}` : null,
      });
      return;
    }
    const decision = decisions.get(index);
    const categoryId = row.kind === "transfer" ? null : (decision?.categoryId ?? null);
    const categorySource =
      categoryId == null
        ? null
        : decision?.source === "ai"
          ? "ai"
          : decision?.source === "user"
            ? "user"
            : null;
    const review =
      row.kind !== "transfer" &&
      (categoryId == null ||
        row.confidence < 0.7 ||
        row.reasons.some((reason) => REVIEW_CODES.has(reason.code)));
    const originalAmount = row.originalAmount ?? row.signedAmount;
    const originalCurrency = row.originalCurrency ?? account.currency;
    const legacyHash = computeDedupHash({
      accountNumber: account.number,
      date: row.date,
      originalAmount,
      originalCurrency,
      description: row.description,
      identifier: row.identifier,
      installmentNumber: row.installmentNumber,
      installmentTotal: row.installmentTotal,
    });
    const hash = computeDedupHash({
      accountNumber: account.number,
      date: row.date,
      originalAmount,
      originalCurrency,
      description: row.description,
      identifier: row.identifier,
      installmentNumber: row.installmentNumber,
      installmentTotal: row.installmentTotal,
      accountIdentity: `${account.id}:${account.provider}`,
    });
    const sequence = hashCounts.get(hash) ?? 0;
    hashCounts.set(hash, sequence + 1);
    const memoSource = row.memo ? "user" : origin === "file" ? "file" : "user";
    prepared.push({
      rowIndex: row.rowIndex,
      status: "added",
      reasonCode: null,
      transaction: {
        accountNumber: account.number,
        accountId: account.id,
        date: row.date,
        processedDate: row.processedDate || row.date,
        originalAmount,
        originalCurrency,
        chargedAmount: row.signedAmount,
        chargedCurrency: account.currency,
        description: row.description,
        memo: row.memo,
        type: row.installmentTotal != null && row.installmentTotal > 1 ? "installments" : "normal",
        identifier: row.identifier,
        installmentNumber: row.installmentNumber,
        installmentTotal: row.installmentTotal,
        categoryId,
        categorySource,
        provider,
        dedupHash: hash,
        dedupHashLegacy: legacyHash,
        dedupSequence: sequence,
        kind: row.kind,
        needsReview: review,
        businessSharePct: row.businessSharePct,
        owner: row.owner,
        origin,
        kindSource: row.kindSource,
        memoSource,
        categoryOrigin: categoryId == null ? "none" : (decision?.source ?? "none"),
        merchantKey: normalizeMerchant(row.description),
        tags: row.tags,
        excluded: ruleMatches.get(index)?.actions?.excludeFromReports === true,
      },
    });
  });

  return writeDocumentStatementImport(client, workspaceId, {
    accountId: account.id,
    origin: "document",
    fileName: detail.originalName,
    sourceFormat: detail.mime,
    groupId: `g_${crypto.randomUUID()}`,
    rows: prepared,
  });
}

async function applyPension(
  client: SqlClient,
  workspaceId: number,
  extraction: DocumentExtraction,
): Promise<Record<string, unknown>> {
  const report: PensionReport | undefined = extraction.pension;
  if (!report) throw new ApiError("this document has no pension products", 422, "noPension");
  const result = await importPensionReportData(client, String(workspaceId), {
    asOf: report.asOf,
    member: report.member,
    source: report.source,
    fileName: report.file ?? null,
    issuedAt: report.issuedAt ?? null,
    totalSavings: report.totalSavings,
    summary: { ...report.summary, agent: report.agent },
    products: report.products.map((product) => ({
      assetKey: reportAssetKey(product),
      name: reportAssetName(product),
      type: reportAssetType(product),
      balance: product.balance,
      feeDeposit: product.feeDeposit,
      feeBalance: product.feeBalance,
      regularDeposit: product.regularDeposit,
      details: reportDetails(product, report.asOf, report.member, null),
    })),
    insurance: report.insurance.map((insurance) => ({
      name: insurance.name,
      kind: insurance.kind,
      provider: insurance.provider,
      policyNumber: insurance.policyNumber,
      premium: insurance.premium,
      startDate: insurance.startDate,
      matchPattern: insurance.matchPattern,
      coverage: insurance.coverage,
      notes: insurance.notes,
    })),
  });
  return { ...result };
}

function inboxFilePath(workspaceId: number, fileName: string): string {
  const dir = path.resolve(dataDir(), "inbox", String(workspaceId));
  const file = path.resolve(dir, fileName);
  if (!file.startsWith(dir + path.sep)) throw new Error("invalid inbox path");
  return file;
}

function readInboxFile(workspaceId: number, detail: InboxDetail): Buffer | null {
  try {
    const file = inboxFilePath(workspaceId, detail.fileName);
    return fs.existsSync(file) ? fs.readFileSync(file) : null;
  } catch {
    return null;
  }
}

function policyFolder(workspaceId: number, policyId: number): string {
  return path.join(dataDir(), "policies", String(workspaceId), String(policyId));
}

async function applyInsurance(
  client: SqlClient,
  workspaceId: number,
  detail: InboxDetail,
  extraction: DocumentExtraction,
  edits: ApproveEdits,
): Promise<Record<string, unknown>> {
  const proposal = { ...extraction.insurancePolicy, ...edits.insurancePolicy };
  if (!proposal.name || proposal.monthlyPremium == null)
    throw new ApiError("a policy needs a name and a premium", 422, "badPolicy");
  const clean = parsePolicyInput({
    ...proposal,
    kind: proposal.kind ?? "other",
    paymentAccount: null,
    matchPattern: null,
    archived: false,
  });
  if (typeof clean === "string") throw new ApiError(clean, 422, "badPolicy");
  const policyId = await upsertInsurancePolicy(client, String(workspaceId), clean);
  if (policyId == null) throw new ApiError("could not save the policy", 500, "policyFailed");
  let documentId: number | null = null;
  const file = readInboxFile(workspaceId, detail);
  if (file && /^(application\/pdf|image\/)/.test(detail.mime)) {
    const document = await createInsuranceDocument(client, String(workspaceId), policyId, {
      name: detail.originalName,
      mime: detail.mime,
      size: file.length,
    });
    if (document) {
      const folder = policyFolder(workspaceId, policyId);
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, document.fileName), file);
      documentId = document.id;
    }
  }
  return { policyId, documentId };
}

async function applyReceipt(
  client: SqlClient,
  workspaceId: number,
  detail: InboxDetail,
  extraction: DocumentExtraction,
  edits: ApproveEdits,
): Promise<Record<string, unknown>> {
  const receipt = { ...extraction.receipt, ...edits.receipt };
  const merchant =
    typeof receipt.merchant === "string" ? receipt.merchant.trim().slice(0, 120) : "";
  const date = isISODate(receipt.date) ? receipt.date : null;
  const amount = finiteNumber(receipt.amount);
  if (!merchant || !date || amount == null || amount <= 0)
    throw new ApiError("a receipt needs a merchant, date and amount", 422, "badReceipt");
  let transactionId: number | null = null;
  if (receipt.transactionId != null) {
    const requested = safePositiveInt(receipt.transactionId);
    if (requested == null) throw new ApiError("invalid receipt transaction", 422, "badReceipt");
    if (await transactionExists(client, String(workspaceId), requested)) transactionId = requested;
  }
  let created = false;
  if (transactionId == null) {
    transactionId = await createManualTransactionLegacy(
      client,
      String(workspaceId),
      {
        kind: "expense",
        amount,
        date,
        description: merchant,
        account: "cash",
      },
      [],
    );
    created = true;
  }
  let receiptId: number | null = null;
  const file = readInboxFile(workspaceId, detail);
  if (file && /^(application\/pdf|image\/)/.test(detail.mime)) {
    const attached = await createReceipt(client, String(workspaceId), transactionId, {
      name: detail.originalName,
      mime: detail.mime,
      size: file.length,
    });
    if (attached) {
      const target = receiptPathFor(workspaceId, attached);
      if (target) {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, file);
      }
      receiptId = attached.id;
    }
  }
  return { transactionId, createdTransaction: created, receiptId };
}

function applyTax(extraction: DocumentExtraction, edits: ApproveEdits): Record<string, unknown> {
  const tax = { ...extraction.taxForm, ...edits.taxForm };
  if (!tax.year) throw new ApiError("this document has no tax year", 422, "badTaxForm");
  const pack = getTaxPack(tax.year);
  const sameYear = pack.year === tax.year && pack.status === "current";
  return {
    taxForm: tax,
    taxPack: {
      year: pack.year,
      checkedAt: pack.checkedAt,
      status: pack.status,
      sources: pack.sources,
    },
    note: sameYear
      ? "Checked against the year pack; nothing was filed."
      : `No ${tax.year} pack yet; the last reviewed ${pack.year} figures are shown. Nothing was filed.`,
  };
}

async function processFileCleanup(client: SqlClient, workspaceId: string): Promise<void> {
  const receiptsRoot = path.resolve(dataDir(), "receipts");
  const rows = await listPendingFileCleanup(client, workspaceId, 200);
  for (const row of rows) {
    const target = path.resolve(row.path);
    if (!target.startsWith(receiptsRoot + path.sep)) {
      await deletePendingFileCleanup(client, workspaceId, row.id);
      continue;
    }
    try {
      fs.rmSync(target, { force: true });
      await deletePendingFileCleanup(client, workspaceId, row.id);
    } catch (error) {
      await failPendingFileCleanup(
        client,
        workspaceId,
        row.id,
        error instanceof Error ? error.message.slice(0, 300) : "unlink failed",
      );
    }
  }
}

function detailAsInbox(
  row: Awaited<ReturnType<typeof getInboxDocumentDetail>>,
): InboxDetail | null {
  if (!row) return null;
  return {
    ...row,
    kind: row.kind as DocumentKind,
    status: row.status as InboxDetail["status"],
    extraction: row.extraction as DocumentExtraction | null,
    result: row.result,
  };
}

/** Undo a statement import or a receipt link; the inbox row returns to review. */
export async function undoInbox(workspaceId: number, id: number): Promise<InboxApplyResult> {
  const client = requireV3Database();
  const ws = String(workspaceId);
  const detail = detailAsInbox(await getInboxDocumentDetail(client, ws, id));
  if (!detail) throw new ApiError("document not found", 404, "notFound");
  if (detail.status !== "approved" || !detail.result)
    throw new ApiError("this document is not applied", 409, "notApplied");
  const created = { ...detail.result };
  const receiptId = Number(created.receiptId);
  if (Number.isInteger(receiptId) && receiptId > 0) await deleteReceipt(client, ws, receiptId);
  const batchId = Number(created.batchId);
  if (Number.isInteger(batchId) && batchId > 0) {
    const undone = await deleteImportBatch(client, ws, batchId);
    if (undone.balanceWarning) created.balanceWarning = undone.balanceWarning;
  }
  await reopenInboxDocument(client, ws, id);
  await processFileCleanup(client, ws);
  try {
    await recordInboxAudit(client, ws, "local", "document.undo", id, { kind: detail.kind });
  } catch {
    // Auditing must never fail the change it records.
  }
  return { documentId: id, kind: detail.kind, created };
}

/** One idempotent apply path shared by the app review screen and the Telegram buttons. */
export async function approveInbox(
  workspaceId: number,
  id: number,
  edits: ApproveEdits = {},
): Promise<InboxApplyResult> {
  const client = requireV3Database();
  const ws = String(workspaceId);
  const detail = detailAsInbox(await getInboxDocumentDetail(client, ws, id));
  if (!detail) throw new ApiError("document not found", 404, "notFound");
  if (detail.status === "approved" && detail.result) {
    return {
      documentId: id,
      kind: detail.kind,
      created: detail.result,
    };
  }
  if (detail.status === "rejected")
    throw new ApiError("this document was rejected", 409, "rejected");
  const extraction = detail.extraction;
  if (!extraction) throw new ApiError("extract the document first", 409, "notExtracted");

  const created =
    extraction.kind === "statement"
      ? await applyStatement(client, workspaceId, detail, extraction, edits)
      : extraction.kind === "pension_report"
        ? await applyPension(client, workspaceId, extraction)
        : extraction.kind === "insurance_policy"
          ? await applyInsurance(client, workspaceId, detail, extraction, edits)
          : extraction.kind === "receipt"
            ? await applyReceipt(client, workspaceId, detail, extraction, edits)
            : extraction.kind === "tax_form"
              ? applyTax(extraction, edits)
              : null;
  if (!created) throw new ApiError("this document has nothing to apply", 422, "nothingToApply");

  await markInboxAppliedDocument(client, ws, id, created);
  try {
    await recordInboxAudit(client, ws, "local", "document.apply", id, {
      kind: extraction.kind,
      ...created,
    });
  } catch {
    // Auditing must never fail the change it records.
  }
  return { documentId: id, kind: extraction.kind, created };
}
