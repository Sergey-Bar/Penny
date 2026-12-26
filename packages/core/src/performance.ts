/** Portfolio performance math: time-weighted and money-weighted returns, benchmarks, drawdowns. */

export interface ValuationPoint {
  /** YYYY-MM-DD. Duplicate dates keep the last value. */
  date: string;
  /** Portfolio value in the reporting currency. */
  value: number;
  /** Net external flow at this date (positive = contribution, negative = withdrawal). */
  netFlow?: number;
}

export interface TwrPoint {
  date: string;
  /** Growth of 100 invested at the first point. */
  index: number;
  /** Cumulative time-weighted return in percent. */
  returnPct: number;
  /** Return of this single period, as a fraction. */
  periodReturn: number;
}

/**
 * Daily/periodic time-weighted return chain. Each period's return removes that period's external
 * flow: `(value - netFlow) / previousValue - 1`. A flow is the money added at the end of the
 * period, so deposits never look like performance.
 */
export function twrSeries(points: ValuationPoint[], baseIndex = 100): TwrPoint[] {
  const byDate = new Map<string, ValuationPoint>();
  for (const point of points) {
    if (!point || typeof point.date !== "string" || !Number.isFinite(point.value)) continue;
    byDate.set(point.date.slice(0, 10), point);
  }
  const sorted = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return [];
  let index = baseIndex;
  const out: TwrPoint[] = [];
  let previous: ValuationPoint | null = null;
  for (const point of sorted) {
    let periodReturn = 0;
    if (previous && previous.value > 0) {
      const flow = Number.isFinite(point.netFlow) ? Number(point.netFlow) : 0;
      periodReturn = (point.value - flow) / previous.value - 1;
      if (!Number.isFinite(periodReturn)) periodReturn = 0;
      index *= 1 + periodReturn;
    }
    out.push({
      date: point.date.slice(0, 10),
      index,
      returnPct: (index / baseIndex - 1) * 100,
      periodReturn,
    });
    previous = point;
  }
  return out;
}

export function twr(
  valuations: { date: string; value: number }[],
  flows: CashFlow[] = [],
): { returnPct: number; series: TwrPoint[] } | null {
  if (valuations.length === 0) return null;
  const dates = new Set(valuations.map((point) => point.date.slice(0, 10)));
  const flowByDate = new Map<string, number>();
  for (const flow of flows) {
    const date = flow.date.slice(0, 10);
    // Without a valuation on the flow date the sub-period return is unknown; do not invent one.
    if (!dates.has(date)) return null;
    flowByDate.set(date, (flowByDate.get(date) ?? 0) + flow.amount);
  }
  const series = twrSeries(
    valuations.map((point) => ({
      date: point.date,
      value: point.value,
      netFlow: flowByDate.get(point.date.slice(0, 10)) ?? 0,
    })),
  );
  if (series.length === 0) return null;
  return { returnPct: series[series.length - 1].returnPct / 100, series };
}

/** Total return including dividends and fees, either as an object or (start, end, dividends, fees). */
export function totalReturn(input: {
  startValue: number;
  endValue: number;
  dividends?: number;
  fees?: number;
}): number | null;
export function totalReturn(
  startValue: number,
  endValue: number,
  dividends?: number,
  fees?: number,
): number | null;
export function totalReturn(
  inputOrStart:
    { startValue: number; endValue: number; dividends?: number; fees?: number } | number,
  endValue?: number,
  dividends = 0,
  fees = 0,
): number | null {
  const input =
    typeof inputOrStart === "number"
      ? { startValue: inputOrStart, endValue: endValue ?? 0, dividends, fees }
      : inputOrStart;
  if (!Number.isFinite(input.startValue) || input.startValue <= 0) return null;
  if (!Number.isFinite(input.endValue)) return null;
  return (
    (input.endValue -
      input.startValue +
      (Number(input.dividends) || 0) -
      (Number(input.fees) || 0)) /
    input.startValue
  );
}

/** Price return of a benchmark value series between two dates (inclusive). */
export function benchmarkReturn(
  series: { date: string; value: number }[],
  from: string,
  to: string,
): number | null {
  const sorted = [...series]
    .filter((point) => Number.isFinite(point.value) && point.value > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return null;
  const start = [...sorted].reverse().find((point) => point.date.slice(0, 10) <= from);
  const end = [...sorted].reverse().find((point) => point.date.slice(0, 10) <= to);
  if (!start || !end || start.value <= 0) return null;
  if (start.date > to || end.date < from) return null;
  return end.value / start.value - 1;
}

export interface CashFlow {
  date: string;
  /** Signed: money invested is negative, money received (or final value) is positive. */
  amount: number;
}

const DAY_MS = 86_400_000;
const utcDay = (date: string) => Date.parse(`${date.slice(0, 10)}T00:00:00Z`) / DAY_MS;

/**
 * Money-weighted return (XIRR): the annual rate r where the net present value of all dated cash
 * flows is zero. Newton first, then a bracketed bisection on the same equation, so a poor guess
 * never fails to converge. Returns a fraction (0.12 = 12%) or null when there is no solution.
 */
export function xirr(flows: CashFlow[], guessOrAsOf: number | string = 0.1): number | null {
  const asOf = typeof guessOrAsOf === "string" ? guessOrAsOf.slice(0, 10) : null;
  const guess = typeof guessOrAsOf === "number" ? guessOrAsOf : 0.1;
  const rows = flows
    .filter(
      (flow) =>
        flow &&
        Number.isFinite(flow.amount) &&
        !Number.isNaN(utcDay(flow.date)) &&
        (asOf == null || flow.date.slice(0, 10) <= asOf),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  if (rows.length < 2) return null;
  if (!rows.some((flow) => flow.amount > 0) || !rows.some((flow) => flow.amount < 0)) return null;
  const start = utcDay(rows[0].date);
  const times = rows.map((flow) => (utcDay(flow.date) - start) / 365);
  const amounts = rows.map((flow) => flow.amount);
  const npv = (rate: number) =>
    amounts.reduce((sum, amount, i) => sum + amount / Math.pow(1 + rate, times[i]), 0);
  const derivative = (rate: number) =>
    amounts.reduce(
      (sum, amount, i) => sum - (times[i] * amount) / Math.pow(1 + rate, times[i] + 1),
      0,
    );
  const safeRate = Math.max(-0.9999, Math.min(1e6, guess));
  let rate = safeRate;
  for (let i = 0; i < 80; i++) {
    const value = npv(rate);
    if (Math.abs(value) < 1e-7) return rate;
    const slope = derivative(rate);
    if (!Number.isFinite(slope) || Math.abs(slope) < 1e-9) break;
    const next = rate - value / slope;
    if (!Number.isFinite(next) || next <= -0.9999) break;
    if (Math.abs(next - rate) < 1e-10) return next;
    rate = next;
  }
  // Bracketed fallback: scan upward for a sign change and bisect it.
  const lowBound = -0.9999;
  const grid: number[] = [];
  let step = 0.01;
  let cursor = lowBound;
  for (let i = 0; i < 12; i++) {
    grid.push(cursor);
    cursor = -0.99 + step;
    step *= 1.6;
    if (cursor > 100) break;
  }
  grid.push(100);
  let a = grid[0];
  let fa = npv(a);
  for (let i = 1; i < grid.length; i++) {
    const b = grid[i];
    const fb = npv(b);
    if (Number.isFinite(fa) && Number.isFinite(fb) && fa * fb <= 0) {
      let lo = a;
      let hi = b;
      for (let j = 0; j < 120; j++) {
        const mid = (lo + hi) / 2;
        const fm = npv(mid);
        if (Math.abs(fm) < 1e-9) return mid;
        if (fa * fm <= 0) hi = mid;
        else {
          lo = mid;
          fa = fm;
        }
      }
      return (lo + hi) / 2;
    }
    a = b;
    fa = fb;
  }
  return null;
}

/** Money-weighted return alias, named for the report. */
export function mwr(flows: CashFlow[], guessOrAsOf: number | string = 0.1): number | null {
  return xirr(flows, guessOrAsOf);
}

export interface BenchmarkPoint {
  date: string;
  portfolio: number;
  benchmark: number;
}

/**
 * Aligns a portfolio value series with a benchmark value series and rebases both to 100 on the
 * first date where both exist. Missing benchmark days use the last known close (forward fill);
 * portfolio dates before the benchmark starts are dropped.
 */
export function benchmarkSeries(
  portfolio: { date: string; value: number }[],
  benchmark: { date: string; value: number }[],
  baseIndex = 100,
): BenchmarkPoint[] {
  const bench = benchmark
    .filter((point) => Number.isFinite(point.value) && point.value > 0)
    .map((point) => ({ date: point.date.slice(0, 10), value: point.value }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (bench.length === 0) return [];
  const sortedPortfolio = portfolio
    .filter((point) => Number.isFinite(point.value) && point.value > 0)
    .map((point) => ({ date: point.date.slice(0, 10), value: point.value }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const out: { date: string; portfolioValue: number; benchValue: number }[] = [];
  let benchIndex = -1;
  for (const point of sortedPortfolio) {
    while (benchIndex + 1 < bench.length && bench[benchIndex + 1].date <= point.date) benchIndex++;
    if (benchIndex < 0) continue;
    out.push({
      date: point.date,
      portfolioValue: point.value,
      benchValue: bench[benchIndex].value,
    });
  }
  const first = out[0];
  if (!first) return [];
  return out.map((row) => ({
    date: row.date,
    portfolio: (row.portfolioValue / first.portfolioValue) * baseIndex,
    benchmark: (row.benchValue / first.benchValue) * baseIndex,
  }));
}

export interface DrawdownStats {
  /** Largest decline from a peak as a positive fraction (0.25 = 25% drawdown). */
  maxDrawdown: number;
  peakDate: string | null;
  troughDate: string | null;
  currentDrawdown: number;
  series: { date: string; drawdown: number }[];
}

/** Drawdown path and the worst peak-to-trough decline of a value series. */
export function drawdownStats(values: { date: string; value: number }[]): DrawdownStats {
  const rows = [...values]
    .filter((row) => Number.isFinite(row.value))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (rows.length === 0)
    return { maxDrawdown: 0, peakDate: null, troughDate: null, currentDrawdown: 0, series: [] };
  let peak = rows[0].value;
  let peakDate = rows[0].date;
  let maxDrawdown = 0;
  let troughDate: string | null = null;
  const bestPeakDate = peakDate;
  let bestPeak = bestPeakDate;
  const series: { date: string; drawdown: number }[] = [];
  for (const row of rows) {
    if (row.value > peak) {
      peak = row.value;
      peakDate = row.date;
    }
    const drawdown = peak > 0 ? Math.max(0, (peak - row.value) / peak) : 0;
    if (drawdown > maxDrawdown) {
      maxDrawdown = drawdown;
      troughDate = row.date;
      bestPeak = peakDate;
    }
    series.push({ date: row.date, drawdown });
  }
  const last = rows[rows.length - 1].value;
  const currentDrawdown = peak > 0 ? Math.max(0, (peak - last) / peak) : 0;
  return {
    maxDrawdown,
    peakDate: maxDrawdown > 0 ? bestPeak : rows[0].date,
    troughDate,
    currentDrawdown,
    series,
  };
}

export interface CostAttribution {
  grossReturn: number;
  fees: number;
  taxes: number;
  netNominal: number;
  inflation: number;
  netReal: number;
  totalDrag: number;
}

/**
 * Splits a gross annual return into the permanent leaks: fees, taxes and inflation. All inputs are
 * fractions (0.05 = 5%); the result is the real net return after each leak, counted once.
 */
export function costAttribution(input: {
  grossReturn: number;
  feePct?: number;
  taxPct?: number;
  inflationPct?: number;
}): CostAttribution {
  const gross = Number.isFinite(input.grossReturn) ? input.grossReturn : 0;
  const fees = Math.max(0, Number(input.feePct) || 0) / 100;
  const taxes = Math.max(0, Number(input.taxPct) || 0) / 100;
  const inflation = Math.max(0, Number(input.inflationPct) || 0) / 100;
  const netNominal = 1 + gross - fees - taxes - 1;
  const netReal = (1 + netNominal) / (1 + inflation) - 1;
  return {
    grossReturn: gross,
    fees,
    taxes,
    netNominal,
    inflation,
    netReal,
    totalDrag: gross - netReal,
  };
}

/** Whole-period summary: TWR, drawdown and the optional MWR from dated external cash flows. */
export function performanceSummary(points: ValuationPoint[], flows: CashFlow[] = []) {
  const series = twrSeries(points);
  const twr = series.length ? series[series.length - 1].returnPct / 100 : 0;
  const drawdown = drawdownStats(points.map((p) => ({ date: p.date, value: p.value })));
  const moneyWeighted = flows.length >= 2 ? mwr(flows) : null;
  return { series, twr, mwr: moneyWeighted, drawdown };
}
