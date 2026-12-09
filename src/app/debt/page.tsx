import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { DebtCockpit } from "@/components/debt/debt-cockpit";
import { CardMonthCard } from "@/components/debt/card-month-card";

export const dynamic = "force-dynamic";

export default async function Page() {
  const t = await getTranslations("debt");
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("subtitle")} largeTitle={false} />
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <DebtCockpit />
        <div className="mt-4">
          <CardMonthCard />
        </div>
      </div>
    </AppShell>
  );
}
