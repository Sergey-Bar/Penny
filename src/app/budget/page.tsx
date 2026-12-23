import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AppShell } from "@/components/layout/app-shell";
import { Dashboard } from "@/components/dashboard/dashboard";
import { BudgetHistoryCard } from "@/components/dashboard/budget-history-card";
import { BudgetInsightsCard } from "@/components/budget/budget-insights-card";
import { ContextTips } from "@/components/tips/tips";

import { requireOnboardingComplete } from "@/server/lib/active-workspace";
export const dynamic = "force-dynamic";

export default async function BudgetPage() {
  await requireOnboardingComplete();
  const t = await getTranslations("budgetGoals");
  return (
    <AppShell>
      <Dashboard>
        <div className="mx-auto w-full max-w-5xl px-4 pb-8 md:px-6 lg:px-8">
          <div className="mb-3 flex justify-end">
            <Link
              href="/budget/goals"
              className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            >
              {t("title")}
            </Link>
          </div>
          <BudgetHistoryCard />
          <div className="mt-4">
            <BudgetInsightsCard />
          </div>
          <div className="mt-4">
            <ContextTips categories={["debt", "emergency", "budget"]} limit={1} />
          </div>
        </div>
      </Dashboard>
    </AppShell>
  );
}
