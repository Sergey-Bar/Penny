import { getTranslations } from "next-intl/server";
import { getWealthSummary } from "@penny/db";
import { Money } from "@/components/ui/money";
import { AssetForm } from "@/components/v3/asset-form";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3WealthPage() {
  const t = await getTranslations("v3");
  const h = await getTranslations("v3hubs");
  const db = v3Database();
  if (!db)
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("wealth")}</h1>
        <p className="text-sm text-muted-foreground">{t("setupTitle")}</p>
      </div>
    );
  const wealth = await getWealthSummary(db, await pageWorkspaceId());
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("wealth")}</h1>
        <p className="text-sm text-muted-foreground">
          {h("netWorth")}: <Money value={Number(wealth.netWorth)} />
        </p>
      </div>
      <AssetForm />
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [h("accounts"), wealth.accounts],
          [h("assets"), wealth.assets],
          [h("liabilities"), wealth.liabilities],
          [h("holdings"), String(wealth.holdings)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-border bg-card p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              {label === h("holdings") ? value : <Money value={Number(value)} />}
            </p>
          </div>
        ))}
      </section>
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-semibold">{h("topAssets")}</h2>
        {wealth.topAssets.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{h("noWealth")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {wealth.topAssets.map((asset) => (
              <li key={asset.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="font-medium">{asset.name}</span>{" "}
                  <span className="text-muted-foreground">{asset.type}</span>
                </span>
                <Money value={Number(asset.value)} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
