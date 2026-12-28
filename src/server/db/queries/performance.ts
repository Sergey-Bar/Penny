import "server-only";

import {
  benchmarkSeries,
  costAttribution,
  drawdownStats,
  mwr as moneyWeighted,
  twrSeries,
} from "@penny/core/performance";
import type { Quote } from "@/lib/types";
import { getDb } from "../index";
import { netWorthHistory } from "./assets";
import { getPersonalInflation } from "./fi";

export interface PerformancePayload {
  points: { date: string; value: number }[];
  series: ReturnType<typeof twrSeries>;
  twr: number;
  mwr: number | null;
  drawdown: ReturnType<typeof drawdownStats>;
  benchmark: { date: string; portfolio: number; benchmark: number }[];
  benchmarkMeta: {
    symbol: string;
    name: string | null;
    currency: string | null;
    available: boolean;
    reason: string | null;
  };
  cost: ReturnType<typeof costAttribution>;
}

/**
 * Portfolio performance from the stored daily net-worth series. The benchmark comes only from
 * stored quote history (quotes_cache); without it the series is empty and a reason is reported.
 */
export async function getPerformancePayload(
  workspaceId: number,
  options: { from?: string; to?: string; benchmarkSymbol?: string } = {},
): Promise<PerformancePayload> {
  const symbol = (options.benchmarkSymbol || "^GSPC").trim().toUpperCase().slice(0, 20);
  const allPoints = netWorthHistory(workspaceId)
    .filter((row) => Number.isFinite(row.netWorth))
    .map((row) => ({ date: row.date.slice(0, 10), value: row.netWorth }));
  const points = allPoints.filter(
    (point) =>
      (!options.from || point.date >= options.from) && (!options.to || point.date <= options.to),
  );
  const cached = getDb()
    .prepare("SELECT payload FROM quotes_cache WHERE symbol = ?")
    .get(symbol) as { payload: string } | undefined;
  let benchmark: PerformancePayload["benchmark"] = [];
  let benchmarkMeta: PerformancePayload["benchmarkMeta"] = {
    symbol,
    name: null,
    currency: null,
    available: false,
    reason: "No stored price history for this benchmark.",
  };
  if (cached) {
    try {
      const quote = JSON.parse(cached.payload) as Quote;
      const series = Array.isArray(quote.seriesDates)
        ? quote.seriesDates
            .map((date, index) => ({ date, value: quote.series[index] }))
            .filter((point) => Number.isFinite(point.value))
        : [];
      if (series.length > 0) {
        benchmark = benchmarkSeries(points, series);
        benchmarkMeta = {
          symbol,
          name: quote.name ?? symbol,
          currency: quote.currency ?? null,
          available: benchmark.length > 0,
          reason:
            benchmark.length > 0
              ? null
              : "Stored price history does not overlap the selected period.",
        };
      }
    } catch {
      benchmarkMeta.reason = "Stored benchmark history is unreadable.";
    }
  }
  const series = twrSeries(points);
  const drawdown = drawdownStats(points);
  const first = points[0];
  const last = points[points.length - 1];
  const mwr =
    first && last && first.value > 0 && last.value > 0 && points.length >= 2
      ? moneyWeighted([
          { date: first.date, amount: -first.value },
          { date: last.date, amount: last.value },
        ])
      : null;

  const db = getDb();
  const feeRow = db
    .prepare(
      `SELECT COALESCE(SUM(value * fee_balance), 0) AS weighted,
              COALESCE(SUM(CASE WHEN value > 0 THEN value ELSE 0 END), 0) AS total
         FROM (
           SELECT COALESCE(manual_value, 0) AS value, COALESCE(fee_balance, 0) AS fee_balance
             FROM assets WHERE workspace_id = ? AND COALESCE(is_liability, 0) = 0
         )`,
    )
    .get(workspaceId) as { weighted: number; total: number };
  const feePct = feeRow.total > 0 ? feeRow.weighted / feeRow.total : 0;
  const inflation = await getPersonalInflation(workspaceId);
  const cost = costAttribution({
    grossReturn: 0.05,
    feePct,
    inflationPct: (inflation.rate ?? 0) * 100,
  });

  return {
    points,
    series,
    twr: series.length ? series[series.length - 1].returnPct / 100 : 0,
    mwr,
    drawdown,
    benchmark,
    benchmarkMeta,
    cost,
  };
}
