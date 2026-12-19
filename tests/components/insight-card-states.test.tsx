import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HistoricalTrendCard } from "@/components/home/historical-trend-card";
import { BalanceForecastCard } from "@/components/insights/balance-forecast-card";
import { OverdraftCard } from "@/components/insights/overdraft-card";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

afterEach(() => vi.unstubAllGlobals());

describe("HistoricalTrendCard", () => {
  const data = [
    { month: "2026-01", label: "Jan", total: 1200, isCurrent: false },
    { month: "2026-02", label: "Feb", total: 3400, isCurrent: true },
  ];

  it("shows a bar's value on keyboard focus and on tap, not only on hover", async () => {
    const { container } = render(<HistoricalTrendCard data={data} />);
    expect(screen.getByRole("group", { name: "home.last8Months" })).toBeInTheDocument();
    const bars = screen.getAllByRole("img");
    expect(bars).toHaveLength(2);
    expect(bars[0]).toHaveAttribute("tabindex", "0");
    expect(bars[0].getAttribute("aria-label")).toMatch(/1,200/);

    fireEvent.focus(bars[0]);
    expect(container.querySelector(".text-2xl")?.textContent).toMatch(/1,200/);
    fireEvent.blur(bars[0]);
    expect(container.querySelector(".text-2xl")?.textContent).toMatch(/3,400/);
    fireEvent.click(bars[0]);
    expect(container.querySelector(".text-2xl")?.textContent).toMatch(/1,200/);
    await expectNoSeriousA11yViolations(container);
  });
});

describe("insight cards while loading or failing", () => {
  it("balance forecast holds its place while loading", () => {
    stubFetch(() => new Promise<Response>(() => {}) as unknown as Response);
    renderWithQuery(<BalanceForecastCard />);
    expect(screen.getByText("ahead.forecastTitle")).toBeInTheDocument();
  });

  it("balance forecast says it failed instead of vanishing", async () => {
    stubFetch(() => jsonResponse({ error: "boom" }, 500));
    renderWithQuery(<BalanceForecastCard />);
    expect(await screen.findByRole("alert")).toHaveTextContent("dataState.error");
    expect(screen.getByRole("button", { name: "dataState.retry" })).toBeInTheDocument();
  });

  it("overdraft says it failed instead of reading as no overdraft", async () => {
    stubFetch(() => jsonResponse({ error: "boom" }, 500));
    renderWithQuery(<OverdraftCard subscriptionsMonthly={0} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("dataState.error");
  });
});
