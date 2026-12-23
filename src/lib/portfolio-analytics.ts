/**
 * Portfolio analytics that goes beyond one total: currency exposure, concentration, the day's
 * movers with the amount each contributed, and the unpriced holdings. Everything is an estimate
 * from the values already on screen; no trading, no forecast.
 */

export interface AnalyticsHolding {
  id: number | string;
  name: string;
  symbol: string | null;
  type: string;
  currency: string;
  valueIls: number | null;
  /** Fraction, e.g. -0.012 for −1.2%. Null when the provider has no change. */
  changeDay: number | null;
}

export interface CatalogRow {
  key: string;
  label: string;
  value: number;
  share: number;
  count: number;
}

interface Movement {
  id: number | string;
  name: string;
  changePct: number;
  contributionIls: number;
  valueIls: number;
}

export interface PortfolioAnalytics {
  total: number;
  priced: number;
  unpriced: { id: number | string; name: string; reason: string }[];
  byCurrency: CatalogRow[];
  byType: CatalogRow[];
  concentration: {
    top: CatalogRow | null;
    top3Share: number;
    hhi: number;
    level: "low" | "moderate" | "high";
  };
  dayChange: { amount: number; pct: number; movers: Movement[] };
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const positive = (value: number | null) =>
  Number.isFinite(value) && (value as number) > 0 ? (value as number) : 0;

function group(
  holdings: AnalyticsHolding[],
  key: (holding: AnalyticsHolding) => string,
  label: (holding: AnalyticsHolding, code: string) => string,
  total: number,
): CatalogRow[] {
  const map = new Map<string, CatalogRow>();
  for (const holding of holdings) {
    const code = key(holding);
    const found = map.get(code) ?? {
      key: code,
      label: label(holding, code),
      value: 0,
      share: 0,
      count: 0,
    };
    found.value += positive(holding.valueIls);
    found.count++;
    map.set(code, found);
  }
  return [...map.values()]
    .map((row) => ({
      ...row,
      value: round2(row.value),
      share: total > 0 ? round2((row.value / total) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key));
}

/** Currency and type exposure, concentration and the day's contribution per holding. */
export function portfolioAnalytics(holdings: AnalyticsHolding[]): PortfolioAnalytics {
  const pricedList = holdings.filter((holding) => holding.valueIls != null && holding.valueIls > 0);
  const total = round2(pricedList.reduce((sum, holding) => sum + (holding.valueIls ?? 0), 0));
  const unpriced = holdings
    .filter((holding) => holding.valueIls == null || holding.valueIls <= 0)
    .map((holding) => ({
      id: holding.id,
      name: holding.name,
      reason: holding.valueIls == null ? "no price or rate" : "no value",
    }));
  const byCurrency = group(
    pricedList,
    (holding) => holding.currency.toUpperCase(),
    (_holding, code) => code,
    total,
  );
  const byType = group(
    pricedList,
    (holding) => holding.type,
    (holding) => holding.type,
    total,
  );
  const top = byCurrency[0] ?? null;
  const top3Share = round2(byCurrency.slice(0, 3).reduce((sum, row) => sum + row.share, 0));
  const hhi = round2(byCurrency.reduce((sum, row) => sum + (row.share / 100) ** 2, 0) * 10_000);
  const movers = pricedList
    .filter(
      (holding) =>
        holding.changeDay != null && Number.isFinite(holding.changeDay) && holding.changeDay > -1,
    )
    .map((holding) => {
      const value = holding.valueIls ?? 0;
      return {
        id: holding.id,
        name: holding.name,
        changePct: round2((holding.changeDay as number) * 100),
        contributionIls: round2(
          (value * (holding.changeDay as number)) / (1 + (holding.changeDay as number)),
        ),
        valueIls: round2(value),
      };
    })
    .sort((a, b) => Math.abs(b.contributionIls) - Math.abs(a.contributionIls));
  const dayAmount = round2(movers.reduce((sum, mover) => sum + mover.contributionIls, 0));
  const previousTotal = total - dayAmount;
  return {
    total,
    priced: pricedList.length,
    unpriced,
    byCurrency,
    byType,
    concentration: {
      top,
      top3Share,
      hhi,
      level:
        (top?.share ?? 0) >= 60 || hhi >= 4_000
          ? "high"
          : (top?.share ?? 0) >= 35
            ? "moderate"
            : "low",
    },
    dayChange: {
      amount: dayAmount,
      pct: previousTotal > 0 ? round2((dayAmount / previousTotal) * 100) : 0,
      movers: movers.slice(0, 5),
    },
  };
}

/** Whether one currency is the base; exposure to the base is not a risk by itself. */
export function nonBaseExposure(rows: CatalogRow[], base: string): CatalogRow[] {
  return rows.filter((row) => row.key !== base.toUpperCase());
}
