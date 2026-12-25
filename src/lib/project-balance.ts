/** Balance after `years` with monthly deposits, given yearly gross return and fees in percent. */
export function projectBalance(
  balance: number,
  monthlyDeposit: number,
  years: number,
  grossReturn: number,
  feeDepositPct: number,
  feeBalancePct: number,
): number {
  const finite = (value: number) => (Number.isFinite(value) ? value : 0);
  const rate = Math.max(-1, finite(grossReturn) - finite(feeBalancePct) / 100);
  const monthly = Math.pow(1 + rate, 1 / 12) - 1;
  const depositFee = Math.min(100, Math.max(0, finite(feeDepositPct)));
  const deposit = Math.max(0, finite(monthlyDeposit)) * (1 - depositFee / 100);
  let b = Math.max(0, finite(balance));
  // Capped at 100 years: a typed 1e9 years would otherwise loop billions of times and freeze the page.
  const months = Number.isFinite(years) ? Math.min(1200, Math.max(0, Math.round(years * 12))) : 0;
  for (let m = 0; m < months; m++) b = b * (1 + monthly) + deposit;
  return b;
}
