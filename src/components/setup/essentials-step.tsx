"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  BellRing,
  CalendarClock,
  Check,
  PiggyBank,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Forward } from "@/components/ui/dir-chevron";
import { Input, InputGroup } from "@/components/ui/input";
import { Fold, FoldList } from "@/components/ui/fold";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fetchJSON, getPlan, getSettings } from "@/lib/api";
import {
  clampPayday,
  DEFAULT_RECOMMENDED_OPTIONS,
  DEFAULT_RISK_PROFILE,
  RECOMMENDED_OPTIONS,
  RISK_PROFILES,
  riskPreset,
  type RecommendedOption,
  type RiskProfile,
} from "@/lib/recommended-setup";

const title = "text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl";

const OPTION_ICONS: Record<RecommendedOption, typeof Sparkles> = {
  allocation: TrendingUp,
  emergencyFund: PiggyBank,
  retirement: CalendarClock,
  moneyMonth: CalendarClock,
  sync: RefreshCw,
  reminders: BellRing,
};

/** The professional preset, with the risk choice explicit and every change visible before it applies. */
export function EssentialsStep({
  onComplete,
  onSkip,
}: {
  onComplete: () => void;
  onSkip?: () => void;
}) {
  const t = useTranslations("onboarding.essentials");
  const tOn = useTranslations("onboarding");
  const qc = useQueryClient();
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const planQuery = useQuery({ queryKey: ["plan"], queryFn: getPlan });
  const [risk, setRisk] = useState<RiskProfile>(DEFAULT_RISK_PROFILE);
  const [options, setOptions] = useState<Record<RecommendedOption, boolean>>(
    DEFAULT_RECOMMENDED_OPTIONS,
  );
  const [payday, setPayday] = useState(() => clampPayday(settings.data?.paydayDay ?? 1));
  const [target, setTarget] = useState(() =>
    settings.data?.monthlyTarget != null ? String(settings.data.monthlyTarget) : "",
  );
  const [paydayTouched, setPaydayTouched] = useState(false);
  const [targetTouched, setTargetTouched] = useState(false);
  const [scheduleKind, setScheduleKind] = useState<
    "monthly" | "weekly" | "biweekly" | "semimonthly"
  >("monthly");
  const [scheduleTouched, setScheduleTouched] = useState(false);
  // Settings can finish after this step mounts; untouched fields follow the stored value without
  // being reset by a second render (and without an effect that cascades state updates).
  const effectivePayday = paydayTouched ? payday : clampPayday(settings.data?.paydayDay ?? payday);
  const effectiveScheduleKind = scheduleTouched
    ? scheduleKind
    : (planQuery.data?.plan.budgetSchedule.kind ?? scheduleKind);
  const effectiveTarget = targetTouched
    ? target
    : settings.data?.monthlyTarget != null
      ? String(settings.data.monthlyTarget)
      : target;

  const preset = riskPreset(risk);
  const save = useMutation({
    mutationFn: () => {
      const monthlyTarget = effectiveTarget.trim() === "" ? null : Number(effectiveTarget);
      if (monthlyTarget != null && (!Number.isFinite(monthlyTarget) || monthlyTarget < 0))
        throw new Error(t("targetInvalid"));
      const payload: Record<string, unknown> = { riskProfile: risk, options };
      // Do not reset the real month settings from a field the person has not seen or chosen.
      if (options.moneyMonth && (paydayTouched || settings.data)) {
        payload.paydayDay = effectivePayday;
      }
      if (
        (options.moneyMonth && (paydayTouched || planQuery.data || settings.data)) ||
        scheduleTouched
      ) {
        payload.budgetSchedule = {
          kind: effectiveScheduleKind,
          anchorDay: effectivePayday,
          weekStart: planQuery.data?.plan.budgetSchedule.weekStart ?? 0,
        };
      }
      if (targetTouched || settings.data) payload.monthlyTarget = monthlyTarget;
      return fetchJSON<{ success: boolean }>("/api/setup/recommended", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["settings"] });
      void qc.invalidateQueries({ queryKey: ["plan"] });
      onComplete();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t("failed")),
  });

  const allocationLabel = `${preset.allocation.equity}% / ${preset.allocation.bonds}% / ${preset.allocation.cash}%`;

  return (
    <form
      className="mx-auto w-full max-w-[620px] space-y-7"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <header className="space-y-2">
        <h1 className={title}>{t("title")}</h1>
        <p className="text-pretty text-muted-foreground">{t("body")}</p>
      </header>

      <div className="rounded-3xl bg-card p-5 sm:p-6">
        <div className="space-y-1.5">
          <label htmlFor="essentials-payday" className="text-sm font-medium">
            {t("paydayLabel")}
          </label>
          <Select
            value={String(effectivePayday)}
            onValueChange={(value) => {
              setPaydayTouched(true);
              setPayday(clampPayday(value));
            }}
          >
            <SelectTrigger id="essentials-payday" className="w-full">
              <SelectValue>{(value: string) => t("paydayValue", { day: value })}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 28 }, (_, index) => index + 1).map((day) => (
                <SelectItem key={day} value={String(day)}>
                  {t("paydayValue", { day: String(day) })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-footnote text-muted-foreground">{t("paydayHint")}</p>
        </div>
      </div>

      <ul className="space-y-3 rounded-3xl bg-card p-5 sm:p-6">
        {(["sync", "sort", "reminders", "plan"] as const).map((key) => (
          <li key={key} className="flex items-start gap-3 text-sm leading-6">
            <Check className="mt-1 size-4 shrink-0 text-status-on-track" aria-hidden />
            {t(`auto_${key}`)}
          </li>
        ))}
      </ul>

      <FoldList>
        <Fold title={t("customTitle")} hint={t("customHint")}>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">{t("riskTitle")}</legend>
            <div
              className="grid gap-2 sm:grid-cols-3"
              role="radiogroup"
              aria-label={t("riskTitle")}
            >
              {RISK_PROFILES.map((profile) => {
                const selected = profile === risk;
                return (
                  <button
                    key={profile}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setRisk(profile)}
                    className={`relative flex min-h-11 flex-col gap-1 rounded-2xl p-4 text-start transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                      selected
                        ? "bg-selection ring-2 ring-accent-c ring-inset"
                        : "bg-muted hover:bg-hover"
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                      {t(`risk_${profile}`)}
                      {selected && <Check className="size-4 text-accent-c" aria-hidden />}
                    </span>
                    <span className="text-footnote text-muted-foreground">
                      {t(`risk_${profile}_hint`)}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="-mx-5 sm:-mx-6">
            {RECOMMENDED_OPTIONS.map((key, index) => {
              const Icon = OPTION_ICONS[key];
              const detail =
                key === "allocation"
                  ? allocationLabel
                  : key === "emergencyFund"
                    ? t("months", { n: preset.emergencyMonths })
                    : null;
              return (
                <div
                  key={key}
                  className={`flex items-start gap-3 px-5 py-3.5 sm:px-6 ${index > 0 ? "border-t border-border/70" : ""}`}
                >
                  <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-full bg-selection text-accent-c">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{t(`option_${key}`)}</p>
                    <p className="mt-0.5 text-footnote leading-5 text-muted-foreground">
                      {detail ?? t(`option_${key}_hint`)}
                    </p>
                  </div>
                  <Switch
                    checked={options[key]}
                    onCheckedChange={(value) => setOptions({ ...options, [key]: value })}
                    aria-label={t(`option_${key}`)}
                  />
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="essentials-period-kind" className="text-sm font-medium">
              {t("periodLabel")}
            </label>
            <Select
              value={effectiveScheduleKind}
              onValueChange={(value) => {
                setScheduleTouched(true);
                setScheduleKind(value as typeof scheduleKind);
              }}
            >
              <SelectTrigger id="essentials-period-kind" className="w-full">
                <SelectValue>
                  {(value: string) => t(`period_${value}` as "period_monthly")}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(["monthly", "weekly", "biweekly", "semimonthly"] as const).map((kind) => (
                  <SelectItem key={kind} value={kind}>
                    {t(`period_${kind}` as "period_monthly")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-footnote text-muted-foreground">{t("periodHint")}</p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="essentials-target" className="text-sm font-medium">
              {t("targetLabel")}
            </label>
            <InputGroup prefix="₪">
              <Input
                id="essentials-target"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                placeholder={t("targetPlaceholder")}
                value={effectiveTarget}
                onChange={(event) => {
                  setTargetTouched(true);
                  setTarget(event.target.value);
                }}
                className="text-end tabular-nums"
              />
            </InputGroup>
            <p className="text-footnote text-muted-foreground">{t("targetHint")}</p>
          </div>
        </Fold>
      </FoldList>

      <footer className="flex flex-wrap items-center gap-3 pt-1">
        <Button type="submit" size="lg" disabled={save.isPending}>
          {save.isPending ? t("applying") : t("apply")} <Forward />
        </Button>
        {onSkip && (
          <Button type="button" variant="ghost" size="lg" onClick={onSkip}>
            {tOn("later")}
          </Button>
        )}
      </footer>
    </form>
  );
}
