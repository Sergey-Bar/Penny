/** Balance after `years` with monthly deposits, given yearly gross return and fees in percent. */
export function projectBalance(
  balance: number,
  monthlyDeposit: number,
  years: number,
  grossReturn: number,
  feeDepositPct: number,
  feeBalancePct: number,
): number {
  const monthly = Math.pow(1 + grossReturn - feeBalancePct / 100, 1 / 12) - 1;
  let b = balance;
  // Capped at 100 years: a typed 1e9 years would otherwise loop billions of times and freeze the page.
  const months = Math.min(1200, Math.round(years * 12));
  for (let m = 0; m < months; m++)
    b = b * (1 + monthly) + monthlyDeposit * (1 - feeDepositPct / 100);
  return b;
}
