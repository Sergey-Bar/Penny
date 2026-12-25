/** Financial independence math, after HaExolidit's "עד מתי?!", "חיסכון אגרסיבי" and "הרכב כמגרסה" sheets. */

/** Money needed so that withdrawing `rate` a year covers `annualSpend` (4% -> 25x, 3% -> 33x). */
export function fiNumber(annualSpend: number, withdrawalRate: number): number {
  return withdrawalRate > 0 ? annualSpend / withdrawalRate : Infinity;
}

const MAX_YEARS = 100;

/**
 * Years until savings reach `target`, saving `monthlySaving` a month at `annualReturn`, compounded monthly.
 * 0 if already there; null if it never gets there within 100 years.
 */
export function yearsToTarget(
  current: number,
  monthlySaving: number,
  annualReturn: number,
  target: number,
): number | null {
  if (current >= target) return 0;
  const r = Math.pow(1 + annualReturn, 1 / 12) - 1;
  let balance = current;
  for (let month = 1; month <= MAX_YEARS * 12; month++) {
    balance = balance * (1 + r) + monthlySaving;
    if (balance >= target) return month / 12;
  }
  return null;
}

/**
 * Early-retirement bridge: retiring at `fiAge`, the savings must carry you alone until pensions start at `pensionAge`,
 * then only the part of spending the pensions don't cover. Today's money, with `realReturn` a year.
 */
export function fiBridge(i: {
  fiAge: number;
  pensionAge: number;
  monthlySpend: number;
  monthlyPension: number;
  withdrawalRate: number;
  realReturn: number;
}) {
  const finite = (value: number) => (Number.isFinite(value) ? value : 0);
  const gapYears = Math.max(0, finite(i.pensionAge) - finite(i.fiAge));
  const monthlySpend = Math.max(0, finite(i.monthlySpend));
  const monthlyPension = Math.max(0, finite(i.monthlyPension));
  const after = fiNumber(Math.max(0, monthlySpend - monthlyPension) * 12, finite(i.withdrawalRate));
  // Spend through the gap, then have `after` left at pension age; both discounted back to fiAge.
  const r = Math.pow(1 + Math.max(-0.99, finite(i.realReturn)), 1 / 12) - 1;
  const n = Math.round(gapYears * 12);
  const bridge = r === 0 ? monthlySpend * n : (monthlySpend * (1 - (1 + r) ** -n)) / r;
  const total = bridge + after / (1 + r) ** n;
  return { gapYears, bridge, after, total };
}

/** "Can I stop saving now": does today's balance grow, with no more deposits, to `target` in `years`? */
export function coastCheck(current: number, annualReturn: number, years: number, target: number) {
  const finite = (value: number) => (Number.isFinite(value) ? value : 0);
  const f = (1 + Math.max(-1, finite(annualReturn))) ** Math.max(0, finite(years));
  const atTarget = finite(current) * f;
  return {
    atTarget,
    coastNumber: f === 0 ? Infinity : finite(target) / f,
    canStop: atTarget >= finite(target),
  };
}

/** Years to FI at each savings rate, for a given income, current savings, return and withdrawal rate. */
export function yearsBySavingsRate(
  income: number,
  current: number,
  annualReturn: number,
  withdrawalRate: number,
  rates = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6],
) {
  return rates.map((s) => ({
    rate: s,
    years: yearsToTarget(
      current,
      income * s,
      annualReturn,
      fiNumber(income * (1 - s) * 12, withdrawalRate),
    ),
  }));
}

export interface CarInputs {
  purchasePrice: number;
  currentValue: number;
  kmDriven: number;
  kmPerYear: number;
  kmPerLiter: number;
  fuelPrice: number;
  annualTest: number;
  annualInsurance: number;
  annualMaintenance: number;
}

/** Yearly cost of owning the car (depreciation spread over the years owned, plus running costs) and cost per km. */
export function carCost(c: CarInputs): { years: number; perYear: number; perKm: number } | null {
  if (c.kmPerYear <= 0 || c.kmPerLiter <= 0) return null;
  const years = c.kmDriven / c.kmPerYear;
  const depreciation = years > 0 ? (c.purchasePrice - c.currentValue) / years : 0;
  const fuel = (c.kmPerYear / c.kmPerLiter) * c.fuelPrice;
  const perYear = depreciation + fuel + c.annualTest + c.annualInsurance + c.annualMaintenance;
  return { years, perYear, perKm: perYear / c.kmPerYear };
}

export interface WeightedReturnAsset {
  type: string;
  valueIls?: number | null;
  feeBalance?: number | null;
}

/**
 * Real return weighted by the household's assets, with each holding's own management fee removed
 * once. Cash and deposits keep their real value (0%); a home, a car or a business is not invested
 * for FI; liabilities are ignored. Keeps a single fee from being subtracted in two places.
 */
export function weightedRealReturn(
  assets: WeightedReturnAsset[],
  baseRealReturn: number,
): { realReturn: number; weightedFee: number; weighted: number } {
  const CASH = new Set(["cash", "deposit"]);
  const PENSION = new Set(["pension"]);
  const ILLIQUID = new Set(["real_estate", "vehicle", "business"]);
  let invested = 0;
  let investedFee = 0;
  let pension = 0;
  let pensionFee = 0;
  for (const asset of assets) {
    const value = Math.max(0, Number(asset.valueIls) || 0);
    if (value <= 0 || CASH.has(asset.type) || ILLIQUID.has(asset.type)) continue;
    const fee = Math.max(0, Number(asset.feeBalance) || 0) / 100;
    if (PENSION.has(asset.type)) {
      pension += value;
      pensionFee += value * fee;
    } else {
      invested += value;
      investedFee += value * fee;
    }
  }
  const total = invested + pension;
  if (total <= 0) return { realReturn: baseRealReturn, weightedFee: 0, weighted: 0 };
  const investedNet = baseRealReturn - (invested > 0 ? investedFee / invested : 0);
  const pensionNet = baseRealReturn - (pension > 0 ? pensionFee / pension : 0);
  return {
    realReturn: (invested * investedNet + pension * pensionNet) / total,
    weightedFee: (investedFee + pensionFee) / total,
    weighted: total,
  };
}

export interface FiEvent {
  year: number;
  /** One-off, negative = cost. */
  amount: number;
  /** Extra monthly spending from that year on (negative = spend less). */
  monthlyChange: number;
  /**
   * Explicit FI-number change for this event (e.g. a home purchase or a new child). When omitted,
   * a recurring monthly change also resizes the FI target by `monthlyChange * 12 / withdrawalRate`.
   */
  targetChange?: number;
}

/**
 * Like yearsToTarget, with life events and an optional return per year (for Monte Carlo).
 * Events move the balance (one-off amount), the monthly saving, and the FI target itself: a birth or
 * a home purchase raises ongoing spending, so the household does not get a cheaper FI just because
 * the same saving stream is compared with the old target.
 */
export function yearsToTargetWithEvents(
  current: number,
  monthlySaving: number,
  annualReturn: number | number[],
  target: number,
  events: FiEvent[],
  startYear: number,
  maxYears = MAX_YEARS,
  withdrawalRate = 0.04,
): number | null {
  let balance = current;
  const rate = withdrawalRate > 0 ? withdrawalRate : 0.04;
  for (let y = 0; y < maxYears; y++) {
    const year = startYear + y;
    const ret = typeof annualReturn === "number" ? annualReturn : annualReturn[y];
    const r = Math.pow(1 + Math.max(-0.99, ret), 1 / 12) - 1;
    let saving = monthlySaving;
    let targetDelta = 0;
    for (const e of events) {
      if (e.year === year) balance += e.amount;
      if (e.year <= year) {
        saving -= e.monthlyChange;
        targetDelta += e.targetChange ?? (e.monthlyChange * 12) / rate;
      }
    }
    const effectiveTarget = Math.max(0, target + targetDelta);
    if (y === 0 && balance >= effectiveTarget) return 0;
    for (let m = 1; m <= 12; m++) {
      balance = balance * (1 + r) + saving;
      if (balance >= effectiveTarget) return y + m / 12;
    }
  }
  return null;
}

/** Small seeded PRNG (mulberry32) so the odds don't jump between renders. */
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Monte Carlo: yearly returns ~ normal(mean, sd). Chance to reach the target within `years`,
 * and the 10th/50th/90th percentile year (null = not within 100 years).
 */
export function fiOdds(
  current: number,
  monthlySaving: number,
  meanReturn: number,
  target: number,
  years: number,
  events: FiEvent[] = [],
  startYear = new Date().getFullYear(),
  runs = 1000,
  sd = 0.15,
  seed = 42,
  withdrawalRate = 0.04,
): { probability: number; p10: number | null; p50: number | null; p90: number | null } {
  const rand = mulberry32(seed);
  const results: number[] = [];
  for (let i = 0; i < runs; i++) {
    const returns = Array.from({ length: MAX_YEARS }, () => {
      const u = 1 - rand();
      return meanReturn + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
    });
    results.push(
      yearsToTargetWithEvents(
        current,
        monthlySaving,
        returns,
        target,
        events,
        startYear,
        MAX_YEARS,
        withdrawalRate,
      ) ?? Infinity,
    );
  }
  results.sort((a, b) => a - b);
  const at = (q: number) => {
    const v = results[Math.min(runs - 1, Math.floor(q * runs))];
    return Number.isFinite(v) ? v : null;
  };
  return {
    probability: results.filter((y) => y <= years).length / runs,
    p10: at(0.1),
    p50: at(0.5),
    p90: at(0.9),
  };
}
/**
 * FIRE variants: the target and years to it for a lean life (70% of today's spending),
 * today's life, and a fat one (150%); and Coast FIRE, the sum that grows alone to today's target by retirement.
 */
export function fireVariants(i: {
  monthlySpend: number;
  savings: number;
  monthlySaving: number;
  annualReturn: number;
  withdrawalRate: number;
  yearsToRetirement: number | null;
}) {
  const variant = (share: number) => {
    const target = fiNumber(i.monthlySpend * share * 12, i.withdrawalRate);
    return {
      target,
      years: yearsToTarget(i.savings, Math.max(0, i.monthlySaving), i.annualReturn, target),
    };
  };
  const regular = variant(1);
  const coast =
    i.yearsToRetirement == null
      ? null
      : coastCheck(i.savings, i.annualReturn, i.yearsToRetirement, regular.target);
  return { lean: variant(0.7), regular, fat: variant(1.5), coast };
}
