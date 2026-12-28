import type {
  FeeImpactInput,
  FeeImpactResult,
  FundInput,
  Localized,
  PensionComparisonRow,
  PensionFitAnswers,
  PensionObjective,
} from "./types";

export const MYGEMEL_URL = "https://www.mygemel.net/";

const PERIODS = ["1", "12", "36", "60"] as const;

type Period = (typeof PERIODS)[number];

function l(he: string, en: string): Localized {
  return { he, en };
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function returnsFor(fund: FundInput): Record<Period, number | null> {
  const returns = fund.returns ?? {};
  const out = {} as Record<Period, number | null>;
  for (const period of PERIODS)
    out[period] = finiteOrNull(returns[period as Period] ?? returns[period]);
  return out;
}

function feePct(part: unknown): number | null {
  return finiteOrNull(part);
}

/**
 * Normalizes a fund row. Missing values stay null ("not available"), never zero. Rows without a
 * licensed feed are link-only and carry the attribution and as-of period for display.
 */
export function normalizeFund(fund: FundInput, licensed = false): PensionComparisonRow {
  const fees = fund.feeStructure ?? {};
  const management = feePct(fees.managementPct);
  const deposit = feePct(fees.depositPct);
  const other = feePct(fees.otherPct);
  const parts = [management, deposit, other].filter((value): value is number => value !== null);
  const totalFee =
    parts.length > 0
      ? Math.round(parts.reduce((sum, value) => sum + value, 0) * 10_000) / 10_000
      : null;
  return {
    id: fund.id,
    manager: fund.manager ?? null,
    wrapper: fund.wrapper,
    track: fund.track,
    trackFamily: fund.trackFamily ?? null,
    returns: returnsFor(fund),
    feeManagementPct: management,
    feeDepositPct: deposit,
    totalFeePct: totalFee,
    sharpe: finiteOrNull(fund.sharpe),
    aum: finiteOrNull(fund.aum),
    risk: fund.risk ?? null,
    liquidity: fund.liquidity ?? null,
    taxEvent: fund.taxEvent ?? null,
    dataSource: licensed ? (fund.source ?? null) : null,
    aggregationPeriod: licensed ? (fund.period ?? null) : null,
    attribution: licensed ? (fund.attribution ?? null) : null,
    asOf: licensed ? (fund.asOf ?? null) : null,
    linkOnly: !licensed,
    mygemelUrl: MYGEMEL_URL,
  };
}

export interface FilterResult {
  included: FundInput[];
  excluded: { id: string; reasonKey: string }[];
}

/**
 * Filters funds by the member's stated constraints. Compensation is never a filter input: even if a
 * caller attaches a compensation field it is ignored here.
 */
export function filterFunds(funds: FundInput[], answers: PensionFitAnswers): FilterResult {
  const included: FundInput[] = [];
  const excluded: { id: string; reasonKey: string }[] = [];
  for (const fund of funds as (FundInput & { compensation?: unknown })[]) {
    const exclude = (reasonKey: string) => excluded.push({ id: fund.id, reasonKey });
    if (answers.wrapper && fund.wrapper && fund.wrapper !== answers.wrapper) {
      exclude("wrapper");
      continue;
    }
    if (answers.kosher === true && fund.kosher === false) {
      exclude("kosher");
      continue;
    }
    if (answers.sharia === true && fund.sharia === false) {
      exclude("sharia");
      continue;
    }
    if (answers.insuranceComponent === true && fund.insuranceComponent === false) {
      exclude("insurance");
      continue;
    }
    const family = (fund.trackFamily ?? "").toLowerCase();
    const riskOfFund = (fund.risk ?? "").toLowerCase();
    if (answers.riskCapacity === "low") {
      if (riskOfFund === "high" || ["equity", "sp500"].includes(family)) {
        exclude("risk");
        continue;
      }
    }
    if (answers.liquidityNeed === "high") {
      const liquidity = (fund.liquidity ?? "").toLowerCase();
      if (
        /locked|נעול/.test(liquidity) &&
        fund.wrapper !== "study_fund" &&
        fund.wrapper !== "investment_provident"
      ) {
        exclude("liquidity");
        continue;
      }
    }
    if (
      answers.horizonYears !== null &&
      answers.horizonYears !== undefined &&
      answers.horizonYears <= 3
    ) {
      if (riskOfFund === "high" && answers.riskCapacity !== "high") {
        exclude("horizon");
        continue;
      }
    }
    included.push(fund);
  }
  return { included, excluded };
}

function metricOf(row: PensionComparisonRow, objective: PensionObjective): number | null {
  switch (objective) {
    case "fees":
      return row.totalFeePct;
    case "return_1m":
      return row.returns["1"];
    case "return_12m":
      return row.returns["12"];
    case "return_36m":
      return row.returns["36"];
    case "return_60m":
      return row.returns["60"];
    case "sharpe":
      return row.sharpe;
    case "aum":
      return row.aum;
  }
}

function objectiveDirection(objective: PensionObjective): "asc" | "desc" {
  return objective === "fees" ? "asc" : "desc";
}

/**
 * Orders funds by the objective the user chose. Without an objective the input order is kept: there
 * is no hidden "best" score and compensation is not part of any metric.
 */
export function compareFunds(
  funds: FundInput[],
  answers: PensionFitAnswers,
  options: { licensed?: boolean } = {},
): { rows: PensionComparisonRow[]; excluded: { id: string; reasonKey: string }[] } {
  const { included, excluded } = filterFunds(funds, answers);
  const rows = included.map((fund) => normalizeFund(fund, options.licensed === true));
  const objective = answers.objective;
  if (!objective) return { rows, excluded };
  const direction = objectiveDirection(objective);
  const sorted = [...rows].sort((a, b) => {
    const av = metricOf(a, objective);
    const bv = metricOf(b, objective);
    // Every missing value sorts last so "not available" is never treated as zero.
    if (av === null && bv === null) return a.id.localeCompare(b.id);
    if (av === null) return 1;
    if (bv === null) return -1;
    if (av === bv) return a.id.localeCompare(b.id);
    return direction === "asc" ? av - bv : bv - av;
  });
  return { rows: sorted, excluded };
}

/**
 * Conservative fee-impact simulation. The projection uses the fee difference only; it shows the
 * order of magnitude and the assumptions, never a promise of returns.
 */
export function feeImpact(input: FeeImpactInput): FeeImpactResult {
  const years = Number.isFinite(input.years) && input.years > 0 ? Math.min(input.years, 60) : 1;
  const months = Math.round(years * 12);
  const balance =
    Number.isFinite(input.currentBalance) && input.currentBalance > 0 ? input.currentBalance : 0;
  const deposit =
    Number.isFinite(input.monthlyDeposit ?? 0) && (input.monthlyDeposit ?? 0) > 0
      ? (input.monthlyDeposit ?? 0)
      : 0;
  const annualReturn = Number.isFinite(input.annualReturnPct ?? 4)
    ? (input.annualReturnPct ?? 4)
    : 4;
  const currentFee = Math.max(0, Number.isFinite(input.currentFeePct) ? input.currentFeePct : 0);
  const candidateFee = Math.max(
    0,
    Number.isFinite(input.candidateFeePct) ? input.candidateFeePct : 0,
  );
  const feeDifferencePct = Math.round((currentFee - candidateFee) * 10_000) / 10_000;

  const project = (fee: number) => {
    const netAnnual = (annualReturn - fee) / 100;
    const monthlyRate = netAnnual <= -1 ? -0.999999 : Math.pow(1 + netAnnual, 1 / 12) - 1;
    let value = balance;
    let feesPaid = 0;
    for (let month = 0; month < months; month += 1) {
      const feeForMonth = (value * (fee / 100)) / 12;
      feesPaid += feeForMonth;
      value = (value - feeForMonth) * (1 + monthlyRate) + deposit;
    }
    return { value, feesPaid };
  };

  const current = project(currentFee);
  const candidate = project(candidateFee);
  const round = (value: number) => Math.round(value);
  return {
    feeDifferencePct,
    firstYearFeeDifference: round((balance * Math.abs(feeDifferencePct)) / 100),
    totalFeeDifference: round(Math.abs(current.feesPaid - candidate.feesPaid)),
    projectedBalanceCurrent: round(current.value),
    projectedBalanceCandidate: round(candidate.value),
    projectedGap: round(candidate.value - current.value),
    periodYears: years,
    assumptions: [
      l(
        "החישוב מניח תשואה שנתית קבועה ואינו תחזית.",
        "The projection assumes a constant annual return and is not a forecast.",
      ),
      l(`תשואה שנתית בהנחה: ${annualReturn}%.`, `Assumed annual return: ${annualReturn}%.`),
      l(
        "דמי הניהול מופחתים מהחיסכון מדי חודש.",
        "Management fees are deducted from the balance monthly.",
      ),
      l(
        "אין כאן התחשבות במיסוי, בביטוח או בשינוי מסלול.",
        "Tax, insurance and track changes are not included.",
      ),
    ],
  };
}

/** mygemel has no public API contract, so the safe default is link-only with attribution. */
export function hasLicensedFeed(licenceReference: string | null | undefined): boolean {
  return typeof licenceReference === "string" && licenceReference.trim().length > 0;
}

export {
  PENSION_MANIFEST,
  PENSION_TRACK_FAMILIES,
  PENSION_WRAPPERS,
  validatePensionManifest,
} from "./catalog/pension";
export type {
  PensionManifestRow,
  PensionWrapper,
  PensionTrackFamily,
  PensionDataPath,
} from "./catalog/pension";
