"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { dismissSuggestion, getSuggestions } from "@/lib/api";
import { benefitsReminder } from "@/lib/benefits-reminder";
import { israelToday } from "@penny/core/dates";
import { householdRights } from "@/lib/life-profile";
import { useHousehold } from "./use-household";

/** The half-yearly (or chance-driven) benefits reminder, and what marks it as seen. */
export function useBenefitsReminder() {
  const qc = useQueryClient();
  const { household, loading } = useHousehold();
  const { data } = useQuery({ queryKey: ["suggestions"], queryFn: getSuggestions });
  const reminder = useMemo(() => {
    // Someone who turned personal matching off is not reminded either.
    if (!data || loading || data.benefitPersonalization === false) return null;
    const today = israelToday();
    return benefitsReminder(
      data.benefitMatches ?? [],
      householdRights(household, Number(today.slice(0, 4))).length,
      data.dismissed ?? [],
      today,
    );
  }, [data, household, loading]);
  const seen = useCallback(async () => {
    if (!reminder) return;
    await Promise.all(reminder.keys.map((key) => dismissSuggestion(key)));
    await qc.invalidateQueries({ queryKey: ["suggestions"] });
  }, [reminder, qc]);
  return { reminder, seen };
}
