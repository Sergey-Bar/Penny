"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, CircleCheck, FileUp, Landmark, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { BetaBadge, SettingCard } from "@/components/settings/section-shell";
import { EmailIngestCard } from "@/components/settings/email-ingest-card";
import { SourceRow } from "@/components/settings/source-row";
import { SyncSchedule } from "@/components/settings/sync-schedule-card";
import { FoldList } from "@/components/ui/fold";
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

/**
 * One place to see and add every money source. The old bank page mixed connections with backup,
 * wiping and diagnostics; those live under Data now, so this page only answers "what is connected?"
 * and "how do I add another one?".
 */
export function ConnectionsHub({ initialTab = "connected" }: { initialTab?: Tab }) {
  const t = useTranslations("settings.bank");
  const tConnections = useTranslations("settings.connections");
  const tSetup = useTranslations("setup");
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
  // Israeli banks and cards first; the international services after them.
  const available = CONNECTABLE_SOURCES.map((source) => source.bank!).sort(
    (a, b) => Number(b.domain.endsWith(".il")) - Number(a.domain.endsWith(".il")),
  );

  const [choosingId, setChoosingId] = useState<string | null>(null);
  const choosing = available.find((provider) => provider.id === choosingId);
  const openAdd = (providerId: string) => {
    setChoosingId(null);
    setSheet({ open: true, mode: "add", providerId, credentialId: null });
  };
  const openEdit = (integration: Integration) => {
    setChoosingId(null);
    setSheet({
      open: true,
      mode: "edit",
      providerId: integration.provider,
      credentialId: integration.id,
    });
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
        {!demoActive && tab === "connected" && integrations.length > 0 && (
          <Suspense fallback={null}>
            {/* One sync action for every connected source; ?sync=1 starts it immediately. */}
            <SyncActions />
          </Suspense>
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
            <div role="alert" className="rounded-2xl bg-card p-4 text-sm">
              <p>{t("loadFailed")}</p>
              <Button variant="outline" className="mt-3" onClick={() => void refetch()}>
                {t("retry")}
              </Button>
            </div>
          ) : integrations.length === 0 ? (
            <div className="rounded-3xl bg-hover px-5 py-10 text-center">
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
              {!demoActive && integrations.some((integration) => integration.needsOwnerReview) && (
                <div
                  role="status"
                  className="rounded-3xl bg-[var(--status-heads-up)]/10 p-5 text-sm"
                >
                  <p className="font-medium">{tConnections("ownerReviewTitle")}</p>
                  <p className="mt-1 text-muted-foreground">{tConnections("ownerReviewBody")}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    nativeButton={false}
                    role="link"
                    render={<Link href="/settings/household" />}
                  >
                    {tConnections("ownerReviewAction")}
                  </Button>
                </div>
              )}
              <SettingCard title={t("groupConnected", { count: integrations.length })}>
                <ul className="divide-y divide-border/60">
                  {[...integrations]
                    .sort((a, b) => a.label.localeCompare(b.label, locale))
                    .map((integration) => {
                      const info = BANK_PROVIDERS.find((b) => b.id === integration.provider);
                      const name = info
                        ? translateProviderName(info.id, info.name, tBanks)
                        : integration.label;
                      return (
                        <SourceRow
                          key={integration.id}
                          name={integration.label || name}
                          color={info?.color ?? "var(--muted-foreground)"}
                          domain={info?.domain}
                          tone={integration.lastSyncAt ? "ok" : "warn"}
                          badge={
                            integration.provider === "openBanking" && (
                              <BetaBadge label={t("beta")} />
                            )
                          }
                          openLabel={t("openDetails", { name: integration.label })}
                          onOpen={() => openEdit(integration)}
                          status={
                            integration.lastSyncAt
                              ? t("transactionsCountWithSync", {
                                  count: integration.transactionCount,
                                  time: formatLastSync(integration.lastSyncAt, labels),
                                })
                              : t("transactionsCountNever", { count: integration.transactionCount })
                          }
                          trailing={
                            <ChevronLeft
                              className="size-4 shrink-0 text-muted-foreground ltr:rotate-180"
                              aria-hidden
                            />
                          }
                        />
                      );
                    })}
                </ul>
              </SettingCard>
              <InvestmentHouses mode="connected" />
            </>
          )}
          {!demoActive && (
            <FoldList inset>
              <SyncSchedule />
              <EmailIngestCard />
            </FoldList>
          )}
        </div>
      )}

      {tab === "add" && (
        <div className="space-y-5">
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
                    onClick={() =>
                      isConnected ? setChoosingId(provider.id) : openAdd(provider.id)
                    }
                    trailing={
                      isConnected ? (
                        <CircleCheck className="size-5 shrink-0 text-status-on-track" aria-hidden />
                      ) : (
                        <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      )
                    }
                  />
                );
              })}
            </InstitutionGrid>
          </SettingCard>
          {choosing && (
            <Dialog
              open
              onOpenChange={(open) => {
                if (!open) setChoosingId(null);
              }}
            >
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>
                    {translateProviderName(choosing.id, choosing.name, tBanks)}
                  </DialogTitle>
                  <DialogDescription>{tConnections("chooseAction")}</DialogDescription>
                </DialogHeader>
                <Button onClick={() => openAdd(choosing.id)}>{tSetup("bankAddAnother")}</Button>
                {integrations
                  .filter((item) => item.provider === choosing.id)
                  .map((item) => (
                    <Button
                      key={item.id}
                      variant="outline"
                      className="min-w-0"
                      onClick={() => openEdit(item)}
                    >
                      {tConnections("manage")} · <bdi className="truncate">{item.label}</bdi>
                    </Button>
                  ))}
              </DialogContent>
            </Dialog>
          )}
          <InvestmentHouses mode="catalog" />
          <FoldList inset>
            {!openBanking && <OpenBankingCard />}
            <ScraperDisclaimer />
          </FoldList>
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
