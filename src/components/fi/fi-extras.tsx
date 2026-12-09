"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, Settings2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { getPlan, savePlan } from "@/lib/api";
import type { FinancialPlan } from "@/lib/plan";
import { fmt, shekels } from "@/lib/money";
import { IL } from "@/lib/il-defaults";
import { CardShell } from "@/components/home/card-shell";
import { TakeHome } from "@/components/fi/take-home";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sparkline } from "@/components/ui/sparkline";
import { cn } from "@/lib/utils";
import type { FiPayload } from "@/lib/types";
import { Goals } from "./fi-goals";
import { Insurance } from "./fi-insurance";

/** Plan-backed cards: goals on the FI tab, the safety net on the safety tab. */
export function FiExtras({ data, tab }: { data: FiPayload; tab: "fi" | "safety" }) {
  const query = useQuery({ queryKey: ["plan"], queryFn: getPlan });
  if (!query.data) return null;
  const { plan, goals, policies } = query.data;
  if (tab === "fi") return <Goals goals={goals} />;
  return (
    <>
      <EmergencyFund data={data} months={plan.emergencyMonths} />
      <Forecast data={data} />
      <Insurance policies={policies} monthlyExpenses={data.monthlyExpenses} />
      <Tax data={data} plan={plan} />
      <TakeHome />
    </>
  );
}

/** Plan settings sit behind a small button: reachable, but not on screen all the time. */
export function PlanSettingsButton() {
  const t = useTranslations("fi");
  const tp = useTranslations("plan");
  const query = useQuery({ queryKey: ["plan"], queryFn: getPlan });
  if (!query.data) return null;
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            <Settings2 className="size-3.5" aria-hidden />
            {t("planSettings")}
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tp("settingsTitle")}</DialogTitle>
        </DialogHeader>
        <PlanSettings plan={query.data.plan} />
      </DialogContent>
    </Dialog>
  );
}

function useSavePlan() {
  const t = useTranslations("plan");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (plan: FinancialPlan) => savePlan(plan),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["plan"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
      toast.success(t("saved"));
    },
    onError: () => toast.error(t("saveFailed")),
  });
}

function EmergencyFund({ data, months }: { data: FiPayload; months: number }) {
  const t = useTranslations("plan");
  const locale = useLocale();
  const covered = data.monthlyExpenses > 0 ? data.cashReserve / data.monthlyExpenses : null;
  const target = data.monthlyExpenses * months;
  const ok = covered != null && covered >= months;
  return (
    <CardShell label={t("emergencyTitle")}>
      <p
        className={cn(
          "figure text-[2.5rem] leading-none",
          covered != null && !ok && "text-status-heads-up",
        )}
      >
        {covered == null ? "—" : t("monthsValue", { n: fmt(covered, locale, 1) })}
      </p>
      <p className="mt-2 text-footnote text-muted-foreground">
        {covered == null
          ? t("emergencyNoData")
          : ok
            ? t("emergencyOk", { months })
            : t("emergencyGap", { amount: shekels(target - data.cashReserve, locale), months })}
      </p>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div
          className="h-full rounded-full bg-foreground"
          style={{ width: `${Math.min(100, ((covered ?? 0) / months) * 100)}%` }}
        />
      </div>
      <p className="mt-2 text-caption text-muted-foreground">
        {t("emergencyHint", { cash: shekels(data.cashReserve, locale) })}
      </p>
    </CardShell>
  );
}

function Forecast({ data }: { data: FiPayload }) {
  const t = useTranslations("plan");
  const locale = useLocale();
  const net = data.monthlyIncome - data.monthlyExpenses;
  const points = Array.from({ length: 13 }, (_, i) => data.cashReserve + net * i);
  return (
    <CardShell label={t("forecastTitle")}>
      <p className={cn("figure text-[2.5rem] leading-none", points[12] < 0 && "text-status-over")}>
        {shekels(points[12], locale)}
      </p>
      <p className="mt-2 text-footnote text-muted-foreground">
        {t("forecastHint", { net: shekels(net, locale) })}
      </p>
      <Sparkline
        values={points}
        color="var(--chart-1)"
        label={t("forecastTitle")}
        fitToRange
        className="mt-4 h-14 w-full"
      />
      <div className="mt-1 flex justify-between text-caption text-muted-foreground">
        <span>{t("today")}</span>
        <span>{t("in12")}</span>
      </div>
    </CardShell>
  );
}

function PlanSettings({ plan }: { plan: FinancialPlan }) {
  const t = useTranslations("plan");
  const save = useSavePlan();
  const [draft, setDraft] = useState({
    birthYear: plan.birthYear?.toString() ?? "",
    retirementAge: String(plan.retirementAge),
    emergencyMonths: String(plan.emergencyMonths),
    monthStartDay: String(plan.monthStartDay),
  });
  const fields = [
    { k: "birthYear", min: 1920, max: 2015 },
    { k: "retirementAge", min: 40, max: 80 },
    { k: "emergencyMonths", min: 1, max: 24 },
    { k: "monthStartDay", min: 1, max: 28 },
  ] as const;
  return (
    <form
      className="grid grid-cols-2 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({
          ...plan,
          birthYear: draft.birthYear ? Number(draft.birthYear) : null,
          retirementAge: Number(draft.retirementAge),
          emergencyMonths: Number(draft.emergencyMonths),
          monthStartDay: Number(draft.monthStartDay),
        });
      }}
    >
      {fields.map(({ k, min, max }) => (
        <div key={k} className="space-y-1.5">
          <Label htmlFor={`plan-${k}`}>{t(`field_${k}`)}</Label>
          <Input
            id={`plan-${k}`}
            type="number"
            min={min}
            max={max}
            dir="ltr"
            value={draft[k]}
            onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
          />
        </div>
      ))}
      <p className="col-span-2 text-caption text-pretty text-muted-foreground">
        {t("settingsHint")}
      </p>
      <IconButton
        label={t("save")}
        variant="default"
        type="submit"
        className="col-span-2 justify-self-start"
        disabled={save.isPending}
      >
        <Check className="size-4" aria-hidden />
      </IconButton>
    </form>
  );
}

const TAX_ITEMS = [
  "study_fund",
  "pension_credit",
  "loss_offset",
  "credit_points",
  "refund",
] as const;

function Tax({ data, plan }: { data: FiPayload; plan: FinancialPlan }) {
  const t = useTranslations("plan");
  const locale = useLocale();
  const save = useSavePlan();
  const year = new Date().getFullYear();
  const toggle = (key: string, done: boolean) => {
    const taxDone = { ...plan.taxDone };
    if (done) taxDone[key] = year;
    else delete taxDone[key];
    save.mutate({ ...plan, taxDone });
  };
  const offset = Math.min(data.taxableLosses, data.deferredTax / 0.25);
  return (
    <CardShell label={t("taxTitle", { year })}>
      <dl className="grid grid-cols-2 gap-4 text-footnote">
        <div>
          <dt className="text-caption text-muted-foreground">{t("taxDeferred")}</dt>
          <dd className="figure text-[1.75rem] leading-tight">
            {shekels(data.deferredTax, locale)}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-muted-foreground">{t("taxLosses")}</dt>
          <dd className="figure text-[1.75rem] leading-tight">
            {shekels(data.taxableLosses, locale)}
          </dd>
        </div>
      </dl>
      {offset > 0 && (
        <p className="mt-2 text-footnote">
          {t("taxOffset", { amount: shekels(offset * 0.25, locale) })}
        </p>
      )}
      <ul className="mt-4 space-y-2.5">
        {TAX_ITEMS.map((k) => {
          const done = plan.taxDone[k] === year;
          return (
            <li key={k}>
              <label
                htmlFor={`tax-${k}`}
                className="flex cursor-pointer items-start gap-3 text-footnote"
              >
                <input
                  id={`tax-${k}`}
                  type="checkbox"
                  className="mt-0.5 size-4 accent-[var(--foreground)]"
                  checked={done}
                  onChange={(e) => toggle(k, e.target.checked)}
                />
                <span className={cn(done && "text-muted-foreground line-through")}>
                  <span className="block font-medium">{t(`tax_${k}`)}</span>
                  <span className="text-caption text-muted-foreground">
                    {t(`tax_${k}_hint`, {
                      ceiling: fmt(IL.studyFundSalaryCeiling, locale),
                      point: IL.creditPointMonthly,
                      years: IL.taxRefundYears,
                    })}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-caption text-pretty text-muted-foreground">{t("taxNote")}</p>
    </CardShell>
  );
}
