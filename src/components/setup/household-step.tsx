"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Armchair,
  Baby,
  BriefcaseBusiness,
  Gem,
  GraduationCap,
  Heart,
  Minus,
  Plus,
  Sprout,
  User,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Forward } from "@/components/ui/dir-chevron";
import { Switch } from "@/components/ui/switch";
import { useProfiles } from "@/components/layout/workspace-switcher";
import { getPlan, getSettings, savePlan, updateSettings } from "@/lib/api";
import { EMPTY_HOUSEHOLD } from "@/lib/household";
import {
  LIFE_PROFILES,
  WITH_CHILDREN,
  applyLifeAnswer,
  lifeAnswerOf,
  situationOf,
  type LifeAnswer,
  type LifeProfile,
} from "@/lib/life-profile";

const ICONS: Record<LifeProfile, typeof User> = {
  single: User,
  couple: Heart,
  married: Gem,
  parents: Users,
  singleParent: Baby,
  divorced: Sprout,
  student: GraduationCap,
  retired: Armchair,
};

/** One question about life, one tap to answer: the rest of the household is filled in from it. */
export function HouseholdStep({
  onComplete,
  onSkip,
}: {
  onComplete: () => void;
  onSkip?: () => void;
}) {
  const t = useTranslations("onboarding.household");
  const tOn = useTranslations("onboarding");
  const qc = useQueryClient();
  const { active } = useProfiles();
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const plan = useQuery({ queryKey: ["plan"], queryFn: getPlan });
  const base = settings.data?.household ?? EMPTY_HOUSEHOLD;
  const stored = lifeAnswerOf(base, plan.data?.plan.profile.situation);
  const [touched, setTouched] = useState<LifeAnswer | null>(null);
  const answer = touched ?? stored;

  const save = useMutation({
    mutationFn: async (next: LifeAnswer) => {
      const me = active && active.name !== "Default" ? active.name : t("meFallback");
      await updateSettings({
        household: applyLifeAnswer(base, next, (role, n) =>
          role === "me" ? me : role === "partner" ? t("memberPartner") : t("memberChild", { n }),
        ),
      });
      const situation = situationOf(next);
      if (plan.data && plan.data.plan.profile.situation !== situation)
        await savePlan({
          ...plan.data.plan,
          profile: { ...plan.data.plan.profile, situation },
        });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["settings"] });
      void qc.invalidateQueries({ queryKey: ["plan"] });
      onComplete();
    },
    onError: () => toast.error(t("saveFailed")),
  });

  const pick = (profile: LifeProfile) =>
    setTouched({
      profile,
      children: WITH_CHILDREN.includes(profile)
        ? answer?.children || (profile === "divorced" ? 0 : 1)
        : 0,
      selfEmployed: answer?.selfEmployed ?? false,
    });
  const kidsMin = answer?.profile === "divorced" ? 0 : 1;
  const round =
    "press grid size-11 place-items-center rounded-full bg-hover hover:bg-press disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-ring";

  return (
    <form
      className="mx-auto w-full max-w-[620px] space-y-7"
      onSubmit={(event) => {
        event.preventDefault();
        if (answer) save.mutate(answer);
      }}
    >
      <header className="space-y-2">
        <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
          {t("title")}
        </h1>
        <p className="text-pretty text-muted-foreground">{t("body")}</p>
      </header>

      <div
        role="radiogroup"
        aria-label={t("title")}
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
      >
        {LIFE_PROFILES.map((profile) => {
          const Icon = ICONS[profile];
          const selected = answer?.profile === profile;
          return (
            <button
              key={profile}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => pick(profile)}
              className={`press flex min-h-28 flex-col items-start justify-between gap-3 rounded-3xl p-4 text-start text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                selected
                  ? "bg-selection text-strong ring-2 ring-accent-c ring-inset"
                  : "bg-card hover:bg-hover"
              }`}
            >
              <Icon
                className={`size-6 ${selected ? "text-accent-c" : "text-muted-foreground"}`}
                aria-hidden
              />
              {t(`profile_${profile}`)}
            </button>
          );
        })}
      </div>

      {answer && (
        <div className="divide-y divide-border/60 rounded-3xl bg-card px-5">
          {WITH_CHILDREN.includes(answer.profile) && (
            <div className="flex min-h-16 items-center gap-3 py-2.5">
              <span className="flex-1 font-medium">{t("children")}</span>
              <button
                type="button"
                aria-label={t("childLess")}
                disabled={answer.children <= kidsMin}
                onClick={() => setTouched({ ...answer, children: answer.children - 1 })}
                className={round}
              >
                <Minus className="size-4" aria-hidden />
              </button>
              <output className="min-w-6 text-center text-lg font-semibold tabular-nums">
                {answer.children}
              </output>
              <button
                type="button"
                aria-label={t("childMore")}
                disabled={answer.children >= 12}
                onClick={() => setTouched({ ...answer, children: answer.children + 1 })}
                className={round}
              >
                <Plus className="size-4" aria-hidden />
              </button>
            </div>
          )}
          {answer.profile !== "retired" && (
            <label className="flex min-h-16 items-center gap-3 py-2.5">
              <BriefcaseBusiness className="size-5 text-muted-foreground" aria-hidden />
              <span className="flex-1 font-medium">{t("selfEmployed")}</span>
              <Switch
                checked={answer.selfEmployed}
                onCheckedChange={(selfEmployed) => setTouched({ ...answer, selfEmployed })}
              />
            </label>
          )}
        </div>
      )}

      <p className="text-footnote text-pretty text-muted-foreground">{t("privacy")}</p>

      <footer className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          size="lg"
          disabled={!answer || save.isPending || settings.isPending || plan.isPending}
        >
          {save.isPending ? tOn("saving") : tOn("next")} <Forward />
        </Button>
        {onSkip && (
          <Button type="button" variant="ghost" size="lg" onClick={onSkip}>
            {tOn("later")}
          </Button>
        )}
      </footer>
    </form>
  );
}
