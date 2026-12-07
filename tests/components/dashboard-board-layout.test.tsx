import { waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DashboardBoard } from "@/components/home/dashboard-board";
import { renderWithQuery } from "./helpers";

vi.mock("@/lib/preference-sync", () => ({
  loadPreference: vi.fn(async () => ({ hidden: [], width: { map: "wide", latest: "normal" } })),
  storePreference: vi.fn(async () => undefined),
}));
vi.mock("@/hooks/use-household", () => ({
  useHousehold: () => ({ household: { members: [] } }),
}));
vi.mock("@/components/home/home-hero", () => ({ HomeHero: () => <div /> }));
vi.mock("@/components/home/money-board", () => ({ MoneyBoard: () => <div /> }));
vi.mock("@/components/home/credit-utilization-card", () => ({
  CreditUtilization: () => <div />,
}));
vi.mock("@/components/home/fire-progress-card", () => ({ FireProgress: () => <div /> }));
vi.mock("@/components/home/goals-tile", () => ({ GoalsTile: () => <div /> }));
vi.mock("@/components/home/money-on-table-tile", () => ({ MoneyOnTableTile: () => <div /> }));
vi.mock("@/components/home/recurring-payments-card", () => ({
  RecurringPayments: () => <div />,
}));
vi.mock("@/components/home/who-spent-card", () => ({ WhoSpent: () => <div /> }));
vi.mock("@/components/home/board-data-cards", () => ({
  AttentionTile: () => <div />,
  BudgetTile: () => <div />,
  CashFlow: () => <div />,
  CategoriesWatchlist: () => <div />,
  ExpensesStructure: () => <div />,
  LatestTransactions: () => <div />,
}));

describe("dashboard board layout", () => {
  it("uses a three-column desktop grid and lets each tile own its span", async () => {
    const { container } = renderWithQuery(
      <DashboardBoard data={undefined} isLoading={false} isError={false} />,
    );
    await waitFor(() => expect(container.querySelector('[data-tile="map"]')).toBeTruthy());
    const grid = container.querySelector(".grid");
    expect(grid).toHaveClass("md:grid-cols-2", "2xl:grid-cols-3");
    expect(container.querySelector('[data-tile="map"]')).toHaveClass("col-span-1", "md:col-span-2");
    expect(container.querySelector('[data-tile="latest"]')).toHaveClass("col-span-1");
    expect(container.querySelector('[data-tile="latest"]')).not.toHaveClass("md:col-span-2");
  });
});
