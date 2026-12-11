"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { CircleAlert, CircleCheck, FileUp, Landmark, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { SettingCard } from "@/components/settings/section-shell";
import { InstitutionGrid, InstitutionTile } from "@/components/settings/institution-grid";
import { ManualImport } from "@/components/settings/manual-import";
import { OpenBankingCard } from "@/components/settings/open-banking-card";
import { ScraperDisclaimer } from "@/components/settings/scraper-disclaimer";
import { InvestmentHouses } from "@/components/settings/investment-houses";
import { BankDetailSheet } from "@/components/settings/bank-detail-sheet";
import { SyncActions } from "@/components/layout/sidebar-sync";
import { listIntegrations } from "@/lib/api";
import { useDemoState } from "@/lib/demo";
import { BANK_PROVIDERS } from "@/lib/types";
import { CONNECTABLE_SOURCES } from "@/lib/sources";
import { formatLastSync } from "@/lib/formatters";
import { translateProviderName, useFormatterLabels } from "@/lib/i18n-data";
import type { Integration } from "@/lib/types";

type Tab = "connected" | "add" | "import";

interface SheetState {
  open: boolean;
  mode: "edit" | "add";
  providerId: string | null;
  credentialId: number | null;
}

function statusFor(integration: Integration): "ok" | "warn" {
  return integration.lastSyncAt ? "ok" : "warn";
}

/**
 * One place to see and add every money source. The old bank page mixed connections with backup,
 * wiping and diagnostics; those live under Data now, so this page only answers "what is connected?"
 * and "how do I add another one?".
 */
export function ConnectionsHub({ initialTab = "connected" }: { initialTab?: Tab }) {
  const t = useTranslations("settings.bank");
  const tConnections = useTranslations("settings.connections");
  const tBanks = useTranslations("banks");
  const labels = useFormatterLabels();
  const locale = useLocale();
  const demo = useDemoState();
  const demoActive = demo.data?.active === true;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const requested = params.get("tab");
  // The URL is the source of truth, so Back/Forward and deep links switch tabs without an effect.
  const tab: Tab =
    requested === "add" || requested === "import" || requested === "connected"
      ? requested
      : initialTab;

  const changeTab = (next: Tab) => {
    const query = new URLSearchParams(params);
    query.set("tab", next);
    query.delete("sync");
    router.replace(`${pathname}?${query}`);
  };
  const [sheet, setSheet] = useState<SheetState>({
    open: false,
    mode: "add",
    providerId: null,
    credentialId: null,
  });

  const {
    data: integrations = [],
    isPending,
    isError,
    refetch,
  } = useQuery({ queryKey: ["integrations"], queryFn: listIntegrations });
  const openBanking = integrations.find((i) => i.provider === "openBanking") ?? null;
  const connected = new Set(integrations.map((i) => i.provider));
  const available = CONNECTABLE_SOURCES.map((source) => source.bank!);

  const openAdd = (providerId: string) =>
    setSheet({ open: true, mode: "add", providerId, credentialId: null });
  const openEdit = (integration: Integration) =>
    setSheet({
      open: true,
      mode: "edit",
      providerId: integration.provider,
      credentialId: integration.id,
    });
  const editOrAdd = (providerId: string) => {
    const existing = integrations.find((integration) => integration.provider === providerId);
    if (existing) openEdit(existing);
    else openAdd(providerId);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Tab>
          label={tConnections("tabsLabel")}
          value={tab}
          onChange={changeTab}
          variant="track"
          options={
            demoActive
              ? [{ value: "connected", label: tConnections("tabConnected") }]
              : [
                  { value: "connected", label: tConnections("tabConnected") },
                  { value: "add", label: tConnections("tabAdd") },
                  { value: "import", label: tConnections("tabImport") },
                ]
          }
        />
        {!demoActive && (
          <Button variant="outline" size="sm" render={<Link href="/settings/data" />}>
            {tConnections("dataLink")}
          </Button>
        )}
      </div>

      {tab === "connected" && (
        <div className="space-y-5">
          {isPending ? (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {t("loading")}
            </p>
          ) : isError ? (
            <div role="alert" className="rounded-xl border border-border bg-card p-4 text-sm">
              <p>{t("loadFailed")}</p>
              <Button variant="outline" className="mt-3" onClick={() => void refetch()}>
                {t("retry")}
              </Button>
            </div>
          ) : integrations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border px-5 py-10 text-center">
              <Landmark className="mx-auto mb-3 size-6 text-muted-foreground" aria-hidden />
              <p className="text-sm font-medium">{tConnections("emptyTitle")}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t("noneConnectedPrompt")}</p>
              {!demoActive && (
                <Button className="mt-4" onClick={() => changeTab("add")}>
                  <Plus className="size-4" aria-hidden />
                  {tConnections("tabAdd")}
                </Button>
              )}
            </div>
          ) : (
            <>
              {!demoActive && (
                <div className="flex items-center justify-end">
                  <Suspense fallback={null}>
                    {/* One sync action for every connected source; ?sync=1 starts it immediately. */}
                    <SyncActions />
                  </Suspense>
                </div>
              )}
              {openBanking && (
                <OpenBankingCard connected={openBanking} onOpen={() => openEdit(openBanking)} />
              )}
              {!demoActive && integrations.some((integration) => integration.needsOwnerReview) && (
                <div
                  role="status"
                  className="rounded-xl border border-[var(--status-heads-up)]/40 bg-[var(--status-heads-up)]/10 p-4 text-sm"
                >
                  <p className="font-medium">{tConnections("ownerReviewTitle")}</p>
                  <p className="mt-1 text-muted-foreground">{tConnections("ownerReviewBody")}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    render={<Link href="/settings/household" />}
                  >
                    {tConnections("ownerReviewAction")}
                  </Button>
                </div>
              )}
              <SettingCard title={t("groupConnected", { count: integrations.length })}>
                <InstitutionGrid>
                  {integrations
                    .filter((integration) => integration.provider !== "openBanking")
                    .sort((a, b) => a.label.localeCompare(b.label, locale))
                    .map((integration) => {
                      const info = BANK_PROVIDERS.find((b) => b.id === integration.provider);
                      const name = info
                        ? translateProviderName(info.id, info.name, tBanks)
                        : integration.provider;
                      const tone = statusFor(integration);
                      return (
                        <InstitutionTile
                          key={integration.id}
                          label={integration.label}
                          color={info?.color ?? "var(--muted-foreground)"}
                          domain={info?.domain ?? ""}
                          labelFor={t("openDetails", { name: integration.label })}
                          onClick={() => openEdit(integration)}
                          subline={
                            integration.lastSyncAt
                              ? t("transactionsCountWithSync", {
                                  count: integration.transactionCount,
                                  time: formatLastSync(integration.lastSyncAt, labels),
                                })
                              : t("transactionsCountNever", {
                                  count: integration.transactionCount,
                                })
                          }
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                                tone === "ok"
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "bg-[var(--status-heads-up)]/15 text-[var(--status-heads-up)]"
                              }`}
                            >
                              {tone === "ok" ? (
                                <CircleCheck className="size-3" aria-hidden />
                              ) : (
                                <CircleAlert className="size-3" aria-hidden />
                              )}
                              {tone === "ok" ? t("statusConnected") : t("statusNeverSynced")}
                            </span>
                            <span className="text-muted-foreground">{name}</span>
                          </div>
                        </InstitutionTile>
                      );
                    })}
                </InstitutionGrid>
              </SettingCard>
              <InvestmentHouses mode="connected" />
            </>
          )}
        </div>
      )}

      {tab === "add" && (
        <div className="space-y-5">
          <OpenBankingCard
            connected={openBanking}
            onOpen={() => (openBanking ? openEdit(openBanking) : openAdd("openBanking"))}
          />
          <ScraperDisclaimer />
          <SettingCard title={tConnections("addTitle")} description={tConnections("addHint")}>
            <InstitutionGrid>
              {available.map((provider) => {
                const name = translateProviderName(provider.id, provider.name, tBanks);
                const isConnected = connected.has(provider.id);
                return (
                  <InstitutionTile
                    key={provider.id}
                    label={name}
                    color={provider.color}
                    domain={provider.domain}
                    labelFor={`${isConnected ? tConnections("manage") : t("connect")} · ${name}`}
                    onClick={() => (isConnected ? editOrAdd(provider.id) : openAdd(provider.id))}
                  >
                    <Button
                      variant={isConnected ? "outline" : "default"}
                      size="sm"
                      onClick={() => (isConnected ? editOrAdd(provider.id) : openAdd(provider.id))}
                    >
                      {isConnected ? tConnections("manage") : t("connect")}
                    </Button>
                  </InstitutionTile>
                );
              })}
            </InstitutionGrid>
          </SettingCard>
          <InvestmentHouses mode="catalog" />
        </div>
      )}

      {tab === "import" && (
        <Suspense fallback={<p role="status">{t("loading")}</p>}>
          <div className="space-y-3">
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <FileUp className="mt-0.5 size-4 shrink-0" aria-hidden />
              {tConnections("importHint")}
            </p>
            <ManualImport />
          </div>
        </Suspense>
      )}

      <BankDetailSheet
        open={sheet.open}
        mode={sheet.mode}
        providerId={sheet.providerId}
        credentialId={sheet.credentialId}
        connected={
          sheet.mode === "edit" && sheet.credentialId != null
            ? (integrations.find((i) => i.id === sheet.credentialId) ?? null)
            : null
        }
        onClose={() => setSheet((state) => ({ ...state, open: false }))}
      />
    </div>
  );
}
