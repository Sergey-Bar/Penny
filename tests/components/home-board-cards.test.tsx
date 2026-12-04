import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FireProgress } from "@/components/home/fire-progress-card";
import { GoalsTile } from "@/components/home/goals-tile";
import { HeatMap, Items, Meter } from "@/components/home/simple-home-parts";
import { renderWithQuery } from "./helpers";

vi.mock("@/lib/api", () => ({
  getFi: vi.fn(async () => ({
    netWorth: 500_000,
    monthlyIncome: 20_000,
    monthlyExpenses: 10_000,
  })),
  getPlan: vi.fn(async () => ({
    goals: [{ id: 1, name: "Trip", savedAmount: 500, targetAmount: 1_000 }],
  })),
}));

describe("dashboard cards own their queries", () => {
  it("FireProgress asks for FI and renders the progress it gets", async () => {
    renderWithQuery(<FireProgress />);
    expect(await screen.findByText("16.7%")).toBeInTheDocument();
    expect(screen.getByText("board.fire")).toBeInTheDocument();
  });

  it("GoalsTile asks for the plan and renders each goal", async () => {
    renderWithQuery(<GoalsTile />);
    expect(await screen.findByText("Trip")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
  });
});

describe("simple home card parts", () => {
  const line = {
    key: "food",
    title: "Food",
    tone: "var(--accent-color)",
    spent: 100,
    expected: 200,
    spentLabel: "spent",
    expectedLabel: "expected",
    sections: [],
  };

  it("HeatMap renders one selectable tile per line", async () => {
    const onSelect = vi.fn();
    render(<HeatMap lines={[line]} selected="food" onSelect={onSelect} label="lines" />);
    const tile = screen.getByRole("button", { name: /Food/ });
    expect(tile).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(tile);
    expect(onSelect).toHaveBeenCalledWith("food");
  });

  it("Meter exposes the spent/expected proportion as a progressbar", () => {
    render(
      <Meter
        title="Food"
        spent={100}
        expected={200}
        spentLabel="spent"
        expectedLabel="expected"
        tone="var(--accent-color)"
        showLeft
      />,
    );
    const bar = screen.getByRole("progressbar", { name: "Food" });
    expect(bar).toHaveAttribute("aria-valuenow", "50");
  });

  it("Items lists the transactions behind a line", () => {
    render(<Items items={[{ id: 1, date: "2026-01-02", description: "Shop", amount: -50 }]} />);
    expect(screen.getByText("Shop")).toBeInTheDocument();
  });
});
