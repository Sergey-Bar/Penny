"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { SettingCard, SettingList, SettingRow } from "@/components/settings/section-shell";
import { updateSettings } from "@/lib/api";
import type { AppSettings } from "@/lib/types";

function useSaveSettings() {
  const t = useTranslations("settings.general");
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<AppSettings>) => updateSettings(patch),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["settings"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: () => toast.error(t("saveFailed")),
  });
}

/** Which channels notifications may use: the bell, a daily digest and desktop alerts. */
export function NotificationChannelsCard({ settings }: { settings: AppSettings }) {
  const t = useTranslations("settings.general");
  const save = useSaveSettings();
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
      <SettingList>
        {row(t("channelTelegram"), t("channelTelegramHint"), "notifyTelegram")}
        {row(t("channelDigest"), t("channelDigestHint"), "notifyDigest")}
        {row(t("channelDesktop"), t("channelDesktopHint"), "notifyDesktop")}
      </SettingList>
    </SettingCard>
  );
}

/** Reminders before an expected bill: in the bell, and on Telegram when it is linked. */
export function BillRemindersCard({ settings }: { settings: AppSettings }) {
  const t = useTranslations("settings.general");
  const mutation = useSaveSettings();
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
