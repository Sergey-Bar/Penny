import { getDb } from "@/server/db";
import {
  buildSuggestions,
  taxYearFacts,
  type Suggestion,
  type SuggestionTxn,
} from "@/lib/suggestions";
import { loadInsights } from "@/server/insights/data";
import { listPolicies, listGoals } from "@/server/db/queries/plan";
import { activeBudgetPeriod } from "@/server/lib/active-period";
import { listAssets } from "@/server/db/queries/assets";
import { israelDay, israelToday } from "@/server/lib/date-utils";
import { listRules } from "@/server/db/queries/rules";
import { applyRules } from "@/server/rules/engine";
import { fxMarkup, type FxCharge } from "@/lib/fx-markup";
import { dailyRates } from "@/server/insights/fx-rates";
import { getAssetsPayload } from "@/server/markets/portfolio";
import { liquidCash } from "@/lib/allocation";
import { getAppSettings } from "@/server/db/queries/settings";
import { detectStageChanges } from "@/lib/stage-detect";
import { dictionaryCategory } from "@/lib/merchant-dictionary";
import { selectInsights, suggestionToInsight } from "@/lib/insight-evidence";
import { coverageScore } from "@/lib/coverage";
import { listInsightState } from "@/server/db/queries/insight-state";
import { isInsightSuppressed } from "@/lib/insight-lifecycle";
import { loadPensionHoldings } from "@/server/pension/holdings";
import { pensionDepositGap } from "@/lib/pension-overview";
import { matchBenefits, type BenefitMatch, type BenefitOffer } from "@/lib/benefits";
import { getBenefitCatalog } from "@/server/benefits/catalog";

export interface SuggestionFeed {
  suggestions: import("@/lib/suggestions").Suggestion[];
  insights: import("@/lib/insight-evidence").InsightDraft[];
  benefitMatches: BenefitMatch[];
  /** False when the household turned personalized benefit matching off in Settings. */
  benefitPersonalization: boolean;
  coverage: import("@/lib/coverage").CoverageScore;
  dismissed: string[];
  stageHints: unknown[];
  donations: { year: number; total: number }[];
}

export interface SuggestionFeedOptions {
  /** Tests can pass a fixture catalog; production uses the shared benefits.json. */
  catalog?: BenefitOffer[];
  /** Overrides the workspace setting, for tests and previews. */
  personalized?: boolean;
  /** Account numbers another member keeps private; their rows must not shape suggestions. */
  excludeAccounts?: string[];
}

function excludeClause(column: string, accounts: string[]) {
  return accounts.length
    ? { sql: ` AND ${column} NOT IN (${accounts.map(() => "?").join(",")})`, params: accounts }
    : { sql: "", params: [] as string[] };
}

/** The one feed shared by /api/suggestions, Today, the coach digest and Telegram. */
export async function buildSuggestionFeed(
  ws: number,
  today = israelToday(),
  options: SuggestionFeedOptions = {},
): Promise<SuggestionFeed> {
  const db = getDb();
  const excluded = excludeClause("t.account_number", options.excludeAccounts ?? []);
  const since = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const txns = db
    .prepare(
      `SELECT t.date, t.description, t.charged_amount as amount, t.kind, c.name as categoryName
       FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.workspace_id = ? AND t.date >= ? AND t.status = 'completed' AND t.is_excluded = 0${excluded.sql}`,
    )
    .all(ws, since, ...excluded.params) as SuggestionTxn[];
  const dismissed = new Set(
    (
      db.prepare("SELECT key FROM dismissed_suggestions WHERE workspace_id = ?").all(ws) as {
        key: string;
      }[]
    ).map((r) => r.key),
  );
  const appSettings = getAppSettings(ws);
  const insightState = listInsightState(ws);
  const policies = listPolicies(ws);
  const known = [...policies.map((p) => p.name), ...listAssets(ws).map((a) => a.name)].map((n) =>
    n.toLowerCase(),
  );
  const priceChanges = loadInsights(ws, today, 10, options.excludeAccounts)
    .series.filter((s) => s.status === "suggested" && s.priceChange)
    .map((s) => ({ merchant: s.merchant, from: s.priceChange!.from, to: s.priceChange!.to }));
  // Corrections are unique per merchant and wrong category, so 2+ rows means the same fix made from different starting points.
  const merchantRules = listRules(ws).filter((r) => r.field === "merchant");
  const ruleCandidates = (
    db
      .prepare(
        `SELECT cc.merchant_key as merchant, MAX(cc.description) as description, cc.user_category_id as categoryId,
                c.name as categoryName, SUM(cc.times) as count
         FROM category_corrections cc JOIN categories c ON c.id = cc.user_category_id
         WHERE cc.workspace_id = ? GROUP BY cc.merchant_key, cc.user_category_id HAVING SUM(cc.times) >= 2`,
      )
      .all(ws) as {
      merchant: string;
      description: string;
      categoryId: number;
      categoryName: string;
      count: number;
    }[]
  )
    .filter(
      (r) =>
        !applyRules(
          { description: r.description, chargedAmount: 0, accountNumber: "" },
          merchantRules,
        ),
    )
    .map(({ merchant, categoryId, categoryName, count }) => ({
      merchant,
      categoryId,
      categoryName,
      count,
    }));

  // Installment rows are excluded: their shekel charge is a slice of the foreign amount.
  const fxExcluded = excludeClause("account_number", options.excludeAccounts ?? []);
  const fxCharges = db
    .prepare(
      `SELECT date, original_currency as currency, original_amount as original, charged_amount as charged
       FROM transactions
       WHERE workspace_id = ? AND date >= ? AND status = 'completed' AND is_excluded = 0 AND kind = 'expense'
         AND original_currency IS NOT NULL AND original_currency != 'ILS' AND COALESCE(charged_currency, 'ILS') = 'ILS'
         AND COALESCE(installment_total, 1) <= 1${fxExcluded.sql}`,
    )
    .all(ws, since, ...fxExcluded.params)
    .map((r) => ({ ...(r as FxCharge), date: israelDay((r as FxCharge).date) }));
  const fx = fxCharges.length
    ? fxMarkup(fxCharges, await dailyRates([...new Set(fxCharges.map((c) => c.currency))], today))
    : null;

  // Seven years of salary credits for the tax-refund hint (claims go back six).
  const taxSince = `${Number(today.slice(0, 4)) - 7}-01-01`;
  const salaryRows = db
    .prepare(
      `SELECT t.date, t.description FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.workspace_id = ? AND t.date >= ? AND t.kind = 'income' AND t.charged_amount > 0 AND t.is_excluded = 0
         AND (c.name = 'Salary' OR t.description LIKE '%משכורת%' OR t.description LIKE '%שכר%')${excluded.sql}`,
    )
    .all(ws, taxSince, ...excluded.params) as { date: string; description: string }[];
  const months = (
    db
      .prepare(
        "SELECT DISTINCT substr(date, 1, 7) as m FROM transactions WHERE workspace_id = ? AND date >= ?",
      )
      .all(ws, taxSince) as { m: string }[]
  ).map((r) => r.m);
  const taxYears = taxYearFacts(salaryRows, months, today);

  // Donations per tax year, for the §46 credit: the Donations category, or a donation by name when uncategorized.
  const donationRows = db
    .prepare(
      `SELECT substr(t.date, 1, 4) as year, t.description, -t.charged_amount as amount, c.name as category
       FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.workspace_id = ? AND t.date >= ? AND t.kind = 'expense' AND t.status = 'completed' AND t.is_excluded = 0${excluded.sql}`,
    )
    .all(ws, taxSince, ...excluded.params) as {
    year: string;
    description: string;
    amount: number;
    category: string | null;
  }[];
  const donationTotals = new Map<number, number>();
  for (const r of donationRows) {
    if (
      r.category === "Donations" ||
      (!r.category && dictionaryCategory(r.description, "expense") === "Donations")
    ) {
      donationTotals.set(Number(r.year), (donationTotals.get(Number(r.year)) ?? 0) + r.amount);
    }
  }
  const donations = [...donationTotals]
    .map(([year, total]) => ({ year, total: Math.round(total) }))
    .sort((a, b) => a.year - b.year);

  const { assets } = await getAssetsPayload(ws);
  const pensionTypes = new Set(["pension", "provident", "study_fund"]);
  const liquidTypes = new Set(["cash", "deposit"]);
  const coverage = coverageScore({
    transactions: txns.length,
    accounts: assets.filter(
      (a) => !a.isLiability && (a.source === "bank" || liquidTypes.has(a.type)),
    ).length,
    pension: assets.filter((a) => !a.isLiability && pensionTypes.has(a.type)).length,
    investments: assets.filter(
      (a) =>
        !a.isLiability &&
        !a.source &&
        !liquidTypes.has(a.type) &&
        !pensionTypes.has(a.type) &&
        !["real_estate", "vehicle"].includes(a.type),
    ).length,
    insurance: policies.length,
    goals: listGoals(ws).length,
  });
  const banks = assets.filter((a) => a.source === "bank");
  const liquid = assets.length ? liquidCash(assets) : undefined;
  const checking = banks.length
    ? banks.reduce((s, a) => s + (a.isLiability ? -1 : 1) * (a.valueIls ?? 0), 0)
    : undefined;

  const pensionGaps: Suggestion[] = loadPensionHoldings(ws).flatMap((fund) => {
    const gap = pensionDepositGap(fund, today);
    if (!gap) return [];
    return [
      {
        key: `pensionGap:${gap.assetId}:${gap.expectedMonth}`,
        type: "pensionGap",
        name: gap.name,
        member: gap.member,
        expectedMonth: gap.expectedMonth,
        lastDeposit: gap.lastDeposit,
        monthsMissing: gap.monthsMissing,
        thresholdMonths: gap.thresholdMonths,
        regularDeposit: gap.regularDeposit,
      },
    ];
  });
  const suggestions: Suggestion[] = [
    ...pensionGaps,
    ...buildSuggestions(txns, {
      today,
      known,
      monthStartDay: activeBudgetPeriod(ws, today).schedule.anchorDay,
      priceChanges,
      ruleCandidates,
      fxMarkup: fx,
      taxYears,
      liquid,
      checking,
    }),
  ].filter((s) => !dismissed.has(s.key) && !isInsightSuppressed(insightState.get(s.key), today));
  const insights = selectInsights(
    suggestions
      .map((suggestion) => suggestionToInsight(suggestion, today))
      .filter((insight) => !isInsightSuppressed(insightState.get(insight.dedupeKey), today))
      .map((insight) => ({
        ...insight,
        status: insightState.get(insight.dedupeKey)?.status ?? "new",
      })),
  );
  // getAppSettings falls back to an empty household on a missing or corrupt setting.
  const knownEvents = appSettings.household.events.map((e) => e.type);
  const stageHints = detectStageChanges(txns, knownEvents, today).filter(
    (h) => !dismissed.has(h.key),
  );
  // A broken catalogue must not take down the suggestions feed or Today. The Benefits page
  // reports the catalogue error separately; here we simply omit the offer matches.
  let benefitCatalog: BenefitOffer[] | null = null;
  try {
    benefitCatalog = options.catalog ?? getBenefitCatalog();
  } catch {
    benefitCatalog = null;
  }
  const benefitMatches =
    benefitCatalog === null
      ? []
      : matchBenefits({
          suggestions,
          transactions: txns,
          assets,
          policies,
          today,
          catalog: benefitCatalog,
          locale: appSettings.language,
          enabled: options.personalized ?? appSettings.benefitPersonalization,
          checking,
          liquid,
          dismissed,
        });
  return {
    suggestions,
    insights,
    benefitMatches,
    benefitPersonalization: appSettings.benefitPersonalization,
    coverage,
    dismissed: [...dismissed],
    stageHints,
    donations,
  };
}
