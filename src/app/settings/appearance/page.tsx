"use client";

import { Switch } from "@/components/ui/switch";
import { usePlan } from "@/hooks/use-plan";
import { Segmented } from "@/components/ui/segmented";
import { HOME_STYLES, type HomeStyle } from "@/lib/plan";
import { useState } from "react";
import { ChartPie, Monitor, Moon, Palette, PawPrint, Sun } from "lucide-react";
import { useStudio } from "@/components/studio-provider";

import { BudgetScreenRows, DisplayRows } from "@/components/dashboard/studio-editor";
import { Fold, FoldList } from "@/components/ui/fold";
import { PetCustomizer } from "@/components/home/pet-card";
import { LanguageCard } from "@/components/settings/language-card";
import { useStudioCopy } from "@/components/dashboard/studio-copy";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  SectionShell,
  SettingCard,
  SettingList,
  SettingRow,
} from "@/components/settings/section-shell";
import { loadPreference, storePreference } from "@/lib/preference-sync";
import { useShowUpcoming } from "@/components/transactions/upcoming-charges";
import { useShowMarkets } from "@/components/markets/markets-view";

export default function AppearanceSettingsPage() {
  const t = useTranslations("settings.appearance");
  const c = useStudioCopy();

  return (
    <SectionShell title={t("title")} description={t("description")} icon={<Palette aria-hidden />}>
      <ThemeCard />
      <LanguageCard />
      <ComfortCard />
      <SettingCard title={t("shownTitle")}>
        <SettingList>
          <UpcomingRow />
          <MarketsRow />
          <QuickStartRow />
        </SettingList>
      </SettingCard>
      <SettingCard title={c.globalSettings}>
        <DisplayRows />
      </SettingCard>
      <FoldList inset>
        <Fold title={c.budgetSettings} Icon={ChartPie}>
          <BudgetScreenRows />
        </Fold>
        <PetSettings />
      </FoldList>
    </SectionShell>
  );
}

/** Autosave for plan switches: toast on save; on failure usePlan puts the old value back. */
function useSavePlan() {
  const tCommon = useTranslations("common");
  const { update } = usePlan();
  return (patch: Parameters<typeof update>[0]) =>
    update(patch).then(
      () => {
        toast.success(tCommon("saved"));
      },
      (err) => {
        toast.error(err instanceof Error ? err.message : tCommon("tryAgain"));
        throw err;
      },
    );
}

/** "Show upcoming transactions": the pinned coming-up section above the transactions list. */
function UpcomingRow() {
  const t = useTranslations("settings.appearance");
  const qc = useQueryClient();
  const shown = useShowUpcoming();
  const set = (show: boolean) => {
    const next = { hidden: !show };
    qc.setQueryData(["preference", "transactions-upcoming"], next);
    void storePreference("transactions-upcoming", next).catch(() =>
      toast.error(t("sidebarSectionsFailed")),
    );
  };
  return (
    <SettingRow label={t("upcomingShow")} hint={t("upcomingHint")} htmlFor="upcoming-show">
      <Switch id="upcoming-show" checked={shown} onCheckedChange={set} />
    </SettingRow>
  );
}

/** "Show markets": the market indices & currency cards at the bottom of Assets & Liabilities. */
function MarketsRow() {
  const t = useTranslations("settings.appearance");
  const qc = useQueryClient();
  const shown = useShowMarkets();
  const set = (show: boolean) => {
    const next = { hidden: !show };
    qc.setQueryData(["preference", "investments-markets"], next);
    void storePreference("investments-markets", next).catch(() =>
      toast.error(t("sidebarSectionsFailed")),
    );
  };
  return (
    <SettingRow label={t("marketsShow")} hint={t("marketsHint")} htmlFor="markets-show">
      <Switch id="markets-show" checked={shown} onCheckedChange={set} />
    </SettingRow>
  );
}

/** Brings back the dashboard's Quick start after "Dismiss permanently" (or hides it). Household setting, like its tasks. */
function QuickStartRow() {
  const t = useTranslations("settings.appearance");
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["preference", "activation"],
    queryFn: () => loadPreference("activation"),
  });
  const list = Array.isArray(q.data)
    ? q.data.filter((x): x is string => typeof x === "string")
    : [];
  const shown = !list.includes("quick-start-dismissed");
  const set = (show: boolean) => {
    const next = show
      ? list.filter((x) => x !== "quick-start-dismissed")
      : [...list, "quick-start-dismissed"];
    qc.setQueryData(["preference", "activation"], next);
    void storePreference("activation", next).catch(() => toast.error(t("sidebarSectionsFailed")));
  };
  return (
    <SettingRow label={t("quickStartShow")} hint={t("quickStartHint")} htmlFor="quick-start-show">
      <Switch id="quick-start-show" checked={shown} disabled={!q.isFetched} onCheckedChange={set} />
    </SettingRow>
  );
}

function ComfortCard() {
  const t = useTranslations("settings.appearance");
  const { plan, loaded } = usePlan();
  const update = useSavePlan();
  // Show the picked style at once; it follows plan.homeStyle again once saved (or if saving fails).
  const [picked, setPicked] = useState<HomeStyle | null>(null);
  if (picked && picked === plan.homeStyle) setPicked(null);
  // Never saved: Home renders classic (it only checks for "companion"), so show that.
  const homeStyle: HomeStyle = picked ?? plan.homeStyle ?? "classic";
  const rows = [
    { key: "simpleMode", label: t("simpleMode"), hint: t("simpleModeHint") },
    // Paging moves between pages; in Simple mode there is no scrolling between pages at all.
    { key: "wheelPaging", label: t("wheelPaging"), hint: t("wheelPagingHint") },
  ] as const;
  return (
    <SettingCard title={t("comfortTitle")} description={t("comfortDescription")}>
      <SettingList>
        <SettingRow label={t("homeStyle")} hint={t(`homeStyleHint_${homeStyle}`)}>
          <Segmented
            label={t("homeStyle")}
            value={homeStyle}
            onChange={(next) => {
              if (!loaded || next === homeStyle) return;
              setPicked(next);
              update({ homeStyle: next }).catch(() => setPicked(null));
            }}
            options={HOME_STYLES.map((s) => ({ value: s, label: t(`homeStyle_${s}`) }))}
          />
        </SettingRow>
        {rows.map((r) => (
          <SettingRow key={r.key} label={r.label} hint={r.hint} htmlFor={`comfort-${r.key}`}>
            <Switch
              id={`comfort-${r.key}`}
              checked={plan[r.key]}
              disabled={!loaded}
              onCheckedChange={(v) => void update({ [r.key]: v }).catch(() => {})}
            />
          </SettingRow>
        ))}
      </SettingList>
    </SettingCard>
  );
}

/** Pocket Pal: its own section, apart from the app's look, with the customization right under the switch. */
function PetSettings() {
  const t = useTranslations("settings.appearance");
  const { plan, loaded } = usePlan();
  const update = useSavePlan();
  return (
    <Fold title={t("petMode")} hint={t("petModeHint")} Icon={PawPrint}>
      <SettingList>
        <SettingRow label={t("petShow")} htmlFor="pet-mode">
          <Switch
            id="pet-mode"
            checked={plan.pet.enabled}
            disabled={!loaded}
            onCheckedChange={(v) =>
              void update({ pet: { ...plan.pet, enabled: v } }).catch(() => {})
            }
          />
        </SettingRow>
        {plan.pet.enabled && (
          <div className="pt-4 pb-2">
            <PetCustomizer />
          </div>
        )}
      </SettingList>
    </Fold>
  );
}

/** The theme comes first: light, dark, or follow the device. Penny keeps its extra looks in the studio below. */
function ThemeCard() {
  const t = useTranslations("settings.appearance");
  const { preferences, save } = useStudio();
  const current =
    preferences.theme === "midnight" ? "dark" : preferences.theme === "system" ? "system" : "light";
  const options = [
    { value: "system", Icon: Monitor, theme: "system" },
    { value: "light", Icon: Sun, theme: "pearl" },
    { value: "dark", Icon: Moon, theme: "midnight" },
  ] as const;
  return (
    <SettingCard title={t("themeTitle")} description={t("themeHint")}>
      <div role="radiogroup" aria-label={t("themeTitle")} className="flex flex-wrap gap-2">
        {options.map(({ value, Icon, theme }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={current === value}
            onClick={() => save({ ...preferences, theme })}
            className={`press inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${current === value ? "bg-selection text-accent-c" : "bg-muted text-foreground hover:bg-hover active:bg-press"}`}
          >
            <Icon className="size-4" aria-hidden />
            {t(`theme_${value}`)}
          </button>
        ))}
      </div>
    </SettingCard>
  );
}
