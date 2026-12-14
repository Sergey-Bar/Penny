import { getTranslations } from "next-intl/server";
import { PushSettings } from "@/components/settings/push-settings";

export default async function NotificationsSettingsPage() {
  const t = await getTranslations("settings");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("notifications")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("notificationsLead")}</p>
      </div>
      <PushSettings />
    </div>
  );
}
