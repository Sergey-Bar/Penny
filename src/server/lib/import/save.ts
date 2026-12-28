import "server-only";

import { randomUUID } from "crypto";
import {
  applyImportCategorization,
  createImportBatch as createImportBatchInDb,
  createLegacySyncRun as createLegacySyncRunInDb,
  finalizeBatch as finalizeBatchInDb,
  getImportAccount,
  getImportAccountBalance,
  getImportGlobalSetting,
  getUncategorizedIdsByKind,
  getTransactionsForCategorization,
  getWorkspaceSetting,
  insertBatchRow as insertBatchRowInDb,
  insertImportTransaction,
  listImportCategories,
  listImportHouseholdMembers,
  lookupMerchantCategoriesBulk,
  reconcileImportFlows,
  upsertImportAccountBalance,
  withWorkspaceTransaction,
  type SqlClient,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { computeDedupHash } from "@/server/lib/dedup";
import { normalizeMerchant } from "@/lib/merchant-normalize";
import { matchStored, type DedupeRow, type StoredCandidate } from "@/lib/import/dedupe";
import { isFatal, validateNormalizedRow } from "@/lib/import/validate";
import { ruleKindSigned } from "@/lib/import/rule-kind";
import type { ImportOrigin, NormalizedRow, SaveImportResult } from "@/lib/import/types";
import { categorizeImportRows, importRuleMatches } from "@/server/lib/import/categorize";
import { enqueueJob } from "@/server/jobs/queue";
import { parseBackendMode, type BackendMode } from "@/lib/backend-v2";
import { categorizeRow } from "@/lib/import/categorize";
import { parseCategorizationMode, planCategorization } from "@/lib/import/categorize-policy";
import {
  findBatchBySha,
  getBatchByClientToken,
  getImportBatch,
  learnMerchantMemoryForBatch,
  setBatchPostCommitStatus,
  storedImportCandidates,
} from "@/server/db/queries/imports";
import { requireV3Database } from "@/server/v3/db";
export interface SaveImportInput {
  workspaceId: number;
  accountId: number;
  origin: ImportOrigin;
  rows: readonly NormalizedRow[];
  fileName?: string | null;
  fileSha256?: string | null;
  fileSize?: number | null;
  sourceFormat?: string | null;
  groupId?: string | null;
  chunkIndex?: number | null;
  clientToken?: string | null;
  /** Resume a batch whose rows committed but whose post-commit pass failed. */
  resumeBatchId?: number | null;
  mappingJson?: string | null;
  headerJson?: string | null;
  profileFingerprint?: string | null;
  balance?: { value: number; asOf: string } | null;
  /** A file hash that was already imported is rejected unless forced. */
  force?: boolean;
  /** The route already returned 409 with the existing batch. */
  allowAlreadyImported?: boolean;
  /** Possible duplicates are skipped unless the user explicitly asked to include them. */
  includePossible?: boolean;
}

const REVIEW_CODES = new Set([
  "signAmbiguous",
  "kindAmbiguous",
  "cardBillSuggested",
  "transferSuggested",
  "refundSuggested",
  "possibleDuplicate",
]);

async function workspaceBackendMode(workspaceId: number, client: SqlClient): Promise<BackendMode> {
  const env = parseBackendMode(process.env.PENNY_BACKEND_V2);
  if (env) return env;
  const workspace = parseBackendMode(
    await getWorkspaceSetting(client, String(workspaceId), "backend_v2"),
  );
  if (workspace) return workspace;
  return (
    parseBackendMode(await getImportGlobalSetting(client, String(workspaceId), "backend_v2")) ??
    "off"
  );
}

export async function categorizeWorkspaceLocally(
  workspaceId: number,
  client: SqlClient = requireV3Database(),
): Promise<number> {
  const workspace = String(workspaceId);
  const mode = parseCategorizationMode(
    await getWorkspaceSetting(client, workspace, "categorization_mode"),
  );
  let done = 0;
  for (const kind of ["expense", "income"] as const) {
    const ids = await getUncategorizedIdsByKind(client, workspace, kind);
    if (ids.length === 0) continue;
    const categories = (
      await listImportCategories(client, workspace, { kind, leavesOnly: true })
    ).map((category) => ({
      id: category.id,
      name: category.name,
      kind: category.kind,
      key: category.key,
    }));
    const txns = await getTransactionsForCategorization(client, workspace, ids, []);
    const memory = await lookupMerchantCategoriesBulk(
      client,
      workspace,
      txns.map((t) => t.description),
    );
    const allCategories = await listImportCategories(client, workspace);
    const memoryCategories = [...categories];
    const known = new Set(categories.map((category) => category.id));
    for (const remembered of memory.values()) {
      if (known.has(remembered.categoryId)) continue;
      const parent = allCategories.find((category) => category.id === remembered.categoryId);
      if (!parent || parent.kind !== kind) continue;
      memoryCategories.push({
        id: parent.id,
        name: parent.name,
        kind: parent.kind,
        key: parent.key,
      });
      known.add(parent.id);
    }
    const updates: {
      id: number;
      categoryId: number;
      origin: string;
      confidence: number;
      reasons: unknown;
      needsReview: boolean;
    }[] = [];
    const learned: string[] = [];
    for (const txn of txns) {
      const remembered = memory.get(txn.description);
      const decision = categorizeRow(
        {
          description: txn.description,
          kind,
          refund: false,
          memory: remembered && remembered.kind === kind ? remembered : null,
        },
        { categories, memoryCategories },
      );
      const plan = planCategorization(decision, mode);
      if (plan.categoryId == null) continue;
      const reasons = plan.needsReview
        ? [...decision.reasons, { code: "suggestedForReview" as const }]
        : decision.reasons;
      updates.push({
        id: txn.id,
        categoryId: plan.categoryId,
        origin: decision.source,
        confidence: decision.confidence,
        reasons,
        needsReview: plan.needsReview,
      });
      if (decision.source === "memory") learned.push(normalizeMerchant(txn.description));
    }
    if (updates.length === 0) continue;
    await applyImportCategorization(client, workspace, updates, learned);
    done += updates.length;
  }
  return done;
}

/**
 * Writes one batch: a legacy sync_run for compatibility, the batch and its rows, the
 * transactions, tags/owner/business share, the balance, and the merchant memory learned from
 * the decisions. Every row ends as added, duplicate, skipped or error with a reason.
 */
export async function saveImport(
  input: SaveImportInput,
  client: SqlClient = requireV3Database(),
): Promise<SaveImportResult> {
  const workspace = String(input.workspaceId);
  const account = await getImportAccount(client, workspace, input.accountId);
  if (!account) throw new ApiError("account is required", 400, "accountMissing");

  if (input.resumeBatchId != null) {
    const existing = await getImportBatch(input.workspaceId, input.resumeBatchId, client);
    if (!existing) throw new ApiError("Import batch not found", 404, "batchNotFound");
    if (existing.status === "undone")
      throw new ApiError("This import was undone", 409, "importUndone");
    if (existing.accountId != null && existing.accountId !== input.accountId)
      throw new ApiError(
        "The import batch belongs to another account",
        400,
        "batchAccountMismatch",
      );
    return finishExistingBatch(existing, input.workspaceId, client);
  }

  // A token replay must return the batch it already committed before the file-hash gate sees
  // the same file again and answers 409.
  if (input.clientToken) {
    const existing = await getBatchByClientToken(input.workspaceId, input.clientToken, client);
    if (existing) {
      if (existing.status === "undone")
        throw new ApiError("This import was undone", 409, "importUndone");
      return finishExistingBatch(existing, input.workspaceId, client);
    }
  }

  if (input.fileSha256 && input.force !== true && input.allowAlreadyImported !== true) {
    const existing = await findBatchBySha(
      input.workspaceId,
      input.fileSha256,
      input.accountId,
      client,
    );
    if (existing) {
      // The batch already committed its rows; only its post-commit pass is unfinished. A
      // tokenless retry resumes that pass instead of being told the file was already imported.
      if (existing.postCommitStatus !== "completed")
        return finishExistingBatch(existing, input.workspaceId, client);
      throw new ApiError("This file was already imported", 409, "alreadyImported", {
        batchId: existing.id,
      });
    }
  }

  const members = (await listImportHouseholdMembers(client, workspace)).map((m) => m.id);
  const rows = [...input.rows];
  const ruleMatches = await importRuleMatches(
    input.workspaceId,
    rows.map((row) => ({
      description: row.description,
      signedAmount: row.signedAmount,
      accountId: input.accountId,
    })),
    client,
  );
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

  const categoryKinds = new Map(
    (await listImportCategories(client, workspace)).map(
      (category) => [category.id, category.kind] as const,
    ),
  );
  const accountIds = new Set(rows.map((row) => row.accountId));
  accountIds.add(input.accountId);
  const existingAccounts = new Set<number>();
  for (const id of accountIds) {
    if (await getImportAccount(client, workspace, id)) existingAccounts.add(id);
  }
  const validation = rows.map((row) =>
    validateNormalizedRow(row, {
      memberIds: members,
      categoryKind: (id) => categoryKinds.get(id) ?? null,
      accountExists: (id) => existingAccounts.has(id),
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
  const dates = rows.map((r) => r.date).sort((a, b) => a.localeCompare(b));
  const stored: StoredCandidate[] = dates.length
    ? ((await storedImportCandidates(
        input.workspaceId,
        account.id,
        account.number,
        dates[0],
        dates[dates.length - 1],
        client,
      )) as StoredCandidate[])
    : [];
  const matches = matchStored(dedupeRows, stored);
  const decisions = await categorizeImportRows(
    input.workspaceId,
    rows.map((row, index) => ({
      rowIndex: index,
      accountId: account.id,
      description: row.description,
      kind: row.kind,
      refund: row.refund,
      signedAmount: row.signedAmount,
      categoryId: row.categoryId,
    })),
    { ruleMatches },
    client,
  );

  const groupId = input.groupId ?? `g_${randomUUID()}`;
  let syncRunId = 0;
  let batchId = 0;

  const provider =
    account.provider === "cash" || account.provider === "manual" || account.isManual
      ? "cash"
      : "file";
  const origin = provider === "cash" ? "manual" : "file";
  const hashCounts = new Map<string, number>();
  // A stored row already holds a sequence for its hash; new rows must start past every one of
  // them. A row returned early as a duplicate still occupies its content occurrence, so the next
  // identical row inserts at the following sequence instead of colliding and being dropped.
  for (const candidate of stored) {
    if (!candidate.dedupHash) continue;
    const next = (candidate.dedupSequence ?? 0) + 1;
    if (next > (hashCounts.get(candidate.dedupHash) ?? 0))
      hashCounts.set(candidate.dedupHash, next);
  }
  const outcomes: SaveImportResult["rows"] = [];
  const counts = { added: 0, duplicates: 0, skipped: 0, errors: 0, adopted: 0 };

  await withWorkspaceTransaction(client, { workspaceId: workspace }, async (tx) => {
    // The replay markers are part of the same transaction as the rows and counts: a failed
    // attempt rolls them back, so a retry is not answered from an empty batch.
    syncRunId = await createLegacySyncRunInDb(tx, workspace, input.fileName ?? null);
    // Keep what undo needs to put the account balance back the way it was before this file.
    const previousBalance = input.balance
      ? await getImportAccountBalance(tx, workspace, account.id)
      : null;
    batchId = await createImportBatchInDb(tx, workspace, {
      accountId: account.id,
      syncRunId,
      origin: input.origin,
      fileName: input.fileName,
      fileSha256: input.fileSha256,
      fileSize: input.fileSize,
      sourceFormat: input.sourceFormat,
      profileFingerprint: input.profileFingerprint,
      mappingJson: input.mappingJson,
      headerJson: input.headerJson,
      groupId,
      chunkIndex: input.chunkIndex ?? 0,
      clientToken: input.clientToken,
      postCommitStatus: "pending",
      balanceAsOf: input.balance
        ? JSON.stringify({
            hadPrevious: Boolean(previousBalance),
            asOf: previousBalance?.asOf ?? null,
            source: previousBalance?.source ?? null,
            // What this batch actually writes, so undo can refuse to overwrite a newer sync.
            wroteAsOf: input.balance.asOf,
            wroteSource: "file",
          })
        : null,
      balanceValue: previousBalance?.balance ?? null,
    });

    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      const reasons = validation[index];
      if (isFatal(reasons)) {
        counts.errors++;
        outcomes.push({
          rowIndex: row.rowIndex,
          status: "error",
          code: reasons.find((r) => isFatal([r]))?.code ?? "error",
          detail: reasons.map((r) => r.code).join(","),
        });
        await insertBatchRowInDb(tx, workspace, {
          batchId,
          transactionId: null,
          rowIndex: row.rowIndex,
          status: "error",
          reasonCode: reasons.find((r) => isFatal([r]))?.code ?? null,
          reasonDetail: reasons.map((r) => r.code).join(","),
        });
        continue;
      }
      const match = matches[index];
      if (match.status === "possibleDuplicate" && input.includePossible !== true) {
        counts.skipped++;
        outcomes.push({ rowIndex: row.rowIndex, status: "skipped", code: "possibleDuplicate" });
        await insertBatchRowInDb(tx, workspace, {
          batchId,
          transactionId: null,
          rowIndex: row.rowIndex,
          status: "skipped",
          reasonCode: "possibleDuplicate",
        });
        continue;
      }
      if (match.status === "duplicate") {
        counts.duplicates++;
        outcomes.push({ rowIndex: row.rowIndex, status: "duplicate", code: "duplicate" });
        await insertBatchRowInDb(tx, workspace, {
          batchId,
          transactionId: null,
          rowIndex: row.rowIndex,
          status: "duplicate",
          reasonCode: "duplicate",
          reasonDetail: match.matchedId ? `matched ${match.matchedId}` : null,
        });
        continue;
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
          row.reasons.some((r) => REVIEW_CODES.has(r.code)) ||
          match.status === "possibleDuplicate");
      const legacyHash = computeDedupHash({
        accountNumber: account.number,
        date: row.date,
        originalAmount: row.originalAmount ?? row.signedAmount,
        originalCurrency: row.originalCurrency ?? account.currency,
        description: row.description,
        identifier: row.identifier,
        installmentNumber: row.installmentNumber,
        installmentTotal: row.installmentTotal,
      });
      const hash = computeDedupHash({
        accountNumber: account.number,
        date: row.date,
        originalAmount: row.originalAmount ?? row.signedAmount,
        originalCurrency: row.originalCurrency ?? account.currency,
        description: row.description,
        identifier: row.identifier,
        installmentNumber: row.installmentNumber,
        installmentTotal: row.installmentTotal,
        accountIdentity: `${account.id}:${account.provider}`,
      });
      const sequence = hashCounts.get(hash) ?? 0;
      hashCounts.set(hash, sequence + 1);
      const memoSource = row.memo ? "user" : origin === "file" ? "file" : "user";
      const transactionId = await insertImportTransaction(tx, workspace, {
        accountNumber: account.number,
        accountId: account.id,
        date: row.date,
        processedDate: row.processedDate || row.date,
        originalAmount: row.originalAmount ?? row.signedAmount,
        originalCurrency: row.originalCurrency ?? account.currency,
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
        syncRunId,
        dedupHash: hash,
        dedupHashLegacy: legacyHash,
        dedupSequence: sequence,
        kind: row.kind,
        needsReview: review,
        businessSharePct: row.businessSharePct,
        owner: row.owner,
        origin,
        importBatchId: batchId,
        importRowIndex: row.rowIndex,
        kindSource: row.kindSource,
        memoSource,
        categoryOrigin: categoryId == null ? "none" : (decision?.source ?? "none"),
        merchantKey: normalizeMerchant(row.description),
        tags: row.tags,
        isExcluded: ruleMatches.get(index)?.actions?.excludeFromReports === true,
      });
      if (transactionId == null) {
        counts.duplicates++;
        outcomes.push({ rowIndex: row.rowIndex, status: "duplicate", code: "duplicate" });
        await insertBatchRowInDb(tx, workspace, {
          batchId,
          transactionId: null,
          rowIndex: row.rowIndex,
          status: "duplicate",
          reasonCode: "duplicate",
        });
        continue;
      }
      counts.added++;
      outcomes.push({ rowIndex: row.rowIndex, status: "added", transactionId });
      await insertBatchRowInDb(tx, workspace, {
        batchId,
        transactionId,
        rowIndex: row.rowIndex,
        status: "added",
        reasonCode: match.status === "possibleDuplicate" ? "possibleDuplicate" : null,
      });
    }

    await finalizeBatchInDb(tx, workspace, batchId, {
      added: counts.added,
      duplicates: counts.duplicates,
      skipped: counts.skipped,
      errors: counts.errors,
    });

    if (input.balance) {
      await upsertImportAccountBalance(tx, workspace, {
        accountId: account.id,
        provider: account.provider,
        accountNumber: account.number,
        balance: input.balance.value,
        source: "file",
        asOf: input.balance.asOf,
      });
    }
  });

  await finishPostCommit(input.workspaceId, batchId, counts.added + counts.adopted, true, client);

  const batch = await getImportBatch(input.workspaceId, batchId, client);
  return resultFromBatch(batchId, groupId, batch, outcomes, counts);
}

/**
 * Categorization, merchant memory and flow reconciliation after the rows commit. The status is
 * persisted so a token replay reruns an interrupted pass instead of reporting success early.
 */
async function finishPostCommit(
  workspaceId: number,
  batchId: number,
  added: number,
  firstRun: boolean,
  client: SqlClient,
): Promise<void> {
  await setBatchPostCommitStatus(workspaceId, batchId, "running", null, client);
  try {
    const learned = await learnMerchantMemoryForBatch(
      workspaceId,
      batchId,
      { incrementHits: firstRun },
      client,
    );
    const mode = await workspaceBackendMode(workspaceId, client);
    if (mode === "on" && added > 0) {
      await enqueueJob(client, {
        workspaceId,
        type: "import.finalize",
        payload: { workspaceId, batchId },
        idempotencyKey: `import.finalize:${batchId}`,
      });
    } else {
      if (learned > 0) await categorizeWorkspaceLocally(workspaceId, client);
      await reconcileImportFlows(client, String(workspaceId));
      if (mode === "shadow" && added > 0) {
        await enqueueJob(client, {
          workspaceId,
          type: "import.finalize",
          payload: { workspaceId, batchId },
          idempotencyKey: `import.finalize:${batchId}`,
          shadow: true,
        });
      }
    }
    await setBatchPostCommitStatus(workspaceId, batchId, "completed", null, client);
  } catch (error) {
    await setBatchPostCommitStatus(
      workspaceId,
      batchId,
      "failed",
      error instanceof Error ? error.message.slice(0, 500) : "post-commit failed",
      client,
    ).catch(() => {});
    throw new ApiError(
      "The import was saved, but post-processing is incomplete; retry the same import",
      503,
      "postCommitIncomplete",
      { batchId },
    );
  }
}

async function finishExistingBatch(
  existing: NonNullable<Awaited<ReturnType<typeof getBatchByClientToken>>>,
  workspaceId: number,
  client: SqlClient,
): Promise<SaveImportResult> {
  if (existing.postCommitStatus !== "completed") {
    await finishPostCommit(workspaceId, existing.id, existing.added, false, client);
  }
  const batch = (await getImportBatch(workspaceId, existing.id, client)) ?? existing;
  return resultFromBatch(existing.id, existing.groupId, batch);
}

const EMPTY_COUNTS = { added: 0, duplicates: 0, skipped: 0, errors: 0, adopted: 0 };

function resultFromBatch(
  batchId: number,
  groupId: string | null,
  batch: { added: number; duplicates: number; skipped: number; errors: number } | null,
  rows: SaveImportResult["rows"] = [],
  counts = EMPTY_COUNTS,
): SaveImportResult {
  return {
    importId: batchId,
    batchId,
    groupId,
    added: batch?.added ?? counts.added,
    duplicates: batch?.duplicates ?? counts.duplicates,
    skipped: batch?.skipped ?? counts.skipped,
    errors: batch?.errors ?? counts.errors,
    adopted: counts.adopted,
    rows,
  };
}
