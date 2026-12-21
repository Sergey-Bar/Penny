"use client";

import { useQuery } from "@tanstack/react-query";
import { getSettings } from "@/lib/api";
import { PushSettings } from "@/components/settings/push-settings";
import { NotificationQuietCard } from "@/components/settings/notification-quiet-card";
import {
  BillRemindersCard,
  NotificationChannelsCard,
} from "@/components/settings/notification-cards";
import { SectionShell } from "@/components/settings/section-shell";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";

export default function NotificationsSettingsPage() {
  const t = useTranslations("settings.sidebar");
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  return (
    <SectionShell title={t("notifications")} icon={<Bell aria-hidden />}>
      <PushSettings />
      {settings.data && (
        <>
          <NotificationChannelsCard settings={settings.data} />
          <BillRemindersCard settings={settings.data} />
        </>
      )}
      <NotificationQuietCard />
    </SectionShell>
  );
}
