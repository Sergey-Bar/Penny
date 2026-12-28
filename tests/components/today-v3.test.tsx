import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getTodaySummary, type TodaySummary } from "@penny/db";
import V3TodayPage from "@/app/v3/page";

vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => (key: string) => `${namespace}.${key}`,
}));
vi.mock("@/server/v3/db", () => ({ v3Database: () => ({}) }));
vi.mock("@/server/v3/page-workspace", () => ({ pageWorkspaceId: async () => "1" }));
vi.mock("@penny/db", () => ({
  getTodaySummary: vi.fn(),
  onboardingStep: async () => null,
  listTransactions: async () => ({ transactions: [] }),
  getObligationsSummary: async () => null,
  countPendingInbox: async () => 0,
  countTransactionsNeedingReview: async () => 0,
}));

const account = {
  id: 1,
  label: "Bank",
  kind: "bank",
  number: "A",
  currency: "ILS",
  balance: "100.00",
  asOf: null,
};

async function renderToday(accounts: TodaySummary["accounts"]) {
  vi.mocked(getTodaySummary).mockResolvedValue({
    accounts,
    asOf: "2026-12-01",
    month: { from: "2026-12-01", to: "2026-12-01", income: "0", expense: "0", net: "0" },
    netWorth: "100.00",
    netWorthByCurrency: { ILS: "100.00" },
    budgetsTotal: "0",
    goals: { target: "0", saved: "0", count: 0 },
  });
  render(await V3TodayPage());
}

describe("Today balances", () => {
  it("explains the unavailable estimate and keeps the accounts in their own currencies", async () => {
    await renderToday([
      account,
      { ...account, id: 2, number: "B", currency: "USD", balance: "10.00" },
    ]);
    expect(screen.getByText("v3.safeUnavailable")).toBeInTheDocument();
    expect(screen.queryByText("v3.noAccountsHero")).not.toBeInTheDocument();
    expect(screen.queryByText("v3.why")).not.toBeInTheDocument();
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("₪100");
    expect(rows[1]).toHaveTextContent("10.00");
    expect(rows[1]).toHaveTextContent("$");
  });

  it("never labels an account with a missing currency as ILS", async () => {
    await renderToday([{ ...account, currency: "" }]);
    expect(screen.getByText("v3.safeUnavailable")).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("v3.unknownCurrency");
  });

  it("keeps setup for empty accounts", async () => {
    await renderToday([]);
    expect(screen.getByText("v3.noAccountsHero")).toBeInTheDocument();
  });

  it("shows the breakdown for ILS accounts", async () => {
    await renderToday([account]);
    expect(screen.getByText("v3.why")).toBeInTheDocument();
  });
});
