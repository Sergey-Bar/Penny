import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PlanningLab } from "@/components/v3/planning-lab";
import { expectNoSeriousA11yViolations, renderWithQuery } from "./helpers";

function stat(label: string): string {
  return screen.getByText(label).parentElement?.textContent ?? "";
}

describe("PlanningLab", () => {
  it("renders the tax, pension and Monte Carlo sections with real numbers", async () => {
    const { container } = renderWithQuery(<PlanningLab />);
    expect(screen.getByText("planningLab.tax.title")).toBeInTheDocument();
    expect(screen.getByText("planningLab.pension.title")).toBeInTheDocument();
    expect(screen.getByText("planningLab.monteCarlo.title")).toBeInTheDocument();
    expect(stat("planningLab.tax.totalTax")).not.toMatch(/NaN|Infinity/);
    expect(stat("planningLab.pension.monthlyPension")).not.toMatch(/NaN|Infinity/);
    expect(stat("planningLab.monteCarlo.p50")).not.toMatch(/NaN|Infinity/);
    await expectNoSeriousA11yViolations(container);
  });

  it("recomputes tax when salary changes", async () => {
    renderWithQuery(<PlanningLab />);
    const before = stat("planningLab.tax.totalTax");
    const salary = screen.getAllByRole("spinbutton")[0];
    fireEvent.change(salary, { target: { value: "30000" } });
    const after = stat("planningLab.tax.totalTax");
    expect(after).not.toBe(before);
    expect(after).not.toMatch(/NaN|Infinity/);
  });

  it("survives zero and empty inputs without NaN", async () => {
    renderWithQuery(<PlanningLab />);
    const inputs = screen.getAllByRole("spinbutton");
    for (const input of inputs.slice(0, 12)) fireEvent.change(input, { target: { value: "" } });
    expect(stat("planningLab.tax.totalTax")).not.toMatch(/NaN|Infinity/);
    expect(stat("planningLab.pension.projectedBalance")).not.toMatch(/NaN|Infinity/);
  });
});
