import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GoalFocus } from "@/components/home/goal-focus";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

describe("GoalFocus empty state", () => {
  it("shows the empty copy, no progress bar and no amount", async () => {
    stubFetch((input) => {
      if (String(input).endsWith("/api/plan")) return jsonResponse({ goals: [] });
      return jsonResponse({});
    });
    const { container } = renderWithQuery(<GoalFocus />);

    expect(await screen.findByText("goalFocus.chooseSomethingMeaningfulAn")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "goalFocus.newGoal" })).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText(/goalFocus\.of/)).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/NaN|Infinity|0%/);
    await expectNoSeriousA11yViolations(container);
  });
});
