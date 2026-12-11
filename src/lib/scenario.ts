import { monthDay, type BalanceForecast } from "./balance-forecast";

/**
 * A multi-domain what-if: a dated expense, monthly saving, extra income, extra recurring cost, a
 * housing down payment, pension income from a retirement date, and an annual investment return.
 * Only the scenario layer is projected; the base forecast is never changed.
 */
export type Scenario = {
  expense: number;
  date: string;
  monthlySaving: number;
  monthlyIncome?: number;
  monthlyExpense?: number;
  housingCost?: number;
  retirementDate?: string;
  retirementMonthlyIncome?: number;
  investmentReturnPct?: number;
};

const money = (value: number | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0;

export function scenarioPoints(base: BalanceForecast["points"], scenario: Scenario) {
  if (!base.length) return [];
  const expense = money(scenario.expense);
  const housing = money(scenario.housingCost);
  const saving = money(scenario.monthlySaving);
  const income = money(scenario.monthlyIncome);
  const recurring = money(scenario.monthlyExpense);
  const pension = money(scenario.retirementMonthlyIncome);
  const annual = Math.min(0.3, Math.max(0, money(scenario.investmentReturnPct) / 100));
  const monthlyRate = Math.pow(1 + annual, 1 / 12) - 1;
  const start = base[0].date;
  const [y, m, d] = start.split("-").map(Number);
  const boundaries: string[] = [];
  for (let k = 1; k <= 12; k++) boundaries.push(monthDay(y, m - 1 + k, d));
  return base.map((point) => {
    let delta = point.date >= scenario.date ? -(expense + housing) : 0;
    for (const boundary of boundaries) {
      if (boundary > point.date) break;
      if (boundary >= scenario.date) delta += income - recurring - saving;
      if (scenario.retirementDate && boundary >= scenario.retirementDate) delta += pension;
      delta *= 1 + monthlyRate;
    }
    return { date: point.date, balance: point.balance + delta };
  });
}
