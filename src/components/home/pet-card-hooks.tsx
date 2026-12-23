"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { getCashAhead, getHome, getResilience } from "@/lib/api";
import { usePlan } from "@/hooks/use-plan";
import { petLines, petMood, petToday, petTodo } from "@/lib/pet";
import { PetFace } from "@/components/home/pet-face";
import { useNotifications } from "@/components/layout/notifications-list";
import { PipBody } from "@/components/home/pet-sheet";

/** The pet's state from the finances (shared by Home's hero and the corner pet); null until loaded, or when it is off. */
export function usePet() {
  const { plan, loaded } = usePlan();
  const on = loaded && plan.pet.enabled;
  const home = useQuery({ queryKey: ["home"], queryFn: () => getHome(), enabled: on });
  const res = useQuery({ queryKey: ["resilience"], queryFn: getResilience, enabled: on });
  const cash = useQuery({ queryKey: ["cash-ahead"], queryFn: getCashAhead, enabled: on });
  // Pip speaks for every alert: its own care list plus what the checks noticed, one number on every screen.
  const lines = useMemo(() => {
    if (!home.data || !res.data) return null;
    const m = home.data.thisMonth,
      f = (k: string) => res.data.factors.find((x) => x.key === k);
    const bank = cash.data?.bank;
    return petLines({
      spent: m?.spent ?? null,
      budget: m?.budget ?? null,
      elapsed: (m?.timeElapsedPercent ?? 50) / 100,
      emergencyMonths: res.data.emergencyMonths,
      targetMonths: plan.emergencyMonths,
      savingsRate: res.data.savingsRate,
      overdraft: f("debt")?.points === 0 || f("buffer")?.points === 0,
      overdraftAmount: bank != null && bank < 0 ? -bank : null,
      uncategorized: home.data.needsAttention?.uncategorized ?? 0,
    });
  }, [home.data, res.data, cash.data, plan.emergencyMonths]);
  const { fresh } = useNotifications();
  if (!on || !lines) return null;
  const today = petToday();
  const todo = petTodo(lines, plan.pet.snooze, today);
  // Snoozed items don't weigh on its mood either: it shouldn't keep fretting over what you asked it to set aside.
  const pet = plan.pet;
  return {
    pet,
    mood: petMood(lines.filter((l) => l.ok || todo.includes(l))),
    todo,
    today,
    // The badge counts what needs doing and what happened since the last look. Suggestions wait inside the panel: a badge that is always lit says nothing.
    count: todo.length + fresh.length,
  };
}
export type PetState = NonNullable<ReturnType<typeof usePet>>;

/** Pip for the side rail: its face and count when the rail is closed, its whole panel when open. Null when the pet is off. */
export function usePip() {
  const p = usePet();
  const t = useTranslations("pet");
  if (!p) return null;
  return {
    name: p.pet.name || t("defaultName"),
    mood: t(`mood_${p.mood}`),
    count: p.count,
    face: (px: number) => <PetFace mood={p.mood} pet={p.pet} px={px} />,
    body: (onNavigate: () => void) => <PipBody p={p} onNavigate={onNavigate} compact />,
  };
}
