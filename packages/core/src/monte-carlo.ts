/**
 * Deterministic Monte Carlo for long-horizon balances. The point is a distribution and a
 * probability, never a single "expected" number presented as certainty.
 */

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

export interface MonteCarloInput {
  initial: number;
  monthlyContribution: number;
  years: number;
  /** Arithmetic annual return, percent. */
  expectedAnnualReturnPct: number;
  /** Annual standard deviation of returns, percent. */
  annualVolatilityPct: number;
  simulations?: number;
  /** Fixed for reproducibility; the same seed and inputs return the same percentiles. */
  seed?: number;
  /** Optional target used for the success probability. */
  goal?: number;
  inflationPct?: number;
}

export interface MonteCarloResult {
  simulations: number;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  mean: number;
  /** Probability that the final nominal balance reaches `goal`. */
  goalProbability: number | null;
  /** Median balance in today's money. */
  realP50: number;
  deposited: number;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function normal(random: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const value = spare;
      spare = null;
      return value;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = random();
    while (v === 0) v = random();
    const magnitude = Math.sqrt(-2 * Math.log(u));
    const angle = 2 * Math.PI * v;
    spare = magnitude * Math.sin(angle);
    return magnitude * Math.cos(angle);
  };
}

function percentile(sorted: readonly number[], fraction: number): number {
  if (sorted.length === 0) return 0;
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

export function monteCarlo(input: MonteCarloInput): MonteCarloResult {
  const simulations = Math.max(100, Math.min(50_000, Math.round(input.simulations ?? 5_000)));
  const months = Math.max(0, Math.round(input.years * 12));
  const monthlyMean = Math.pow(1 + input.expectedAnnualReturnPct / 100, 1 / 12) - 1;
  const monthlyVolatility = Math.max(0, input.annualVolatilityPct) / 100 / Math.sqrt(12);
  const monthlyContribution = Math.max(0, input.monthlyContribution);
  const initial = Math.max(0, input.initial);
  const random = mulberry32(input.seed ?? 42);
  const nextNormal = normal(random);
  const finals: number[] = [];

  for (let simulation = 0; simulation < simulations; simulation += 1) {
    let balance = initial;
    for (let month = 0; month < months; month += 1) {
      const shock = nextNormal() * monthlyVolatility;
      const monthlyReturn = Math.max(-0.99, monthlyMean + shock);
      balance = balance * (1 + monthlyReturn) + monthlyContribution;
    }
    finals.push(balance);
  }

  finals.sort((a, b) => a - b);
  const mean = finals.reduce((sum, value) => sum + value, 0) / finals.length;
  const goal = input.goal;
  const goalProbability =
    goal === undefined || goal <= 0
      ? null
      : finals.filter((value) => value >= goal).length / finals.length;
  const inflation = Math.max(0, input.inflationPct ?? 0) / 100;
  const realP50 = percentile(finals, 0.5) / Math.pow(1 + inflation, Math.max(0, input.years));
  return {
    simulations,
    p10: round2(percentile(finals, 0.1)),
    p25: round2(percentile(finals, 0.25)),
    p50: round2(percentile(finals, 0.5)),
    p75: round2(percentile(finals, 0.75)),
    p90: round2(percentile(finals, 0.9)),
    mean: round2(mean),
    goalProbability,
    realP50: round2(realP50),
    deposited: round2(initial + monthlyContribution * months),
  };
}
