import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { israelToday } from "@penny/core/dates";
import { getRecap, type RecapResult } from "@penny/db";
import { Money } from "@/components/ui/money";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

interface RecapPageProps {
  searchParams: Promise<{ month?: string | string[]; year?: string | string[] }>;
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const YEAR = /^\d{4}$/;

export default async function V3RecapPage({ searchParams }: RecapPageProps) {
  const t = await getTranslations("v3Recap");
  const params = await searchParams;
  const month =
    typeof params.month === "string" && MONTH.test(params.month) ? params.month : undefined;
  const year = typeof params.year === "string" && YEAR.test(params.year) ? params.year : undefined;
  const db = v3Database();
  if (!db) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("setup")}</p>
      </div>
    );
  }
  let result: RecapResult;
  try {
    result = await getRecap(db, await pageWorkspaceId(), {
      today: israelToday(),
      month,
      year,
    });
  } catch {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("failed")}</p>
      </div>
    );
  }

  if (result.mode === "year") {
    const recap = result.recap;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("yearTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t("yearOf", { year: recap.year })}</p>
        </div>
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card label={t("spent")} value={recap.spent} />
          <Card label={t("income")} value={recap.income} />
          <Card label={t("kept")} value={recap.kept} tone />
          <div className="rounded-2xl border border-border bg-card p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t("savingsRate")}
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              {recap.savingsRate === null ? t("none") : `${Math.round(recap.savingsRate * 100)}%`}
            </p>
          </div>
        </section>
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">{t("yearTop")}</h2>
          {recap.top.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">{t("none")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {recap.top.map((row) => (
                <li key={row.name} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>{row.name}</span>
                  <Money value={row.spent} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">{t("rhythm")}</h2>
          <ul className="mt-3 divide-y divide-border text-sm">
            <Row label={t("bestMonth")}>
              {recap.bestMonth ? (
                <span className="inline-flex items-center gap-3">
                  <span className="tabular-nums">{recap.bestMonth.month}</span>
                  <Money value={recap.bestMonth.kept} tone />
                </span>
              ) : (
                t("none")
              )}
            </Row>
            <Row label={t("noSpend")}>{t("days", { count: recap.noSpendDays })}</Row>
          </ul>
        </section>
        <Link href="/v3/recap" className="text-sm text-primary hover:underline">
          {t("openMonth")}
        </Link>
      </div>
    );
  }

  const recap = result.recap;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("monthOf", { month: recap.month })}</p>
      </div>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card label={t("spent")} value={recap.spent} />
        <Card label={t("prevSpent")} value={recap.prevSpent} />
        <Card label={t("income")} value={recap.income} />
        <Card label={t("kept")} value={recap.kept} tone />
      </section>
      <section className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">{t("top")}</h2>
          {recap.top ? (
            <p className="mt-2 flex items-center justify-between text-sm">
              <span>{recap.top.name}</span>
              <Money value={recap.top.spent} />
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{t("none")}</p>
          )}
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">{t("biggest")}</h2>
          {recap.biggest ? (
            <p className="mt-2 flex items-center justify-between gap-3 text-sm">
              <span>
                {recap.biggest.description}{" "}
                <span className="tabular-nums text-muted-foreground">{recap.biggest.date}</span>
              </span>
              <Money value={recap.biggest.amount} />
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{t("none")}</p>
          )}
        </div>
      </section>
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-semibold">{t("rhythm")}</h2>
        <ul className="mt-3 divide-y divide-border text-sm">
          <Row label={t("noSpend")}>{t("days", { count: recap.noSpendDays })}</Row>
          <Row label={t("streak")}>{t("days", { count: recap.longestStreak })}</Row>
          {recap.underBudgetMonths !== null && (
            <Row label={t("underBudget")}>{t("months", { count: recap.underBudgetMonths })}</Row>
          )}
          {recap.improved && (
            <Row label={t("improved")}>
              <span className="inline-flex items-center gap-3">
                <span>{recap.improved.name}</span>
                <Money value={recap.improved.drop} />
              </span>
            </Row>
          )}
          {recap.trim && (
            <Row label={t("trim")}>
              <span className="inline-flex items-center gap-3">
                <span>{recap.trim.name}</span>
                <Money value={recap.trim.yearly} />
              </span>
            </Row>
          )}
        </ul>
      </section>
      <Link
        href={`/v3/recap?year=${recap.month.slice(0, 4)}`}
        className="text-sm text-primary hover:underline"
      >
        {t("openYear")}
      </Link>
    </div>
  );
}

function Card({ label, value, tone = false }: { label: string; value: number; tone?: boolean }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">
        <Money value={value} tone={tone} />
      </p>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="text-muted-foreground">{label}</span>
      <span>{children}</span>
    </li>
  );
}
