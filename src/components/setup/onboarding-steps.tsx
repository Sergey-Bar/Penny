"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ChevronLeft, FileUp, Landmark, Lock, PiggyBank, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Back, Forward } from "@/components/ui/dir-chevron";
import { Input } from "@/components/ui/input";
import { LanguagePicker } from "@/components/settings/language-card";
import { PetFace } from "@/components/home/pet-card";
import { useProfiles } from "@/components/layout/workspace-switcher";
import { StatementImportCard } from "@/components/settings/statement-import-card";
import { saveProfile } from "@/lib/api";
import { BankStep } from "./bank-step";

const title = "text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl";

function StepFooter({ children }: { children: React.ReactNode }) {
  return <footer className="flex items-center gap-3 pt-2">{children}</footer>;
}

/** Welcome: the language, what the app does, and the only thing worth typing: a name. */
export function IntroStep({ onComplete }: { onComplete: () => void }) {
  const t = useTranslations("onboarding");
  const tp = useTranslations("profiles");
  const qc = useQueryClient();
  const { active, isPending } = useProfiles();
  const [typed, setTyped] = useState<string | null>(null);
  // The seeded "Default" profile starts with an empty name.
  const name = typed ?? (active && active.name !== "Default" ? active.name : "");
  const save = useMutation({
    mutationFn: () => saveProfile(active?.id ?? null, name.trim()),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["profiles"] });
      void qc.invalidateQueries({ queryKey: ["settings"] });
      onComplete();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : tp("error")),
  });
  const points = [
    { Icon: Wallet, key: "introAll" },
    { Icon: PiggyBank, key: "introBudget" },
    { Icon: Lock, key: "introPrivate" },
  ] as const;
  return (
    <form
      className="mx-auto flex w-full max-w-[520px] flex-col items-center gap-5 text-center sm:gap-7"
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) return;
        if (trimmed !== active?.name) save.mutate();
        else onComplete();
      }}
    >
      <div className="[&_[role=radiogroup]]:justify-center">
        <LanguagePicker />
      </div>
      <PetFace mood="happy" pet={{ color: "", skin: "" }} px={80} />
      <div className="space-y-3">
        <h1 className={title}>{t("introTitle")}</h1>
        <p className="text-pretty text-muted-foreground">{t("introBody")}</p>
      </div>
      <ul className="w-full divide-y divide-border/60 rounded-3xl bg-card px-5 text-start">
        {points.map(({ Icon, key }) => (
          <li key={key} className="flex items-center gap-4 py-3 sm:py-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-selection text-accent-c">
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="text-sm leading-relaxed text-pretty">{t(key)}</span>
          </li>
        ))}
      </ul>
      <label className="flex w-full flex-col gap-1.5 text-start text-sm font-medium">
        {t("introName")}
        <Input
          maxLength={60}
          autoComplete="given-name"
          value={name}
          disabled={isPending}
          required
          aria-required="true"
          onChange={(e) => setTyped(e.target.value)}
          className="h-12"
        />
        <span className="text-xs font-normal text-muted-foreground">{t("introNameHint")}</span>
      </label>
      <Button type="submit" size="lg" disabled={save.isPending || !name.trim()}>
        {t("introStart")} <Forward />
      </Button>
    </form>
  );
}

/** Connect data: the automatic bank connection (the existing bank step) or a file import (the existing import card). */
export function ConnectStep({
  onComplete,
  onSkip,
}: {
  onComplete: () => void;
  onSkip?: () => void;
}) {
  const t = useTranslations("onboarding");
  const [way, setWay] = useState<"bank" | "file" | null>(null);
  const change = (
    <button
      type="button"
      onClick={() => setWay(null)}
      className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Back /> {t("connectOtherWay")}
    </button>
  );
  if (way === "bank")
    return (
      <div className="space-y-4">
        <div className="mx-auto max-w-[520px]">{change}</div>
        <BankStep onComplete={onComplete} />
      </div>
    );
  if (way === "file") {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4">
        {change}
        <StatementImportCard />
        <StepFooter>
          <Button size="lg" onClick={onComplete}>
            {t("next")} <Forward />
          </Button>
        </StepFooter>
      </div>
    );
  }
  const ways = [
    { id: "bank", Icon: Landmark, key: "connectBank" },
    { id: "file", Icon: FileUp, key: "connectFile" },
  ] as const;
  return (
    <div className="mx-auto w-full max-w-[520px] space-y-6">
      <header className="space-y-2">
        <h1 className={title}>{t("connectTitle")}</h1>
        <p className="text-pretty text-muted-foreground">{t("connectBody")}</p>
      </header>
      <div className="grid gap-3">
        {ways.map(({ id, Icon, key }) => (
          <button
            key={id}
            type="button"
            onClick={() => setWay(id)}
            className="press flex items-center gap-4 rounded-3xl bg-card p-5 text-start hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-selection text-accent-c">
              <Icon className="size-6" aria-hidden />
            </span>
            <span className="flex-1 space-y-1">
              <span className="block font-semibold">{t(`${key}Title`)}</span>
              <span className="block text-sm text-pretty text-muted-foreground">
                {t(`${key}Body`)}
              </span>
            </span>
            <ChevronLeft
              className="size-5 shrink-0 text-muted-foreground ltr:rotate-180"
              aria-hidden
            />
          </button>
        ))}
      </div>
      <StepFooter>
        <Button variant="ghost" size="lg" onClick={onSkip ?? onComplete}>
          {t("later")}
        </Button>
      </StepFooter>
    </div>
  );
}
