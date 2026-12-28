import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { PensionCompareClient } from "@/components/finance360/pension-compare-client";

export const dynamic = "force-dynamic";

export default async function PensionComparePage() {
  const t = await getTranslations("finance360");
  return (
    <AppShell>
      <PageHeader title={t("pensionCompare")} meta={t("subtitle")} />
      <div className="mx-auto w-full max-w-5xl space-y-4 px-4 pb-10 pt-3 md:px-6 lg:px-8">
        <nav className="flex flex-wrap gap-3 text-sm">
          <Link className="underline" href="/pension">
            Pension
          </Link>
          <Link className="underline" href="/connections">
            {t("connections")}
          </Link>
        </nav>
        <PensionCompareClient />
      </div>
    </AppShell>
  );
}
