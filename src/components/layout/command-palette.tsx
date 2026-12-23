"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ALL_NAV_PAGES } from "@/lib/navigation";
import { SETTINGS_GROUPS } from "@/components/settings/settings-sidebar";
import { useStudio } from "@/components/studio-provider";
import { EyeOff, Moon, RefreshCw, Sun, Zap } from "lucide-react";
import { toast } from "sonner";
import { usePlan } from "@/hooks/use-plan";
import { usePrivacyMode } from "@/hooks/use-privacy-mode";
import { PRIVACY_SHORTCUT } from "@/components/settings/privacy-mode-switch";
import { useDemoState } from "@/lib/demo";
import { useAddItems } from "./add-menu-items";

export interface Command {
  id: string;
  label: string;
  hint?: string;
  /** Something to do rather than a place to go: what "/" lists. */
  action?: boolean;
  /** Extra words people type for this destination, in either language. */
  keywords?: string[];
  Icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export const OPEN_COMMAND_PALETTE = "penny:open-command-palette";

const SETTINGS_KEYWORDS: Record<string, string> = {
  "/settings/general": "profile name locale timezone region",
  "/settings/appearance":
    "theme dark light colour color font density hebrew english russian locale language",
  "/settings/accessibility": "motion contrast screen reader keyboard",
  "/settings/privacy": "app lock pin passphrase hide amounts נעילה פרטיות",
  "/settings/currencies": "currency shekel dollar euro rate מטבעות שער",
  "/settings/categories": "category categories budget tags labels תגיות קטגוריות",
  "/settings/payees": "merchant payee ספקים",
  "/settings/account-groups": "groups accounts חשבונות",
  "/settings/rules": "rule merchant categorize כלל",
  "/settings/connections": "bank card scraper connection open banking חיבור בנק",
  "/settings/sync-logs": "sync logs errors יומן סנכרון",
  "/settings/ai": "ai provider claude openai gemini ollama model pip memory consent בינה ספק",
  "/settings/devices": "devices sessions tokens מכשירים",
  "/settings/remote": "remote access telegram bot chat גישה מרחוק טלגרם",
  "/settings/notifications": "push notifications channels bill reminders quiet hours התראות",
  "/settings/releases": "releases updates version channel עדכונים גרסאות",
  "/settings/data": "backup restore export import wipe diagnostics updates גיבוי שחזור",
  "/settings/household": "household family members roles משק בית משפחה",
};

/** Everything the bottom bar can jump to or do: pages, settings and quick actions. */
export function useCommands(): Command[] {
  const t = useTranslations("palette");
  const tNavGroups = useTranslations("navGroups");
  const tSettings = useTranslations("settings.sidebar");
  const router = useRouter();
  const { preferences, save, resolvedStudioTheme } = useStudio();
  const resolvedTheme = resolvedStudioTheme === "midnight" ? "dark" : "light";
  const { plan, update } = usePlan();
  const demoActive = useDemoState().data?.active === true;
  const tPrivacy = useTranslations("settings.privacy");
  const [privacyOn, togglePrivacy] = usePrivacyMode();
  const adds = useAddItems();

  return useMemo<Command[]>(() => {
    const go = (href: string) => () => router.push(href);
    const navigationCommands: Command[] = ALL_NAV_PAGES.map((p) => ({
      id: p.href,
      label: tNavGroups(`pages.${p.key}`),
      hint: tNavGroups(`groups.${p.group}`),
      Icon: p.Icon,
      run: go(p.href),
    }));
    const settingsCommands: Command[] = SETTINGS_GROUPS.flatMap((group) =>
      group.items.map((item) => ({
        id: `settings:${item.href}`,
        label: tSettings(item.labelKey),
        hint: tSettings(group.titleKey),
        keywords: [item.href, SETTINGS_KEYWORDS[item.href] ?? "", item.labelKey],
        Icon: item.Icon,
        run: go(item.href),
      })),
    );
    const readCommands: Command[] = demoActive
      ? []
      : [
          ...adds.map(({ href, label, Icon }) => ({
            id: `add:${href}`,
            label,
            hint: t("action"),
            action: true,
            Icon,
            run: go(href),
          })),
          {
            id: "sync",
            label: t("sync"),
            hint: t("action"),
            action: true,
            Icon: RefreshCw,
            run: go("/settings/connections?sync=1"),
          },
          {
            id: "simple",
            label: plan.simpleMode ? t("simpleOff") : t("simpleOn"),
            hint: t("action"),
            action: true,
            Icon: Zap,
            run: () => {
              void update({ simpleMode: !plan.simpleMode }).catch(() =>
                toast.error(t("saveFailed")),
              );
            },
          },
        ];
    return [
      // One route list feeds the sidebar, /more and search; a page cannot be missing from one of them.
      ...navigationCommands,
      ...readCommands,
      ...settingsCommands,
      {
        id: "theme",
        label: resolvedTheme === "dark" ? t("light") : t("dark"),
        hint: t("action"),
        action: true,
        Icon: resolvedTheme === "dark" ? Sun : Moon,
        run: () => save({ ...preferences, theme: resolvedTheme === "dark" ? "pearl" : "midnight" }),
      },
      {
        id: "privacy",
        label: privacyOn ? tPrivacy("modeOffAction") : tPrivacy("modeOnAction"),
        hint: PRIVACY_SHORTCUT,
        action: true,
        Icon: EyeOff,
        run: () => {
          togglePrivacy();
          toast(privacyOn ? tPrivacy("modeOffToast") : tPrivacy("modeOnToast"), {
            id: "privacy-mode",
          });
        },
      },
    ];
  }, [
    router,
    t,
    tNavGroups,
    tSettings,
    resolvedTheme,
    preferences,
    save,
    plan.simpleMode,
    update,
    tPrivacy,
    privacyOn,
    togglePrivacy,
    demoActive,
    adds,
  ]);
}
