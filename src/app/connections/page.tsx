import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { listConnections, listEnginePreferences } from "@penny/db";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { ConnectionsClient } from "@/components/finance360/connections-client";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";
import { AGGREGATOR_REGISTRY } from "@/server/aggregators/registry";
import { SCRAPER_ENGINES } from "@/server/scrapers/engines";

export const dynamic = "force-dynamic";

export default async function ConnectionsPage() {
  const t = await getTranslations("finance360");
  const db = v3Database();
  const workspaceId = await pageWorkspaceId();
  const connections = db ? await listConnections(db, workspaceId).catch(() => []) : [];
  const preferences = db ? await listEnginePreferences(db, workspaceId).catch(() => []) : [];
  const providers = AGGREGATOR_REGISTRY.filter((row) => row.status !== "unsupported").map(
    (row) => ({
      id: row.id,
      name: row.name,
      auth: row.auth,
      sourceTier: row.sourceTier ?? null,
      region: row.region ?? null,
      cost: row.cost ?? null,
      setupDifficulty: row.setupDifficulty ?? null,
      licenceLabel: row.licenceLabel ?? null,
      bringYourOwn: row.bringYourOwn === true,
    }),
  );
  const engines = SCRAPER_ENGINES.map((engine) => ({
    id: engine.id,
    name: engine.name,
    providerIds: engine.providerIds,
    licence: engine.licence,
    maturity: engine.maturity,
  }));
  return (
    <AppShell>
      <PageHeader title={t("connections")} meta={t("subtitle")} />
      <div className="mx-auto w-full max-w-5xl space-y-4 px-4 pb-10 pt-3 md:px-6 lg:px-8">
        <nav className="flex flex-wrap gap-3 text-sm">
          <Link className="underline" href="/connections">
            {t("connections")}
          </Link>
          <Link className="underline" href="/pension/compare">
            {t("pensionCompare")}
          </Link>
          <Link className="underline" href="/rights">
            {t("rights")}
          </Link>
          <Link className="underline" href="/insurance">
            {t("protection")}
          </Link>
          <Link className="underline" href="/household">
            {t("household")}
          </Link>
        </nav>
        {!db ? <p className="text-sm text-muted-foreground">{t("noConnections")}</p> : null}
        <ConnectionsClient
          connections={connections.map((row) => ({
            id: row.id,
            provider: row.provider,
            engine: row.engine,
            label: row.label,
            authKind: row.authKind,
            status: row.status,
            sourceTier: row.sourceTier,
            scopes: row.scopes,
            tokenExpiresAt: row.tokenExpiresAt,
            consentExpiresAt: row.consentExpiresAt,
            lastSuccessAt: row.lastSuccessAt,
          }))}
          providers={providers}
          engines={engines}
          preferences={preferences.map((row) => ({
            provider: row.provider,
            chosenEngine: row.chosenEngine,
            dryRunReference: row.dryRunReference,
          }))}
        />
      </div>
    </AppShell>
  );
}
