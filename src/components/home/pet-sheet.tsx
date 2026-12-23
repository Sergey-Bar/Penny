"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Clock, X } from "lucide-react";
import { shekels } from "@/lib/money";
import {
  PET_SIZES,
  petKey,
  petSnooze,
  petSnoozeUntil,
  type PetLine,
  type PetStat,
} from "@/lib/pet";
import { Segmented } from "@/components/ui/segmented";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePlan } from "@/hooks/use-plan";
import { useGentle } from "@/hooks/use-gentle";
import { PetFace } from "@/components/home/pet-face";
import { NotificationsList } from "@/components/layout/notifications-list";
import { PipCoach } from "@/components/home/pet-coach";
import type { PetState } from "@/components/home/pet-card-hooks";

const NEXT: Record<PetStat, string> = {
  health: "/overview",
  food: "/budget",
  tidy: "/transactions",
  energy: "/journey",
  joy: "/journey",
};
const iconBtn =
  "grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring";

/** What needs care, most important first; each item can be snoozed (tomorrow, a week) or hidden until next month, for the whole household. */
export function PipBody({
  p,
  onNavigate,
  compact = false,
}: {
  p: PetState;
  onNavigate: () => void;
  compact?: boolean;
}) {
  const t = useTranslations("pet");
  const tc = useTranslations("common");
  const locale = useLocale();
  const gentle = useGentle();
  const { plan, update } = usePlan();
  const name = p.pet.name || t("defaultName");
  const reason = (key: string) => (gentle && t.has(`${key}_gentle`) ? `${key}_gentle` : key);
  const vars = (l: PetLine) =>
    l.vars?.amount != null ? { ...l.vars, amount: shekels(l.vars.amount, locale) } : (l.vars ?? {});
  // Hidden at once, before the save lands; quick taps build on each other, not on the not-yet-refreshed plan.
  const [gone, setGone] = useState<string[]>([]);
  const snooze = useRef(plan.pet.snooze);
  useEffect(() => {
    snooze.current = plan.pet.snooze;
  }, [plan.pet.snooze]);
  const todo = p.todo.filter((l) => !gone.includes(petKey(l)));
  const hide = (l: PetLine, kind: "day" | "week" | "dismiss") => {
    setGone((g) => [...g, petKey(l)]);
    snooze.current = petSnooze(snooze.current, petKey(l), petSnoozeUntil(kind), p.today);
    // A failed save must say so: the line is already hidden here, and reloading brings it back.
    void update({ pet: { ...plan.pet, snooze: snooze.current } }).catch(() =>
      toast.error(tc("saveFailed")),
    );
  };
  return (
    <div className="space-y-5">
      {/* The side rail is narrow: there Pip stays small, with no size choice. */}
      {!compact && (
        <div className="grid place-items-center">
          <PetFace mood={p.mood} pet={p.pet} px={PET_SIZES[p.pet.size]} />
        </div>
      )}
      {/* Bigger is a choice, not a hidden setting: the size lives here, next to the face it changes. */}
      {!compact && (
        <Segmented
          label={t("sizeLabel")}
          value={p.pet.size}
          onChange={(size) => {
            void update({ pet: { ...plan.pet, size } }).catch(() => toast.error(tc("saveFailed")));
          }}
          options={(Object.keys(PET_SIZES) as (keyof typeof PET_SIZES)[]).map((s) => ({
            value: s,
            label: t(`size_${s}`),
          }))}
        />
      )}
      <PipCoach onNavigate={() => onNavigate()} />
      <NotificationsList onNavigate={onNavigate} />
      {todo.length ? (
        <ol
          className="divide-y divide-border/60 border-y border-border/60"
          aria-label={t("todoLabel")}
        >
          {todo.map((l) => (
            <li key={petKey(l)} className="py-3">
              <div className="flex items-start gap-1">
                <p className="min-w-0 flex-1 pt-2.5 text-footnote">
                  {t(reason(`reason_${l.reason}`), vars(l))}
                </p>
                <DropdownMenu>
                  <DropdownMenuTrigger className={iconBtn} aria-label={t("snoozeMenu")}>
                    <Clock className="size-4" aria-hidden />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onClick={() => hide(l, "day")}>
                      {t("snoozeDay")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => hide(l, "week")}>
                      {t("snoozeWeek")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <button
                  type="button"
                  onClick={() => hide(l, "dismiss")}
                  aria-label={t("dismiss")}
                  title={t("dismiss")}
                  className={iconBtn}
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
              <Link
                href={NEXT[l.stat]}
                onClick={() => onNavigate()}
                className="inline-flex min-h-9 items-center rounded-full text-footnote font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
              >
                {t(`next_${l.stat}`)}
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-footnote">{t("allGood", { name })}</p>
      )}
    </div>
  );
}

export function PetSheet({
  p,
  open,
  onOpenChange,
}: {
  p: PetState;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const t = useTranslations("pet");
  const name = p.pet.name || t("defaultName");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{name}</SheetTitle>
          <SheetDescription>{t(`mood_${p.mood}`)}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          <PipBody p={p} onNavigate={() => onOpenChange(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
