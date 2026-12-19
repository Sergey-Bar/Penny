import { getTranslations } from "next-intl/server";
import { getObligationsSummary } from "@penny/db";
import { Money } from "@/components/ui/money";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3ObligationsPage() {
  const t = await getTranslations("v3");
  const h = await getTranslations("v3hubs");
  const db = v3Database();
  if (!db)
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("obligations")}</h1>
        <p className="text-sm text-muted-foreground">{t("setupTitle")}</p>
      </div>
    );
  const o = await getObligationsSummary(db, await pageWorkspaceId());
  const cards = [
    [h("lent"), o.lent],
    [h("borrowed"), o.borrowed],
    [h("insurance"), o.insuranceMonthly],
    [h("commitments"), o.commitmentsMonthly],
    [h("planned"), o.planned],
    [h("periodic"), o.periodicMonthly],
  ] as const;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("obligations")}</h1>
        <p className="text-sm text-muted-foreground">
          {h("insurance")}: {o.insuranceCount} · {h("commitments")}: {o.commitmentsCount}
        </p>
      </div>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-border bg-card p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              <Money value={Number(value)} />
            </p>
          </div>
        ))}
      </section>
      {Number(o.lent) === 0 && Number(o.borrowed) === 0 && o.insuranceCount === 0 ? (
        <p className="text-sm text-muted-foreground">{h("noObligations")}</p>
      ) : null}
    </div>
  );
}
