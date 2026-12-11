export interface ReserveInput {
  days: number;
  dailyPay: number;
  dailyGrant: number;
  taxRate: number;
  pensionRate: number;
  monthlyIncome: number;
  monthlyExpenses: number;
}

export interface ReserveResult {
  grossGrant: number;
  tax: number;
  pension: number;
  netGrant: number;
  lostIncome: number;
  cashGap: number;
  reserveMonthGap: number;
}

const positive = (value: number) => (Number.isFinite(value) ? Math.max(0, value) : 0);

/** Financial estimate only: the user enters the figures from the order/payslip, no legal rights. */
export function reserveDuty(input: ReserveInput): ReserveResult {
  const days = positive(input.days);
  const grossGrant = days * positive(input.dailyGrant);
  const tax = grossGrant * Math.min(1, positive(input.taxRate));
  const pension = grossGrant * Math.min(1, positive(input.pensionRate));
  const netGrant = grossGrant - tax - pension;
  const lostIncome = days * positive(input.dailyPay);
  const cashGap = lostIncome - netGrant;
  const reserveMonthGap =
    positive(input.monthlyExpenses) - positive(input.monthlyIncome) - netGrant;
  return { grossGrant, tax, pension, netGrant, lostIncome, cashGap, reserveMonthGap };
}
