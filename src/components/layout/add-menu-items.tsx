"use client";

import { Fragment, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  CalendarClock,
  FileUp,
  Inbox,
  Landmark,
  Plus,
  Target,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";

interface AddItem {
  href: string;
  label: string;
  Icon: LucideIcon;
}

/** What can be added, in order: written by hand first, brought in from elsewhere from BRING_IN on. */
const BRING_IN = 4;
export function useAddItems(): AddItem[] {
  const t = useTranslations("topBar");
  const tShell = useTranslations("shell");
  return useMemo(
    () => [
      { href: "/transactions?add=1", label: tShell("addTransaction"), Icon: Plus },
      { href: "/planned", label: t("addPlanned"), Icon: CalendarClock },
      { href: "/budget/goals", label: t("addGoal"), Icon: Target },
      { href: "/investments", label: t("addAccount"), Icon: WalletCards },
      { href: "/settings/connections?tab=import", label: t("importFile"), Icon: FileUp },
      { href: "/inbox", label: t("addDocument"), Icon: Inbox },
      { href: "/settings/connections?tab=add", label: t("connectBank"), Icon: Landmark },
    ],
    [t, tShell],
  );
}

/** What every + opens (bottom bar, phone dock). */
export function AddMenuItems() {
  const router = useRouter();
  return useAddItems().map(({ href, label, Icon }, i) => (
    <Fragment key={href}>
      {i === BRING_IN && <DropdownMenuSeparator />}
      <DropdownMenuItem onClick={() => router.push(href)}>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-selection">
          <Icon className="size-[18px]" aria-hidden />
        </span>
        {label}
      </DropdownMenuItem>
    </Fragment>
  ));
}
