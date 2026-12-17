import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  db: {} as Record<string, unknown> | null,
  repo: {
    getTodaySummary: vi.fn(),
    getRecap: vi.fn(),
    listCategories: vi.fn(),
    listTransactions: vi.fn(),
    setTransactionCategory: vi.fn(),
    setTransactionExcluded: vi.fn(),
    setTransactionReviewed: vi.fn(),
  },
}));

vi.mock("@/server/v3/db", () => ({
  v3Database: () => state.db,
  v3WorkspaceId: () => "1",
}));

vi.mock("@penny/db", () => state.repo);

import { GET as health } from "@/app/api/v3/health/route";
import { GET as recap } from "@/app/api/v3/recap/route";
import { GET as today } from "@/app/api/v3/today/route";
import { GET as categories } from "@/app/api/v3/categories/route";
import { GET as transactions } from "@/app/api/v3/transactions/route";
import { POST as setCategory } from "@/app/api/v3/transactions/[id]/category/route";
import { POST as setExcluded } from "@/app/api/v3/transactions/[id]/exclude/route";
import { POST as setApproved } from "@/app/api/v3/transactions/[id]/approve/route";

const ctx = (id = "5") => ({ params: Promise.resolve({ id }) });
const post = (body: unknown) =>
  new Request("http://localhost/api/v3/transactions/5/category", {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost" },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  state.db = {};
  for (const fn of Object.values(state.repo)) fn.mockReset();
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
    state.repo.listCategories.mockResolvedValue([{ id: 1, name: "Groceries" }]);
    state.repo.listTransactions.mockResolvedValue({ transactions: [], total: 0 });

    expect((await today(new Request("http://localhost/api/v3/today"))).status).toBe(200);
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

  it("answers 503 without a database and 500 on a repository failure", async () => {
    state.db = null;
    expect((await today(new Request("http://localhost/api/v3/today"))).status).toBe(503);
    state.db = {};
    state.repo.listCategories.mockRejectedValue(new Error("down"));
    expect((await categories(new Request("http://localhost/api/v3/categories"))).status).toBe(500);
  });

  it("validates and applies the three transaction mutations", async () => {
    state.repo.setTransactionCategory.mockResolvedValue(true);
    state.repo.setTransactionExcluded.mockResolvedValue(true);
    state.repo.setTransactionReviewed.mockResolvedValue(true);

    expect((await setCategory(post({ categoryId: 3 }), ctx())).status).toBe(200);
    expect(state.repo.setTransactionCategory).toHaveBeenCalledWith(expect.anything(), "1", 5, 3);

    expect((await setCategory(post({ categoryId: 0 }), ctx())).status).toBe(400);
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

  it("answers a repository error on a mutation without leaking the message", async () => {
    state.repo.setTransactionCategory.mockRejectedValue(new Error("secret db path"));
    const response = await setCategory(post({ categoryId: 3 }), ctx());
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret db path");
  });
});
