import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PipToolResult } from "@/lib/pip";

const mocks = vi.hoisted(() => ({
  planTools: vi.fn(),
  runTool: vi.fn(),
  categoriesFact: vi.fn(),
  settings: new Map<string, string>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/pip/planner", () => ({ planTools: mocks.planTools }));
vi.mock("@/server/pip/tools", () => ({ runTool: mocks.runTool }));
vi.mock("@/server/pip/facts", () => ({
  categoriesFact: mocks.categoriesFact,
  currentBudgetPeriod: () => undefined,
  previousBudgetPeriod: () => undefined,
}));
vi.mock("@/server/db/queries/settings", () => ({
  getGlobalSetting: (key: string) => mocks.settings.get(key) ?? null,
  setGlobalSetting: vi.fn(),
  deleteGlobalSetting: vi.fn(),
}));

import { answerForTelegram } from "@/server/bot/ask";

const result = (tool: string, summary: string, data: unknown): PipToolResult => ({
  tool,
  riskTier: "read",
  asOf: "2026-12-05T00:00:00.000Z",
  evidence: { id: `ev:${tool}`, kind: tool, label: summary },
  summary,
  data,
});

const money = (amount: number) => ({ amount, formatted: `₪${amount.toLocaleString("en-US")}` });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.settings.clear();
  mocks.settings.set("language", "en");
  mocks.categoriesFact.mockReturnValue({ categories: [] });
  mocks.planTools.mockReturnValue([
    { name: "spending.summary", args: {} },
    { name: "accounts.list", args: {} },
  ]);
  mocks.runTool.mockImplementation(async (name: string) =>
    name === "spending.summary"
      ? result("spending.summary", "In Dec, spending was ₪4,321", {
          period: { label: "Dec" },
          spent: money(4321),
          income: money(9876),
          categories: [{ name: "Food", amount: money(1234) }],
          merchants: [{ merchant: "Grocer", amount: money(567) }],
        })
      : result("accounts.list", "Bank balance ₪55,555", { totalBank: money(55555) }),
  );
});

const AMOUNTS = /4,321|9,876|1,234|567|55,555/;

describe("answerForTelegram and hide amounts", () => {
  it("shows the amounts when hiding is off", async () => {
    expect(await answerForTelegram(1, "how much did I spend", false)).toMatch(AMOUNTS);
  });

  it("masks every amount when hiding is on", async () => {
    const answer = await answerForTelegram(1, "how much did I spend", true);
    expect(answer).not.toMatch(AMOUNTS);
    expect(answer).toContain("•••");
    expect(answer).toContain("Food");
  });

  it("masks the summary-only answer too", async () => {
    mocks.planTools.mockReturnValue([{ name: "accounts.list", args: {} }]);
    const answer = await answerForTelegram(1, "balance", true);
    expect(answer).toContain("Bank balance •••");
    expect(answer).not.toMatch(AMOUNTS);
  });

  it("follows the saved switch when the caller passes no flag (free-text chat)", async () => {
    mocks.settings.set("telegram_hide_amounts", "true");
    expect(await answerForTelegram(1, "how much did I spend")).not.toMatch(AMOUNTS);
  });
});
