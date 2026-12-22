"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { CalendarClock } from "lucide-react";
import { Fold } from "@/components/ui/fold";
import { getSettings } from "@/lib/api";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SettingList, SettingRow } from "@/components/settings/section-shell";
import { useSettingsAutosave } from "@/hooks/use-settings-autosave";
import type { AppSettings } from "@/lib/types";

/** How far back a sync reaches and when it runs by itself. */
export function SyncSchedule() {
  const t = useTranslations("settings.general");
  const { data } = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  if (!data) return null;
  return (
    <Fold title={t("autoSyncTitle")} hint={t("autoSyncDescription")} Icon={CalendarClock}>
      <SyncScheduleRows key={data.autoSyncTime} settings={data} />
    </Fold>
  );
}

function SyncScheduleRows({ settings }: { settings: AppSettings }) {
  const t = useTranslations("settings.general");
  const tCommon = useTranslations("common");
  const mutation = useSettingsAutosave(["summary", "home"]);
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
        <SettingRow label={t("secondTime")} htmlFor="auto-sync-time-2" hint={t("secondTimeHint")}>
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
  );
}
