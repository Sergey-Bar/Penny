"use client";

import { shekels } from "@/lib/money";
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input, InputGroup } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  SectionShell,
  SettingCard,
  SettingList,
  SettingRow,
} from "@/components/settings/section-shell";
import { RecommendedSetupCard } from "@/components/settings/recommended-setup-card";
import { QueryState } from "@/components/ui/data-state";
import { usePlan } from "@/hooks/use-plan";
import { activeBudgetPeriodOf, type BudgetSchedule } from "@/lib/finance-period";
import { CATEGORIZATION_MODES } from "@/lib/import/categorize-policy";
import {
  createTransferDestination,
  deleteTransferDestination,
  getOwners,
  getSettings,
  getSummary,
  getTransferDestinations,
} from "@/lib/api";
import { useSettingsAutosave } from "@/hooks/use-settings-autosave";
import { loadPreference, storePreference } from "@/lib/preference-sync";
import { translateProviderName } from "@/lib/i18n-data";
import type { AppSettings } from "@/lib/types";
import type { Locale } from "@/i18n/routing";

function todayLocalISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function monthStartLocalISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

export default function GeneralSettingsPage() {
  const t = useTranslations("settings.general");
  const tCommon = useTranslations("common");
  const {
    data: settings,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["settings"],
    queryFn: getSettings,
  });

  const { data: summary } = useQuery({
    queryKey: ["summary", monthStartLocalISO(), todayLocalISO()],
    queryFn: () => getSummary({ from: monthStartLocalISO(), to: todayLocalISO() }),
  });

  return (
    <SectionShell
      title={t("title")}
      description={t("description")}
      icon={<SlidersHorizontal aria-hidden />}
    >
      {settings ? (
        <>
          <RecommendedSetupCard />
          <MonthlyTargetCard
            key={`target:${settings.monthlyTarget ?? "null"}`}
            initialTarget={settings.monthlyTarget}
            typicalMonthly={summary?.typicalMonthly ?? null}
          />
          <PaydayCard settings={settings} />
          <BudgetPeriodCard />
          <DestinationsCard />
          <TransactionDefaultsCard />
          <CategorizationModeCard settings={settings} />
          <BenefitsPersonalizationCard settings={settings} />
        </>
      ) : isError ? (
        <QueryState page error onRetry={() => void refetch()}>
          {null}
        </QueryState>
      ) : (
        <SettingCard>
          <div className="text-sm text-muted-foreground">{tCommon("loading")}</div>
        </SettingCard>
      )}
    </SectionShell>
  );
}

function MonthlyTargetCard({
  initialTarget,
  typicalMonthly,
}: {
  initialTarget: number | null;
  typicalMonthly: number | null;
}) {
  const t = useTranslations("settings.general");
  const locale = useLocale() as Locale;
  const mutation = useSettingsAutosave(["summary"]);
  const [value, setValue] = useState(initialTarget != null ? String(initialTarget) : "");

  const parsed = value.trim() === "" ? null : Number(value);
  const valid = parsed == null || (Number.isFinite(parsed) && parsed >= 0);
  const commit = () => {
    if (valid && (parsed ?? null) !== (initialTarget ?? null) && !mutation.isPending)
      mutation.mutate({ monthlyTarget: parsed });
  };

  return (
    <div id="section-monthly-target">
      <SettingCard title={t("monthlyTargetTitle")} description={t("monthlyTargetDescription")}>
        <SettingRow
          label={t("monthlyTargetLabel")}
          htmlFor="monthly-target"
          hint={
            typicalMonthly != null
              ? t("typicalLast3", { amount: shekels(typicalMonthly, locale) })
              : t("noPriorHistory")
          }
        >
          <InputGroup prefix="₪" className="w-40">
            <Input
              id="monthly-target"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder={t("monthlyTargetPlaceholder")}
              className="text-end tabular-nums"
              aria-invalid={!valid || undefined}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commit();
              }}
            />
          </InputGroup>
        </SettingRow>
      </SettingCard>
    </div>
  );
}

function PaydayCard({ settings }: { settings: AppSettings }) {
  const t = useTranslations("settings.general");
  const mutation = useSettingsAutosave(["summary", "home"]);
  return (
    <SettingCard>
      <SettingRow label={t("payday")} labelId="payday-label" hint={t("paydayHint")}>
        <Select
          value={String(settings.paydayDay)}
          onValueChange={(v) => v && mutation.mutate({ paydayDay: Number(v) })}
        >
          <SelectTrigger aria-labelledby="payday-label" className="w-40">
            <SelectValue>{(v: string) => t("ordinalOfMonth", { ordinal: v })}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
              <SelectItem key={d} value={String(d)}>
                {t("ordinalOfMonth", { ordinal: String(d) })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingRow>
    </SettingCard>
  );
}

function DestinationsCard() {
  const t = useTranslations("settings.general");
  const tCommon = useTranslations("common");
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["transfer-destinations"], queryFn: getTransferDestinations });
  const [name, setName] = useState("");
  const [tracked, setTracked] = useState(false);
  const [busy, setBusy] = useState(false);
  const destinations = (query.data?.destinations ?? []).filter((d) => !d.archived);
  const add = () => {
    const clean = name.trim();
    if (!clean || busy) return;
    setBusy(true);
    void createTransferDestination({ name: clean, kind: "person", tracked })
      .then(() => {
        setName("");
        setTracked(false);
        toast.success(t("destinationAdded"));
        return qc.invalidateQueries({ queryKey: ["transfer-destinations"] });
      })
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : t("periodSaveFailed")),
      )
      .finally(() => setBusy(false));
  };
  const remove = (id: number) => {
    void deleteTransferDestination(id)
      .then(() => {
        toast.success(t("destinationRemoved"));
        return qc.invalidateQueries({ queryKey: ["transfer-destinations"] });
      })
      .catch(() => toast.error(t("periodSaveFailed")));
  };
  return (
    <SettingCard title={t("destinationsTitle")} description={t("destinationsDescription")}>
      <SettingList>
        {destinations.length === 0 ? (
          <p className="py-2 text-footnote text-muted-foreground">{t("destinationsEmpty")}</p>
        ) : (
          destinations.map((destination) => (
            <SettingRow
              key={destination.id}
              label={destination.name}
              hint={destination.tracked ? t("destinationTracked") : t("destinationUntracked")}
            >
              <button
                type="button"
                className="text-caption text-destructive underline"
                onClick={() => remove(destination.id)}
              >
                {tCommon("delete")}
              </button>
            </SettingRow>
          ))
        )}
        <div className="flex flex-wrap items-center gap-2 py-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder={t("destinationName")}
            aria-label={t("destinationName")}
            className="min-w-40 flex-1"
          />
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={tracked} onCheckedChange={setTracked} />
            {t("destinationTracked")}
          </label>
          <button
            type="button"
            disabled={busy || !name.trim()}
            onClick={add}
            className="h-9 rounded-md border border-border px-3 text-sm disabled:opacity-50"
          >
            {t("addDestination")}
          </button>
        </div>
      </SettingList>
    </SettingCard>
  );
}

const BUDGET_PERIOD_KINDS = ["monthly", "weekly", "biweekly", "semimonthly"] as const;
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

function BudgetPeriodCard() {
  const t = useTranslations("settings.general");
  const locale = useLocale() as Locale;
  const { plan, update, saving } = usePlan();
  const schedule = plan.budgetSchedule;
  const active = activeBudgetPeriodOf(plan, new Date());
  const range = new Intl.DateTimeFormat(locale === "he" ? "he-IL" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const save = (patch: Partial<BudgetSchedule>) => {
    if (saving) return;
    void update({ budgetSchedule: { ...schedule, ...patch } }).catch(() =>
      toast.error(t("periodSaveFailed")),
    );
  };
  return (
    <SettingCard title={t("budgetPeriodTitle")} description={t("budgetPeriodDescription")}>
      <SettingList>
        <SettingRow label={t("budgetPeriodKind")} labelId="budget-period-kind">
          <Select
            value={schedule.kind}
            onValueChange={(v) => v && save({ kind: v as BudgetSchedule["kind"] })}
          >
            <SelectTrigger aria-labelledby="budget-period-kind" className="w-48">
              <SelectValue>{(v: string) => t(`periodKind_${v}`)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {BUDGET_PERIOD_KINDS.map((kind) => (
                <SelectItem key={kind} value={kind}>
                  {t(`periodKind_${kind}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
        {(schedule.kind === "monthly" || schedule.kind === "semimonthly") && (
          <SettingRow label={t("budgetAnchorDay")} labelId="budget-anchor-day">
            <Select
              value={String(schedule.anchorDay)}
              onValueChange={(v) => v && save({ anchorDay: Number(v) })}
            >
              <SelectTrigger aria-labelledby="budget-anchor-day" className="w-40">
                <SelectValue>{(v: string) => t("ordinalOfMonth", { ordinal: v })}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
                  <SelectItem key={day} value={String(day)}>
                    {t("ordinalOfMonth", { ordinal: String(day) })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>
        )}
        {(schedule.kind === "weekly" || schedule.kind === "biweekly") && (
          <SettingRow label={t("budgetWeekStart")} labelId="budget-week-start">
            <Select
              value={String(schedule.weekStart)}
              onValueChange={(v) => v && save({ weekStart: Number(v) })}
            >
              <SelectTrigger aria-labelledby="budget-week-start" className="w-40">
                <SelectValue>{(v: string) => t(`weekday_${v}`)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {WEEKDAYS.map((day) => (
                  <SelectItem key={day} value={String(day)}>
                    {t(`weekday_${day}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>
        )}
        <SettingRow label={t("currentPeriod")} hint={t("currentPeriodHint")}>
          <span className="text-sm tabular-nums" dir="ltr">
            {range.format(new Date(`${active.period.from}T12:00:00Z`))} –{" "}
            {range.format(new Date(`${active.period.to}T12:00:00Z`))}
          </span>
        </SettingRow>
      </SettingList>
    </SettingCard>
  );
}

/** Turns the local-only benefit matching on or off; the general catalog stays available either way. */
function BenefitsPersonalizationCard({ settings }: { settings: AppSettings }) {
  const t = useTranslations("settings.general");
  const mutation = useSettingsAutosave(["suggestions"]);
  return (
    <SettingCard title={t("benefitsTitle")} description={t("benefitsDescription")}>
      <SettingList>
        <SettingRow
          label={t("benefitsPersonalized")}
          htmlFor="benefits-personalized-toggle"
          hint={t("benefitsPersonalizedHint")}
        >
          <Switch
            id="benefits-personalized-toggle"
            checked={settings.benefitPersonalization}
            disabled={mutation.isPending}
            onCheckedChange={(value) => mutation.mutate({ benefitPersonalization: value })}
          />
        </SettingRow>
      </SettingList>
    </SettingCard>
  );
}

function CategorizationModeCard({ settings }: { settings: AppSettings }) {
  const t = useTranslations("settings.general");
  const mutation = useSettingsAutosave(["transactions"]);
  const mode = settings.categorizationMode;
  const labels = {
    hybrid: "categorizationHybrid",
    review: "categorizationReview",
    auto: "categorizationAuto",
  } as const;
  const hints = {
    hybrid: "categorizationHybridHint",
    review: "categorizationReviewHint",
    auto: "categorizationAutoHint",
  } as const;
  return (
    <SettingCard title={t("categorizationTitle")} description={t("categorizationDescription")}>
      <SettingList>
        <SettingRow label={t("categorizationMode")} hint={t(hints[mode])}>
          <Select
            value={mode}
            disabled={mutation.isPending}
            onValueChange={(value) =>
              value &&
              mutation.mutate({
                categorizationMode: value as AppSettings["categorizationMode"],
              })
            }
          >
            <SelectTrigger className="w-72 max-w-full" aria-label={t("categorizationMode")}>
              <SelectValue>
                {(value: string) => t(labels[value as keyof typeof labels])}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {CATEGORIZATION_MODES.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(labels[value])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
      </SettingList>
    </SettingCard>
  );
}

function TransactionDefaultsCard() {
  const t = useTranslations("settings.general");
  const tBanks = useTranslations("banks");
  const qc = useQueryClient();
  const pref = useQuery({
    queryKey: ["preference", "transaction-defaults"],
    queryFn: () => loadPreference("transaction-defaults"),
  });
  const accounts =
    useQuery({
      queryKey: ["owners", "accounts"],
      queryFn: () => getOwners(todayLocalISO(), todayLocalISO()),
    }).data?.accounts ?? [];
  const current = (pref.data as { account?: unknown } | null)?.account;
  const value = typeof current === "string" ? current : "cash";
  const accountName = (id: string) => {
    const a = accounts.find((x) => x.accountNumber === id);
    return a
      ? `${a.label ?? translateProviderName(a.provider, a.provider, tBanks)} · ${a.accountNumber.slice(-4)}`
      : t("defaultAccountCash");
  };
  function save(account: string) {
    const next = { account };
    qc.setQueryData(["preference", "transaction-defaults"], next);
    void storePreference("transaction-defaults", next).then(
      () => toast.success(t("defaultAccountSaved")),
      () => toast.error(t("defaultAccountFailed")),
    );
  }
  return (
    <SettingCard title={t("defaultsTitle")} description={t("defaultsDescription")}>
      <SettingRow
        label={t("defaultAccount")}
        labelId="default-account-label"
        hint={t("defaultAccountHint")}
      >
        <Select value={value} disabled={!pref.isFetched} onValueChange={(v) => v && save(v)}>
          <SelectTrigger aria-labelledby="default-account-label" className="w-64 max-w-full">
            <SelectValue>{(v: string) => accountName(v)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {["cash", ...accounts.map((a) => a.accountNumber)].map((id) => (
              <SelectItem key={id} value={id}>
                {accountName(id)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingRow>
    </SettingCard>
  );
}
