import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { OverviewTabs } from "@/components/overview/overview-tabs";

export const dynamic = "force-dynamic";

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const t = await getTranslations("overview");
  const recap = tab === "recap" ? await getTranslations("recap") : null;
  return (
    <AppShell>
      <PageHeader
        title={recap ? recap("title") : t("title")}
        meta={recap ? recap("subtitle") : undefined}
        largeTitle={false}
      />
      <div className="mx-auto w-full max-w-[1920px] px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <Suspense>
          <OverviewTabs />
        </Suspense>
      </div>
    </AppShell>
  );
}
