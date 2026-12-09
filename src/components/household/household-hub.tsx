"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Camera, Landmark, Lock, Unlock, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <h2 className="flex items-center gap-2 font-semibold text-strong">
          <Camera className="size-5" aria-hidden />
          {t("snapshotTitle")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("snapshotHint")}</p>
        <a
          className="mt-2 inline-flex text-sm font-medium text-primary hover:underline"
          href="/household/roommates"
        >
          {t("roommateView")}
        </a>
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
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
      </section>

      {snapshots.isPending ? (
        <div className="h-32 animate-pulse rounded-2xl bg-muted" role="status" aria-busy="true">
          <span className="sr-only">{t("loading")}</span>
        </div>
      ) : snapshots.isError ? (
        <Card>
          <CardContent className="p-6">
            <p className="text-sm text-destructive">{t("loadFailed")}</p>
            <Button variant="outline" className="mt-3" onClick={() => void snapshots.refetch()}>
              {t("retry")}
            </Button>
          </CardContent>
        </Card>
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((snapshot) => (
            <li key={snapshot.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">
                  {snapshot.label || t("untitled")}{" "}
                  <span className="text-xs text-muted-foreground">
                    {new Date(snapshot.takenAt).toLocaleDateString()}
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

      <AccountSharesCard />
      <SplitWorkspaceCard />
      <ManagedPersonCard />
      <ExternalPaymentsCard />
      <ChildSupportCard />
      <CareCostsCard />
      <TwoHouseholdsCard />
    </div>
  );
}
