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
import { CATEGORIZATION_MODES } from "@/lib/import/categorize-policy";
import { getOwners, getSettings, getSummary } from "@/lib/api";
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
