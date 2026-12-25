"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { savePlanItem } from "@/lib/api";
import { shekels } from "@/lib/money";
import { renewalIn, RENEWAL_HEADS_UP_DAYS } from "@/lib/renewals";
import { HAR_HABITUACH_URL, insuranceOverlaps } from "@/lib/insurance";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import { CardShell } from "@/components/home/card-shell";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { POLICY_KINDS, type InsurancePolicy } from "@/lib/types";

export function Insurance({
  policies,
  monthlyExpenses,
}: {
  policies: InsurancePolicy[];
  monthlyExpenses: number;
}) {
  const t = useTranslations("plan");
  const tr = useTranslations("debts2");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const ti = useTranslations("lifeTools.insurance");
  const [draft, setDraft] = useState({
    name: "",
    kind: "health" as InsurancePolicy["kind"],
    provider: "",
    monthlyPremium: "",
    renewalMonth: "",
    insured: "",
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["plan"] });
  const add = useMutation({
    mutationFn: () => savePlanItem("policy", draft),
    onSuccess: () => {
      setDraft({
        ...draft,
        name: "",
        provider: "",
        monthlyPremium: "",
        renewalMonth: "",
        insured: "",
      });
      void refresh();
    },
    onError: (e: Error) => toast.error(e.message || t("saveFailed")),
  });
  const setRenewal = useMutation({
    mutationFn: ({ p, month }: { p: InsurancePolicy; month: string }) =>
      savePlanItem("policy", { ...p, renewalMonth: month || null }),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message || t("saveFailed")),
  });
  const today = new Date();
  const active = policies.filter((p) => !p.archived);
  const soon = active.filter((p) => {
    if (!p.renewalMonth) return false;
    const r = renewalIn(p.renewalMonth, today);
    return r.months >= 0 && r.days <= RENEWAL_HEADS_UP_DAYS;
  });
  const remove = useUndoableDelete<InsurancePolicy & Record<string, unknown>>(
    "policy",
    "plan",
    (p) => p.id,
    (p) => p.name,
  );
  const total = active.reduce((s, p) => s + p.monthlyPremium, 0);
  const overlaps = insuranceOverlaps(active);

  return (
    <CardShell label={t("insuranceTitle")} className="lg:col-span-2">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <p className="figure text-[2rem] leading-tight">
          {t("perMonth", { amount: shekels(total, locale) })}
        </p>
        {monthlyExpenses > 0 && total > 0 && (
          <p className="text-footnote text-muted-foreground">
            {t("insuranceShare", { pct: Math.round((total / monthlyExpenses) * 100) })}
          </p>
        )}
      </div>
      {overlaps.length > 0 && (
        <div className="mt-3 rounded-xl bg-status-heads-up/10 p-3 text-footnote" role="status">
          <ul className="space-y-1.5">
            {overlaps.map((o) => (
              <li key={`${o.kind}-${o.who}-${o.policyKind}`} className="text-pretty">
                {ti(`overlap_${o.kind}`, {
                  who: o.who || ti("household"),
                  kind: t(`policy_${o.policyKind}`),
                  names: o.names.join(", "),
                })}
              </li>
            ))}
          </ul>
          <a
            href={HAR_HABITUACH_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex min-h-11 items-center font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {ti("harLink")}
          </a>
        </div>
      )}
      {soon.length > 0 && (
        <p className="mt-2 text-footnote text-status-heads-up" role="status">
          {tr("renewalSoon", { names: soon.map((p) => p.name).join(", ") })}
        </p>
      )}
      {active.length > 0 && (
        <ul className="mt-4 divide-y divide-border">
          {active.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-footnote">
              <span className="min-w-0">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="text-caption text-muted-foreground">
                  {t(`policy_${p.kind}`)}
                  {p.provider ? ` · ${p.provider}` : ""}
                  {p.insured ? ` · ${p.insured}` : ""}
                </span>
                {p.renewalMonth && (
                  <span className="block text-caption text-muted-foreground tabular-nums">
                    {(() => {
                      const m = renewalIn(p.renewalMonth, today).months;
                      return m < 0
                        ? tr("renewalPassed")
                        : m === 0
                          ? tr("renewsThisMonth")
                          : tr("renewsIn", { months: m });
                    })()}
                  </span>
                )}
              </span>
              <span className="flex items-center gap-1">
                <Input
                  type="month"
                  dir="ltr"
                  className="h-8 w-36 text-caption tabular-nums"
                  aria-label={tr("renewalFor", { name: p.name })}
                  defaultValue={p.renewalMonth ?? ""}
                  onBlur={(e) =>
                    e.target.value !== (p.renewalMonth ?? "") &&
                    setRenewal.mutate({ p, month: e.target.value })
                  }
                />
                <span className="tabular-nums">{shekels(p.monthlyPremium, locale)}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("removePolicy", { name: p.name })}
                  onClick={() => remove.mutate(p as InsurancePolicy & Record<string, unknown>)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-4 grid grid-cols-2 items-end gap-3 md:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <div className="col-span-2 space-y-1.5 md:col-span-1">
          <Label htmlFor="pol-name">{t("policyName")}</Label>
          <Input
            id="pol-name"
            required
            maxLength={60}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>{t("policyKind")}</Label>
          <Select
            value={draft.kind}
            onValueChange={(v) => v && setDraft({ ...draft, kind: v as InsurancePolicy["kind"] })}
          >
            <SelectTrigger aria-label={t("policyKind")} className="w-full">
              <SelectValue>{(v: string) => t(`policy_${v}`)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {POLICY_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {t(`policy_${k}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pol-provider">{t("policyProvider")}</Label>
          <Input
            id="pol-provider"
            maxLength={60}
            value={draft.provider}
            onChange={(e) => setDraft({ ...draft, provider: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pol-insured">{ti("insured")}</Label>
          <Input
            id="pol-insured"
            maxLength={40}
            placeholder={ti("insuredHint")}
            value={draft.insured}
            onChange={(e) => setDraft({ ...draft, insured: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pol-premium">{t("policyPremium")}</Label>
          <Input
            id="pol-premium"
            required
            type="number"
            min="0"
            step="any"
            dir="ltr"
            value={draft.monthlyPremium}
            onChange={(e) => setDraft({ ...draft, monthlyPremium: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pol-renewal">{tr("renewalLabel")}</Label>
          <Input
            id="pol-renewal"
            type="month"
            dir="ltr"
            className="tabular-nums"
            value={draft.renewalMonth}
            onChange={(e) => setDraft({ ...draft, renewalMonth: e.target.value })}
          />
        </div>
        <IconButton label={t("add")} variant="default" type="submit" disabled={add.isPending}>
          <Plus className="size-4" aria-hidden />
        </IconButton>
      </form>
      <p className="mt-3 text-caption text-pretty text-muted-foreground">{t("insuranceHint")}</p>
    </CardShell>
  );
}
