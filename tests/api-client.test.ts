import { webcrypto } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import { setActiveProfile, setActiveWorkspaceId } from "@/lib/workspace-store";

// L1/L4 contract: every wrapper in src/lib/api.ts must build a request and parse a response. The
// table below calls each export once, so a renamed path, a missing method or a thrown parse is
// caught here instead of in the browser.
const any = (value: unknown = {}) => value as never;
const str = (value = "x") => value as never;

function response(body: unknown = { ok: true }, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const fetchMock = vi.fn(async (_url?: RequestInfo | URL, _init?: RequestInit) => response());
vi.stubGlobal("fetch", fetchMock);

function sse(body: string, status = 200): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(body));
        controller.close();
      },
    }),
    { status, headers: { "content-type": "text/event-stream" } },
  );
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const file = new File(["data"], "statement.csv", { type: "text/csv" });

const invocations: Record<string, () => unknown> = {
  updateAccountCardCycle: () =>
    api.updateAccountCardCycle(1, { cardChargeDay: 10, cardPostingDays: 0 }),
  getTransferDestinations: () => api.getTransferDestinations(),
  createTransferDestination: () => api.createTransferDestination({ name: "x" }),
  deleteTransferDestination: () => api.deleteTransferDestination(1),
  markTransactionDestination: () => api.markTransactionDestination(1, null),
  undoTransactionDestination: () => api.undoTransactionDestination("x"),
  getWithholding: () => api.getWithholding(),
  saveWithholding: () => api.saveWithholding([]),
  getWatchOnlyWallets: () => api.getWatchOnlyWallets(),
  addWatchOnlyWallet: () =>
    api.addWatchOnlyWallet({ label: "x", network: "bitcoin", address: "x" }),
  deleteWatchOnlyWallet: () => api.deleteWatchOnlyWallet(1),
  syncWatchOnlyWallet: () => api.syncWatchOnlyWallet(1),
  getPropertyComparables: () => api.getPropertyComparables(),
  savePropertyComparables: () => api.savePropertyComparables([]),
  listProfiles: () => api.listProfiles(),
  saveProfile: () => api.saveProfile(null, "Name"),
  deleteProfile: () => api.deleteProfile(1),
  listWorkspaces: () => api.listWorkspaces(),
  createWorkspace: () => api.createWorkspace("Home"),
  renameWorkspace: () => api.renameWorkspace(1, "Home"),
  deleteWorkspace: () => api.deleteWorkspace(1),
  saveOnboardingStep: () => api.saveOnboardingStep("welcome"),
  saveOnboardingStepWithOptions: () =>
    api.saveOnboardingStep("profile", { status: "skipped", answers: { household: "couple" } }),
  getOnboarding: () => api.getOnboarding(),
  resetOnboarding: () => api.resetOnboarding(),
  saveBankCredentials: () => api.saveBankCredentials("leumi", { username: "u" }),
  updateIntegrationSettings: () =>
    api.updateIntegrationSettings(1, { requiresManualTwoFactor: true }),
  submitSyncOtp: () => api.submitSyncOtp(1, "1234"),
  testBankConnection: () => api.testBankConnection("leumi"),
  importWiseStatement: () => api.importWiseStatement(1, file),
  saveAIConfig: () => api.saveAIConfig({ provider: any("ollama") }),
  getAIKeyStatus: () => api.getAIKeyStatus(),
  getSettings: () => api.getSettings(),
  updateSettings: () => api.updateSettings({}),
  getTransactionsSummary: () =>
    api.getTransactionsSummary({ from: "2026-01-01", to: "2026-01-31" }),
  getTransactions: () => api.getTransactions({ from: "2026-01-01", to: "2026-01-31" }),
  setTransactionKind: () => api.setTransactionKind(1, str("normal")),
  approveTransactionCategory: () => api.approveTransactionCategory(1),
  setTransactionExcluded: () => api.setTransactionExcluded(1, true),
  getPayback: () => api.getPayback(1),
  linkPayback: () => api.linkPayback(1, 2),
  unlinkPayback: () => api.unlinkPayback(1),
  listExcludedMerchants: () => api.listExcludedMerchants(),
  deleteExcludedMerchantRule: () => api.deleteExcludedMerchantRule(1),
  getSummary: () => api.getSummary({ from: "2026-01-01", to: "2026-01-31" }),
  getOverview: () => api.getOverview("month", 0),
  getBalanceForecast: () => api.getBalanceForecast(),
  setCardBankLink: () => api.setCardBankLink("1234", "leumi"),
  getCashAhead: () => api.getCashAhead(),
  getSuggestions: () => api.getSuggestions(),
  dismissSuggestion: () => api.dismissSuggestion("key"),
  getPlan: () => api.getPlan(),
  savePlan: () => api.savePlan(any({})),
  savePlanItem: () => api.savePlanItem("goal", {}),
  deletePlanItem: () => api.deletePlanItem("goal", 1),
  getFi: () => api.getFi(),
  getMarkets: () => api.getMarkets(),
  getMarketWatchlist: () => api.getMarketWatchlist(),
  addMarketSymbol: () => api.addMarketSymbol("AAPL"),
  removeMarketSymbol: () => api.removeMarketSymbol("AAPL"),
  getInsurance: () => api.getInsurance(),
  saveInsurancePolicy: () => api.saveInsurancePolicy({}),
  deleteInsurancePolicy: () => api.deleteInsurancePolicy(1),
  uploadInsuranceDocument: () => api.uploadInsuranceDocument(1, file, "policy"),
  setInsuranceDocumentKind: () => api.setInsuranceDocumentKind(1, "policy"),
  deleteInsuranceDocument: () => api.deleteInsuranceDocument(1),
  fetchInsuranceDocument: () => api.fetchInsuranceDocument(1),
  getReceipts: () => api.getReceipts(1),
  uploadReceipt: () => api.uploadReceipt(1, file),
  deleteReceipt: () => api.deleteReceipt(1),
  fetchReceipt: () => api.fetchReceipt(1),
  extractDocumentRows: () => api.extractDocumentRows(file),
  extractTextRows: () => api.extractTextRows("text"),
  getTrades: () => api.getTrades(1),
  addTrade: () => api.addTrade(1, any({})),
  deleteTrade: () => api.deleteTrade(1),
  getPlanned: () => api.getPlanned(),
  savePlannedItem: () => api.savePlannedItem({}),
  deletePlannedItem: () => api.deletePlannedItem(1),
  setPlannedItemStatus: () => api.setPlannedItemStatus(1, "planned"),
  plannedAction: () => api.plannedAction("match", { itemId: 1, txnId: 2 }),
  getPivot: () => api.getPivot(6),
  getAssets: () => api.getAssets(),
  getAssetHistory: () => api.getAssetHistory(),
  createAssets: () => api.createAssets([any({})]),
  updateAsset: () => api.updateAsset(1, any({})),
  deleteAsset: () => api.deleteAsset(1),
  getHome: () => api.getHome("shared", "2026-01"),
  getNotifications: () => api.getNotifications(),
  getActivity: () => api.getActivity(),
  getCategories: () => api.getCategories(),
  updateTransactionCategory: () => api.updateTransactionCategory(1, 2),
  getCategoryDetail: () => api.getCategoryDetail(1, { from: "2026-01-01", to: "2026-01-31" }),
  getBudgets: () => api.getBudgets(),
  getFlowMatches: () => api.getFlowMatches(),
  cancelFlowMatch: () => api.cancelFlowMatch(1),
  getBudgetPeriod: () => api.getBudgetPeriod("2026-01"),
  setBudgetRollover: () => api.setBudgetRollover(1, any("none")),
  updateBudget: () => api.updateBudget(1, 100),
  updateCategoryBudgetMode: () => api.updateCategoryBudgetMode(1, str("budgeted")),
  updateCategoryDescription: () => api.updateCategoryDescription(1, "x"),
  updateCategoryLook: () => api.updateCategoryLook(1, { name: "x" }),
  setCategoryParent: () => api.setCategoryParent(1, null),
  updateCategorySpendingType: () => api.updateCategorySpendingType(1, { needType: any("need") }),
  createCategory: () => api.createCategory({ name: "x", kind: str("expense") }),
  setBudgetModesBulk: () => api.setBudgetModesBulk([1, 2]),
  listIntegrations: () => api.listIntegrations(),
  deleteAllTransactions: () => api.deleteAllTransactions(),
  deleteIntegration: () => api.deleteIntegration(1),
  getIntegrationCredentials: () => api.getIntegrationCredentials(1),
  deleteCategory: () => api.deleteCategory(1),
  previewCategorize: () => api.previewCategorize(),
  applyCategorize: () => api.applyCategorize({ assignments: [], approvedNewCategoryNames: [] }),
  listOllamaModels: () => api.listOllamaModels(),
  getInsights: () => api.getInsights(),
  listRules: () => api.listRules(),
  createRule: () => api.createRule(any({})),
  deleteRule: () => api.deleteRule(1),
  searchFunds: () => api.searchFunds("gemel", "x"),
  getBudgetSuggestions: () => api.getBudgetSuggestions(),
  getReviewInbox: () => api.getReviewInbox(),
  unapproveTransaction: () => api.unapproveTransaction(1),
  previewRule: () => api.previewRule(any({})),
  createRuleWithPast: () => api.createRuleWithPast(any({}), true),
  getPeriodic: () => api.getPeriodic(),
  savePeriodic: () => api.savePeriodic({}),
  dismissPeriodicSuggestion: () => api.dismissPeriodicSuggestion("k"),
  deletePeriodic: () => api.deletePeriodic(1),
  listPension: () => api.listPension(),
  getPensionCredentials: () => api.getPensionCredentials(1),
  pensionAction: () => api.pensionAction({ action: "sync" }),
  deletePension: () => api.deletePension(1, true),
  listPensionReports: () => api.listPensionReports(),
  importPensionReport: () => api.importPensionReport({}),
  getCashflowHealth: () => api.getCashflowHealth(),
  getResilience: () => api.getResilience(),
  getRecap: () => api.getRecap({ month: "2026-01" }),
  setTransactionTags: () => api.setTransactionTags(1, ["x"]),
  renameTag: () => api.renameTag("a", "b"),
  deleteTag: () => api.deleteTag("a"),
  getCurrencies: () => api.getCurrencies(),
  getMerchants: () => api.getMerchants(),
  setTransactionOwner: () => api.setTransactionOwner(1, "owner"),
  getTagReport: () => api.getTagReport("x"),
  getOwners: () => api.getOwners("2026-01-01", "2026-01-31"),
  setAccountOwner: () => api.setAccountOwner("123", "owner"),
  getBusinessReport: () => api.getBusinessReport("2026-01-01", "2026-01-31"),
  getCashWallet: () => api.getCashWallet(),
  logCashExpense: () => api.logCashExpense(10, "coffee"),
  deleteCashExpense: () => api.deleteCashExpense(1),
  importStatement: () => api.importStatement("123", []),
  listStatementImports: () => api.listStatementImports(),
  undoStatementImport: () => api.undoStatementImport("batch"),
  importSheet: () => api.importSheet([]),
  undoSheetImport: () => api.undoSheetImport(1),
  suggestSheetCategories: () => api.suggestSheetCategories([]),
  getLegacyNotes: () => api.getLegacyNotes(),
  saveLegacyNotes: () => api.saveLegacyNotes(any({})),
  getFolderImport: () => api.getFolderImport(),
  updateFolderImport: () => api.updateFolderImport({ action: "scan" }),
  getLegacyExport: () => api.getLegacyExport(),
  updateLegacyExport: () => api.updateLegacyExport({ enabled: false }),
  postLegacyExport: () => api.postLegacyExport({ action: "open" }),
  askQuestion: () => api.askQuestion("why?"),
  getLifeProgress: () => api.getLifeProgress(),
  saveLifeProgress: () => api.saveLifeProgress({}),
  getSettle: () => api.getSettle(),
  setSplitRule: () => api.setSplitRule("x", any({})),
  addSettlement: () => api.addSettlement("x", "2026-01-01", 10),
  undoSettlement: () => api.undoSettlement(1),
  getPersonLoans: () => api.getPersonLoans(),
  addPersonLoan: () => api.addPersonLoan(any({})),
  addPersonLoanEvent: () => api.addPersonLoanEvent(any({})),
  deletePersonLoan: () => api.deletePersonLoan(1),
  deletePersonLoanEvent: () => api.deletePersonLoanEvent(1),
  getChildReport: () => api.getChildReport("x", "2026-01"),
  getWellbeing: () => api.getWellbeing(),
  saveWellbeing: () => api.saveWellbeing([1]),
  getBudgetMoves: () => api.getBudgetMoves("2026-01"),
  addBudgetMove: () => api.addBudgetMove("2026-01", any({})),
  undoBudgetMove: () => api.undoBudgetMove("2026-01", 0),
  getIncomeSmoothing: () => api.getIncomeSmoothing(),
  getOverdraft: () => api.getOverdraft(),
  editTransactions: () => api.editTransactions({ ids: [1] }),
  getControl: () => api.getControl("2026-01"),
  controlAction: () => api.controlAction({ action: "x" }),
  getPreference: () => api.getPreference("k", 1),
  putPreference: () => api.putPreference("k", "v", 1, 1),
  getAccess: () => api.getAccess(),
  accessAction: () => api.accessAction({ action: "x" }),
  getInstalledAgents: () => api.getInstalledAgents(),
  createManualTransaction: () => api.createManualTransaction(any({})),
  updateTransactionFields: () => api.updateTransactionFields(1, any({})),
  deleteManualTransaction: () => api.deleteManualTransaction(1),
  getShares: () => api.getShares(1),
  addShare: () => api.addShare(1, "x", 10),
  setShareSettled: () => api.setShareSettled(1, true),
  settleSharePerson: () => api.settleSharePerson("x"),
  deleteShare: () => api.deleteShare(1),
  getCreditScores: () => api.getCreditScores(),
  addCreditScore: () => api.addCreditScore({ date: "2026-01-01", score: 700, bureau: "x" }),
  deleteCreditScore: () => api.deleteCreditScore(1),
  getSavingsDone: () => api.getSavingsDone(),
  setSavingDone: () => api.setSavingDone("k", 100, true),
  getSpendChange: () => api.getSpendChange("month"),
  getAutoBackup: () => api.getAutoBackup(),
  updateAutoBackup: () => api.updateAutoBackup({ enabled: true }),
  autoBackupAction: () => api.autoBackupAction("run"),
  getReconcile: () => api.getReconcile(30),
  reconcileAction: () => api.reconcileAction({ action: "dismiss", ids: [1] }),
  getGenericPatterns: () => api.getGenericPatterns(),
  setGenericPattern: () => api.setGenericPattern("x", true),
  listManualRecurring: () => api.listManualRecurring(),
  createManualRecurringItem: () => api.createManualRecurringItem(any({})),
  updateManualRecurring: () => api.updateManualRecurring(1, any({})),
  deleteManualRecurring: () => api.deleteManualRecurring(1),
  getManualRecurringCandidates: () => api.getManualRecurringCandidates(1),
  apiFetch: () => api.apiFetch("/api/x"),
  getToday: () => api.getToday(),
  snoozeSuggestion: () => api.snoozeSuggestion("key"),
  completeSuggestion: () => api.completeSuggestion("key"),
  getInboxAccounts: () => api.getInboxAccounts(),
  getInbox: () => api.getInbox(),
  getInboxFiltered: () => api.getInbox("pending"),
  getInboxDocument: () => api.getInboxDocument(1),
  uploadInbox: () => api.uploadInbox(file),
  uploadInboxWithKind: () => api.uploadInbox(file, "receipt", true),
  updateInbox: () => api.updateInbox(1, { action: "extract", consent: true }),
  deleteInboxDocument: () => api.deleteInboxDocument(1),
  addCalendarReminder: () => api.addCalendarReminder({ title: "x", date: "2026-01-01" }),
  deleteCalendarReminder: () => api.deleteCalendarReminder(1),
  getCalendar: () => api.getCalendar(),
  getCalendarRange: () => api.getCalendar("2026-01-01", "2026-01-31"),
  setInsuranceClaimStatus: () => api.setInsuranceClaimStatus(1, "open"),
  getBusinessProfile: () => api.getBusinessProfile(),
  saveBusinessProfile: () => api.saveBusinessProfile({ enabled: true, profile: {} }),
  getBusinessVat: () => api.getBusinessVat(),
  getBusinessVatRange: () => api.getBusinessVat("2026-01-01", "2026-01-31"),
  saveProfileUpdate: () => api.saveProfile(1, "Name", { avatarEmoji: "x" }),
  saveBankCredentialsFull: () =>
    api.saveBankCredentials(
      "leumi",
      {},
      { label: "L", credentialId: 2, requiresManualTwoFactor: true },
    ),
  testBankConnectionOptions: () =>
    api.testBankConnection("leumi", { credentialId: 1, credentials: { u: "x" } }),
  getTransactionsFiltered: () =>
    api.getTransactions({
      categoryIds: [1, 2],
      credentialIds: [3],
      hidden: "1",
      owner: "x",
      account: "1",
      search: "s",
      kind: "expense",
      sort: "date",
      order: "desc",
      limit: 5,
      offset: 0,
      category: 1,
      provider: "leumi",
    }),
  getTransactionsSummaryCreds: () =>
    api.getTransactionsSummary({ from: "a", to: "b", credentialIds: [1, 2] }),
  getSummaryRange: () => api.getSummary({ from: "a", to: "b", months: 3, owner: "x" }),
  getCategoriesExpense: () => api.getCategories("expense"),
  getBudgetPeriodDefault: () => api.getBudgetPeriod(),
  getHomeDefault: () => api.getHome(),
  getHomeOwnerOnly: () => api.getHome("shared"),
  deletePlanItemNetWorth: () => api.deletePlanItem("netWorth", "2026-01-01"),
  savePeriodicUpdate: () => api.savePeriodic({ id: 1 }),
  deletePensionKeep: () => api.deletePension(1),
  getRecapYear: () => api.getRecap({ year: 2026 }),
  getRecapEmpty: () => api.getRecap({}),
  getTagReportAll: () => api.getTagReport(),
  updateFolderImportPatch: () => api.updateFolderImport({ enabled: true }),
  undoBudgetMoveAll: () => api.undoBudgetMove("2026-01"),
  getControlDefault: () => api.getControl(),
  getSharesAll: () => api.getShares(),
  getPreferenceNull: () => api.getPreference("k", null),
  putPreferenceNull: () => api.putPreference("k", "v", 1, null),
  listOllamaModelsUrl: () => api.listOllamaModels("http://localhost:11434"),
  importStatementOptions: () => api.importStatement("1", [], true, "card", "f.csv"),
};

describe("API client wrappers", () => {
  for (const [name, invoke] of Object.entries(invocations)) {
    it(`${name} builds a request and resolves`, async () => {
      fetchMock.mockClear();
      await Promise.resolve(invoke());
      expect(fetchMock, name).toHaveBeenCalledTimes(1);
    });
  }
});

describe("fetchJSON", () => {
  it("parses JSON, allows an empty 204 and adds an idempotency key on a mutation", async () => {
    fetchMock.mockClear();
    await api.fetchJSON("/api/x", { method: "POST", body: "{}" });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get("idempotency-key")).toMatch(/[0-9a-f-]{36}/);

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(api.fetchJSON("/api/x", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("sends an idempotency key when randomUUID is unavailable (LAN phone over HTTP)", async () => {
    const original = globalThis.crypto;
    vi.stubGlobal("crypto", {
      getRandomValues: (array: Uint8Array): Uint8Array => {
        const bytes = new Uint8Array(array.length);
        webcrypto.getRandomValues(bytes);
        array.set(bytes);
        return array;
      },
    });
    try {
      fetchMock.mockClear();
      await api.fetchJSON("/api/x", { method: "POST", body: "{}" });
      const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(new Headers(init.headers).get("idempotency-key")).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    } finally {
      vi.stubGlobal("crypto", original);
    }
  });

  it("maps a network failure to an ApiError with status network", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(api.fetchJSON("/api/x")).rejects.toMatchObject({
      name: "ApiError",
      status: "network",
    });
  });

  it("keeps the server code and details on a 4xx", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "nope", code: "duplicateName" }), { status: 409 }),
    );
    await expect(api.fetchJSON("/api/x")).rejects.toMatchObject({
      status: 409,
      code: "duplicateName",
    });
  });

  it("reports bad JSON as an ApiError instead of a SyntaxError", async () => {
    fetchMock.mockResolvedValueOnce(new Response("not json", { status: 200 }));
    await expect(api.fetchJSON("/api/x")).rejects.toMatchObject({ status: 200 });
  });

  it("imports a Wise statement and keeps the server code on a failed upload", async () => {
    fetchMock.mockClear();
    fetchMock.mockResolvedValueOnce(
      response({ format: "history", rows: 1, skipped: 0, added: 1, updated: 0, duplicates: 0 }),
    );
    await expect(api.importWiseStatement(1, file)).resolves.toMatchObject({ added: 1 });

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: "sync-running" }), { status: 409 }),
    );
    await expect(api.importWiseStatement(1, file)).rejects.toMatchObject({
      status: 409,
      message: "sync-running",
    });

    fetchMock.mockResolvedValueOnce(new Response("not json", { status: 502 }));
    await expect(api.importWiseStatement(1, file)).rejects.toMatchObject({ status: 502 });

    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(api.importWiseStatement(1, file)).rejects.toMatchObject({
      status: "network",
    });
  });

  it("words known and unknown failures in both languages", () => {
    expect(api.friendlyError("network", "", "en")).toContain("Can't reach");
    expect(api.friendlyError(500, "", "he")).toContain("משהו");
    expect(api.friendlyError(418, "teapot", "en")).toContain("Some details");
    expect(api.friendlyError(400, JSON.stringify({ code: "disk_full" }), "en")).toContain("disk");
  });
});

describe("fetchJSON request headers", () => {
  const lastHeaders = () =>
    new Headers((fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit])[1].headers);

  it("adds no workspace, profile or idempotency header to a plain GET when nothing is selected", async () => {
    setActiveWorkspaceId(null);
    fetchMock.mockClear();
    await api.fetchJSON("/api/x");

    const headers = lastHeaders();
    expect(headers.get("x-workspace-id")).toBeNull();
    expect(headers.get("x-profile-id")).toBeNull();
    expect(headers.get("idempotency-key")).toBeNull();
  });

  it("injects the active workspace and profile, but keeps explicit headers", async () => {
    setActiveProfile({ id: 7, workspaceId: 42 });

    fetchMock.mockClear();
    await api.fetchJSON("/api/x");
    let headers = lastHeaders();
    expect(headers.get("x-workspace-id")).toBe("42");
    expect(headers.get("x-profile-id")).toBe("7");
    expect(headers.get("idempotency-key")).toBeNull();

    await api.fetchJSON("/api/x", { headers: { "x-workspace-id": "9" } });
    headers = lastHeaders();
    expect(headers.get("x-workspace-id")).toBe("9");
    expect(headers.get("x-profile-id")).toBe("7");

    await api.fetchJSON("/api/x", { method: "post", headers: { "idempotency-key": "given" } });
    expect(lastHeaders().get("idempotency-key")).toBe("given");

    await api.fetchJSON("/api/x", { method: "HEAD" });
    expect(lastHeaders().get("idempotency-key")).toBeNull();

    setActiveWorkspaceId(null);
  });
});

describe("fetchJSON body and status branches", () => {
  it("falls back when an error body cannot be read", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: () => Promise.reject(new Error("read failed")),
    } as unknown as Response);

    await expect(api.fetchJSON("/api/x")).rejects.toMatchObject({ status: 500 });
  });

  it("treats an unreadable or whitespace-only success body as empty", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: () => Promise.reject(new Error("read failed")),
    } as unknown as Response);
    await expect(api.fetchJSON("/api/x")).resolves.toBeUndefined();

    fetchMock.mockResolvedValueOnce(new Response("   ", { status: 200 }));
    await expect(api.fetchJSON("/api/x")).resolves.toBeUndefined();
  });

  it("keeps parsed error details even when code is not a string", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Could not save", code: 42 }), { status: 400 }),
    );

    const error = await api.fetchJSON("/api/x").catch((reason: unknown) => reason);
    expect(error).toMatchObject({ name: "ApiError", status: 400 });
    expect((error as api.ApiError).code).toBeUndefined();
    expect((error as api.ApiError).details).toEqual({ message: "Could not save", code: 42 });
  });

  it("keeps a JSON null or primitive error body as details instead of losing it", async () => {
    fetchMock.mockResolvedValueOnce(new Response("null", { status: 400 }));
    const nullError = await api.fetchJSON("/api/x").catch((reason: unknown) => reason);
    expect(nullError).toMatchObject({ name: "ApiError", status: 400 });
    expect((nullError as api.ApiError).details).toBeNull();

    fetchMock.mockResolvedValueOnce(new Response("42", { status: 400 }));
    const numberError = await api.fetchJSON("/api/x").catch((reason: unknown) => reason);
    expect((numberError as api.ApiError).code).toBeUndefined();
    expect((numberError as api.ApiError).details).toBe(42);
  });
});

describe("friendlyError wording branches", () => {
  it("maps machine codes and 409 sync conflicts to readable copy", () => {
    expect(api.friendlyError(400, JSON.stringify({ code: "last-profile" }), "en")).toContain(
      "last profile",
    );
    expect(api.friendlyError(400, JSON.stringify({ code: "last-profile" }), "he")).not.toContain(
      "last-profile",
    );
    expect(api.friendlyError(409, `sync running ${"x".repeat(200)}`, "en")).toContain(
      "already running",
    );
    expect(api.friendlyError(409, "conflict", "en")).toContain("data changed");
  });

  it("falls back by status for unknown and malformed details", () => {
    expect(api.friendlyError(429, "", "en")).toContain("Too many");
    expect(api.friendlyError(500, "", "en")).toContain("Something went wrong");
    expect(api.friendlyError(418, "", "en")).toContain("Some details");
    expect(api.friendlyError(400, "bad_request", "en")).toContain("Some details");
    expect(api.friendlyError(400, "<script>alert(1)</script>", "en")).toContain("Some details");
    expect(api.friendlyError(400, "x".repeat(200), "en")).toContain("Some details");
    expect(api.friendlyError(400, JSON.stringify({ code: "unknown-code" }), "en")).toContain(
      "Some details",
    );
  });

  it("accepts server copy only when it matches the UI language", () => {
    expect(api.friendlyError(400, JSON.stringify({ message: "Please fix the form" }), "en")).toBe(
      "Please fix the form",
    );
    expect(api.friendlyError(400, JSON.stringify({ error: "Please fix the form" }), "en")).toBe(
      "Please fix the form",
    );
    expect(api.friendlyError(400, "שגיאה בטופס", "he")).toBe("שגיאה בטופס");
    expect(api.friendlyError(400, "שגיאה בטופס", "en")).toContain("Some details");
  });
});
describe("streaming sync and model pull", () => {
  function waitForSync(
    events: api.SyncProgressEvent[],
    run: (onEvent: (event: api.SyncProgressEvent) => void) => { cancel: () => void },
  ) {
    return new Promise<{ cancel: () => void }>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), 2000);
      const { cancel } = run((event) => {
        events.push(event);
        if (event.type === "complete" || event.type === "error") {
          clearTimeout(timer);
          resolve({ cancel });
        }
      });
    });
  }

  it("streams sync events and settles on complete", async () => {
    fetchMock.mockResolvedValueOnce(
      sse(
        'event: plan\ndata: {"percent":10}\n\nevent: provider-start\ndata: {"provider":"leumi"}\n\nevent: complete\ndata: {"ok":true}\n\n',
      ),
    );
    const events: api.SyncProgressEvent[] = [];
    const { cancel } = await waitForSync(events, (onEvent) => api.startSync(5, onEvent));
    expect(events.map((event) => event.type)).toEqual(["plan", "provider-start", "complete"]);
    expect(events[0].data).toEqual({ percent: 10 });
    cancel();
  });

  it("skips malformed sync data and eventless data lines", async () => {
    fetchMock.mockResolvedValueOnce(
      sse(
        'event: plan\ndata: not-json\n\nevent: provider-done\ndata: {"a":1}\n\ndata: {"ignored":true}\n\nevent: error\ndata: {"message":"bad"}\n\n',
      ),
    );
    const events: api.SyncProgressEvent[] = [];
    await waitForSync(events, (onEvent) => api.startSync(undefined, onEvent));
    expect(events.map((event) => event.type)).toEqual(["provider-done", "error"]);
  });

  it("reports a stream that ends without complete", async () => {
    fetchMock.mockResolvedValueOnce(sse('event: plan\ndata: {"percent":10}\n\n'));
    const events: api.SyncProgressEvent[] = [];
    await waitForSync(events, (onEvent) => api.startSync(1, onEvent));
    expect(events.at(-1)?.type).toBe("error");
    expect(String(events.at(-1)?.data.message)).toMatch(/connection dropped|נקטע/);
  });

  it("maps a failed sync response and a body-less response to errors", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: "sync-running" }), { status: 409 }),
    );
    let events: api.SyncProgressEvent[] = [];
    await waitForSync(events, (onEvent) => api.startSync(1, onEvent));
    expect(String(events[0]?.data.message)).toMatch(/already running|כבר רץ/);

    fetchMock.mockResolvedValueOnce({
      ok: true,
      body: null,
      text: async () => "",
    } as unknown as Response);
    events = [];
    await waitForSync(events, (onEvent) => api.startSync(1, onEvent));
    expect(events[0]?.type).toBe("error");
  });

  it("maps a thrown sync error and ignores an abort", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    let events: api.SyncProgressEvent[] = [];
    await waitForSync(events, (onEvent) => api.startSync(1, onEvent));
    expect(events[0]?.type).toBe("error");

    fetchMock.mockImplementationOnce(
      (_url?: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );
    events = [];
    const request = api.startSync(1, (event) => events.push(event));
    request.cancel();
    await flush();
    await flush();
    expect(events).toEqual([]);
  });

  function waitForPull(
    events: api.PullEvent[],
    run: (onEvent: (event: api.PullEvent) => void) => { cancel: () => void },
  ) {
    return new Promise<{ cancel: () => void }>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), 2000);
      const { cancel } = run((event) => {
        events.push(event);
        if (event.type === "complete" || event.type === "error") {
          clearTimeout(timer);
          resolve({ cancel });
        }
      });
    });
  }

  it("streams a model pull and skips malformed data", async () => {
    fetchMock.mockResolvedValueOnce(
      sse(
        'event: progress\ndata: not-json\n\nevent: progress\ndata: {"status":"pulling","total":10}\n\nevent: complete\ndata: {"status":"success"}\n\n',
      ),
    );
    const events: api.PullEvent[] = [];
    const { cancel } = await waitForPull(events, (onEvent) =>
      api.pullOllamaModel("llama", "http://localhost", onEvent),
    );
    expect(events.map((event) => event.type)).toEqual(["progress", "complete"]);
    expect(events[0].data).toEqual({ status: "pulling", total: 10 });
    cancel();
  });

  it("reports a failed pull, a body-less pull and a thrown pull", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: "disk_full" }), { status: 500 }),
    );
    let events: api.PullEvent[] = [];
    await waitForPull(events, (onEvent) => api.pullOllamaModel("m", undefined, onEvent));
    expect(events[0]).toMatchObject({ type: "error", data: { status: "error" } });

    fetchMock.mockResolvedValueOnce({
      ok: true,
      body: null,
      text: async () => "",
    } as unknown as Response);
    events = [];
    await waitForPull(events, (onEvent) => api.pullOllamaModel("m", undefined, onEvent));
    expect(events[0].type).toBe("error");

    fetchMock.mockRejectedValueOnce(new Error("offline"));
    events = [];
    await waitForPull(events, (onEvent) => api.pullOllamaModel("m", undefined, onEvent));
    expect(events[0].type).toBe("error");
  });

  it("ignores an aborted pull and leaves an open stream without an event", async () => {
    fetchMock.mockImplementationOnce(
      (_url?: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );
    const events: api.PullEvent[] = [];
    const request = api.pullOllamaModel("m", undefined, (event) => events.push(event));
    request.cancel();
    await flush();
    await flush();
    expect(events).toEqual([]);

    fetchMock.mockResolvedValueOnce(sse('event: progress\ndata: {"status":"pulling"}\n\n'));
    await api.pullOllamaModel("m", undefined, (event) => events.push(event));
    await flush();
    expect(events).toHaveLength(1);
  });
});
describe("import retry and stored file branches", () => {
  it("retries an import with the committed batch id", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: "postCommitIncomplete", details: { batchId: 7 } }), {
        status: 503,
      }),
    );
    fetchMock.mockResolvedValueOnce(response({ ready: 0, added: 1 }));
    await expect(api.importStatement("1", [])).resolves.toMatchObject({ added: 1 });
    const [, init] = fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit];
    expect(String(init.body)).toContain('"batchId":7');
  });

  it("rethrows an incomplete import when no numeric batch id is returned", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: "postCommitIncomplete", details: { batchId: "7" } }), {
        status: 503,
      }),
    );
    await expect(api.importStatement("1", [])).rejects.toMatchObject({ status: 503 });

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: "postCommitIncomplete" }), { status: 503 }),
    );
    await expect(api.importStatement("1", [])).rejects.toMatchObject({ status: 503 });

    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(api.importStatement("1", [])).rejects.toMatchObject({ status: "network" });
  });

  it("keeps a server code only when the Wise error body has one", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: null }), { status: 400 }));
    await expect(api.importWiseStatement(1, file)).rejects.toMatchObject({ status: 400 });
  });

  it("returns stored-file blobs and keeps their error branches", async () => {
    const blob = new Blob(["stored"]);
    fetchMock.mockResolvedValueOnce(new Response(blob, { status: 200 }));
    await expect(api.fetchReceipt(1)).resolves.toBeInstanceOf(Blob);

    fetchMock.mockResolvedValueOnce(new Response(blob, { status: 200 }));
    await expect(api.fetchInsuranceDocument(1)).resolves.toBeInstanceOf(Blob);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: "not-found" }), { status: 404 }),
    );
    await expect(api.fetchReceipt(1)).rejects.toMatchObject({ status: 404 });

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: () => Promise.reject(new Error("read failed")),
    } as unknown as Response);
    await expect(api.fetchInsuranceDocument(1)).rejects.toMatchObject({ status: 500 });

    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(api.fetchReceipt(1)).rejects.toMatchObject({ status: "network" });

    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(api.fetchInsuranceDocument(1)).rejects.toMatchObject({ status: "network" });
  });

  it("deletes a rule on success and keeps its failure branches", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(api.deleteRule(1)).resolves.toBeUndefined();

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: "not-found" }), { status: 404 }),
    );
    await expect(api.deleteRule(1)).rejects.toMatchObject({ status: 404 });

    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(api.deleteRule(1)).rejects.toMatchObject({ status: "network" });
  });

  it("wraps a network failure from the raw fetch helper", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(api.apiFetch("/api/x")).rejects.toMatchObject({ status: "network" });
  });
});

describe("friendlyError optional branches", () => {
  it("reads the page language when no language is passed", () => {
    const globals = globalThis as { document?: unknown };
    const previous = globals.document;
    try {
      globals.document = { documentElement: { lang: "en" } };
      expect(api.friendlyError(400, "teapot")).toContain("Some details");
    } finally {
      if (previous === undefined) delete globals.document;
      else globals.document = previous;
    }
    expect(api.friendlyError(400, "teapot")).toContain("חלק");
  });

  it("falls back by status for known statuses and unknown details", () => {
    expect(api.friendlyError(401, "", "en")).toContain("sign in");
    expect(api.friendlyError(403, "", "en")).toContain("permission");
    expect(api.friendlyError(404, "", "en")).toContain("couldn't find");
    expect(api.friendlyError(409, JSON.stringify({ code: "sync-running" }), "en")).toContain(
      "already running",
    );
    expect(api.friendlyError("network", "A real message", "en")).toBe("A real message");
    expect(api.friendlyError(500, JSON.stringify({ message: "x", code: 42 }), "en")).toContain(
      "Something went wrong",
    );
    expect(
      api.friendlyError(400, JSON.stringify({ message: "x", code: "has-children" }), "en"),
    ).toContain("subcategories");
    expect(api.friendlyError(400, JSON.stringify({}), "en")).toContain("Some details");
    expect(api.friendlyError(400, JSON.stringify({ error: "", message: "" }), "en")).toContain(
      "Some details",
    );
  });

  it("keeps explicit workspace and profile headers", async () => {
    setActiveProfile({ id: 7, workspaceId: 42 });
    fetchMock.mockClear();
    await api.fetchJSON("/api/x", {
      headers: { "x-workspace-id": "9", "x-profile-id": "8" },
    });
    const [, init] = fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(headers.get("x-workspace-id")).toBe("9");
    expect(headers.get("x-profile-id")).toBe("8");
    setActiveWorkspaceId(null);
  });
});
