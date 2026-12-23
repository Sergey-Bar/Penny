"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Camera, Landmark, Lock, Unlock, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Fold, FoldList } from "@/components/ui/fold";
import { Input } from "@/components/ui/input";
import { intlLocale } from "@/i18n/locales";
import { formatCurrency } from "@/lib/money";
import { getResourceSnapshots, takeResourceSnapshot } from "@/lib/api";
import { ExternalPaymentsCard } from "./external-payments-card";
import { TwoHouseholdsCard } from "./two-households-card";
import { ChildSupportCard } from "./child-support-card";
import { CareCostsCard } from "./care-costs-card";
import { AccountSharesCard } from "./account-shares-card";
import { SplitWorkspaceCard } from "./split-workspace-card";
import { ManagedPersonCard } from "./managed-person-card";

export function HouseholdHub() {
  const t = useTranslations("householdHub");
  const locale = useLocale();
  const qc = useQueryClient();
  const [label, setLabel] = useState("");
  const snapshots = useQuery({ queryKey: ["resource-snapshots"], queryFn: getResourceSnapshots });
  const money = (value: number) => formatCurrency(value, "ILS", locale, 0);

  const take = useMutation({
    mutationFn: () => takeResourceSnapshot(label.trim() || undefined),
    onSuccess: () => {
      setLabel("");
      toast.success(t("saved"));
      void qc.invalidateQueries({ queryKey: ["resource-snapshots"] });
    },
    onError: () => toast.error(t("failed")),
  });

  const rows = snapshots.data?.snapshots ?? [];
  return (
    <div className="space-y-5">
      {/* The everyday tools first; the ones for a separation come last. */}
      <FoldList>
        <AccountSharesCard />
        <ExternalPaymentsCard />
        <CareCostsCard />
        <ManagedPersonCard />
        <ChildSupportCard />
        <TwoHouseholdsCard />
        <Fold title={t("snapshotTitle")} hint={t("snapshotHint")} Icon={Camera}>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              take.mutate();
            }}
          >
            <label className="grid min-w-48 flex-1 gap-1 text-sm">
              {t("label")}
              <Input
                value={label}
                maxLength={120}
                placeholder={t("labelPlaceholder")}
                onChange={(e) => setLabel(e.target.value)}
              />
            </label>
            <Button type="submit" disabled={take.isPending}>
              <Camera className="size-4" aria-hidden />
              {take.isPending ? t("saving") : t("takeSnapshot")}
            </Button>
          </form>

          {snapshots.isPending ? (
            <div className="h-32 animate-pulse rounded-2xl bg-muted" role="status" aria-busy="true">
              <span className="sr-only">{t("loading")}</span>
            </div>
          ) : snapshots.isError ? (
            <div role="alert">
              <p className="text-sm text-destructive">{t("loadFailed")}</p>
              <Button variant="outline" className="mt-3" onClick={() => void snapshots.refetch()}>
                {t("retry")}
              </Button>
            </div>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {rows.map((snapshot) => (
                <li key={snapshot.id} className="py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium">
                      {snapshot.label || t("untitled")}{" "}
                      <span className="text-xs text-muted-foreground">
                        {new Date(snapshot.takenAt).toLocaleDateString(intlLocale(locale))}
                      </span>
                    </p>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="flex items-center gap-1 text-muted-foreground">
                        <Landmark className="size-3.5" aria-hidden />
                        {t("netWorth")}
                      </dt>
                      <dd className="font-semibold tabular-nums">{money(snapshot.netWorth)}</dd>
                    </div>
                    <div>
                      <dt className="flex items-center gap-1 text-muted-foreground">
                        <Unlock className="size-3.5" aria-hidden />
                        {t("liquid")}
                      </dt>
                      <dd className="tabular-nums">{money(snapshot.liquidValue)}</dd>
                    </div>
                    <div>
                      <dt className="flex items-center gap-1 text-muted-foreground">
                        <Lock className="size-3.5" aria-hidden />
                        {t("locked")}
                      </dt>
                      <dd className="tabular-nums">{money(snapshot.lockedValue)}</dd>
                    </div>
                    <div>
                      <dt className="flex items-center gap-1 text-muted-foreground">
                        <Users className="size-3.5" aria-hidden />
                        {t("householdShare")}
                      </dt>
                      <dd className="tabular-nums">{money(snapshot.householdShare)}</dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("items", { count: snapshot.items.length })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Fold>
        <SplitWorkspaceCard />
      </FoldList>
      <Link
        href="/household/roommates"
        className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        {t("roommateView")}
      </Link>
    </div>
  );
}
