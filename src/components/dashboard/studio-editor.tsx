"use client";

import { RotateCcw } from "lucide-react";
import { DEFAULT_STUDIO, type StudioPreferences } from "@/lib/budget-studio";
import { useStudio } from "@/components/studio-provider";
import { SettingList, SettingRow } from "@/components/settings/section-shell";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { useStudioCopy } from "./studio-copy";

const CHOICES = {
  density: ["comfortable", "compact"],
  metric: ["remaining", "spent"],
  chart: ["bars", "donut", "table"],
  layout: ["balanced", "stacked"],
} as const satisfies { [K in keyof StudioPreferences]?: readonly StudioPreferences[K][] };

function useRows() {
  const { preferences, save } = useStudio();
  const c = useStudioCopy();
  return {
    choice: (key: keyof typeof CHOICES) => (
      <SettingRow label={c[key]}>
        <Segmented<string>
          label={c[key]}
          value={preferences[key]}
          onChange={(value) => save({ ...preferences, [key]: value })}
          options={CHOICES[key].map((value) => ({ value, label: c[value] }))}
        />
      </SettingRow>
    ),
    toggle: (key: "motion" | "showChart" | "showJourney") => (
      <SettingRow label={c[key]} htmlFor={`studio-${key}`}>
        <Switch
          id={`studio-${key}`}
          checked={preferences[key]}
          onCheckedChange={(value) => save({ ...preferences, [key]: value })}
        />
      </SettingRow>
    ),
  };
}

/** Spacing and motion, for every screen. */
export function DisplayRows() {
  const { choice, toggle } = useRows();
  return (
    <SettingList>
      {choice("density")}
      {toggle("motion")}
    </SettingList>
  );
}

/** What the budget screen leads with and how it is drawn. */
export function BudgetScreenRows() {
  const { choice, toggle } = useRows();
  const { save } = useStudio();
  const c = useStudioCopy();
  return (
    <>
      <SettingList>
        {choice("metric")}
        {choice("chart")}
        {choice("layout")}
        {toggle("showChart")}
        {toggle("showJourney")}
      </SettingList>
      <Button variant="ghost" size="sm" onClick={() => save({ ...DEFAULT_STUDIO })}>
        <RotateCcw className="size-4" aria-hidden />
        {c.reset}
      </Button>
    </>
  );
}
