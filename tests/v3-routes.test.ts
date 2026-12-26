import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  db: {} as Record<string, unknown> | null,
  repo: {
    getTodaySummary: vi.fn(),
    getRecap: vi.fn(),
    getPlannedPayload: vi.fn(),
    savePlannedItem: vi.fn(),
    setPlannedStatus: vi.fn(),
    deletePlannedItem: vi.fn(),
    matchPlanned: vi.fn(),
    linkPlannedItem: vi.fn(),
    unlinkPlannedItem: vi.fn(),
    rejectPlannedCandidate: vi.fn(),
    listRules: vi.fn(),
    createRule: vi.fn(),
    applyRuleToPastWithUndo: vi.fn(),
    deleteRule: vi.fn(),
    previewRule: vi.fn(),
    undoRuleApplication: vi.fn(),
    listExcludedMerchants: vi.fn(),
    deleteExcludedMerchant: vi.fn(),
    listCategoriesV3: vi.fn(),
    getCategoryDetail: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
    setBudgetModesBulk: vi.fn(),
    getPreference: vi.fn(),
    setPreference: vi.fn(),
    preferenceProfile: vi.fn(),
    isPreferenceKey: vi.fn(),
    listPayees: vi.fn(),
    createPayee: vi.fn(),
    addPayeeAlias: vi.fn(),
    assignPayee: vi.fn(),
    previewPayeeMerge: vi.fn(),
    listWorkspaceAudit: vi.fn(),
    AUDIT_ACTION_PREFIX: /^[a-z0-9._-]+$/,
    getPendingFile: vi.fn(),
    setPendingStatus: vi.fn(),
    mergePayees: vi.fn(),
    backfillPayees: vi.fn(),
    payeeReport: vi.fn(),
    getCurrencyUsage: vi.fn(),
    getBaseCurrency: vi.fn(),
    getAppSettings: vi.fn(),
    updateAppSettings: vi.fn(),
    getAccountNumbers: vi.fn(),
    getOwnerRows: vi.fn(),
    getWorkspaceSettingRows: vi.fn(),
    setWorkspaceSettingValue: vi.fn(),
    getProfileName: vi.fn(),
    getPivot: vi.fn(),
    getNetWorthReport: vi.fn(),
    getOverdraft: vi.fn(),
    getWellbeingHistory: vi.fn(),
    recordWellbeing: vi.fn(),
    getTrackerSpend: vi.fn(),
    getTransactionsSummary: vi.fn(),
    getMerchantRows: vi.fn(),
    listCategories: vi.fn(),
    listTransactions: vi.fn(),
    createManualTransaction: vi.fn(),
    deleteManualTransaction: vi.fn(),
    updateTransactionFields: vi.fn(),
    listDeletedTransactions: vi.fn(),
    purgeDeletedTransactions: vi.fn(),
    restoreTransaction: vi.fn(),
    getPlanSummary: vi.fn(),
    previewSplit: vi.fn(),
    applySplit: vi.fn(),
    setTransactionCategory: vi.fn(),
    setTransactionExcluded: vi.fn(),
    setTransactionReviewed: vi.fn(),
    setTransactionNeedsReview: vi.fn(),
    getTransactionContext: vi.fn(),
    softDeleteTransaction: vi.fn(),
    updateTransactionMetadata: vi.fn(),
    getPipThread: vi.fn(),
    listPipMessages: vi.fn(),
    addPipMessage: vi.fn(),
    getManagedPerson: vi.fn(),
    managedPersonReport: vi.fn(),
    listManagedPersons: vi.fn(),
    managedPersonReminder: vi.fn(),
    createManagedPerson: vi.fn(),
    updateManagedPerson: vi.fn(),
    matchInboxDocument: vi.fn(),
    getInboxDocument: vi.fn(),
    setInboxDocumentStatus: vi.fn(),
    listInbox: vi.fn(),
    countPendingInbox: vi.fn(),
    addPipFeedback: vi.fn(),
    addPipMemory: vi.fn(),
    deletePipMemory: vi.fn(),
    readPipMemory: vi.fn(),
  },
}));

vi.mock("@/server/insights/fx-rates", () => ({ dailyRates: vi.fn() }));

vi.mock("@/server/v3/db", () => ({
  v3Database: () => state.db,
  v3WorkspaceId: () => "1",
}));

vi.mock("@penny/db", () => state.repo);

import { GET as health } from "@/app/api/v3/health/route";
import { GET as plannedGet, POST as plannedPost } from "@/app/api/v3/planned/route";
import { DELETE as plannedDelete, PATCH as plannedPatch } from "@/app/api/v3/planned/[id]/route";
import { POST as plannedAct } from "@/app/api/v3/planned/act/route";
import { GET as rules, POST as createRuleRoute } from "@/app/api/v3/rules/route";
import { DELETE as deleteRuleRoute } from "@/app/api/v3/rules/[id]/route";
import { POST as previewRuleRoute } from "@/app/api/v3/rules/preview/route";
import { POST as undoRuleRoute } from "@/app/api/v3/rules/undo/route";
import { GET as excludedMerchants } from "@/app/api/v3/excluded-merchants/route";
import { DELETE as deleteExcludedMerchant } from "@/app/api/v3/excluded-merchants/[id]/route";
import {
  GET as listCategoriesRoute,
  POST as createCategoryRoute,
} from "@/app/api/v3/categories/route";
import {
  DELETE as deleteCategoryRoute,
  PATCH as updateCategoryRoute,
} from "@/app/api/v3/categories/[id]/route";
import { PUT as setBudgetModesRoute } from "@/app/api/v3/categories/budget-modes/route";
import { GET as categoryDetailRoute } from "@/app/api/v3/categories/[id]/detail/route";
import { GET as planGetRoute } from "@/app/api/v3/plan/route";
import {
  DELETE as manualDeleteRoute,
  PATCH as manualPatchRoute,
  POST as manualPostRoute,
} from "@/app/api/v3/transactions/manual/route";
import { DELETE as cashDeleteRoute } from "@/app/api/v3/transactions/cash/route";
import { POST as workspaceSplitRoute } from "@/app/api/v3/workspaces/split/route";
import { GET as pipMessagesRoute } from "@/app/api/v3/pip/threads/[id]/messages/route";
import { GET as managedReportRoute } from "@/app/api/v3/managed/[id]/report/route";
import { POST as managedCreateRoute } from "@/app/api/v3/managed/route";
import { PATCH as managedPatchRoute } from "@/app/api/v3/managed/[id]/route";
import { POST as documentMatchRoute } from "@/app/api/v3/documents/[id]/match/route";
import { POST as trashPostRoute } from "@/app/api/v3/trash/route";
import { GET as ownersGetRoute } from "@/app/api/v3/transactions/owners/route";
import { GET as payeesGetRoute, POST as payeesPostRoute } from "@/app/api/v3/payees/route";
import { GET as auditGetRoute } from "@/app/api/v3/audit/route";
import { POST as pendingActionRoute } from "@/app/api/v3/import/pending/[id]/route";
import { GET as inboxRoute } from "@/app/api/v3/inbox/route";
import { GET as inboxDocumentRoute } from "@/app/api/v3/inbox/[id]/route";
import {
  DELETE as pipMemoryDeleteRoute,
  POST as pipMemoryPostRoute,
} from "@/app/api/v3/pip/memory/route";
import { POST as pipFeedbackRoute } from "@/app/api/v3/pip/threads/[id]/feedback/route";
import {
  GET as getPreferenceRoute,
  PUT as setPreferenceRoute,
} from "@/app/api/v3/preferences/route";
import { GET as payees, POST as payeeAction } from "@/app/api/v3/payees/route";
import { GET as currencies } from "@/app/api/v3/currencies/route";
import { GET as getSettingsRoute, PUT as updateSettingsRoute } from "@/app/api/v3/settings/route";
import { GET as pivotRoute } from "@/app/api/v3/pivot/route";
import { GET as overdraftRoute } from "@/app/api/v3/overdraft/route";
import { GET as netWorthRoute } from "@/app/api/v3/reports/net-worth-drivers/route";
import { GET as getWellbeingRoute, POST as postWellbeingRoute } from "@/app/api/v3/wellbeing/route";
import { GET as trackerSpendRoute } from "@/app/api/v3/trackers/spend/route";
import { GET as transactionsSummaryRoute } from "@/app/api/v3/transactions/summary/route";
import { GET as merchantsRoute } from "@/app/api/v3/transactions/merchants/route";
import { GET as recap } from "@/app/api/v3/recap/route";
import { GET as today } from "@/app/api/v3/today/route";
import { GET as categories } from "@/app/api/v3/categories/route";
import { GET as transactions } from "@/app/api/v3/transactions/route";
import { dailyRates } from "@/server/insights/fx-rates";
import { POST as setCategory } from "@/app/api/v3/transactions/[id]/category/route";
import { POST as setExcluded } from "@/app/api/v3/transactions/[id]/exclude/route";
import { POST as setApproved } from "@/app/api/v3/transactions/[id]/approve/route";
import { PATCH as transactionPatchRoute } from "@/app/api/v3/transactions/[id]/route";

const ctx = (id = "5") => ({ params: Promise.resolve({ id }) });
const post = (body: unknown) =>
  new Request("http://localhost/api/v3/transactions/5/category", {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost" },
    body: JSON.stringify(body),
  });

const jsonRequest = (body: unknown) =>
  new Request("http://localhost/api/v3/planned/act", {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost" },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  state.db = {};
  for (const fn of Object.values(state.repo))
    if (typeof fn === "function") (fn as ReturnType<typeof vi.fn>).mockReset();
});

describe("v3 API routes", () => {
  it("reports health and 503 when Postgres is not configured", async () => {
    state.db = null;
    expect((await health()).status).toBe(503);
    state.db = { get: vi.fn().mockResolvedValue({ version: "17.2" }) };
    const response = await health();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      database: "postgres",
      version: "17.2",
    });
  });

  it("serves today, categories and transactions", async () => {
    state.repo.getTodaySummary.mockResolvedValue({ netWorth: "10.00", accounts: [] });
    state.repo.listCategoriesV3.mockResolvedValue([{ id: 1, name: "Groceries" }]);
    state.repo.listTransactions.mockResolvedValue({ transactions: [], total: 0 });

    expect((await today(new Request("http://localhost/api/v3/today"))).status).toBe(200);
    expect(
      (await today(new Request("http://localhost/api/v3/today?from=2026-02-30&to=2026-03-01")))
        .status,
    ).toBe(400);
    expect(
      (await today(new Request("http://localhost/api/v3/today?from=2026-02-01&to=2026-13-01")))
        .status,
    ).toBe(400);
    expect((await categories(new Request("http://localhost/api/v3/categories"))).status).toBe(200);

    const response = await transactions(
      new Request(
        "http://localhost/api/v3/transactions?search=market&kind=expense&hidden=1&limit=10",
      ),
    );
    expect(response.status).toBe(200);
    expect(state.repo.listTransactions).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      expect.objectContaining({ search: "market", kind: "expense", hidden: true, limit: 10 }),
    );
    expect(
      (
        await transactions(
          new Request("http://localhost/api/v3/transactions?from=2026-02-30&to=2026-03-01"),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await transactions(
          new Request("http://localhost/api/v3/transactions?from=2026-02-01&to=2026-04-31"),
        )
      ).status,
    ).toBe(400);
    for (const query of [
      "limit=999999999999999999999",
      "offset=01",
      "category=999999999999999999999",
      "category=0",
      "categoryId=0x2",
    ]) {
      expect(
        (await transactions(new Request(`http://localhost/api/v3/transactions?${query}`))).status,
        query,
      ).toBe(400);
    }
  });

  it("validates the recap query and passes the workspace through", async () => {
    state.repo.getRecap.mockResolvedValue({
      mode: "month",
      recap: { month: "2026-02", spent: 0 },
    });
    expect((await recap(new Request("http://localhost/api/v3/recap?month=2026-02"))).status).toBe(
      200,
    );
    expect(state.repo.getRecap).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      expect.objectContaining({
        month: "2026-02",
        year: undefined,
        today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      }),
    );

    expect((await recap(new Request("http://localhost/api/v3/recap?month=2026-13"))).status).toBe(
      400,
    );
    expect((await recap(new Request("http://localhost/api/v3/recap?year=26"))).status).toBe(400);
    state.db = null;
    expect((await recap(new Request("http://localhost/api/v3/recap"))).status).toBe(503);
  });

  it("serves and validates the planned surface", async () => {
    state.db = {};
    state.repo.getPlannedPayload.mockResolvedValue({
      items: [],
      accounts: [],
      totals: { planned: 0, matched: 0, overdue: 0, upcoming: 0 },
    });
    expect((await plannedGet(new Request("http://localhost/api/v3/planned"))).status).toBe(200);
    await plannedGet(new Request("http://localhost/api/v3/planned?billingDay=1.5"));
    expect(state.repo.getPlannedPayload).toHaveBeenLastCalledWith(
      expect.anything(),
      "1",
      expect.objectContaining({ billingDay: 10 }),
    );
    await plannedGet(new Request("http://localhost/api/v3/planned?billingDay=-5"));
    expect(state.repo.getPlannedPayload).toHaveBeenLastCalledWith(
      expect.anything(),
      "1",
      expect.objectContaining({ billingDay: 10 }),
    );
    await plannedGet(new Request("http://localhost/api/v3/planned?billingDay=15"));
    expect(state.repo.getPlannedPayload).toHaveBeenLastCalledWith(
      expect.anything(),
      "1",
      expect.objectContaining({ billingDay: 15 }),
    );
    for (const value of ["0x10", "1e1", ""]) {
      await plannedGet(new Request(`http://localhost/api/v3/planned?billingDay=${value}`));
      expect(state.repo.getPlannedPayload).toHaveBeenLastCalledWith(
        expect.anything(),
        "1",
        expect.objectContaining({ billingDay: 10 }),
      );
    }

    state.repo.savePlannedItem.mockResolvedValue(9);
    expect(
      (
        await plannedPost(
          new Request("http://localhost/api/v3/planned", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              item: { description: "Sofa", amount: "100", date: "2026-03-01" },
            }),
          }),
        )
      ).status,
    ).toBe(200);
    expect(state.repo.savePlannedItem).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      expect.objectContaining({ description: "Sofa", amount: 100 }),
    );
    expect(
      (
        await plannedPost(
          new Request("http://localhost/api/v3/planned", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ item: { description: "", amount: "100", date: "2026-03-01" } }),
          }),
        )
      ).status,
    ).toBe(400);

    state.repo.setPlannedStatus.mockResolvedValue(true);
    expect(
      (
        await plannedPatch(
          new Request("http://localhost/api/v3/planned/9", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ status: "cancelled" }),
          }),
          ctx("9"),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await plannedPatch(
          new Request("http://localhost/api/v3/planned/9", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ status: "nope" }),
          }),
          ctx("9"),
        )
      ).status,
    ).toBe(400);
    state.repo.deletePlannedItem.mockResolvedValue(true);
    expect(
      (
        await plannedDelete(
          new Request("http://localhost/api/v3/planned/9", { method: "DELETE" }),
          ctx("9"),
        )
      ).status,
    ).toBe(200);

    state.repo.matchPlanned.mockResolvedValue({ matched: 1, ambiguous: 0 });
    expect((await plannedAct(jsonRequest({ action: "match" }))).status).toBe(200);
    state.repo.linkPlannedItem.mockResolvedValue(true);
    expect((await plannedAct(jsonRequest({ action: "link", itemId: 9, txnId: 3 }))).status).toBe(
      200,
    );
    state.repo.unlinkPlannedItem.mockResolvedValue(true);
    expect((await plannedAct(jsonRequest({ action: "unlink", itemId: 9 }))).status).toBe(200);

    state.db = null;
    expect((await plannedGet(new Request("http://localhost/api/v3/planned"))).status).toBe(503);
  });

  it("serves and validates the rules surface", async () => {
    state.db = {};
    state.repo.listRules.mockResolvedValue([]);
    expect((await rules(new Request("http://localhost/api/v3/rules"))).status).toBe(200);

    state.repo.createRule.mockResolvedValue(7);
    state.repo.applyRuleToPastWithUndo.mockResolvedValue({ applied: 0, undoToken: null });
    expect(
      (
        await createRuleRoute(
          jsonRequest({ field: "merchant", op: "contains", value: "wolt", kind: "expense" }),
        )
      ).status,
    ).toBe(201);
    expect(
      (await createRuleRoute(jsonRequest({ field: "merchant", op: "contains", kind: "expense" })))
        .status,
    ).toBe(400);

    state.repo.previewRule.mockResolvedValue({ count: 1, sample: ["Wolt"] });
    expect((await previewRuleRoute(jsonRequest({ rule: {} }))).status).toBe(400);
    state.repo.undoRuleApplication.mockResolvedValue({ ok: true });
    expect(
      (await undoRuleRoute(jsonRequest({ token: "00000000-0000-0000-0000-000000000000" }))).status,
    ).toBe(200);

    state.repo.deleteRule.mockResolvedValue(true);
    expect(
      (
        await deleteRuleRoute(
          new Request("http://localhost/api/v3/rules/7", { method: "DELETE" }),
          ctx("7"),
        )
      ).status,
    ).toBe(204);
    state.repo.deleteRule.mockClear();
    expect(
      (
        await deleteRuleRoute(
          new Request("http://localhost/api/v3/rules/0x7", { method: "DELETE" }),
          ctx("0x7"),
        )
      ).status,
    ).toBe(400);
    expect(state.repo.deleteRule).not.toHaveBeenCalled();

    state.repo.listExcludedMerchants.mockResolvedValue([]);
    expect(
      (await excludedMerchants(new Request("http://localhost/api/v3/excluded-merchants"))).status,
    ).toBe(200);
    state.repo.deleteExcludedMerchant.mockResolvedValue(true);
    expect(
      (
        await deleteExcludedMerchant(
          new Request("http://localhost/api/v3/excluded-merchants/3", { method: "DELETE" }),
          ctx("3"),
        )
      ).status,
    ).toBe(200);
    state.repo.deleteExcludedMerchant.mockClear();
    expect(
      (
        await deleteExcludedMerchant(
          new Request("http://localhost/api/v3/excluded-merchants/0x3", { method: "DELETE" }),
          ctx("0x3"),
        )
      ).status,
    ).toBe(400);
    expect(state.repo.deleteExcludedMerchant).not.toHaveBeenCalled();

    state.db = null;
    expect((await rules(new Request("http://localhost/api/v3/rules"))).status).toBe(503);
  });

  it("serves and validates the categories surface", async () => {
    state.db = {};
    state.repo.listCategoriesV3.mockResolvedValue([]);
    expect(
      (await listCategoriesRoute(new Request("http://localhost/api/v3/categories"))).status,
    ).toBe(200);

    state.repo.createCategory.mockResolvedValue({ id: 7, name: "QA", kind: "expense" });
    expect((await createCategoryRoute(jsonRequest({ name: "QA", kind: "expense" }))).status).toBe(
      201,
    );
    expect((await createCategoryRoute(jsonRequest({ name: "", kind: "expense" }))).status).toBe(
      400,
    );
    expect((await createCategoryRoute(jsonRequest({ name: "QA", kind: "transfer" }))).status).toBe(
      400,
    );
    expect(
      (await createCategoryRoute(jsonRequest({ name: "QA", kind: "expense", parentId: -1 })))
        .status,
    ).toBe(400);
    expect(
      (await createCategoryRoute(jsonRequest({ name: "QA", kind: "expense", parentId: 1e20 })))
        .status,
    ).toBe(400);
    expect(
      (
        await createCategoryRoute(
          jsonRequest({ name: "QA", kind: "expense", description: "x".repeat(501) }),
        )
      ).status,
    ).toBe(400);

    state.repo.updateCategory.mockResolvedValue({ id: 7, name: "QA2" });
    expect(
      (
        await updateCategoryRoute(
          new Request("http://localhost/api/v3/categories/7", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ name: "QA2" }),
          }),
          ctx("7"),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await updateCategoryRoute(
          new Request("http://localhost/api/v3/categories/7", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ budgetMode: "nope" }),
          }),
          ctx("7"),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await updateCategoryRoute(
          new Request("http://localhost/api/v3/categories/0x7", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ name: "QA2" }),
          }),
          ctx("0x7"),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await updateCategoryRoute(
          new Request("http://localhost/api/v3/categories/7", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ parentId: -1 }),
          }),
          ctx("7"),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await updateCategoryRoute(
          new Request("http://localhost/api/v3/categories/7", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ parentId: 1e20 }),
          }),
          ctx("7"),
        )
      ).status,
    ).toBe(400);

    state.repo.deleteCategory.mockResolvedValue({
      ok: false,
      reason: "has-children",
      children: [{ id: 8, name: "Child" }],
    });
    expect(
      (
        await deleteCategoryRoute(
          new Request("http://localhost/api/v3/categories/7", { method: "DELETE" }),
          ctx("7"),
        )
      ).status,
    ).toBe(409);
    state.repo.deleteCategory.mockResolvedValue({
      ok: true,
      deletedCategoryId: 7,
      unassignedTransactionCount: 2,
    });
    expect(
      (
        await deleteCategoryRoute(
          new Request("http://localhost/api/v3/categories/7", { method: "DELETE" }),
          ctx("7"),
        )
      ).status,
    ).toBe(200);

    state.repo.setBudgetModesBulk.mockResolvedValue(undefined);
    expect((await setBudgetModesRoute(jsonRequest({ budgetedIds: [1, 2] }))).status).toBe(200);
    expect((await setBudgetModesRoute(jsonRequest({ budgetedIds: ["1"] }))).status).toBe(400);

    state.db = null;
    expect(
      (await listCategoriesRoute(new Request("http://localhost/api/v3/categories"))).status,
    ).toBe(503);
  });

  it("validates the pip messages thread id and existence", async () => {
    state.repo.getPipThread.mockResolvedValue({ id: 5 });
    state.repo.listPipMessages.mockResolvedValue([{ id: 1, content: "hi" }]);
    const ok = await pipMessagesRoute(
      new Request("http://localhost/api/v3/pip/threads/5/messages"),
      ctx("5"),
    );
    expect(ok.status).toBe(200);
    expect(state.repo.listPipMessages).toHaveBeenCalledWith(expect.anything(), "1", 5);

    for (const id of ["abc", "0", "-2", "1.5", "0x5"]) {
      const response = await pipMessagesRoute(
        new Request(`http://localhost/api/v3/pip/threads/${id}/messages`),
        ctx(id),
      );
      expect(response.status).toBe(404);
    }
    state.repo.getPipThread.mockResolvedValue(null);
    const missing = await pipMessagesRoute(
      new Request("http://localhost/api/v3/pip/threads/999/messages"),
      ctx("999"),
    );
    expect(missing.status).toBe(404);
  });

  it("does not coerce boolean split ids to item 1", async () => {
    state.repo.previewSplit.mockResolvedValue({
      accounts: { total: 0, moving: 0, staying: 0 },
      transactions: { total: 0, moving: 0, staying: 0 },
      assets: { total: 0, moving: 0, staying: 0 },
      goals: { total: 0, moving: 0, staying: 0 },
      membersRemoved: [],
      warnings: [],
    });
    const response = await workspaceSplitRoute(
      new Request("http://localhost/api/v3/workspaces/split", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          preview: true,
          accountIds: [true],
          assetIds: [false, 2],
          goalIds: ["3"],
        }),
      }),
      ctx(),
    );
    expect(response.status).toBe(200);
    expect(state.repo.previewSplit).toHaveBeenCalledWith(expect.anything(), "1", {
      accountIds: [],
      assetIds: [2],
      goalIds: [3],
    });
  });

  it("validates v3 manual transaction category and path ids", async () => {
    state.repo.createManualTransaction.mockResolvedValue({ id: 1 });
    const badCategory = await manualPostRoute(
      new Request("http://localhost/api/v3/transactions/manual", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          accountNumber: "cash",
          date: "2026-01-01",
          description: "Shop",
          amount: "10.00",
          kind: "expense",
          categoryId: 1e20,
        }),
      }),
    );
    expect(badCategory.status).toBe(400);
    expect(state.repo.createManualTransaction).not.toHaveBeenCalled();

    for (const id of ["01", "0x1", "1e1", "0", "-1", "1.5"]) {
      const patch = await manualPatchRoute(
        new Request(`http://localhost/api/v3/transactions/manual?id=${id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: "{}",
        }),
      );
      expect(patch.status).toBe(400);
      const del = await manualDeleteRoute(
        new Request(`http://localhost/api/v3/transactions/manual?id=${id}`, {
          method: "DELETE",
        }),
      );
      expect(del.status).toBe(400);
    }
    expect(state.repo.updateTransactionFields).not.toHaveBeenCalled();
    expect(state.repo.deleteManualTransaction).not.toHaveBeenCalled();
  });

  it("validates the cash delete query id strictly", async () => {
    for (const id of ["01", "0x1", "1e1", "0", "-1", "1.5", " 1", "1 "]) {
      const response = await cashDeleteRoute(
        new Request(`http://localhost/api/v3/transactions/cash?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
        }),
      );
      expect(response.status).toBe(400);
    }
  });

  it("validates the plan period before querying", async () => {
    state.repo.getPlanSummary.mockResolvedValue({
      period: "2026-11",
      budgetsTotal: "0",
      lines: [],
      goals: { count: 0, target: "0", saved: "0" },
    });
    const ok = await planGetRoute(new Request("http://localhost/api/v3/plan?period=2026-11"));
    expect(ok.status).toBe(200);
    expect(state.repo.getPlanSummary).toHaveBeenCalledWith(expect.anything(), "1", "2026-11");
    for (const period of ["2026-13", "2026-00", "2026-1", "99-2026"]) {
      const response = await planGetRoute(
        new Request(`http://localhost/api/v3/plan?period=${period}`),
      );
      expect(response.status).toBe(400);
    }
  });

  it("validates managed report dates before querying", async () => {
    const badPath = await managedReportRoute(
      new Request("http://localhost/api/v3/managed/5/report"),
      ctx("0x5"),
    );
    expect(badPath.status).toBe(400);
    expect(state.repo.getManagedPerson).not.toHaveBeenCalled();
    state.repo.getManagedPerson.mockResolvedValue({ id: 5 });
    state.repo.managedPersonReport.mockResolvedValue({ from: "2026-01-01", to: "2026-01-31" });
    const ok = await managedReportRoute(
      new Request(
        "http://localhost/api/v3/managed/5/report?from=2026-01-01&to=2026-01-31&openingBalance=100",
      ),
      ctx("5"),
    );
    expect(ok.status).toBe(200);
    expect(state.repo.managedPersonReport).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      { id: 5 },
      "2026-01-01",
      "2026-01-31",
      100,
    );
    await managedReportRoute(
      new Request("http://localhost/api/v3/managed/5/report?openingBalance=0x10"),
      ctx("5"),
    );
    expect(state.repo.managedPersonReport).toHaveBeenLastCalledWith(
      expect.anything(),
      "1",
      { id: 5 },
      expect.any(String),
      expect.any(String),
      0,
    );
    for (const value of ["2026-02-30", "2026-13-01", "2026-04-31"]) {
      const fromResponse = await managedReportRoute(
        new Request(`http://localhost/api/v3/managed/5/report?from=${value}`),
        ctx("5"),
      );
      expect(fromResponse.status).toBe(400);
      const toResponse = await managedReportRoute(
        new Request(`http://localhost/api/v3/managed/5/report?to=${value}`),
        ctx("5"),
      );
      expect(toResponse.status).toBe(400);
    }
  });

  it("validates managed person dates on create and update", async () => {
    state.repo.createManagedPerson.mockResolvedValue({ id: 1 });
    const createInvalid = await managedCreateRoute(
      new Request("http://localhost/api/v3/managed", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ personName: "Dana", poaDate: "2026-02-30" }),
      }),
    );
    expect(createInvalid.status).toBe(400);
    expect(state.repo.createManagedPerson).not.toHaveBeenCalled();

    const created = await managedCreateRoute(
      new Request("http://localhost/api/v3/managed", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ personName: "Dana", poaDate: "2026-01-01", reviewDate: null }),
      }),
    );
    expect(created.status).toBe(201);
    expect(state.repo.createManagedPerson).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      expect.objectContaining({ poaDate: "2026-01-01", reviewDate: null }),
    );

    state.repo.getManagedPerson.mockResolvedValue({ id: 5 });
    state.repo.updateManagedPerson.mockResolvedValue({ id: 5 });
    const patchInvalid = await managedPatchRoute(
      new Request("http://localhost/api/v3/managed/5", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reviewDate: "2026-04-31" }),
      }),
      ctx("5"),
    );
    expect(patchInvalid.status).toBe(400);
    expect(state.repo.updateManagedPerson).not.toHaveBeenCalled();

    const cleared = await managedPatchRoute(
      new Request("http://localhost/api/v3/managed/5", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reviewDate: null }),
      }),
      ctx("5"),
    );
    expect(cleared.status).toBe(200);
    expect(state.repo.updateManagedPerson).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      5,
      expect.objectContaining({ reviewDate: null }),
    );
  });

  it("passes integer limit and offset to the inbox repository", async () => {
    state.repo.listInbox.mockResolvedValue([]);
    state.repo.countPendingInbox.mockResolvedValue(0);
    const response = await inboxRoute(
      new Request("http://localhost/api/v3/inbox?limit=1.5&offset=2.9"),
    );
    expect(response.status).toBe(200);
    expect(state.repo.listInbox).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      expect.objectContaining({ limit: 1, offset: 2 }),
    );

    await inboxRoute(new Request("http://localhost/api/v3/inbox?limit=abc&offset=Infinity"));
    expect(state.repo.listInbox).toHaveBeenLastCalledWith(
      expect.anything(),
      "1",
      expect.objectContaining({ limit: 100, offset: 0 }),
    );
    await inboxRoute(new Request("http://localhost/api/v3/inbox?limit=0x10&offset=1e1"));
    expect(state.repo.listInbox).toHaveBeenLastCalledWith(
      expect.anything(),
      "1",
      expect.objectContaining({ limit: 100, offset: 0 }),
    );
  });

  it("validates pip memory expiry dates", async () => {
    state.repo.addPipMemory.mockResolvedValue({ id: 1 });
    const invalid = await pipMemoryPostRoute(
      new Request("http://localhost/api/v3/pip/memory", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "goal",
          key: "trip",
          value: "Greece",
          expiresAt: "2026-02-30",
        }),
      }),
    );
    expect(invalid.status).toBe(400);
    expect(state.repo.addPipMemory).not.toHaveBeenCalled();

    const valid = await pipMemoryPostRoute(
      new Request("http://localhost/api/v3/pip/memory", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "goal",
          key: "trip",
          value: "Greece",
          expiresAt: "2026-02-28",
        }),
      }),
    );
    expect(valid.status).toBe(201);
    expect(state.repo.addPipMemory).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      expect.objectContaining({ expiresAt: "2026-02-28" }),
    );
  });

  it("rejects boolean ids in JSON bodies instead of coercing them to 1", async () => {
    state.repo.matchInboxDocument.mockResolvedValue({ id: 5 });
    const badPath = await documentMatchRoute(
      new Request("http://localhost/api/v3/documents/0x5/match", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transactionId: 5 }),
      }),
      ctx("0x5"),
    );
    expect(badPath.status).toBe(400);
    expect(state.repo.matchInboxDocument).not.toHaveBeenCalled();
    const match = await documentMatchRoute(
      new Request("http://localhost/api/v3/documents/5/match", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transactionId: true }),
      }),
      ctx("5"),
    );
    expect(match.status).toBe(400);
    expect(state.repo.matchInboxDocument).not.toHaveBeenCalled();

    const memory = await pipMemoryDeleteRoute(
      new Request("http://localhost/api/v3/pip/memory", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: true }),
      }),
    );
    expect(memory.status).toBe(400);
    expect(state.repo.deletePipMemory).not.toHaveBeenCalled();

    const badThread = await pipFeedbackRoute(
      new Request("http://localhost/api/v3/pip/threads/0x5/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messageId: 1, helpful: true }),
      }),
      ctx("0x5"),
    );
    expect(badThread.status).toBe(404);
    expect(state.repo.addPipFeedback).not.toHaveBeenCalled();
    state.repo.getPipThread.mockResolvedValue({ id: 5 });
    const feedback = await pipFeedbackRoute(
      new Request("http://localhost/api/v3/pip/threads/5/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messageId: true, helpful: true }),
      }),
      ctx("5"),
    );
    expect(feedback.status).toBe(400);
    expect(state.repo.addPipFeedback).not.toHaveBeenCalled();
  });

  it("serves the category detail and validates its inputs", async () => {
    state.db = {};
    state.repo.getCategoryDetail.mockResolvedValue({ category: { id: 7 }, spent: 10 });
    const detail = await categoryDetailRoute(
      new Request("http://localhost/api/v3/categories/7/detail?from=2026-02-01&to=2026-02-28"),
      ctx("7"),
    );
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({ spent: 10 });
    expect(state.repo.getCategoryDetail).toHaveBeenCalledWith(expect.anything(), "1", 7, {
      from: "2026-02-01",
      to: "2026-02-28",
    });

    await categoryDetailRoute(new Request("http://localhost/api/v3/categories/7/detail"), ctx("7"));
    expect(state.repo.getCategoryDetail).toHaveBeenLastCalledWith(expect.anything(), "1", 7, {
      from: undefined,
      to: undefined,
    });

    expect(
      (
        await categoryDetailRoute(
          new Request("http://localhost/api/v3/categories/nope/detail"),
          ctx("nope"),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await categoryDetailRoute(
          new Request("http://localhost/api/v3/categories/7/detail?from=02/2026"),
          ctx("7"),
        )
      ).status,
    ).toBe(400);
    for (const id of ["0", "-3", "1.5"]) {
      expect(
        (
          await categoryDetailRoute(
            new Request(`http://localhost/api/v3/categories/${id}/detail`),
            ctx(id),
          )
        ).status,
      ).toBe(400);
    }
    for (const date of ["2026-02-30", "2026-13-01", "2026-04-31"]) {
      expect(
        (
          await categoryDetailRoute(
            new Request(`http://localhost/api/v3/categories/7/detail?from=${date}`),
            ctx("7"),
          )
        ).status,
      ).toBe(400);
      expect(
        (
          await categoryDetailRoute(
            new Request(`http://localhost/api/v3/categories/7/detail?to=${date}`),
            ctx("7"),
          )
        ).status,
      ).toBe(400);
    }

    state.repo.getCategoryDetail.mockResolvedValue(null);
    expect(
      (
        await categoryDetailRoute(
          new Request("http://localhost/api/v3/categories/7/detail"),
          ctx("7"),
        )
      ).status,
    ).toBe(404);

    state.db = null;
    expect(
      (
        await categoryDetailRoute(
          new Request("http://localhost/api/v3/categories/7/detail"),
          ctx("7"),
        )
      ).status,
    ).toBe(503);
  });

  it("serves and validates the preferences surface", async () => {
    state.db = {};
    state.repo.isPreferenceKey.mockReturnValue(true);
    state.repo.preferenceProfile.mockResolvedValue("local");
    state.repo.getPreference.mockResolvedValue({ value: null, revision: 0 });
    expect(
      (await getPreferenceRoute(new Request("http://localhost/api/v3/preferences?key=studio")))
        .status,
    ).toBe(200);
    state.repo.isPreferenceKey.mockReturnValue(false);
    expect(
      (await getPreferenceRoute(new Request("http://localhost/api/v3/preferences?key=nope")))
        .status,
    ).toBe(400);

    state.repo.isPreferenceKey.mockReturnValue(true);
    state.repo.setPreference.mockResolvedValue(1);
    expect(
      (
        await setPreferenceRoute(
          jsonRequest({ key: "studio", revision: 0, value: { theme: "dark" } }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await setPreferenceRoute(
          jsonRequest({ key: "studio", revision: -1, value: { theme: "dark" } }),
        )
      ).status,
    ).toBe(400);

    state.db = null;
    expect(
      (await getPreferenceRoute(new Request("http://localhost/api/v3/preferences?key=studio")))
        .status,
    ).toBe(503);
  });

  it("serves and validates the payees surface", async () => {
    state.db = {};
    state.repo.listPayees.mockResolvedValue([]);
    state.repo.payeeReport.mockResolvedValue([]);
    expect((await payees(new Request("http://localhost/api/v3/payees"))).status).toBe(200);
    expect(
      (await payees(new Request("http://localhost/api/v3/payees?from=2026-02-01&to=2026-02-28")))
        .status,
    ).toBe(200);
    expect(state.repo.payeeReport).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      "2026-02-01",
      "2026-02-28",
    );

    state.repo.createPayee.mockResolvedValue({ id: 1, name: "Wolt" });
    expect((await payeeAction(jsonRequest({ action: "create", name: "Wolt" }))).status).toBe(200);
    state.repo.addPayeeAlias.mockResolvedValue(true);
    expect(
      (await payeeAction(jsonRequest({ action: "alias", id: 1, pattern: "wolt" }))).status,
    ).toBe(200);
    state.repo.assignPayee.mockResolvedValue(true);
    expect(
      (await payeeAction(jsonRequest({ action: "assign", transactionId: 9, payeeId: 1 }))).status,
    ).toBe(200);
    state.repo.previewPayeeMerge.mockResolvedValue(null);
    expect(
      (await payeeAction(jsonRequest({ action: "merge-preview", id: 1, targetId: 2 }))).status,
    ).toBe(404);
    state.repo.mergePayees.mockResolvedValue({ aliases: 0, transactions: 0 });
    expect((await payeeAction(jsonRequest({ action: "merge", id: 1, targetId: 2 }))).status).toBe(
      200,
    );
    state.repo.backfillPayees.mockResolvedValue({ created: 1, assigned: 2 });
    expect((await payeeAction(jsonRequest({ action: "backfill" }))).status).toBe(200);
    expect((await payeeAction(jsonRequest({ action: "unknown" }))).status).toBe(400);

    state.db = null;
    expect((await payees(new Request("http://localhost/api/v3/payees"))).status).toBe(503);
  });

  it("prices the currencies in use", async () => {
    state.db = {};
    state.repo.getCurrencyUsage.mockResolvedValue([
      { currency: "USD", transactions: 2, assets: 0 },
    ]);
    state.repo.getBaseCurrency.mockResolvedValue("ILS");
    vi.mocked(dailyRates).mockResolvedValue({
      USD: [
        { date: "2026-01-15", close: 3.6 },
        { date: "2026-02-19", close: 3.7 },
      ],
    });
    const response = await currencies(new Request("http://localhost/api/v3/currencies"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.base).toBe("ILS");
    expect(body.baseRate).toBe(1);
    expect(body.currencies[0]).toMatchObject({ currency: "USD", rate: 3.7, asOf: "2026-02-19" });
    state.db = null;
    expect((await currencies(new Request("http://localhost/api/v3/currencies"))).status).toBe(503);
  });

  it("serves and patches the settings surface", async () => {
    state.db = {};
    state.repo.getProfileName.mockResolvedValue(null);
    state.repo.getAppSettings.mockResolvedValue({ monthsToSync: 3, mcpWrite: false });
    expect((await getSettingsRoute(new Request("http://localhost/api/v3/settings"))).status).toBe(
      200,
    );
    state.repo.updateAppSettings.mockResolvedValue({ monthsToSync: 6, mcpWrite: false });
    expect((await updateSettingsRoute(jsonRequest({ monthsToSync: 6 }))).status).toBe(200);

    state.db = null;
    expect((await getSettingsRoute(new Request("http://localhost/api/v3/settings"))).status).toBe(
      503,
    );
  });

  it("ignores non-decimal profile id headers", async () => {
    state.db = {};
    state.repo.isPreferenceKey.mockReturnValue(true);
    state.repo.preferenceProfile.mockResolvedValue("local");
    state.repo.getPreference.mockResolvedValue({ value: null, revision: 0 });
    const pref = await getPreferenceRoute(
      new Request("http://localhost/api/v3/preferences?key=studio", {
        headers: { "x-profile-id": "0x1" },
      }),
    );
    expect(pref.status).toBe(200);
    expect(state.repo.preferenceProfile).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      "studio",
      null,
    );
    state.repo.getProfileName.mockResolvedValue(null);
    state.repo.getAppSettings.mockResolvedValue({});
    const settings = await getSettingsRoute(
      new Request("http://localhost/api/v3/settings", { headers: { "x-profile-id": "0x1" } }),
    );
    expect(settings.status).toBe(200);
    expect(state.repo.getProfileName).not.toHaveBeenCalled();
  });

  it("serves the report read endpoints", async () => {
    state.db = {};
    state.repo.getPivot.mockResolvedValue({ months: [], rows: [] });
    expect((await pivotRoute(new Request("http://localhost/api/v3/pivot?months=99"))).status).toBe(
      200,
    );
    expect(state.repo.getPivot).toHaveBeenCalledWith(expect.anything(), "1", 24);
    await pivotRoute(new Request("http://localhost/api/v3/pivot?months=0x12"));
    expect(state.repo.getPivot).toHaveBeenLastCalledWith(expect.anything(), "1", 6);
    state.repo.getNetWorthReport.mockResolvedValue({ history: [], drivers: [] });
    expect(
      (await netWorthRoute(new Request("http://localhost/api/v3/reports/net-worth-drivers")))
        .status,
    ).toBe(200);
    await netWorthRoute(
      new Request("http://localhost/api/v3/reports/net-worth-drivers?months=0x10"),
    );
    expect(state.repo.getNetWorthReport).toHaveBeenLastCalledWith(
      expect.anything(),
      "1",
      expect.any(String),
      12,
    );
    state.repo.getOverdraft.mockResolvedValue({
      yearlyInterest: 0,
      monthsInOverdraft: 0,
      balance: null,
    });
    expect((await overdraftRoute(new Request("http://localhost/api/v3/overdraft"))).status).toBe(
      200,
    );
    state.db = null;
    expect((await pivotRoute(new Request("http://localhost/api/v3/pivot"))).status).toBe(503);
  });

  it("serves the wellbeing and tracker widgets", async () => {
    state.db = {};
    state.repo.getWellbeingHistory.mockResolvedValue([]);
    expect((await getWellbeingRoute(new Request("http://localhost/api/v3/wellbeing"))).status).toBe(
      200,
    );
    state.repo.recordWellbeing.mockResolvedValue([{ date: "2026-12-19", score: 20 }]);
    expect((await postWellbeingRoute(jsonRequest({ answers: [0, 1, 2, 3, 4] }))).status).toBe(200);
    expect((await postWellbeingRoute(jsonRequest({ answers: "no" }))).status).toBe(400);
    state.repo.getTrackerSpend.mockResolvedValue(100);
    expect(
      (
        await trackerSpendRoute(
          new Request(
            "http://localhost/api/v3/trackers/spend?dimension=tag&target=trip&from=2026-02-01&to=2026-02-28",
          ),
        )
      ).status,
    ).toBe(200);
    expect(
      (await trackerSpendRoute(new Request("http://localhost/api/v3/trackers/spend?dimension=x")))
        .status,
    ).toBe(400);
    expect(
      (await trackerSpendRoute(new Request("http://localhost/api/v3/trackers/spend?dimension=tag")))
        .status,
    ).toBe(400);
    expect(
      (
        await trackerSpendRoute(
          new Request(
            "http://localhost/api/v3/trackers/spend?dimension=tag&from=2026-02-30&to=2026-02-28",
          ),
        )
      ).status,
    ).toBe(400);
    state.db = null;
    expect((await getWellbeingRoute(new Request("http://localhost/api/v3/wellbeing"))).status).toBe(
      503,
    );
  });

  it("serves the transaction summary and merchant reads", async () => {
    state.db = {};
    state.repo.getTransactionsSummary.mockResolvedValue({
      income: { total: 0, count: 0, largest: null },
      expense: { total: 0, count: 0, largest: null },
      net: 0,
      topMerchants: [],
      pendingReviewCount: 0,
    });
    expect(
      (
        await transactionsSummaryRoute(
          new Request("http://localhost/api/v3/transactions/summary?from=2026-02-01&to=2026-02-28"),
        )
      ).status,
    ).toBe(200);
    expect(
      (await transactionsSummaryRoute(new Request("http://localhost/api/v3/transactions/summary")))
        .status,
    ).toBe(400);
    expect(
      (
        await transactionsSummaryRoute(
          new Request("http://localhost/api/v3/transactions/summary?from=bad&to=2026-02-28"),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await transactionsSummaryRoute(
          new Request("http://localhost/api/v3/transactions/summary?from=2026-02-30&to=2026-02-28"),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await transactionsSummaryRoute(
          new Request("http://localhost/api/v3/transactions/summary?from=2026-02-01&to=2026-13-01"),
        )
      ).status,
    ).toBe(400);
    state.repo.getMerchantRows.mockResolvedValue([]);
    expect(
      (await merchantsRoute(new Request("http://localhost/api/v3/transactions/merchants"))).status,
    ).toBe(200);
    state.db = null;
    expect(
      (await merchantsRoute(new Request("http://localhost/api/v3/transactions/merchants"))).status,
    ).toBe(503);
  });

  it("answers 503 without a database and 500 on a repository failure", async () => {
    state.db = null;
    expect((await today(new Request("http://localhost/api/v3/today"))).status).toBe(503);
    state.db = {};
    state.repo.listCategoriesV3.mockRejectedValue(new Error("down"));
    expect((await categories(new Request("http://localhost/api/v3/categories"))).status).toBe(500);
  });

  it("validates and applies the three transaction mutations", async () => {
    state.repo.setTransactionCategory.mockResolvedValue(true);
    state.repo.setTransactionExcluded.mockResolvedValue(true);
    state.repo.setTransactionReviewed.mockResolvedValue(true);

    expect((await setCategory(post({ categoryId: 3 }), ctx())).status).toBe(200);
    expect(state.repo.setTransactionCategory).toHaveBeenCalledWith(expect.anything(), "1", 5, 3);

    expect((await setCategory(post({ categoryId: 0 }), ctx())).status).toBe(400);
    expect((await setCategory(post({ categoryId: true }), ctx())).status).toBe(400);
    expect((await setCategory(post({ categoryId: "3" }), ctx())).status).toBe(200);
    for (const categoryId of ["03", "0x3", " 3", "3 ", "1e1", "999999999999999999999"])
      expect((await setCategory(post({ categoryId }), ctx())).status, categoryId).toBe(400);
    expect((await setCategory(post({ categoryId: 3, version: 1e20 }), ctx())).status).toBe(400);
    state.repo.setTransactionCategory.mockResolvedValue(false);
    expect((await setCategory(post({ categoryId: 3 }), ctx())).status).toBe(404);

    expect((await setExcluded(post({ excluded: true }), ctx())).status).toBe(200);
    expect((await setExcluded(post({ excluded: "yes" }), ctx())).status).toBe(400);
    state.repo.setTransactionExcluded.mockResolvedValue(false);
    expect((await setExcluded(post({ excluded: true }), ctx())).status).toBe(404);

    expect((await setApproved(post({ approved: true }), ctx())).status).toBe(200);
    expect((await setApproved(post({ approved: 1 }), ctx())).status).toBe(400);
    state.repo.setTransactionReviewed.mockResolvedValue(false);
    expect((await setApproved(post({ approved: true }), ctx())).status).toBe(404);
  });

  it("validates owners date query before querying rows", async () => {
    state.repo.getAppSettings.mockResolvedValue({
      household: { members: [{ id: "m1", role: "owner" }] },
    });
    state.repo.getWorkspaceSettingRows.mockResolvedValue({});
    state.repo.getOwnerRows.mockResolvedValue([]);
    state.repo.getAccountNumbers.mockResolvedValue([]);
    const bad = await ownersGetRoute(
      new Request("http://localhost/api/v3/transactions/owners?from=2026-02-30&to=2026-03-01"),
    );
    expect(bad.status).toBe(400);
    expect(state.repo.getOwnerRows).not.toHaveBeenCalled();
    const ok = await ownersGetRoute(
      new Request("http://localhost/api/v3/transactions/owners?from=2026-02-01&to=2026-02-28"),
    );
    expect(ok.status).toBe(200);
    expect(state.repo.getOwnerRows).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      "2026-02-01",
      "2026-02-28",
    );
  });

  it("rejects prototype keys as pending import actions", async () => {
    state.repo.getPendingFile.mockResolvedValue({ id: 5 });
    state.repo.setPendingStatus.mockResolvedValue(true);
    const request = (action: string) =>
      pendingActionRoute(
        new Request("http://localhost/api/v3/import/pending/5", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action }),
        }),
        ctx("5"),
      );
    const badPath = await pendingActionRoute(
      new Request("http://localhost/api/v3/import/pending/0x5", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "ignore" }),
      }),
      ctx("0x5"),
    );
    expect(badPath.status).toBe(400);
    for (const action of ["__proto__", "toString", "constructor"]) {
      expect((await request(action)).status).toBe(400);
    }
    expect(state.repo.setPendingStatus).not.toHaveBeenCalled();
    const ok = await request("ignore");
    expect(ok.status).toBe(200);
    expect(state.repo.setPendingStatus).toHaveBeenCalledWith(expect.anything(), "1", 5, "ignored");
  });

  it("requires a safe positive before id in audit pagination", async () => {
    state.repo.listWorkspaceAudit.mockResolvedValue({ rows: [], nextBefore: null });
    for (const before of ["0", "-2", "1.5", "true", "999999999999999999999"]) {
      const response = await auditGetRoute(
        new Request(`http://localhost/api/v3/audit?before=${before}`),
      );
      expect(response.status).toBe(400);
    }
    for (const limit of ["0x10", "1e1", "1.5", ""]) {
      const response = await auditGetRoute(
        new Request(`http://localhost/api/v3/audit?limit=${limit}`),
      );
      expect(response.status).toBe(400);
    }
    expect(state.repo.listWorkspaceAudit).not.toHaveBeenCalled();
    const ok = await auditGetRoute(new Request("http://localhost/api/v3/audit?before=5"));
    expect(ok.status).toBe(200);
    expect(state.repo.listWorkspaceAudit).toHaveBeenCalledWith(expect.anything(), "1", {
      limit: 50,
      before: 5,
      actionPrefix: undefined,
    });
  });

  it("rejects non-decimal ids on inbox document routes", async () => {
    for (const id of ["0x5", "1e1", "01", "0", "-1", "1.5", "abc"]) {
      const response = await inboxDocumentRoute(
        new Request("http://localhost/api/v3/inbox/x"),
        ctx(id),
      );
      expect(response.status).toBe(400);
    }
    expect(state.repo.getInboxDocument).not.toHaveBeenCalled();
  });

  it("rejects non-decimal transaction ids in v3 paths", async () => {
    for (const id of ["0x5", "1e1", "01", "-1", "abc"]) {
      const response = await setApproved(post({ approved: true }), ctx(id));
      expect(response.status).toBe(400);
    }
    expect(state.repo.setTransactionReviewed).not.toHaveBeenCalled();
  });

  it("validates payee report dates and default category ids", async () => {
    state.repo.listPayees.mockResolvedValue([]);
    state.repo.payeeReport.mockResolvedValue([]);
    state.repo.createPayee.mockResolvedValue({ id: 1, name: "Wolt" });
    for (const query of ["from=2026-02-30&to=2026-03-01", "from=2026-02-01&to=2026-13-01"]) {
      const response = await payeesGetRoute(new Request(`http://localhost/api/v3/payees?${query}`));
      expect(response.status).toBe(400);
    }
    expect(state.repo.payeeReport).not.toHaveBeenCalled();
    const ok = await payeesGetRoute(
      new Request("http://localhost/api/v3/payees?from=2026-02-01&to=2026-02-28"),
    );
    expect(ok.status).toBe(200);
    expect(state.repo.payeeReport).toHaveBeenCalledWith(
      expect.anything(),
      "1",
      "2026-02-01",
      "2026-02-28",
    );

    const post = (defaultCategoryId: unknown) =>
      payeesPostRoute(
        new Request("http://localhost/api/v3/payees", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "create", name: "Wolt", defaultCategoryId }),
        }),
      );
    expect((await post(-3)).status).toBe(200);
    expect(state.repo.createPayee).toHaveBeenLastCalledWith(expect.anything(), "1", "Wolt", {
      defaultCategoryId: null,
    });
    expect((await post(3)).status).toBe(200);
    expect(state.repo.createPayee).toHaveBeenLastCalledWith(expect.anything(), "1", "Wolt", {
      defaultCategoryId: 3,
    });
  });

  it("rejects invalid ids when restoring a trashed transaction", async () => {
    state.repo.restoreTransaction.mockResolvedValue({ id: 7 });
    for (const id of [-1, 0, 1.5, true, "7x"]) {
      const response = await trashPostRoute(
        new Request("http://localhost/api/v3/trash", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "restore", id }),
        }),
      );
      expect(response.status).toBe(400);
    }
    expect(state.repo.restoreTransaction).not.toHaveBeenCalled();
    const response = await trashPostRoute(
      new Request("http://localhost/api/v3/trash", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "restore", id: 7 }),
      }),
    );
    expect(response.status).toBe(200);
    expect(state.repo.restoreTransaction).toHaveBeenCalledWith(expect.anything(), "1", 7);
  });

  it("validates tags and owner on transaction metadata patch", async () => {
    state.repo.getAppSettings.mockResolvedValue({ household: { members: [{ id: "m1" }] } });
    state.repo.updateTransactionMetadata.mockResolvedValue(true);
    state.repo.setTransactionNeedsReview.mockResolvedValue(true);
    const patch = (body: unknown) =>
      transactionPatchRoute(
        new Request("http://localhost/api/v3/transactions/5", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
        ctx(),
      );

    expect((await patch({ tags: "abc" })).status).toBe(400);
    expect((await patch({ tags: ["trip", ""] })).status).toBe(400);
    expect((await patch({ owner: "stranger" })).status).toBe(400);
    expect((await patch({ owner: true })).status).toBe(400);
    expect(state.repo.updateTransactionMetadata).not.toHaveBeenCalled();

    expect((await patch({ tags: [" trip ", "trip"], owner: "m1" })).status).toBe(200);
    expect(state.repo.updateTransactionMetadata).toHaveBeenLastCalledWith(
      expect.anything(),
      "1",
      5,
      { tags: ["trip"], owner: "m1" },
    );
    expect((await patch({ owner: null })).status).toBe(200);
    expect(state.repo.updateTransactionMetadata).toHaveBeenLastCalledWith(
      expect.anything(),
      "1",
      5,
      { owner: null },
    );
  });

  it("answers a repository error on a mutation without leaking the message", async () => {
    state.repo.setTransactionCategory.mockRejectedValue(new Error("secret db path"));
    const response = await setCategory(post({ categoryId: 3 }), ctx());
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret db path");
  });
});
