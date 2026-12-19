import { getTranslations } from "next-intl/server";
import { getPipSummary } from "@penny/db";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3PipPage() {
  const t = await getTranslations("v3");
  const h = await getTranslations("v3hubs");
  const db = v3Database();
  if (!db)
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("pip")}</h1>
        <p className="text-sm text-muted-foreground">{t("setupTitle")}</p>
      </div>
    );
  const pip = await getPipSummary(db, await pageWorkspaceId());
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("pip")}</h1>
      <section className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{h("threads")}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{pip.threads}</p>
          <p className="text-sm text-muted-foreground">{pip.lastThreadAt ?? h("none")}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {h("lastBriefing")}
          </p>
          <p className="mt-2 text-lg font-semibold">{pip.lastBriefingStatus ?? h("none")}</p>
          <p className="text-sm text-muted-foreground">{pip.lastBriefingAt ?? h("none")}</p>
        </div>
      </section>
      {pip.threads === 0 ? <p className="text-sm text-muted-foreground">{h("noPip")}</p> : null}
    </div>
  );
}
