import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  BarChart3,
  Calculator,
  ChevronRight,
  Coins,
  Landmark,
  PieChart,
  TrendingUp,
} from "lucide-react";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { PivotView } from "@/components/analytics/pivot-view";

import { requireOnboardingComplete } from "@/server/lib/active-workspace";
export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireOnboardingComplete();
  const { tab } = await searchParams;
  const t = await getTranslations("reports");
  if (tab === "pivot") {
    const pivot = await getTranslations("pivot");
    return (
      <AppShell>
        <PageHeader title={pivot("title")} largeTitle={false} />
        <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
          <PivotView />
        </div>
      </AppShell>
    );
  }
  const links = [
    { href: "/reports/trends", title: t("trends"), description: t("trendsDesc"), Icon: TrendingUp },
    {
      href: "/reports/cash-flow",
      title: t("cashFlow"),
      description: t("cashFlowDesc"),
      Icon: BarChart3,
    },
    { href: "/net-worth", title: t("netWorth"), description: t("netWorthDesc"), Icon: Landmark },
    {
      href: "/reports/net-worth-drivers",
      title: t("netWorthDrivers"),
      description: t("netWorthDriversDesc"),
      Icon: TrendingUp,
    },
    {
      href: "/reports/contributions",
      title: t("contributions"),
      description: t("contributionsDesc"),
      Icon: Coins,
    },
    {
      href: "/reports/investment-projection",
      title: t("investmentProjection"),
      description: t("investmentProjectionDesc"),
      Icon: Calculator,
    },
    {
      href: "/reports?tab=pivot",
      title: t("pivot"),
      description: t("description"),
      Icon: PieChart,
    },
    { href: "/fi", title: t("fi"), description: t("description"), Icon: Coins },
  ];
  return (
    <AppShell>
      <PageHeader title={t("title")} largeTitle={false} />
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <p className="mb-4 text-sm text-muted-foreground">{t("description")}</p>
        <ul className="rounded-3xl bg-card p-2">
          {links.map(({ href, title, description, Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex min-h-18 items-center gap-3.5 rounded-2xl px-3 py-3 hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-selection text-accent-c">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block text-footnote text-muted-foreground">{description}</span>
                </span>
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </AppShell>
  );
}
