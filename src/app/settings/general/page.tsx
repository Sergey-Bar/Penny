"use client";

import { shekels } from "@/lib/money";
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { StarBanner } from "@/components/settings/star-banner";
import { AboutCard } from "@/components/settings/about-card";
import { EmailIngestCard } from "@/components/settings/email-ingest-card";
import { RecommendedSetupCard } from "@/components/settings/recommended-setup-card";
import { InstallAppCard } from "@/components/settings/install-app-card";
import { RestartOnboardingCard } from "@/components/settings/restart-onboarding-card";
import { QueryState } from "@/components/ui/data-state";
import { CATEGORIZATION_MODES } from "@/lib/import/categorize-policy";
import { getOwners, getSettings, getSummary, updateSettings } from "@/lib/api";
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

/** Every control saves on change, iOS-style; a toast confirms, an error toast asks to retry. */
function useAutosave(extraKeys: string[] = []) {
  const t = useTranslations("settings.general");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<AppSettings>) => updateSettings(patch),
    // Optimistic, so a switch or picker moves at once; a failure refetches the truth.
    onMutate: (patch) =>
      queryClient.setQueryData<AppSettings>(["settings"], (old) =>
        old ? { ...old, ...patch } : old,
      ),
    onSuccess: () => {
      for (const key of ["settings", ...extraKeys])
        void queryClient.invalidateQueries({ queryKey: [key] });
      toast.success(tCommon("saved"));
    },
    onError: (err) => {
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      toast.error(err instanceof Error ? err.message : t("failedToSave"));
    },
  });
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
          <SyncCard key={`time:${settings.autoSyncTime}`} settings={settings} />
          <AboutCard />
          <EmailIngestCard />
          <TransactionDefaultsCard />
          <BillRemindersCard settings={settings} />
          <InstallAppCard />
          <NotificationChannelsCard settings={settings} />
          <BenefitsPersonalizationCard settings={settings} />
          <CategorizationModeCard settings={settings} />
          <RestartOnboardingCard />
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
      <StarBanner />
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
  const mutation = useAutosave(["summary"]);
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

function SyncCard({ settings }: { settings: AppSettings }) {
  const t = useTranslations("settings.general");
  const tCommon = useTranslations("common");
  const mutation = useAutosave(["summary", "home"]);
  const [time, setTime] = useState(settings.autoSyncTime);
  const [time2, setTime2] = useState(settings.autoSyncTime2);
  const timeValid = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const time2Valid = time2 === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(time2);
  const saveTime = () => {
    if (timeValid && time !== settings.autoSyncTime) mutation.mutate({ autoSyncTime: time });
  };
  const saveTime2 = () => {
    if (time2Valid && time2 !== settings.autoSyncTime2) mutation.mutate({ autoSyncTime2: time2 });
  };

  return (
    <>
      <SettingCard title={t("syncWindowTitle")} description={t("syncWindowDescription")}>
        <SettingList>
          <SettingRow label={t("monthsToSync")} labelId="sync-months-label" hint={t("banksLimit")}>
            <Select
              value={String(settings.monthsToSync)}
              onValueChange={(v) => v && mutation.mutate({ monthsToSync: Number(v) })}
            >
              <SelectTrigger aria-labelledby="sync-months-label" className="w-40">
                <SelectValue>
                  {(v: string) => `${v} ${v === "1" ? tCommon("month") : tCommon("months")}`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 6, 12, 24, 36].map((m) => (
                  <SelectItem key={m} value={String(m)}>
                    {m} {m === 1 ? tCommon("month") : tCommon("months")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>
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
        </SettingList>
      </SettingCard>

      <SettingCard title={t("autoSyncTitle")} description={t("autoSyncDescription")}>
        <SettingList>
          <SettingRow
            label={t("dailyAutoSync")}
            htmlFor="auto-sync-toggle"
            hint={t("runsInIsraelTime")}
          >
            <Switch
              id="auto-sync-toggle"
              checked={settings.autoSyncEnabled}
              disabled={mutation.isPending}
              onCheckedChange={(v) => mutation.mutate({ autoSyncEnabled: v })}
            />
          </SettingRow>
          {settings.autoSyncEnabled && (
            <SettingRow label={t("timeOfDay")} htmlFor="auto-sync-time" hint={t("timeOfDayHint")}>
              <Input
                id="auto-sync-time"
                type="time"
                dir="ltr"
                value={time}
                aria-invalid={!timeValid || undefined}
                onChange={(e) => setTime(e.target.value)}
                onBlur={saveTime}
                className="w-32 tabular-nums"
              />
            </SettingRow>
          )}
          {settings.autoSyncEnabled && (
            <SettingRow
              label={t("secondTime")}
              htmlFor="auto-sync-time-2"
              hint={t("secondTimeHint")}
            >
              <Input
                id="auto-sync-time-2"
                type="time"
                dir="ltr"
                value={time2}
                placeholder="—"
                aria-invalid={!time2Valid || undefined}
                onChange={(e) => setTime2(e.target.value)}
                onBlur={saveTime2}
                className="w-32 tabular-nums"
              />
            </SettingRow>
          )}
        </SettingList>
      </SettingCard>
    </>
  );
}

/** Reminders before an expected bill: in the bell, and on Telegram when it is linked. */
function BillRemindersCard({ settings }: { settings: AppSettings }) {
  const t = useTranslations("settings.general");
  const mutation = useAutosave(["notifications"]);
  const on = settings.billReminderDays > 0;
  return (
    <SettingCard title={t("billRemindersTitle")} description={t("billRemindersDescription")}>
      <SettingList>
        <SettingRow label={t("billRemindersOn")} htmlFor="bill-reminders-toggle">
          <Switch
            id="bill-reminders-toggle"
            checked={on}
            disabled={mutation.isPending}
            onCheckedChange={(v) => mutation.mutate({ billReminderDays: v ? 2 : 0 })}
          />
        </SettingRow>
        {on && (
          <SettingRow label={t("billRemindersDays")} labelId="bill-reminders-days-label">
            <Select
              value={String(settings.billReminderDays)}
              onValueChange={(v) => v && mutation.mutate({ billReminderDays: Number(v) })}
            >
              <SelectTrigger aria-labelledby="bill-reminders-days-label" className="w-40">
                <SelectValue>
                  {(v: string) => t("billRemindersDaysValue", { n: Number(v) })}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 5, 7].map((d) => (
                  <SelectItem key={d} value={String(d)}>
                    {t("billRemindersDaysValue", { n: d })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>
        )}
      </SettingList>
    </SettingCard>
  );
}

/** Default account: where a new manual transaction starts. */
function NotificationChannelsCard({ settings }: { settings: AppSettings }) {
  const t = useTranslations("settings.general");
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (patch: Partial<AppSettings>) => updateSettings(patch),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["settings"] }),
    onError: () => toast.error(t("saveFailed")),
  });
  const row = (
    label: string,
    hint: string,
    key: "notifyTelegram" | "notifyDigest" | "notifyDesktop",
  ) => (
    <SettingRow label={label} hint={hint} htmlFor={`notify-${key}`}>
      <Switch
        id={`notify-${key}`}
        checked={settings[key]}
        onCheckedChange={(value) => save.mutate({ [key]: value })}
        disabled={save.isPending}
      />
    </SettingRow>
  );
  return (
    <SettingCard title={t("channelsTitle")} description={t("channelsDescription")}>
      {row(t("channelTelegram"), t("channelTelegramHint"), "notifyTelegram")}
      {row(t("channelDigest"), t("channelDigestHint"), "notifyDigest")}
      {row(t("channelDesktop"), t("channelDesktopHint"), "notifyDesktop")}
    </SettingCard>
  );
}

/** Turns the local-only benefit matching on or off; the general catalog stays available either way. */
function BenefitsPersonalizationCard({ settings }: { settings: AppSettings }) {
  const t = useTranslations("settings.general");
  const mutation = useAutosave(["suggestions"]);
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
  const mutation = useAutosave(["transactions"]);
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
            <SelectTrigger className="w-48" aria-label={t("categorizationMode")}>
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
        <select
          aria-labelledby="default-account-label"
          value={value}
          onChange={(e) => save(e.target.value)}
          disabled={!pref.isFetched}
          className="h-10 min-w-48 rounded-lg border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
        >
          <option value="cash">{t("defaultAccountCash")}</option>
          {accounts.map((a) => (
            <option
              key={a.accountNumber}
              value={a.accountNumber}
            >{`${a.label ?? translateProviderName(a.provider, a.provider, tBanks)} · ${a.accountNumber.slice(-4)}`}</option>
          ))}
        </select>
      </SettingRow>
    </SettingCard>
  );
}
