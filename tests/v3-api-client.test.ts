import { beforeEach, describe, expect, it, vi } from "vitest";

const core = vi.hoisted(() => ({ fetchJSON: vi.fn() }));
const workspace = vi.hoisted(() => ({ getActiveWorkspaceIdSync: vi.fn() }));
const offline = vi.hoisted(() => ({ mutateWithOfflineQueue: vi.fn() }));

vi.mock("@/lib/api/core", () => core);
vi.mock("@/lib/workspace-store", () => workspace);
vi.mock("@/lib/offline", () => offline);

import {
  createV3Account,
  createV3Asset,
  createV3Budget,
  createV3Goal,
  createV3ManualTransaction,
  getV3Accounts,
  getV3Categories,
  getV3Today,
  getV3Transactions,
  setV3TransactionCategory,
  setV3TransactionExcluded,
  setV3TransactionReviewed,
} from "@/lib/api/v3";

beforeEach(() => {
  core.fetchJSON.mockReset();
  offline.mutateWithOfflineQueue.mockReset();
  workspace.getActiveWorkspaceIdSync.mockReset();
  workspace.getActiveWorkspaceIdSync.mockReturnValue(5);
});

describe("v3 API client", () => {
  it("adds the workspace header and reads the today summary", async () => {
    core.fetchJSON.mockResolvedValue({ netWorth: "0" });
    await expect(getV3Today()).resolves.toEqual({ netWorth: "0" });
    expect(core.fetchJSON).toHaveBeenCalledWith("/api/v3/today", {
      headers: { "x-workspace-id": "5" },
    });

    workspace.getActiveWorkspaceIdSync.mockReturnValue(undefined);
    await getV3Categories();
    expect(core.fetchJSON).toHaveBeenCalledWith("/api/v3/categories", {
      headers: { "x-workspace-id": "1" },
    });
  });

  it("serializes arrays, skips undefined and maps a transaction row", async () => {
    core.fetchJSON.mockResolvedValue({
      total: 1,
      transactions: [
        {
          id: 9,
          date: "2026-01-02",
          description: "Market",
          memo: null,
          accountNumber: "123",
          accountLabel: "Checking",
          categoryId: 1,
          categoryName: "Groceries",
          categoryColor: "#fff",
          chargedAmount: "-12.34",
          chargedCurrency: "ILS",
          kind: "expense",
          flowType: "expense",
          owner: null,
          isExcluded: false,
          needsReview: true,
          provider: "bank",
          businessSharePct: 0,
        },
      ],
    });

    const result = await getV3Transactions({
      from: "2026-01-01",
      search: undefined,
      categoryIds: [1, 2],
      credentialIds: [7],
      kind: "expense",
      limit: 10,
    });
    const url = core.fetchJSON.mock.calls[0][0] as string;
    expect(url).toContain("from=2026-01-01");
    expect(url).toContain("categoryIds=1");
    expect(url).toContain("categoryIds=2");
    expect(url).toContain("credentialIds=7");
    expect(url).not.toContain("search=");
    expect(result.total).toBe(1);
    expect(result.transactions[0]).toMatchObject({
      id: 9,
      chargedAmount: -12.34,
      originalAmount: -12.34,
      kind: "expense",
      categoryName: "Groceries",
      isExcluded: false,
    });
  });

  it("maps income and transfer kinds and the three mutation calls", async () => {
    core.fetchJSON.mockResolvedValue({ total: 2, transactions: [] });
    const base = {
      id: 1,
      date: "2026-01-02",
      description: "x",
      memo: null,
      accountNumber: "1",
      accountLabel: null,
      categoryId: null,
      categoryName: null,
      categoryColor: null,
      chargedAmount: "1",
      chargedCurrency: null,
      kind: "income",
      flowType: "income",
      owner: null,
      isExcluded: false,
      needsReview: false,
      provider: "bank",
      businessSharePct: 0,
    };
    core.fetchJSON.mockResolvedValueOnce({
      total: 2,
      transactions: [base, { ...base, id: 2, kind: "transfer" }],
    });
    const mapped = await getV3Transactions({ kind: "income" });
    expect(mapped.transactions.map((row) => row.kind)).toEqual(["income", "transfer"]);

    offline.mutateWithOfflineQueue.mockResolvedValue({ queued: false, data: { success: true } });
    await setV3TransactionCategory(9, 3);
    await setV3TransactionExcluded(9, true);
    await setV3TransactionReviewed(9, true);

    expect(offline.mutateWithOfflineQueue).toHaveBeenNthCalledWith(
      1,
      "/api/v3/transactions/9/category",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-workspace-id": "5" },
        body: JSON.stringify({ categoryId: 3 }),
      },
      { label: "transaction" },
    );
    expect(offline.mutateWithOfflineQueue).toHaveBeenNthCalledWith(
      2,
      "/api/v3/transactions/9/exclude",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-workspace-id": "5" },
        body: JSON.stringify({ excluded: true }),
      },
      { label: "transaction" },
    );
    expect(offline.mutateWithOfflineQueue).toHaveBeenNthCalledWith(
      3,
      "/api/v3/transactions/9/approve",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-workspace-id": "5" },
        body: JSON.stringify({ approved: true }),
      },
      { label: "transaction" },
    );
  });

  it("reads accounts and queues the offline-capable creates", async () => {
    core.fetchJSON.mockResolvedValueOnce([{ id: 1, number: "123" }]);
    await expect(getV3Accounts()).resolves.toEqual([{ id: 1, number: "123" }]);
    expect(core.fetchJSON).toHaveBeenCalledWith("/api/v3/accounts", {
      headers: { "x-workspace-id": "5" },
    });

    offline.mutateWithOfflineQueue.mockResolvedValueOnce({ queued: false, data: { id: 10 } });
    await expect(
      createV3ManualTransaction({
        accountNumber: "123",
        date: "2026-02-01",
        description: "Manual",
        amount: "10.00",
        kind: "expense",
        categoryId: 1,
      }),
    ).resolves.toEqual({ queued: false, data: { id: 10 } });
    expect(offline.mutateWithOfflineQueue).toHaveBeenCalledWith(
      "/api/v3/transactions/manual",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json", "x-workspace-id": "5" },
        body: JSON.stringify({
          accountNumber: "123",
          date: "2026-02-01",
          description: "Manual",
          amount: "10.00",
          kind: "expense",
          categoryId: 1,
        }),
      }),
      { label: "transaction" },
    );

    core.fetchJSON.mockResolvedValueOnce({ id: 2, number: "MANUAL-1" });
    await createV3Account({ label: "Cash", currency: "ILS", kind: "bank" });
    expect(core.fetchJSON).toHaveBeenCalledWith("/api/v3/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-workspace-id": "5" },
      body: JSON.stringify({ label: "Cash", currency: "ILS", kind: "bank" }),
    });

    offline.mutateWithOfflineQueue.mockResolvedValueOnce({ queued: false, data: { id: 3 } });
    await createV3Goal({ name: "Trip", targetAmount: "5000.00", targetDate: "2027-01-01" });
    expect(offline.mutateWithOfflineQueue).toHaveBeenCalledWith(
      "/api/v3/goals",
      expect.objectContaining({
        body: JSON.stringify({ name: "Trip", targetAmount: "5000.00", targetDate: "2027-01-01" }),
      }),
      { label: "goal" },
    );

    offline.mutateWithOfflineQueue.mockResolvedValueOnce({ queued: false, data: { id: 4 } });
    await createV3Asset({ name: "Car", value: "90000.00", isLiability: false });
    expect(offline.mutateWithOfflineQueue).toHaveBeenCalledWith(
      "/api/v3/assets",
      expect.objectContaining({
        body: JSON.stringify({ name: "Car", value: "90000.00", isLiability: false }),
      }),
      { label: "asset" },
    );

    offline.mutateWithOfflineQueue.mockResolvedValueOnce({
      queued: false,
      data: { budgetId: 1, lineId: 2 },
    });
    await createV3Budget({ categoryId: 1, monthlyAmount: "1200.00" });
    expect(offline.mutateWithOfflineQueue).toHaveBeenCalledWith(
      "/api/v3/plan/budget",
      expect.objectContaining({
        body: JSON.stringify({ categoryId: 1, monthlyAmount: "1200.00" }),
      }),
      { label: "budget" },
    );
  });
});
