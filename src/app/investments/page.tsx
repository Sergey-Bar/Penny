import { getTranslations } from "next-intl/server";
import { FoldList } from "@/components/ui/fold";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { FutureHero } from "@/components/ui/page-hero";
import { InvestmentsView } from "@/components/investments/investments-view";
import { VolatileHoldings } from "@/components/fi/volatile-holdings";
import { InvestmentCards } from "@/components/investments/investment-cards";
import { PortfolioAnalyticsCard } from "@/components/investments/portfolio-analytics-card";
import { PerformanceCard } from "@/components/investments/performance-card";
import { WatchOnlyCard } from "@/components/investments/watch-only-card";
import { ComparablesCard } from "@/components/investments/comparables-card";
import { EquityAlternativesCard } from "@/components/investments/equity-alternatives-card";
import { CorporateActionsCard } from "@/components/investments/corporate-actions-card";
import { ProviderFilterBar } from "@/components/investments/provider-filter-bar";

import { requireOnboardingComplete } from "@/server/lib/active-workspace";
export const dynamic = "force-dynamic";

export default async function Page() {
  await requireOnboardingComplete();
  const t = await getTranslations("investments");
  return (
    <AppShell>
      <PageHeader title={t("title")} largeTitle={false} />
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <div className="mb-4 md:mb-6">
          <FutureHero />
        </div>
        <ProviderFilterBar />
        <div className="mb-4 md:mb-6">
          <InvestmentCards />
        </div>
        <div className="mb-4 md:mb-6">
          <PortfolioAnalyticsCard />
        </div>
        <div className="mb-4 md:mb-6">
          <PerformanceCard />
        </div>
        <div className="mb-4 md:mb-6 grid gap-4">
          <WatchOnlyCard />
          <ComparablesCard />
        </div>
        <div className="mb-4 md:mb-6">
          <VolatileHoldings />
        </div>
        <InvestmentsView />
        <div className="mt-4 md:mt-6">
          <FoldList>
            <EquityAlternativesCard />
            <CorporateActionsCard />
          </FoldList>
        </div>
      </div>
    </AppShell>
  );
}
