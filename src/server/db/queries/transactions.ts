import "server-only";

export type { TransactionKindFilter } from "./transactions/shared";

export {
  queryTransactions,
  getUncategorizedSpend,
  getUncategorizedTransactionIds,
  getUncategorizedIdsByKind,
  getTransactionsSummary,
} from "./transactions/reads";
export type { TransactionsSummary, TransactionsSummaryParams } from "./transactions/reads";

export {
  getMonthlySummary,
  getTopMerchants,
  getCategoryBreakdown,
  getCategorySpendInRange,
  getTopMerchantPerCategory,
  getCategorySpendByDay,
  getTopMerchantsForCategory,
  getPeriodTotal,
  getPeriodCount,
} from "./transactions/analytics";
export type {
  CategorySpend,
  CategoryTopMerchant,
  DailySpendPoint,
  TopMerchantForCategory,
} from "./transactions/analytics";

export {
  insertTransactions,
  setTransactionKind,
  setTransactionTags,
  setTransactionOwner,
  renameTag,
  deleteTag,
  insertCashExpense,
  deleteCashExpense,
  addSettleEntry,
  deleteSettleEntry,
  softDeleteTransaction,
  restoreTransaction,
  purgeDeletedTransactions,
} from "./transactions/writes";

export {
  getTransactionsForCategorization,
  updateTransactionCategory,
  batchUpdateCategories,
  setTransactionNeedsReview,
  rejectTransactionSuggestion,
  getTransactionContext,
  batchSetNeedsReview,
  getNeedsReviewCountByCategory,
} from "./transactions/review";
export type { NeedsReviewCount } from "./transactions/review";

export {
  withoutKnownIdentifiers,
  saveSyncTransactions,
  storedForImport,
  insertFileImport,
  countBatchCategories,
  flagBatchForReview,
  deleteFileImport,
  listFileImports,
} from "./transactions/imports";

export {
  getTagRows,
  getCurrencyUsage,
  getMerchantRows,
  getOwnerRows,
  getAccountNumbers,
  getWalletRows,
  getSettleRows,
  listSettleEntries,
  getChildRows,
  listDeletedTransactions,
} from "./transactions/metadata";
