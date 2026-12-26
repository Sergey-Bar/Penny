export interface TaxReserve {
  pct: number;
  reserve: number;
  free: number;
}

/**
 * A self-employed cash buffer, not a tax calculation. The owner picks the percentage;
 * only positive net income reserves anything, and the result never changes the ledger.
 */
export function taxReserve(net: number, pct: number): TaxReserve {
  const rate = Math.min(100, Math.max(0, Number.isFinite(pct) ? pct : 0));
  const income = Number.isFinite(net) ? net : 0;
  const reserve = Math.round(Math.max(0, income) * (rate / 100) * 100) / 100;
  return { pct: rate, reserve, free: Math.round((income - reserve) * 100) / 100 };
}
