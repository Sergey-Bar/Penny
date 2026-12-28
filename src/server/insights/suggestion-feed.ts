import "server-only";

import {
  countGoalsPg,
  getAppSettings,
  listDismissedSuggestionKeys,
  listDonationRows,
  listFxCharges,
  listInsightStateRows,
  listRuleCorrectionCandidates,
  listRules,
  listSalaryRows,
  listSuggestionPolicies,
  listSuggestionTransactions,
  listTransactionMonths,
} from "@penny/db";
import {
  buildSuggestions,
  taxYearFacts,
  type Suggestion,
  type SuggestionTxn,
} from "@/lib/suggestions";
import { loadInsights } from "@/server/insights/data";
import { israelToday } from "@/server/lib/date-utils";
import { applyRules } from "@/server/rules/engine";
import { fxMarkup, type FxCharge } from "@/lib/fx-markup";
import { dailyRates } from "@/server/insights/fx-rates";
import { liquidCash } from "@/lib/allocation";
import { detectStageChanges } from "@/lib/stage-detect";
import { dictionaryCategory } from "@/lib/merchant-dictionary";
import { selectInsights, suggestionToInsight } from "@/lib/insight-evidence";
import { coverageScore } from "@/lib/coverage";
import { isInsightSuppressed, type InsightState } from "@/lib/insight-lifecycle";
import { pensionDepositGap } from "@/lib/pension-overview";
import { matchBenefits, type BenefitMatch, type BenefitOffer } from "@/lib/benefits";
import { getBenefitCatalog } from "@/server/benefits/catalog";
import { requireV3Database } from "@/server/v3/db";
import { getPlanPg, loadPensionHoldingsPg, suggestionAssetsPg } from "./pg";
import type { InsurancePolicy } from "@/lib/types";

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

/** The one feed shared by /api/suggestions, Today, the coach digest and Telegram. */
export async function buildSuggestionFeed(
  ws: number,
  today = israelToday(),
  options: SuggestionFeedOptions = {},
): Promise<SuggestionFeed> {
  const db = requireV3Database();
  const workspaceId = String(ws);
  const excludeAccounts = options.excludeAccounts ?? [];
  const since = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const [txns, dismissedKeys, appSettings, stateRows, policiesRaw, assets, goalCount] =
    await Promise.all([
      listSuggestionTransactions(db, workspaceId, since, excludeAccounts),
      listDismissedSuggestionKeys(db, workspaceId),
      getAppSettings(db, workspaceId),
      listInsightStateRows(db, workspaceId),
      listSuggestionPolicies(db, workspaceId),
      suggestionAssetsPg(db, ws),
      countGoalsPg(db, workspaceId),
    ]);
  const dismissed = new Set(dismissedKeys);
  const insightState = new Map<string, InsightState>(
    stateRows.map((row) => [
      row.key,
      { status: row.status as InsightState["status"], snoozedUntil: row.snoozedUntil },
    ]),
  );
  const policies = policiesRaw as unknown as InsurancePolicy[];
  const known = [...policies.map((p) => p.name), ...assets.map((a) => a.name)].map((n) =>
    n.toLowerCase(),
  );
  const priceChanges = (await loadInsights(ws, today, 10, excludeAccounts)).series
    .filter((s) => s.status === "suggested" && s.priceChange)
    .map((s) => ({ merchant: s.merchant, from: s.priceChange!.from, to: s.priceChange!.to }));
  // Corrections are unique per merchant and wrong category, so 2+ rows means the same fix made from different starting points.
  const merchantRules = (await listRules(db, workspaceId)).filter((r) => r.field === "merchant");
  const ruleCandidates = (await listRuleCorrectionCandidates(db, workspaceId))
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
  const fxCharges: FxCharge[] = await listFxCharges(db, workspaceId, since, excludeAccounts);
  const fx = fxCharges.length
    ? fxMarkup(fxCharges, await dailyRates([...new Set(fxCharges.map((c) => c.currency))], today))
    : null;

  // Seven years of salary credits for the tax-refund hint (claims go back six).
  const taxSince = `${Number(today.slice(0, 4)) - 7}-01-01`;
  const [salaryRows, months, donationRows] = await Promise.all([
    listSalaryRows(db, workspaceId, taxSince, excludeAccounts),
    listTransactionMonths(db, workspaceId, taxSince),
    listDonationRows(db, workspaceId, taxSince, excludeAccounts),
  ]);
  const taxYears = taxYearFacts(salaryRows, months, today);

  // Donations per tax year, for the §46 credit: the Donations category, or a donation by name when uncategorized.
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
    goals: goalCount,
  });
  const banks = assets.filter((a) => a.source === "bank");
  const liquid = assets.length ? liquidCash(assets) : undefined;
  const checking = banks.length
    ? banks.reduce((s, a) => s + (a.isLiability ? -1 : 1) * (a.valueIls ?? 0), 0)
    : undefined;

  const pensionGaps: Suggestion[] = (await loadPensionHoldingsPg(db, ws)).flatMap((fund) => {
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
  const monthStartDay = (await getPlanPg(db, ws)).monthStartDay;
  const suggestions: Suggestion[] = [
    ...pensionGaps,
    ...buildSuggestions(txns as SuggestionTxn[], {
      today,
      known,
      monthStartDay,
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
