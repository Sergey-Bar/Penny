import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlanningLab } from "@/components/v3/planning-lab";
import { expectNoSeriousA11yViolations, renderWithQuery } from "./helpers";

function stat(label: string): string {
  return screen.getByText(label).parentElement?.textContent ?? "";
}

function sampleInputs() {
  return {
    asOf: "2026-12-20",
    values: {
      salary: { grossMonthly: 20_000, creditPoints: 2.25, pensionPct: 6, studyPct: 2.5 },
      selfProfit: 0,
      rent: 0,
      capital: { proceeds: 0, costBasis: 0 },
      dividends: 0,
      pension: {
        currentBalance: 500_000,
        employeeMonthly: 1_500,
        employerMonthly: 1_500,
        annualReturnPct: 5,
        annualFeePct: 0.5,
        years: 20,
      },
      retirement: { desiredMonthly: 12_000, annuityYears: 20 },
      severance: { amount: 300_000, lastMonthlySalary: 20_000, years: 5, taxRatePct: 40 },
      simulation: {
        initial: 500_000,
        monthlyContribution: 2_000,
        years: 20,
        expectedAnnualReturnPct: 6,
        annualVolatilityPct: 15,
        goal: 2_500_000,
        inflationPct: 2.5,
      },
    },
    sources: {
      salary: { source: "ledger", asOf: "2026-12-20" },
      selfProfit: { source: "missing", asOf: null },
      rent: { source: "missing", asOf: null },
      capital: { source: "missing", asOf: null },
      dividends: { source: "missing", asOf: null },
      pension: { source: "assets", asOf: "2026-12-01" },
      retirement: { source: "assumption", asOf: null },
      severance: { source: "assumption", asOf: null },
      simulation: { source: "assets", asOf: "2026-12-01" },
    },
    missing: ["retirement.desiredMonthly", "simulation.goal"],
    overrides: {},
    overrideAsOf: null,
    observed: {
      salaryNetMonthly: 14_000,
      salaryMonths: 3,
      depositMonthly: 3_000,
      investmentAssets: 0,
      spendingMonthly: 5_000,
      spendingCategories: [],
    },
  };
}

const calls: { url: string; init?: RequestInit }[] = [];

beforeEach(() => {
  calls.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).includes("/planning/overrides")) {
        const body = JSON.parse(String(init?.body ?? "{}"));
        return new Response(JSON.stringify({ ...sampleInputs(), overrides: body.values }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify(sampleInputs()), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }),
  );
});

describe("PlanningLab", () => {
  it("renders the tax, pension and Monte Carlo sections with real numbers and sources", async () => {
    const { container } = renderWithQuery(<PlanningLab />);
    await waitFor(() => expect(screen.getByText("planningLab.tax.title")).toBeInTheDocument());
    expect(screen.getByText("planningLab.pension.title")).toBeInTheDocument();
    expect(screen.getByText("planningLab.monteCarlo.title")).toBeInTheDocument();
    expect(screen.getByText(/planningLab\.source\.ledger/)).toBeInTheDocument();
    expect(screen.getByText(/planningLab\.missing/)).toBeInTheDocument();
    expect(stat("planningLab.tax.totalTax")).not.toMatch(/NaN|Infinity/);
    expect(stat("planningLab.pension.monthlyPension")).not.toMatch(/NaN|Infinity/);
    expect(stat("planningLab.monteCarlo.p50")).not.toMatch(/NaN|Infinity/);
    await expectNoSeriousA11yViolations(container);
  });

  it("recomputes tax when salary changes and saves overrides", async () => {
    renderWithQuery(<PlanningLab />);
    await screen.findByText("planningLab.tax.title");
    const before = stat("planningLab.tax.totalTax");
    const salary = screen.getAllByRole("spinbutton")[0];
    fireEvent.change(salary, { target: { value: "30000" } });
    const after = stat("planningLab.tax.totalTax");
    expect(after).not.toBe(before);
    expect(after).not.toMatch(/NaN|Infinity/);
    fireEvent.click(screen.getByRole("button", { name: "planningLab.saveOverrides" }));
    await waitFor(() =>
      expect(calls.some((call) => call.url === "/api/v3/planning/overrides")).toBe(true),
    );
    const post = calls.find((call) => call.url === "/api/v3/planning/overrides")!;
    expect(JSON.parse(String(post.init?.body)).values.salary.grossMonthly).toBe(30000);
  });

  it("survives zero and empty inputs without NaN", async () => {
    renderWithQuery(<PlanningLab />);
    await screen.findByText("planningLab.tax.title");
    const inputs = screen.getAllByRole("spinbutton");
    for (const input of inputs.slice(0, 12)) fireEvent.change(input, { target: { value: "" } });
    expect(stat("planningLab.tax.totalTax")).not.toMatch(/NaN|Infinity/);
    expect(stat("planningLab.pension.projectedBalance")).not.toMatch(/NaN|Infinity/);
  });
});
