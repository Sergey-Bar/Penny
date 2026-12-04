import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { CalculatorView } from "@/components/more/calculators";
import {
  BankFeesAudit,
  LostMoneyChecklist,
  RightsChecker,
} from "@/components/calculators/life-tools";
import {
  DebtCalculator,
  GrowthCalculator,
  RenovationCalculator,
} from "@/components/calculators/calculators";
import { MortgageCalculator } from "@/components/calculators/mortgage-calculator";
import { ClearingHouseGuide, TrackHelper } from "@/components/more/retirement-tools";
import { CreditPointsChecker, DepositOptimizer } from "@/components/more/tax-tools";
import { CALC_SLUGS, type CalcSlug } from "@/lib/calculators";
import { isCalculatorToolSlug, type CalculatorToolSlug } from "../calculator-tools";

export default async function CalculatorPage({ params }: PageProps<"/calculators/[slug]">) {
  const { slug } = await params;
  if (isCalculatorToolSlug(slug)) return <ToolCalculator slug={slug} />;
  if (!CALC_SLUGS.includes(slug as CalcSlug)) notFound();

  const t = await getTranslations("calculators");
  return (
    <AppShell>
      <PageHeader
        title={t(`${slug}_title`)}
        actions={
          <Link href="/more" className="text-footnote font-medium text-primary">
            {t("back")}
          </Link>
        }
      />
      <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <CalculatorView slug={slug as CalcSlug} />
      </div>
    </AppShell>
  );
}

/**
 * The calculators that have a richer view than the generated `CalculatorView`: each keeps its
 * original page exactly, but now lives behind `/calculators/[slug]` rather than a route folder.
 */
async function ToolCalculator({ slug }: { slug: CalculatorToolSlug }) {
  const t = await getTranslations("calculators");
  const back = (
    <Link href="/more" className="text-footnote font-medium text-primary">
      {t("back")}
    </Link>
  );

  switch (slug) {
    case "bank-fees": {
      const tl = await getTranslations("lifeTools.bankFees");
      return (
        <AppShell>
          <PageHeader title={tl("title")} meta={tl("hint")} />
          <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
            <BankFeesAudit />
          </div>
        </AppShell>
      );
    }
    case "lost-money": {
      const tl = await getTranslations("lifeTools.lostMoney");
      return (
        <AppShell>
          <PageHeader title={tl("title")} meta={tl("hint")} />
          <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
            <LostMoneyChecklist />
          </div>
        </AppShell>
      );
    }
    case "rights": {
      const tl = await getTranslations("lifeTools.rights");
      return (
        <AppShell>
          <PageHeader title={tl("title")} meta={tl("hint")} />
          <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
            <RightsChecker />
          </div>
        </AppShell>
      );
    }
    case "clearing-house":
      return (
        <AppShell>
          <PageHeader title={t("clearingHouse_title")} actions={back} />
          <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
            <ClearingHouseGuide />
          </div>
        </AppShell>
      );
    case "credit-points":
      return (
        <AppShell>
          <PageHeader title={t("creditPoints_title")} actions={back} />
          <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
            <CreditPointsChecker />
          </div>
        </AppShell>
      );
    case "deposits":
      return (
        <AppShell>
          <PageHeader title={t("deposits_title")} actions={back} />
          <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
            <DepositOptimizer />
          </div>
        </AppShell>
      );
    case "track":
      return (
        <AppShell>
          <PageHeader title={t("track_title")} actions={back} />
          <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
            <TrackHelper />
          </div>
        </AppShell>
      );
    case "debt":
      return (
        <AppShell>
          <PageHeader title={t("item.debt.title")} meta={t("item.debt.hint")} />
          <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
            <DebtCalculator />
          </div>
        </AppShell>
      );
    case "growth":
      return (
        <AppShell>
          <PageHeader title={t("item.growth.title")} meta={t("item.growth.hint")} />
          <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
            <GrowthCalculator />
          </div>
        </AppShell>
      );
    case "renovation":
      return (
        <AppShell>
          <PageHeader title={t("item.renovation.title")} meta={t("item.renovation.hint")} />
          <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
            <RenovationCalculator />
          </div>
        </AppShell>
      );
    case "mortgage":
      return (
        <AppShell>
          <PageHeader title={t("item.mortgage.title")} meta={t("item.mortgage.hint")} />
          <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
            <MortgageCalculator />
          </div>
        </AppShell>
      );
  }
}
