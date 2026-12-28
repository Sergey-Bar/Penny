import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PipToolResult } from "@/lib/pip";

const mocks = vi.hoisted(() => ({
  planTools: vi.fn(),
  runTool: vi.fn(),
  buildDeterministicAnswer: vi.fn(),
  categoriesFact: vi.fn(),
  getGlobalSetting: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/pip/planner", () => ({ planTools: mocks.planTools }));
vi.mock("@/server/pip/tools", () => ({ runTool: mocks.runTool }));
vi.mock("@/server/pip/answers", () => ({
  buildDeterministicAnswer: mocks.buildDeterministicAnswer,
}));
vi.mock("@/server/pip/facts", () => ({
  categoriesFact: mocks.categoriesFact,
  currentBudgetPeriod: () => undefined,
  previousBudgetPeriod: () => undefined,
}));
vi.mock("@/server/db/queries/settings", () => ({ getGlobalSetting: mocks.getGlobalSetting }));

import { answerForTelegram, findForTelegram } from "@/server/bot/ask";

const result = (tool: string, data: unknown): PipToolResult => ({
  tool,
  riskTier: "read",
  asOf: "2026-12-05T00:00:00.000Z",
  evidence: { id: `ev:${tool}`, kind: tool, label: tool },
  summary: tool,
  data,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getGlobalSetting.mockReturnValue("en");
  mocks.categoriesFact.mockReturnValue({ categories: [{ name: "Food" }, { name: "Travel" }] });
  mocks.planTools.mockReturnValue([]);
  mocks.buildDeterministicAnswer.mockReturnValue("answer");
});

describe("answerForTelegram", () => {
  it("returns the calm fallback when the planner has no runnable tools", async () => {
    const answer = await answerForTelegram(1, "anything");
    expect(answer).toContain("I could not read the data");
    expect(mocks.planTools).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: 1,
        question: "anything",
        categoryNames: ["Food", "Travel"],
      }),
    );
    expect(mocks.buildDeterministicAnswer).not.toHaveBeenCalled();
  });

  it("returns the fallback when every planned tool throws", async () => {
    mocks.planTools.mockReturnValue([
      { name: "a", args: {} },
      { name: "b", args: {} },
    ]);
    mocks.runTool.mockRejectedValue(new Error("unavailable"));
    const answer = await answerForTelegram(1, "anything");
    expect(answer).toContain("I could not read the data");
    expect(mocks.runTool).toHaveBeenCalledTimes(2);
  });

  it("runs at most four plans, skips failures and cites only three sources", async () => {
    mocks.planTools.mockReturnValue(
      ["a", "b", "c", "d", "e"].map((name) => ({ name, args: { name } })),
    );
    mocks.runTool.mockImplementation(async (name: string) => {
      if (name === "a") throw new Error("first tool is down");
      return result(name, {});
    });
    const answer = await answerForTelegram(1, "anything");
    expect(mocks.runTool).toHaveBeenCalledTimes(4);
    expect(mocks.runTool.mock.calls.map(([name]) => name)).toEqual(["a", "b", "c", "d"]);
    expect(mocks.buildDeterministicAnswer).toHaveBeenCalledWith({
      locale: "en",
      results: [
        expect.objectContaining({ tool: "b" }),
        expect.objectContaining({ tool: "c" }),
        expect.objectContaining({ tool: "d" }),
      ],
    });
    expect(answer).toBe("answer\n<i>b</i> · <i>c</i> · <i>d</i>");
  });
});

describe("findForTelegram", () => {
  it("reports no transactions when the tool returns no rows", async () => {
    mocks.runTool.mockResolvedValue(result("transactions.search", {}));
    const answer = await findForTelegram(1, "coffee", false);
    expect(answer).toContain("No transactions found for coffee");
    expect(answer).not.toContain("Found");
  });

  it("falls back to the row count and renders income and expense signs", async () => {
    mocks.runTool.mockResolvedValue(
      result("transactions.search", {
        transactions: [
          { date: "2026-11-05", description: "Salary", amount: 9000, kind: "income" },
          { date: "2026-11-04", description: "Cafe", amount: 32, kind: "expense" },
        ],
      }),
    );
    const answer = await findForTelegram(1, "cash", true);
    expect(answer).toContain("Found: 2");
    expect(answer).toContain("+•••");
    expect(answer).toContain("−•••");
    expect(answer).toContain("No bulk export in chat.");
  });

  it("uses the reported total, shows visible amounts and truncates the query", async () => {
    mocks.runTool.mockResolvedValue(
      result("transactions.search", {
        total: 12,
        transactions: [{ date: "2026-11-04", description: "Cafe", amount: 32, kind: "expense" }],
      }),
    );
    const answer = await findForTelegram(1, "x".repeat(200), false);
    expect(answer).toContain("Found: 12");
    expect(answer).toContain("₪32");
    const [, , args] = mocks.runTool.mock.calls[0];
    expect(args).toEqual({ query: "x".repeat(120), limit: 8 });
  });

  it("limits rendering to eight rows", async () => {
    const rows = Array.from({ length: 10 }, (_, index) => ({
      date: "2026-11-04",
      description: `Shop ${index}`,
      amount: index + 1,
      kind: "expense",
    }));
    mocks.runTool.mockResolvedValue(
      result("transactions.search", { total: 10, transactions: rows }),
    );
    const answer = await findForTelegram(1, "shop", false);
    expect(answer).toContain("Found: 10");
    expect(answer).toContain("Shop 7");
    expect(answer).not.toContain("Shop 8");
    expect(answer).not.toContain("Shop 9");
  });
});
