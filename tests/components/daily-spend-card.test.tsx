import { dailyAnalytics } from "@penny/core/daily-analytics";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DailySpendCard } from "@/components/v3/daily-spend-card";
import { expectNoSeriousA11yViolations, renderWithQuery } from "./helpers";

describe("DailySpendCard", () => {
  it("explains an empty month instead of drawing a blank chart", async () => {
    const { container } = renderWithQuery(<DailySpendCard analytics={null} />);
    expect(screen.getByText("v3.dailyEmpty")).toBeInTheDocument();
    await expectNoSeriousA11yViolations(container);
  });

  it("renders the burn rate, projection and top categories", async () => {
    const analytics = dailyAnalytics({
      from: "2026-01-01",
      to: "2026-01-31",
      transactions: [
        { date: "2026-01-02", amount: -100, category: "Food", payee: "Shop" },
        { date: "2026-01-05", amount: -300, category: "Food", payee: "Shop" },
        { date: "2026-01-20", amount: -500, category: "Transport", payee: "Rail" },
      ],
    });
    const { container } = renderWithQuery(<DailySpendCard analytics={analytics} />);
    expect(screen.getByText("v3.dailyBurn")).toBeInTheDocument();
    expect(screen.getByText("v3.dailyProjected")).toBeInTheDocument();
    expect(screen.getByText("Transport")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "v3.dailyChart" })).toBeInTheDocument();
    await expectNoSeriousA11yViolations(container);
  });
});
