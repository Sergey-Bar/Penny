import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  AttentionTile,
  BudgetTile,
  CashFlow,
  CategoriesWatchlist,
  ExpensesStructure,
  LatestTransactions,
} from "@/components/home/board-data-cards";
import { Delta, Tile } from "@/components/home/board-tile";
import type { HomePayload } from "@/lib/types";
import { renderWithQuery } from "./helpers";

const data = {
  recentTransactions: [
    {
      id: 1,
      date: "2026-01-02",
      description: "Supermarket",
      chargedAmount: -120,
      chargedCurrency: "ILS",
      kind: "expense",
      categoryName: "Groceries",
      categoryIcon: "cart",
      categoryColor: "#22c55e",
    },
    {
      id: 2,
      date: "2026-01-03",
      description: "Salary",
      chargedAmount: 10_000,
      chargedCurrency: "ILS",
      kind: "income",
      categoryName: "Salary",
      categoryIcon: "briefcase",
      categoryColor: "#3b82f6",
    },
    {
      id: 3,
      date: "2026-01-04",
      description: "Mystery",
      chargedAmount: -10,
      chargedCurrency: "ILS",
      kind: "expense",
      categoryName: null,
      categoryIcon: null,
      categoryColor: null,
    },
  ],
  cashFlow: { income: 10_000, expenses: 6_000, net: 4_000 },
  historicalTrend: [
    { month: "2025-12", total: 1_000 },
    { month: "2026-01", total: 2_000 },
  ],
  thisMonth: {
    spent: 1_500,
    budget: 1_000,
    timeElapsedPercent: 50,
    deltaVsLastMonth: -12,
  },
  categorySnapshot: [
    { categoryId: 1, name: "Groceries", spent: 600, color: "#22c55e" },
    { categoryId: 2, name: "Fun", spent: 400, color: "" },
  ],
  categories: [
    { categoryId: 1, name: "Groceries", spent: 600, color: "#22c55e", trend: [1, 2, 3] },
  ],
  needsAttention: { uncategorized: 1, lowConfidence: 0, flagged: 2 },
} as unknown as HomePayload;

describe("home board data cards", () => {
  it("renders recent transactions and their empty state", () => {
    const view = renderWithQuery(<LatestTransactions data={data} />);
    expect(screen.getByText("Supermarket")).toBeInTheDocument();
    expect(screen.getByText("Mystery")).toBeInTheDocument();
    expect(screen.getAllByText(/board\.uncategorized/).length).toBeGreaterThan(0);
    view.unmount();

    renderWithQuery(
      <LatestTransactions data={{ recentTransactions: [] } as unknown as HomePayload} />,
    );
    expect(screen.getByText("board.noTransactions")).toBeInTheDocument();
  });

  it("renders cash flow, its missing state and the trend", () => {
    const view = renderWithQuery(<CashFlow data={data} />);
    expect(screen.getByText("board.thisMonth")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "board.spendTrend" })).toBeInTheDocument();
    view.unmount();

    renderWithQuery(<CashFlow data={{ historicalTrend: [] } as unknown as HomePayload} />);
    expect(screen.getByText("board.cashFlow")).toBeInTheDocument();
  });

  it("renders cash flow without income, a delta or a trend", () => {
    renderWithQuery(
      <CashFlow
        data={
          {
            cashFlow: { income: 0, expenses: 0, net: 0 },
            historicalTrend: [{ month: "2026-01", total: 0 }],
            thisMonth: null,
          } as unknown as HomePayload
        }
      />,
    );
    expect(screen.getByText("board.thisMonth")).toBeInTheDocument();
  });

  it("renders a tile without an open link and both delta directions", () => {
    const view = render(
      <Tile title="Plain">
        <p>Body</p>
      </Tile>,
    );
    expect(screen.getByText("Body")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    view.unmount();

    const up = render(<Delta value={2.5} suffix="up" />);
    expect(up.getByText(/2\.5%/)).toBeInTheDocument();
    up.unmount();

    render(<Delta value={-1.2} suffix="down" />);
    expect(screen.getByText(/1\.2%/)).toBeInTheDocument();
  });

  it("renders the remaining data-shape fallbacks", () => {
    const noRows = renderWithQuery(<LatestTransactions data={{} as HomePayload} />);
    expect(noRows.getByText("board.noTransactions")).toBeInTheDocument();
    noRows.unmount();

    const logo = renderWithQuery(
      <LatestTransactions
        data={
          {
            recentTransactions: [
              {
                id: 9,
                date: "2026-01-05",
                description: "שופרסל",
                chargedAmount: -30,
                chargedCurrency: null,
                kind: "expense",
                categoryName: null,
                categoryIcon: null,
                categoryColor: null,
              },
            ],
          } as unknown as HomePayload
        }
      />,
    );
    expect(logo.getByText("שופרסל")).toBeInTheDocument();
    logo.unmount();

    const negative = renderWithQuery(
      <CashFlow
        data={
          {
            cashFlow: { income: 100, expenses: 200, net: -100 },
            thisMonth: null,
          } as unknown as HomePayload
        }
      />,
    );
    expect(negative.getByText("board.thisMonth")).toBeInTheDocument();
    negative.unmount();

    const noStructure = renderWithQuery(<ExpensesStructure data={{} as HomePayload} />);
    expect(noStructure.getByText("board.noSpend")).toBeInTheDocument();
    noStructure.unmount();

    const noWatchlist = renderWithQuery(<CategoriesWatchlist data={{} as HomePayload} />);
    expect(noWatchlist.getByText("board.noSpend")).toBeInTheDocument();
    noWatchlist.unmount();

    const noMonth = renderWithQuery(<BudgetTile data={{} as HomePayload} />);
    expect(noMonth.container).toBeEmptyDOMElement();
    noMonth.unmount();

    const onTrack = renderWithQuery(
      <BudgetTile
        data={
          {
            thisMonth: { spent: 50, budget: 100, timeElapsedPercent: 40 },
          } as unknown as HomePayload
        }
      />,
    );
    expect(onTrack.getByText("board.budgetPace")).toBeInTheDocument();
  });

  it("renders the expense structure and its empty state", () => {
    const view = renderWithQuery(<ExpensesStructure data={data} />);
    expect(screen.getByText("Groceries")).toBeInTheDocument();
    expect(screen.getByText("board.total")).toBeInTheDocument();
    view.unmount();

    renderWithQuery(
      <ExpensesStructure data={{ categorySnapshot: [] } as unknown as HomePayload} />,
    );
    expect(screen.getByText("board.noSpend")).toBeInTheDocument();
  });

  it("renders the watchlist and its empty state", () => {
    const view = renderWithQuery(<CategoriesWatchlist data={data} />);
    expect(screen.getByText("Groceries")).toBeInTheDocument();
    view.unmount();

    renderWithQuery(<CategoriesWatchlist data={{ categories: [] } as unknown as HomePayload} />);
    expect(screen.getByText("board.noSpend")).toBeInTheDocument();
  });

  it("renders an over-budget month and a month without a budget", () => {
    const view = renderWithQuery(<BudgetTile data={data} />);
    expect(screen.getByText("board.budgetOver")).toBeInTheDocument();
    view.unmount();

    const noBudget = {
      thisMonth: { spent: 100, budget: 0, timeElapsedPercent: 20 },
    } as unknown as HomePayload;
    renderWithQuery(<BudgetTile data={noBudget} />);
    expect(screen.getByText("board.noBudget")).toBeInTheDocument();
  });

  it("renders attention rows, the all-clear and the missing state", () => {
    const view = renderWithQuery(<AttentionTile data={data} />);
    expect(screen.getByText("home.needsAttentionUncategorized")).toBeInTheDocument();
    expect(screen.getByText("home.needsAttentionFlagged")).toBeInTheDocument();
    view.unmount();

    const clear = {
      needsAttention: { uncategorized: 0, lowConfidence: 0, flagged: 0 },
    } as unknown as HomePayload;
    const clearView = renderWithQuery(<AttentionTile data={clear} />);
    expect(screen.getByText("board.allReviewed")).toBeInTheDocument();
    clearView.unmount();

    renderWithQuery(<AttentionTile data={{} as HomePayload} />);
    expect(screen.queryByText("board.allReviewed")).not.toBeInTheDocument();
  });
});
