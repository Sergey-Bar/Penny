export {
  assertDatabase,
  createPgClient,
  withWorkspace,
  type PgClientOptions,
  type QueryResult,
  type SqlClient,
  type SqlRow,
  type SqlValue,
} from "./client";
export {
  appliedMigrations,
  checkPostgresMigrations,
  defaultMigrationsDir,
  migrationBody,
  readMigrations,
  runPostgresMigrations,
  type AppliedMigration,
  type MigrationFile,
  type RunMigrationsResult,
} from "./migrate";
export { bootstrapAppRole, enableAppRole, type BootstrapOptions } from "./bootstrap";
export {
  createAccount,
  createAsset,
  createBudget,
  createGoal,
  createManualTransaction,
  ensureWorkspace,
  getTodaySummary,
  listAccounts,
  listCategories,
  listTransactions,
  setTransactionCategory,
  setTransactionExcluded,
  setTransactionReviewed,
  type AccountRow,
  type CreateAssetInput,
  type CreateBudgetInput,
  type CreateAccountInput,
  type CreateGoalInput,
  type CategoryRow,
  type ManualTransactionInput,
  type TodayAccount,
  type TodaySummary,
  type TransactionFilter,
  type TransactionRow,
  type WorkspaceBootstrap,
} from "./repositories/core";
export {
  getHouseholdSummary,
  getObligationsSummary,
  getPipSummary,
  getPlanSummary,
  getWealthSummary,
  type HouseholdSummary,
  type ObligationsSummary,
  type PipSummary,
  type PlanSummary,
  type WealthSummary,
} from "./repositories/hubs";
export { getRecap, type RecapQuery, type RecapResult } from "./repositories/recap";
export {
  deletePlannedItem,
  getPlannedPayload,
  linkPlannedItem,
  listHouseholdMembers,
  matchPlanned,
  PlannedError,
  rejectPlannedCandidate,
  savePlannedItem,
  setPlannedStatus,
  unlinkPlannedItem,
  type PlannedFailure,
  type PlannedInput,
  type PlannedQuery,
} from "./repositories/planned";
export {
  applyRuleToPastWithUndo,
  createRule,
  deleteExcludedMerchant,
  deleteRule,
  listExcludedMerchants,
  listRules,
  previewRule,
  RuleError,
  undoRuleApplication,
  type ExcludedMerchant,
  type NewRule,
  type RuleFailure,
} from "./repositories/rules";
export {
  CategoryError,
  createCategory,
  deleteCategory,
  listCategoriesV3,
  setBudgetModesBulk,
  updateCategory,
  type CategoryChildRef,
  type CategoryFailure,
  type CategoryKind,
  type CategoryRecord,
  type BudgetMode,
  type CostType,
  type CreateCategoryInput,
  type DeleteCategoryResult,
  type NeedType,
  type UpdateCategoryInput,
} from "./repositories/categories";
export {
  getCategoryDetail,
  type BudgetSource,
  type CategoryChildBreakdown,
  type CategoryDailySpend,
  type CategoryDetail,
  type CategoryDetailQuery,
  type CategoryTopMerchant,
} from "./repositories/category-detail";
export {
  getPreference,
  isPreferenceKey,
  preferenceProfile,
  setPreference,
  PreferenceError,
  PREFERENCE_KEYS,
  type PreferenceKey,
  type PreferenceValue,
} from "./repositories/preferences";
export {
  addPayeeAlias,
  assignPayee,
  backfillPayees,
  createPayee,
  listPayees,
  mergePayees,
  payeeReport,
  previewPayeeMerge,
  PayeeError,
  type Payee,
  type PayeeMergePreview,
  type PayeeReportRow,
} from "./repositories/payees";
export { getBaseCurrency, getCurrencyUsage, type CurrencyUsage } from "./repositories/currencies";
export {
  getAppSettings,
  getProfileName,
  SettingsError,
  updateAppSettings,
  type AppSettingsRecord,
  type CategorizationMode,
  type SettingsPatch,
} from "./repositories/settings";
export {
  getNetWorthReport,
  getOverdraft,
  getPivot,
  type CategoryBreakdown,
  type NetWorthReport,
  type OverdraftReport,
  type PivotResult,
} from "./repositories/reports";
export { getWellbeingHistory, recordWellbeing } from "./repositories/wellbeing";
export { getTrackerSpend, type TrackerDimension } from "./repositories/trackers";
export {
  getMerchantRows,
  getTransactionsSummary,
  type MerchantRow,
  type SummaryAllocations,
  type SummaryTransaction,
  type TransactionsSummary,
  type TransactionsSummaryParams,
} from "./repositories/transaction-summary";
export { createJobQueue, type JobQueue, type PennyJob } from "./queue";
export {
  MAX_PUSH_SUBSCRIPTIONS,
  savePushSubscription,
  deletePushSubscription,
  listPushSubscriptions,
  type PushSubscriptionInput,
  type PushSubscriptionRecord,
} from "./repositories/push";
export {
  DEVICE_TOKEN_PATTERN,
  DEVICE_TOKEN_PREFIX,
  authorizeDevice,
  createDeviceSession,
  createDeviceToken,
  hashDeviceToken,
  isDeviceTokenShape,
  listDevices,
  revokeDevice,
  revokeDeviceToken,
  type CreateDeviceSessionInput,
  type DevicePrincipal,
  type DeviceSummary,
} from "./sync/auth";
export { chooseWorkspaceId } from "./workspace-policy";
export { collectDiagnostics } from "./diagnostics";
export { exportWorkspaceData, previewWorkspaceWipe, wipeWorkspaceData } from "./data-transfer";
export {
  listWorkspaceDevices,
  pairWorkspaceDevice,
  revokeWorkspaceDevice,
} from "./sync/device-service";
export {
  conflictReason,
  decideSyncConflict,
  isMoneyEntity,
  type SyncDecision,
} from "./sync/conflicts";
export {
  listSyncConflicts,
  listWorkspaceConflicts,
  pullChanges,
  pushChanges,
  resolveSyncConflict,
  resolveWorkspaceConflict,
  SyncError,
  validateSyncChange,
  type SyncConflictResolutionOutcome,
  type SyncPullResult,
} from "./sync/service";
export { startSyncApi, type SyncApi, type SyncApiOptions } from "./sync/server";
export { UpgradeRunner, type UpgradeHooks, type UpgradeRunnerOptions } from "./upgrade/runner";
export {
  createToken as createUpgradeToken,
  startUpgradeService,
  type UpgradeService,
  type UpgradeServiceOptions,
  type UpgradeServiceRunner,
} from "./upgrade/server";
export {
  UPGRADE_PHASES,
  createInitialState,
  isRunning,
  nextPhase,
  reduce as reduceUpgrade,
  type UpgradeBackup,
  type UpgradeError,
  type UpgradeEvent,
  type UpgradePhase,
  type UpgradeProgress,
  type UpgradeState,
  type UpgradeStatus,
} from "./upgrade/state";
export {
  checkpointTable,
  etlAll,
  etlTable,
  finishMigrationRun,
  foreignKeyOrder,
  openSqlite,
  resetSequences,
  startMigrationRun,
  targetTables,
  type EtlOptions,
  type EtlReport,
  type EtlTableOptions,
  type TableEtlResult,
  type TargetColumn,
  type TargetTable,
} from "./etl/sqlite";
export {
  canonicalValue,
  checksumTable,
  verifyAll,
  verifyCounts,
  type TableChecksum,
  type TableCount,
  type VerificationReport,
} from "./etl/verify";
