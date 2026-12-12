import { it, expect } from "vitest";
import { scenarioPoints } from "@/lib/scenario";
import { forecastBalance } from "@/lib/balance-forecast";
import { parseLayout, WIDGETS } from "@/lib/personal-layout";
it("applies dated spending and monthly transfers, clamps short months and preserves baseline", () => {
  const base = forecastBalance({
    today: "2027-01-31",
    bank: 1000,
    payday: 1,
    monthlyIncome: 0,
    bills: [],
    recurring: [],
    days: 60,
  }).points;
  const result = scenarioPoints(base, { expense: 100, date: "2027-02-10", monthlySaving: 200 });
  expect(result.find((p) => p.date === "2027-02-09")?.balance).toBe(1000);
  expect(result.find((p) => p.date === "2027-02-10")?.balance).toBe(900);
  expect(result.find((p) => p.date === "2027-02-28")?.balance).toBe(700);
  expect(result.find((p) => p.date === "2027-03-31")?.balance).toBe(500);
  expect(base.at(-1)?.balance).toBe(1000);
});
it("recovers layouts without duplicate or unknown widgets", () => {
  const tiles = parseLayout([{ id: "planner", wide: true }, { id: "planner" }, { id: "garbage" }]);
  expect(tiles).toHaveLength(WIDGETS.length);
  expect(tiles[0]).toMatchObject({ id: "planner", wide: true });
});

it("adds extra income and recurring cost from the scenario date", () => {
  const base = [
    { date: "2026-01-01", balance: 1000 },
    { date: "2026-02-01", balance: 1000 },
    { date: "2026-03-01", balance: 1000 },
  ];
  const income = scenarioPoints(base, {
    expense: 0,
    date: "2026-01-01",
    monthlySaving: 0,
    monthlyIncome: 300,
  });
  expect(income.at(-1)?.balance).toBe(1600);
  const cost = scenarioPoints(base, {
    expense: 0,
    date: "2026-01-01",
    monthlySaving: 0,
    monthlyExpense: 100,
  });
  expect(cost.at(-1)?.balance).toBe(800);
});

it("subtracts a housing payment once and adds pension income after retirement", () => {
  const base = [
    { date: "2026-01-01", balance: 1000 },
    { date: "2026-02-01", balance: 1000 },
    { date: "2026-03-01", balance: 1000 },
  ];
  const housing = scenarioPoints(base, {
    expense: 0,
    date: "2026-01-15",
    monthlySaving: 0,
    housingCost: 500,
  });
  expect(housing.find((p) => p.date === "2026-02-01")?.balance).toBe(500);
  expect(housing.find((p) => p.date === "2026-03-01")?.balance).toBe(500);

  const retirement = scenarioPoints(base, {
    expense: 0,
    date: "2026-01-01",
    monthlySaving: 0,
    retirementDate: "2026-02-01",
    retirementMonthlyIncome: 200,
  });
  expect(retirement.find((p) => p.date === "2026-02-01")?.balance).toBe(1200);
  expect(retirement.find((p) => p.date === "2026-03-01")?.balance).toBe(1400);
});

it("compounds a positive investment return on the scenario flows", () => {
  const base = [
    { date: "2026-01-01", balance: 1000 },
    { date: "2026-02-01", balance: 1000 },
    { date: "2026-03-01", balance: 1000 },
  ];
  const flat = scenarioPoints(base, {
    expense: 0,
    date: "2026-01-01",
    monthlySaving: 0,
    monthlyIncome: 1200,
  });
  const invested = scenarioPoints(base, {
    expense: 0,
    date: "2026-01-01",
    monthlySaving: 0,
    monthlyIncome: 1200,
    investmentReturnPct: 12,
  });
  expect(flat.at(-1)?.balance).toBe(3400);
  expect(invested.at(-1)!.balance).toBeGreaterThan(3400);
  expect(invested.at(-1)!.balance).toBeLessThan(3500);
  expect(base.at(-1)?.balance).toBe(1000);
});

it("clamps negative inputs and an extreme return", () => {
  const base = [
    { date: "2026-01-01", balance: 1000 },
    { date: "2026-02-01", balance: 1000 },
  ];
  const clamped = scenarioPoints(base, {
    expense: -100,
    date: "2026-01-01",
    monthlySaving: -50,
    monthlyIncome: -200,
    monthlyExpense: -200,
    housingCost: -300,
    retirementMonthlyIncome: -100,
    investmentReturnPct: -5,
  });
  expect(clamped.at(-1)?.balance).toBe(1000);
  const high = scenarioPoints(base, {
    expense: 0,
    date: "2026-01-01",
    monthlySaving: 0,
    monthlyIncome: 1000,
    investmentReturnPct: 100,
  });
  expect(high.at(-1)!.balance).toBeGreaterThan(1000);
});
