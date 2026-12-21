"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { QueryState } from "@/components/ui/data-state";
import { getChildReport, getPlan } from "@/lib/api";
import { useHousehold } from "@/hooks/use-household";
import { childCostByHome } from "@/lib/kids";
import { shekels } from "@/lib/money";
import { IL } from "@/lib/il-defaults";

/** One child's month and year, top categories and this month's transactions (owner = that child). */
export function KidSummary({ member, month }: { member: string; month: string }) {
  const t = useTranslations("kids");
  const tk = useTranslations("kidsInvest");
  const locale = useLocale();
  const { household } = useHousehold();
  const money = (n: number) => shekels(Math.round(n), locale);
  const q = useQuery({
    queryKey: ["kid", member, month],
    queryFn: () => getChildReport(member, month),
  });
  const plan = useQuery({ queryKey: ["plan"], queryFn: getPlan });
  if (q.isError)
    return (
      <QueryState page error onRetry={() => void q.refetch()}>
        {null}
      </QueryState>
    );
  if (q.isPending)
    return (
      <QueryState page loading>
        {null}
      </QueryState>
    );
  const { child, summary, transactions } = q.data;
  const age = child.birthYear ? new Date().getFullYear() - child.birthYear : null;
  const kidPlan = plan.data?.plan.kids.find((kid) => kid.memberId === member);
  const otherHome = childCostByHome(
    (kidPlan?.otherHomeCosts ?? []).map((cost) => ({
      ...cost,
      amount: -cost.amount,
      home: "other" as const,
    })),
    month,
  );
  const recipient = household.members.find((m) => m.id === child.allowanceRecipientId)?.name;
  return (
    <section aria-label={child.name} className="card-surface">
      <h3 className="card-title">
        {child.name}
        {age != null && (
          <span className="ms-2 text-sm font-normal text-muted-foreground">
            {t("age", { age })}
          </span>
        )}
      </h3>
      <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
        <div>
          <dt className="text-xs text-muted-foreground">{t("thisHousehold")}</dt>
          <dd className="text-lg font-semibold tabular-nums">{money(summary.month)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t("otherHome")}</dt>
          <dd className="text-lg font-semibold tabular-nums">{money(otherHome.other.month)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t("total")}</dt>
          <dd className="text-lg font-semibold tabular-nums">
            {money(summary.month + otherHome.other.month)}
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">
        {t("thisYear")}: {money(summary.year)} · {t("otherHome")}: {money(otherHome.other.year)} ·{" "}
        {t("total")}: {money(summary.year + otherHome.other.year)}
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        {recipient ? t("allowanceRecipient", { name: recipient }) : t("allowanceRecipientUnknown")}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {t("childSavings", {
          amount: money(IL.childSavings.stateMonthly),
          year: IL.childSavings.year,
        })}
        {kidPlan && <> · {tk(`track_${kidPlan.track}`)}</>}{" "}
        <a
          href={IL.childSavings.source}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("source")}
        </a>
      </p>
      {summary.top.length > 0 && (
        <p className="mt-2 text-sm">
          {t("top")}:{" "}
          {summary.top
            .map((c) => `${c.category ?? t("uncategorized")} ${money(c.total)}`)
            .join(" · ")}
        </p>
      )}
      {transactions.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="mt-3 grid gap-1 text-sm">
          {transactions.map((x) => (
            <li key={x.id} className="flex justify-between gap-3">
              <span className="truncate" title={x.description}>
                <span className="tabular-nums text-xs text-muted-foreground" dir="ltr">
                  {x.date.slice(0, 10)}
                </span>{" "}
                {x.description}
              </span>
              <span className="tabular-nums">{money(-x.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted-foreground">{t("hint")}</p>
    </section>
  );
}
