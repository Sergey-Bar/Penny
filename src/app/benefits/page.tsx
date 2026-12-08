import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { BenefitsHub } from "@/components/benefits/benefits-hub";
import { getBenefitCatalog } from "@/server/benefits/catalog";
import { israelToday } from "@/server/lib/date-utils";
import type { BenefitOffer } from "@/lib/benefits";

export const dynamic = "force-dynamic";

const FILTERS = ["forYou", "all", "bank", "trading", "everyday", "worth"] as const;
type Filter = (typeof FILTERS)[number];

export default async function BenefitsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const t = await getTranslations("benefits");
  const params = await searchParams;
  const initialFilter: Filter = FILTERS.includes(params.filter as Filter)
    ? (params.filter as Filter)
    : "forYou";
  let offers: BenefitOffer[] = [];
  let catalogError = false;
  try {
    offers = getBenefitCatalog();
  } catch {
    catalogError = true;
  }
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("subtitle")} />
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <BenefitsHub
          offers={offers}
          today={israelToday()}
          initialFilter={initialFilter}
          catalogError={catalogError}
        />
      </div>
    </AppShell>
  );
}
