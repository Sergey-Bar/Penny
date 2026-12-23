"use client";

import { useTranslations } from "next-intl";
import { Plus, Search } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDemoState } from "@/lib/demo";
import { AddMenuItems } from "./add-menu-items";
import { OPEN_COMMAND_PALETTE } from "./command-palette";

/**
 * Search and add, together, floating at the bottom centre of every page on wide screens: one place for both,
 * within reach, off the content's own rows. Phones have the same two in the header and the dock.
 */
export function QuickBar() {
  const t = useTranslations("topBar");
  // Demo mode is read-only: the menu would only lead to refused writes.
  const demoActive = useDemoState().data?.active === true;
  return (
    <div className="pointer-events-none sticky bottom-5 z-30 mt-auto hidden justify-center pt-6 md:flex print:hidden">
      <div
        data-tour="quick"
        className="pointer-events-auto flex items-center gap-1 rounded-full bg-popover p-1.5 ring-1 ring-foreground/5 shadow-[0_12px_32px_-12px_rgb(0_0_0/28%)]"
      >
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE))}
          title={`${t("search")} (Ctrl K)`}
          aria-keyshortcuts="Control+K Meta+K /"
          aria-haspopup="dialog"
          className="press flex h-11 min-w-44 items-center gap-3 rounded-full px-4 text-sm font-medium text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Search className="size-[18px]" aria-hidden />
          {t("search")}
        </button>
        {!demoActive && (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-keyshortcuts="N"
              className="press flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-brand-hover active:bg-brand-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Plus className="size-[18px]" aria-hidden />
              {t("addMenu")}
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" sideOffset={12} className="min-w-64">
              <AddMenuItems />
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}
