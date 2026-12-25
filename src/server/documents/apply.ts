import "server-only";

import { getDb } from "@/server/db";
import { listAccounts } from "@/server/db/queries/accounts";
import { importPensionReport } from "@/server/pension/report";
import { addInsuranceDocument, upsertInsurancePolicy } from "@/server/db/queries/insurance";
import { addReceipt, deleteReceipt } from "@/server/db/queries/receipts";
import { createManualTransaction } from "@/server/db/queries/manual-transactions";
import { deleteImportBatch } from "@/server/db/queries/imports";
import { saveImport } from "@/server/lib/import/save";
import { writeAudit } from "@/server/audit/audit";
import { getTaxPack } from "@/lib/tax-pack";
import { isISODate } from "@penny/core/dates";
import { parsePolicyInput } from "@/server/lib/insurance-input";
import { finiteNumber, safePositiveInt } from "@/server/lib/api-input";
import { ApiError } from "@/server/lib/api-error";
import type {
  DocumentExtraction,
  InboxApplyResult,
  InboxDetail,
  ProposedInsurancePolicy,
  ProposedReceipt,
  ProposedTaxForm,
  ProposedTransaction,
} from "@/lib/documents";
import type { NormalizedRow } from "@/lib/import/types";
import { getInboxDetail, markInboxApplied, readInboxFile, reopenInbox } from "./repository";

export interface ApproveEdits {
  accountId?: number;
  transactions?: ProposedTransaction[];
  insurancePolicy?: Partial<ProposedInsurancePolicy>;
  receipt?: Partial<ProposedReceipt>;
  taxForm?: Partial<ProposedTaxForm>;
}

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

function statementAccount(workspaceId: number, requested?: number): number {
  if (requested != null) {
    const found = listAccounts(workspaceId).find((account) => account.id === requested);
    if (!found) throw new ApiError("account not found", 400, "accountMissing");
    return found.id;
  }
  const accounts = listAccounts(workspaceId);
  if (accounts.length === 1) return accounts[0].id;
  throw new ApiError("choose an account for this statement", 400, "accountMissing");
}

function applyStatement(
  workspaceId: number,
  detail: InboxDetail,
  extraction: DocumentExtraction,
  edits: ApproveEdits,
): Record<string, unknown> {
  const transactions = edits.transactions ?? extraction.transactions ?? [];
  if (!transactions.length)
    throw new ApiError("this document has no transactions to import", 422, "noTransactions");
  const accountId = statementAccount(workspaceId, edits.accountId);
  const result = saveImport({
    workspaceId,
    accountId,
    origin: "document",
    rows: normalizedRows(transactions, accountId, extraction.confidence),
    fileName: detail.originalName,
    sourceFormat: detail.mime,
  });
  return {
    added: result.added,
    duplicates: result.duplicates,
    skipped: result.skipped,
    batchId: result.batchId,
    accountId,
    transactions: transactions.length,
  };
}

function applyPension(
  workspaceId: number,
  extraction: DocumentExtraction,
): Record<string, unknown> {
  if (!extraction.pension)
    throw new ApiError("this document has no pension products", 422, "noPension");
  return { ...importPensionReport(workspaceId, extraction.pension) };
}

function applyInsurance(
  workspaceId: number,
  detail: InboxDetail,
  extraction: DocumentExtraction,
  edits: ApproveEdits,
): Record<string, unknown> {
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
  const policyId = upsertInsurancePolicy(workspaceId, clean);
  if (policyId == null) throw new ApiError("could not save the policy", 500, "policyFailed");
  const file = readInboxFile(workspaceId, detail);
  const document =
    file && /^(application\/pdf|image\/)/.test(detail.mime)
      ? addInsuranceDocument(workspaceId, policyId, {
          name: detail.originalName,
          mime: detail.mime,
          data: file,
        })
      : null;
  return { policyId, documentId: document?.id ?? null };
}

function applyReceipt(
  workspaceId: number,
  detail: InboxDetail,
  extraction: DocumentExtraction,
  edits: ApproveEdits,
): Record<string, unknown> {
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
    const exists = getDb()
      .prepare("SELECT 1 FROM transactions WHERE workspace_id = ? AND id = ?")
      .get(workspaceId, requested);
    if (exists) transactionId = requested;
  }
  let created = false;
  if (transactionId == null) {
    transactionId = createManualTransaction(
      getDb(),
      workspaceId,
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
  const file = readInboxFile(workspaceId, detail);
  const attached =
    file && /^(application\/pdf|image\/)/.test(detail.mime)
      ? addReceipt(workspaceId, transactionId, {
          name: detail.originalName,
          mime: detail.mime,
          data: file,
        })
      : null;
  return { transactionId, createdTransaction: created, receiptId: attached?.id ?? null };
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

/** Undo a statement import or a receipt link; the inbox row returns to review. */
export function undoInbox(workspaceId: number, id: number): InboxApplyResult {
  const detail = getInboxDetail(workspaceId, id);
  if (!detail) throw new ApiError("document not found", 404, "notFound");
  if (detail.status !== "approved" || !detail.result)
    throw new ApiError("this document is not applied", 409, "notApplied");
  const created = { ...detail.result };
  const receiptId = Number(created.receiptId);
  if (Number.isInteger(receiptId) && receiptId > 0) deleteReceipt(workspaceId, receiptId);
  const batchId = Number(created.batchId);
  if (Number.isInteger(batchId) && batchId > 0) {
    const undone = deleteImportBatch(workspaceId, batchId);
    if (undone.balanceWarning) created.balanceWarning = undone.balanceWarning;
  }
  reopenInbox(workspaceId, id);
  writeAudit({
    workspaceId,
    actor: "local",
    action: "document.undo",
    entityType: "document_inbox",
    entityId: id,
    after: { kind: detail.kind },
  });
  return { documentId: id, kind: detail.kind, created };
}

/** One idempotent apply path shared by the app review screen and the Telegram buttons. */
export function approveInbox(
  workspaceId: number,
  id: number,
  edits: ApproveEdits = {},
): InboxApplyResult {
  const detail = getInboxDetail(workspaceId, id);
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
      ? applyStatement(workspaceId, detail, extraction, edits)
      : extraction.kind === "pension_report"
        ? applyPension(workspaceId, extraction)
        : extraction.kind === "insurance_policy"
          ? applyInsurance(workspaceId, detail, extraction, edits)
          : extraction.kind === "receipt"
            ? applyReceipt(workspaceId, detail, extraction, edits)
            : extraction.kind === "tax_form"
              ? applyTax(extraction, edits)
              : null;
  if (!created) throw new ApiError("this document has nothing to apply", 422, "nothingToApply");

  markInboxApplied(workspaceId, id, created);
  writeAudit({
    workspaceId,
    actor: "local",
    action: "document.apply",
    entityType: "document_inbox",
    entityId: id,
    after: { kind: extraction.kind, ...created },
  });
  return { documentId: id, kind: extraction.kind, created };
}
