import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createCategory,
  deleteCategory,
  getCategoryDetail,
  listCategories,
  setBudgetModes,
  updateCategory,
} from "@/lib/api/v3-categories";

const answer = (body: unknown, status = 200) =>
  new Response(body == null ? null : JSON.stringify(body), {
    status,
    headers: body == null ? undefined : { "content-type": "application/json" },
  });

describe("v3 categories API client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the v3 category paths and payloads", async () => {
    const category = {
      id: 1,
      parentId: null,
      name: "QA",
      key: null,
      color: "#123456",
      icon: "circle-dot",
      kind: "expense",
      budgetMode: "budgeted",
      description: null,
      needType: "want",
      costType: "variable",
    };
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => answer([category]));
    fetchMock
      .mockResolvedValueOnce(answer([category]))
      .mockResolvedValueOnce(answer(category, 201))
      .mockResolvedValueOnce(answer(category))
      .mockResolvedValueOnce(answer({ success: true, unassignedTransactionCount: 2 }))
      .mockResolvedValueOnce(answer({ success: true }));
    vi.stubGlobal("fetch", fetchMock);

    await listCategories();
    await createCategory({ name: "QA", kind: "expense", parentId: null });
    await updateCategory(1, { name: "QA2", budgetMode: "tracking" });
    await deleteCategory(1);
    await setBudgetModes([1, 2]);

    const calls = fetchMock.mock.calls.map(([url, init]) => ({
      url,
      method: (init as RequestInit | undefined)?.method,
      body: (init as RequestInit | undefined)?.body,
    }));
    expect(calls.map((call) => call.url)).toEqual([
      "/api/v3/categories",
      "/api/v3/categories",
      "/api/v3/categories/1",
      "/api/v3/categories/1",
      "/api/v3/categories/budget-modes",
    ]);
    expect(calls.map((call) => call.method)).toEqual([undefined, "POST", "PATCH", "DELETE", "PUT"]);
    expect(JSON.parse(String(calls[1].body))).toEqual({
      name: "QA",
      kind: "expense",
      parentId: null,
    });
    expect(JSON.parse(String(calls[2].body))).toEqual({ name: "QA2", budgetMode: "tracking" });
    expect(JSON.parse(String(calls[4].body))).toEqual({ budgetedIds: [1, 2] });
  });

  it("requests category detail with the v3 path and period", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      answer({ category: { id: 1 }, spent: 10 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await getCategoryDetail(1, { from: "2026-02-01", to: "2026-02-28" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "/api/v3/categories/1/detail?from=2026-02-01&to=2026-02-28",
    );
  });
});
