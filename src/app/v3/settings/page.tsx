import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AppLockCard } from "@/components/settings/app-lock-card";
import { LanAccessCard } from "@/components/settings/lan-access-card";
import { RemoteAccessCard } from "@/components/settings/remote-access-card";
import { UsageStatsCard } from "@/components/settings/usage-stats-card";
import { UpdateCheckCard } from "@/components/settings/update-check-card";
import { PrivacyModeCard } from "@/components/settings/privacy-mode-switch";
import { PushSettings } from "@/components/settings/push-settings";
import { SectionShell } from "@/components/settings/section-shell";
import { V3PreferencesCard } from "@/components/v3/preferences-card";

export const dynamic = "force-dynamic";

export default async function V3SettingsPage() {
  const t = await getTranslations("v3");
  const tData = await getTranslations("v3Data");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("settings")}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t("settingsLead")}</p>
      </div>

      <V3PreferencesCard />

      <SectionShell title={t("settingsPrivacy")}>
        <PrivacyModeCard />
        <PushSettings />
        <UsageStatsCard basePath="/api/v3/usage" />
        <UpdateCheckCard basePath="/api/v3/update" />
      </SectionShell>

      <SectionShell title={t("settingsSecurity")}>
        <AppLockCard />
        <LanAccessCard />
        <RemoteAccessCard />
      </SectionShell>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">{tData("title")}</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{tData("subtitle")}</p>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <Link
            href="/v3/data"
            className="inline-flex min-h-11 items-center rounded-xl border border-border bg-background px-4 font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
          >
            {t("data")}
          </Link>
          <Link
            href="/v3/import"
            className="inline-flex min-h-11 items-center rounded-xl border border-border bg-background px-4 font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
          >
            {t("import")}
          </Link>
          <Link
            href="/v3/pair"
            className="inline-flex min-h-11 items-center rounded-xl border border-border bg-background px-4 font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
          >
            {t("pair")}
          </Link>
        </div>
      </section>
    </div>
  );
}
