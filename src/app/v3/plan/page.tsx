import { getTranslations } from "next-intl/server";
import { israelToday, monthKey } from "@penny/core/dates";
import { getPlanSummary } from "@penny/db";
import { Money } from "@/components/ui/money";
import { BudgetForm } from "@/components/v3/budget-form";
import { GoalForm } from "@/components/v3/goal-form";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3PlanPage() {
  const t = await getTranslations("v3");
  const h = await getTranslations("v3hubs");
  const db = v3Database();
  if (!db)
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("plan")}</h1>
        <p className="text-sm text-muted-foreground">{t("setupTitle")}</p>
      </div>
    );
  const period = monthKey(israelToday());
  const plan = await getPlanSummary(db, await pageWorkspaceId(), period);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("plan")}</h1>
        <p className="text-sm text-muted-foreground">
          {h("planPeriod")}: {plan.period}
        </p>
      </div>
      <GoalForm />
      <BudgetForm />
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{h("budgeted")}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            <Money value={Number(plan.budgetsTotal)} />
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{h("target")}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            <Money value={Number(plan.goals.target)} />
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{h("saved")}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            <Money value={Number(plan.goals.saved)} />
          </p>
        </div>
      </section>
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-semibold">{h("budgetLines")}</h2>
        {plan.lines.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{h("noPlan")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {plan.lines.map((line) => (
              <li
                key={`${line.categoryId}-${line.name}`}
                className="flex items-center justify-between gap-3 py-2 text-sm"
              >
                <span className="inline-flex items-center gap-2">
                  <span
                    aria-hidden
                    className="size-2.5 rounded-full border border-border"
                    style={{ backgroundColor: line.color ?? "transparent" }}
                  />
                  {line.name}
                </span>
                <Money value={Number(line.amount)} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
